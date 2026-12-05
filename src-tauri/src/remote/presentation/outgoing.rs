use super::Scope;
use crate::local::types::{ChatError, ChatResult};
use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "snake_case", deny_unknown_fields)]
enum Change {
    Remember { #[serde(rename = "requestId")] id: String, session: Value, #[serde(default)] retry: bool },
    Discard { #[serde(rename = "requestId")] id: String },
    NotSent { #[serde(rename = "requestId")] id: String },
    Restore { #[serde(rename = "requestId")] id: String },
}

fn invalid() -> ChatError { ChatError::new("INVALID_INPUT", "待发送草稿格式无效") }

// 原生请求可能在前端观察超时后才登记；只有确认未发送或原运行代次已经结束，缺失回执才允许恢复。
const RECOVERABLE: &str = "FROM preferences p
    LEFT JOIN requests r ON r.id=substr(p.key,10)
    WHERE p.key GLOB 'outgoing:*' AND (?1 IS NULL OR
    (json_extract(p.value,'$.agentId')=?1 AND json_extract(p.value,'$.threadId')=?2))
    AND (r.state IN ('not_sent','rejected','failed') OR
    (r.id IS NULL AND (json_extract(p.value,'$.notSent')=1 OR json_extract(p.value,'$.epoch')<>?3)))";

pub(super) fn read(conn: &Connection, owner: Option<(&str,&str)>, epoch: u64) -> ChatResult<Vec<Value>> {
    // 跨会话列表只读定位信息和短摘要，打开原稿时再取正文、附件及工作台引用。
    let fields = if owner.is_some() { "p.value" } else {
        "json_object('requestId',substr(p.key,10),'agentId',json_extract(p.value,'$.agentId'),
            'threadId',json_extract(p.value,'$.threadId'),'excerpt',substr(json_extract(p.value,'$.content.draft'),1,48))"
    };
    let (agent,thread) = owner.unzip();
    let sql = format!("SELECT {fields} {RECOVERABLE} ORDER BY p.rowid");
    let mut stmt = conn.prepare(&sql)?;
    let mut drafts = Vec::new();
    for row in stmt.query_map(params![agent,thread,epoch], |row| row.get::<_,String>(0))? {
        drafts.push(serde_json::from_str(&row?).map_err(|_| invalid())?);
    }
    Ok(drafts)
}

pub(super) fn write(conn: &mut Connection, agent: &str, thread: &str, epoch: u64, value: Value) -> ChatResult<()> {
    let change: Change = serde_json::from_value(value).map_err(|_| invalid())?;
    let id = match &change { Change::Remember {id,..} | Change::Discard {id} | Change::Restore {id} | Change::NotSent {id} => id };
    uuid::Uuid::parse_str(id).map_err(|_| invalid())?;
    let key = format!("outgoing:{id}");
    let scope = Scope::Session { agent_id: agent.to_owned(), thread_id: thread.to_owned() };
    let session_key = scope.key()?;
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    match &change {
        Change::Remember {session,retry,..} => {
            let mut session = super::validate(&scope,session.clone())?;
            if session["draft"].as_str().is_none_or(|draft| draft.trim().is_empty()) { return Err(invalid()); }
            if *retry {
                let available:bool = tx.query_row("SELECT EXISTS(SELECT 1 FROM requests WHERE id=?1 AND state='unknown'
                    AND json_extract(context,'$.kind')='chat' AND json_extract(context,'$.transport')='queue'
                    AND json_extract(context,'$.input.agentId')=?2 AND json_extract(context,'$.input.threadId')=?3)",
                    params![id,agent,thread], |row| row.get(0))?;
                if !available { return Err(ChatError::new("REQUEST_STATE_CHANGED","发送状态已更新")); }
                let protected:bool = tx.query_row("SELECT EXISTS(SELECT 1 FROM preferences WHERE key=?1
                    AND json_extract(value,'$.agentId')=?2 AND json_extract(value,'$.threadId')=?3)",params![key,agent,thread],|row| row.get(0))?;
                if protected { return Ok(()); }
            } else if let Some(previous) = session["sendRequestId"].as_str() {
                // 旧版本草稿可能已进入队列。新的 UUID 不能越过原回执重新发送同一条输入。
                let previous_state:Option<String> = tx.query_row("SELECT state FROM requests WHERE id=?1",[previous],|row| row.get(0)).optional()?;
                if matches!(previous_state.as_deref(),Some("unknown"|"sending"|"completed"|"reviewed")) {
                    return Err(ChatError::new("REQUEST_UNRESOLVED","请先查看原消息的发送状态"));
                }
            }
            let content = json!({"draft":session["draft"],"attachments":session["attachments"],"workspaceContext":session["workspaceContext"]});
            let raw = json!({"requestId":id,"agentId":agent,"threadId":thread,"epoch":epoch,"content":content}).to_string();
            // 只清理已送达或已显式忽略的副本，未知操作继续由发件回执负责。
            tx.execute("DELETE FROM preferences WHERE key GLOB 'outgoing:*' AND EXISTS
                (SELECT 1 FROM requests WHERE id=substr(preferences.key,10) AND state IN ('completed','reviewed'))", [])?;
            let (count,bytes): (i64,i64) = tx.query_row("SELECT COUNT(*),COALESCE(SUM(length(CAST(value AS BLOB))),0)
                FROM preferences WHERE key GLOB 'outgoing:*'", [], |row| Ok((row.get(0)?,row.get(1)?)))?;
            if count >= 100 || bytes + raw.len() as i64 > 8*1024*1024 {
                return Err(ChatError::new("REMOTE_DRAFT_LIMIT","请先处理未送达的消息，再继续发送"));
            }
            tx.execute("INSERT INTO preferences(key,value) VALUES(?1,?2)", params![key,raw])?;
            if !*retry {
                session["draft"] = json!("");
                session["attachments"] = json!([]);
                session["workspaceContext"] = Value::Null;
                session["sendRequestId"] = Value::Null;
                super::save_preference(&tx,&session_key,&session)?;
            }
        }
        Change::Discard {..} => {
            tx.execute("DELETE FROM preferences WHERE key=?1 AND json_extract(value,'$.agentId')=?2
                AND json_extract(value,'$.threadId')=?3", params![key,agent,thread])?;
        }
        Change::NotSent {..} => {
            tx.execute("UPDATE preferences SET value=json_set(value,'$.notSent',1) WHERE key=?1
                AND json_extract(value,'$.agentId')=?2 AND json_extract(value,'$.threadId')=?3",params![key,agent,thread])?;
        }
        Change::Restore {..} => {
            let sql = format!("SELECT p.value {RECOVERABLE} AND p.key=?4");
            let raw: Option<String> = tx.query_row(&sql, params![agent,thread,epoch,key], |row| row.get(0)).optional()?;
            let raw = raw.ok_or_else(|| ChatError::new("REQUEST_STATE_CHANGED","发送状态已更新"))?;
            let saved: Value = serde_json::from_str(&raw).map_err(|_| invalid())?;
            let raw: Option<String> = tx.query_row("SELECT value FROM preferences WHERE key=?1", [&session_key], |row| row.get(0)).optional()?;
            let mut session: Value = match raw {
                Some(raw) => serde_json::from_str(&raw).map_err(|_| invalid())?,
                None => json!({"offset":0,"atEnd":true,"attachments":[]}),
            };
            if session["draft"].as_str().is_some_and(|draft| !draft.is_empty()) ||
                session["attachments"].as_array().is_some_and(|files| !files.is_empty()) || !session["workspaceContext"].is_null() {
                return Err(ChatError::new("REMOTE_DRAFT_OCCUPIED","请先处理输入框中的草稿"));
            }
            let content = &saved["content"];
            for field in ["draft","attachments","workspaceContext"] { session[field] = content[field].clone(); }
            session["editId"] = json!(uuid::Uuid::new_v4().to_string());
            session["sendRequestId"] = Value::Null;
            let session = super::validate(&scope,session)?;
            super::save_preference(&tx,&session_key,&session)?;
            tx.execute("DELETE FROM preferences WHERE key=?1", [&key])?;
        }
    }
    tx.commit()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejected_message_survives_restart_alongside_newer_draft() {
        let path = std::env::temp_dir().join(format!("ppc-outgoing-{}.sqlite", uuid::Uuid::new_v4()));
        let mut conn = Connection::open(&path).unwrap();
        conn.execute_batch("CREATE TABLE preferences(key TEXT PRIMARY KEY,value TEXT NOT NULL);
            CREATE TABLE requests(id TEXT PRIMARY KEY,state TEXT NOT NULL,context TEXT);").unwrap();
        let id = uuid::Uuid::new_v4().to_string();
        let attachment = json!({"id":uuid::Uuid::new_v4().to_string(),"name":"笔记.md"});
        let session = json!({"draft":"原消息","attachments":[attachment],"workspaceContext":{"filePath":"notes.md"},
            "atEnd":true,"offset":0,"editId":"first-edit"});
        let key = Scope::Session {agent_id:"a".into(),thread_id:"t".into()}.key().unwrap();
        write(&mut conn,"a","t",1,json!({"action":"remember","requestId":id,"session":session})).unwrap();
        assert!(read(&conn,Some(("a","t")),1).unwrap().is_empty());
        drop(conn);
        let mut conn = Connection::open(&path).unwrap();
        assert_eq!(read(&conn,Some(("a","t")),2).unwrap().len(),1);
        conn.execute("INSERT INTO requests VALUES(?1,'unknown',?2)",params![id,
            json!({"kind":"chat","transport":"queue","input":{"agentId":"a","threadId":"t"}}).to_string()]).unwrap();
        assert!(read(&conn,Some(("a","t")),2).unwrap().is_empty());
        assert!(read(&conn,None,2).unwrap().is_empty());
        let restore = json!({"action":"restore","requestId":id});
        assert!(write(&mut conn,"a","t",2,restore.clone()).is_err());
        let mut legacy = session.clone();
        legacy["sendRequestId"] = json!(id);
        assert_eq!(write(&mut conn,"a","t",2,json!({"action":"remember","requestId":uuid::Uuid::new_v4(),
            "session":legacy})).unwrap_err().code,"REQUEST_UNRESOLVED");
        write(&mut conn,"a","t",2,json!({"action":"remember","retry":true,"requestId":id,"session":legacy})).unwrap();
        conn.execute("UPDATE requests SET state='rejected'",[]).unwrap();
        assert_eq!(read(&conn,None,2).unwrap(),vec![json!({"requestId":id,"agentId":"a","threadId":"t","excerpt":"原消息"})]);
        assert!(read(&conn,Some(("other","t")),2).unwrap().is_empty());
        assert!(read(&conn,Some(("a","other")),2).unwrap().is_empty());
        assert!(write(&mut conn,"a","other",2,restore.clone()).is_err());
        conn.execute("UPDATE preferences SET value=json_set(value,'$.draft','下一条') WHERE key=?1",[&key]).unwrap();
        assert_eq!(write(&mut conn,"a","t",2,restore.clone()).unwrap_err().code,"REMOTE_DRAFT_OCCUPIED");
        assert_eq!(read(&conn,Some(("a","t")),2).unwrap()[0]["content"]["draft"],"原消息");
        conn.execute("UPDATE preferences SET value=json_set(value,'$.draft','') WHERE key=?1",[&key]).unwrap();
        write(&mut conn,"a","t",2,restore).unwrap();
        let raw:String = conn.query_row("SELECT value FROM preferences WHERE key=?1",[&key],|row| row.get(0)).unwrap();
        let draft:Value = serde_json::from_str(&raw).unwrap();
        for field in ["draft","attachments","workspaceContext"] { assert_eq!(draft[field],session[field]); }
        assert!(draft["sendRequestId"].is_null());
        assert!(read(&conn,Some(("a","t")),2).unwrap().is_empty());
        // 旧版只有未决请求，补建副本时必须保留输入框里已经写好的下一条。
        let old = uuid::Uuid::new_v4().to_string();
        conn.execute("INSERT INTO requests VALUES(?1,'unknown',?2)",params![old,
            json!({"kind":"chat","transport":"queue","input":{"agentId":"a","threadId":"t"}}).to_string()]).unwrap();
        legacy["draft"] = json!("旧版本的输入");
        write(&mut conn,"a","t",2,json!({"action":"remember","retry":true,"requestId":old,"session":legacy})).unwrap();
        let current:String = conn.query_row("SELECT value FROM preferences WHERE key=?1",[&key],|row| row.get(0)).unwrap();
        assert_eq!(serde_json::from_str::<Value>(&current).unwrap(),draft);
        conn.execute("UPDATE requests SET state='not_sent' WHERE id=?1",[&old]).unwrap();
        write(&mut conn,"a","other",2,json!({"action":"discard","requestId":old})).unwrap();
        assert_eq!(read(&conn,None,2).unwrap()[0]["requestId"],old);
        write(&mut conn,"a","t",2,json!({"action":"discard","requestId":old})).unwrap();
        assert!(read(&conn,None,2).unwrap().is_empty());
        drop(conn);
        std::fs::remove_file(path).unwrap();
    }
}
