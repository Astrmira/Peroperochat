//! 消息修订、检查点回滚与重新生成由原生层串接，页面只提交意图与确认。
use serde::{Deserialize,Serialize};
use serde_json::{json,Value};
use tauri::{AppHandle,Manager};
use crate::{mode::{Coordinator,Token},local::types::*};
use super::{cache,operations::{Action,Query}};

#[derive(Default)]
pub struct Workflows(pub tokio::sync::Mutex<()>);
#[derive(Clone,Serialize,Deserialize)]
struct RegenerationSource {
    message_id: u64,
    revision: u64,
}
#[derive(Clone,Serialize,Deserialize)]
#[serde(rename_all="camelCase")]
struct Plan {
    #[serde(default)]
    regeneration_source: Option<RegenerationSource>,
    id: String,
    token: Token,
    thread_id: String,
    agent_id: String,
    message_id: u64,
    input: Value,
    preview: Value,
    phase: String,
    #[serde(default)]
    rewind_request_id: Option<String>,
    #[serde(default)]
    send_request_id: Option<String>,
}
fn connection(app:&AppHandle,token:&Token)->ChatResult<rusqlite::Connection> {
    let conn=cache::connection(app,token)?;
    conn.execute_batch("CREATE TABLE IF NOT EXISTS regeneration_plans(id TEXT PRIMARY KEY,value TEXT NOT NULL,created INTEGER NOT NULL)")?;Ok(conn)
}
fn save(app:&AppHandle,plan:&Plan)->ChatResult<()> {
    let raw=serde_json::to_string(plan).map_err(|_|super::inactive())?;
    if raw.len()>2*1024*1024 {return Err(ChatError::new("REMOTE_TOO_LARGE","重新生成清单过大，请在原会话处理"));}
    let mode=app.state::<Coordinator>();let _gate=mode.gate(Some(&plan.token),false)?;
    let conn=connection(app,&plan.token)?;
    conn.execute("INSERT INTO regeneration_plans VALUES(?1,?2,?3) ON CONFLICT(id) DO UPDATE SET value=excluded.value",rusqlite::params![plan.id,raw,chrono::Utc::now().timestamp_millis()])?;
    conn.execute("DELETE FROM regeneration_plans WHERE id IN (SELECT id FROM regeneration_plans WHERE json_extract(value,'$.phase')='completed' ORDER BY created DESC LIMIT -1 OFFSET 10)",[])?;Ok(())
}
fn load(app:&AppHandle,token:&Token,id:&str)->ChatResult<Plan> {
    super::validate_token(app,token)?;
    let conn=connection(app,token)?;let raw:String=conn.query_row("SELECT value FROM regeneration_plans WHERE id=?1",[id],|r|r.get(0))?;
    let plan:Plan=serde_json::from_str(&raw).map_err(|_|super::inactive())?;
    if plan.token!=*token {return Err(ChatError::new("REGENERATION_EXPIRED","运行模式已改变，请恢复输入后重新确认，不继续旧回滚"));}Ok(plan)
}
fn input_from_projection(data:&Value,message:u64)->ChatResult<(u64,Value)> {
    let messages=data["messages"].as_array().ok_or_else(||ChatError::new("REMOTE_PROTOCOL","消息已保存，但服务端未返回对话快照"))?;
    let index=messages.iter().position(|item|item["messageId"].as_str().and_then(|id|id.parse::<u64>().ok()).or_else(||item["messageId"].as_u64())==Some(message))
        .ok_or_else(||ChatError::new("REMOTE_PROTOCOL","消息已保存，但快照缺少目标消息"))?;
    let target=&messages[index];
    let input=messages[..=index].iter().rev().find(|item|item["role"]=="user" && (target["pairId"].is_null() || item["pairId"]==target["pairId"]))
        .ok_or_else(||ChatError::new("REMOTE_PROTOCOL","消息已保存，但未找到本轮输入，请刷新原会话"))?;
    let id=input["messageId"].as_str().and_then(|id|id.parse().ok()).or_else(||input["messageId"].as_u64()).ok_or_else(super::inactive)?;
    let content=input["content"].as_str().filter(|s|!s.trim().is_empty()).ok_or_else(super::inactive)?;
    let ids:Vec<_>=input["attachments"].as_array().into_iter().flatten().filter_map(|file|file["id"].as_str()).collect();
    Ok((id,json!({"content":content,"attachmentIds":ids,"attachments":input["attachments"],"revision":input["revision"],"pairId":input["pairId"]})))
}
fn scope(preview:&Value)->Value {json!({"threadId":preview["threadId"],"agentId":preview["agentId"],"wholeThread":preview["wholeThread"],"targetMessageId":preview["targetMessageId"],"pairIds":preview["pairIds"],"pairCount":preview["pairCount"],"files":preview["files"],"createdCount":preview["createdCount"],"editedCount":preview["editedCount"],"forceWarning":preview["forceWarning"]})}
fn recovered_phase(phase:&str,receipt:Option<&str>)->String {
    match (phase,receipt) {
        ("rewinding",Some("completed"))=>"rewound",
        ("submitting",Some("completed"))=>"completed",
        ("rewinding",Some("rejected"|"failed"|"not_sent"))=>"ready",
        ("submitting",Some("rejected"|"failed"|"not_sent"))=>"rewound",
        _=>phase,
    }.into()
}
fn effort_options(model:&str)->Value {
    let lower=model.to_ascii_lowercase();
    let levels=lower.find("gemini").is_some_and(|index| {
        let rest=lower[index+6..].trim_start_matches(['-','_',' ']);
        rest.strip_prefix('4').is_some_and(|tail|tail.is_empty() || tail.starts_with(['.','_',' ','/','-']))
    });
    let options:Vec<_>=[("","跟随模型"),("off","关闭思考"),("low","低"),("medium","中"),("high","高"),("xhigh","超高"),("max","最高")].into_iter()
        .filter(|(value,_)|!levels || !["off","xhigh","max"].contains(value)).map(|(value,label)|json!({"value":value,"label":label})).collect();json!(options)
}
fn has_rewind_file_impact(preview:&Value)->bool {
    preview["forceWarning"]==true
        || preview["files"].as_array().is_some_and(|files|!files.is_empty())
        || preview["createdCount"].as_u64().unwrap_or(0)>0
        || preview["editedCount"].as_u64().unwrap_or(0)>0
}
fn cached_thread(app:&AppHandle,token:&Token,thread_id:&str)->Option<Value> {
    let key=serde_json::to_string(&Query::Thread {id:thread_id.into()}).ok()?;
    cache::load(app,token,&key).ok().flatten()
}
#[tauri::command]
pub async fn remote_model_controls(app:AppHandle,token:Token,thread_id:String)->ChatResult<Value> {
    let mode=app.state::<Coordinator>();let mut changes=mode.subscribe();
    let data=tokio::select! {biased;_ =changes.changed()=>return Err(super::inactive()),result=async {
        let session=super::session(&app,&token).await?;
        let runtime=app.state::<super::Runtime>();
        let cached_relay={
            let guard=runtime.relay_available.lock().await;
            guard.as_ref()
                .filter(|(t,_,at)|*t==token && at.elapsed()<std::time::Duration::from_secs(60))
                .map(|(_,value,_)|value.clone())
        };
        let settings_route=super::operations::Route {method:reqwest::Method::GET,path:format!("/chat/threads/{}/model-settings",super::operations::segment(&thread_id)?),params:vec![],body:None};
        let (mut value,relay_value)=if let Some(relay)=cached_relay {
            (super::perform(&session,settings_route).await?,relay)
        } else {
            // 冷启动或缓存过期时并行读取模型配置与转述开关，减少一次串行 RTT。
            let relay_route=super::operations::Route {method:reqwest::Method::POST,path:"/configs/batch".into(),params:vec![],body:Some(json!({"keys":["multimodalRelay.enabled","multimodalRelay.modelConfigId"]}))};
            let (settings_res,relay_res)=tokio::join!(super::perform(&session,settings_route),super::perform(&session,relay_route));
            let relay_val=relay_res.map(|v|json!(v["multimodalRelay.enabled"]=="true" && v["multimodalRelay.modelConfigId"].as_str().is_some_and(|s|!s.is_empty()))).unwrap_or(Value::Null);
            if !relay_val.is_null() {
                let mut guard=runtime.relay_available.lock().await;
                *guard=Some((token.clone(),relay_val.clone(),std::time::Instant::now()));
            }
            (settings_res?,relay_val)
        };
        value["effortOptions"]=effort_options(value["effective"]["modelId"].as_str().unwrap_or_default());
        value["relayAvailable"]=relay_value;
        Ok::<_,ChatError>(value)
    }=>result?};
    super::validate_token(&app,&token)?;Ok(json!({"modeToken":token,"data":data}))
}
async fn preview(app:&AppHandle,token:&Token,thread:&str,message:u64)->ChatResult<Value> {
    let session=super::session(app,token).await?;
    super::perform(&session,Action::RewindPreview {id:thread.into(),message_id:Some(message),whole_thread:false}.route()?).await
}
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn remote_prepare_regeneration(
    app:AppHandle,token:Token,request_id:String,thread_id:String,agent_id:String,message_id:u64,content:String,revision:u64,
    skip_edit:Option<bool>,thread_kind:Option<String>,auto_commit:Option<bool>,
)->ChatResult<Value> {
    let state=app.state::<Workflows>();let _lock=state.0.lock().await;super::validate_token(&app,&token)?;
    let count:i64=connection(&app,&token)?.query_row("SELECT COUNT(*) FROM regeneration_plans WHERE json_extract(value,'$.phase') NOT IN ('completed','discarded')",[],|r|r.get(0))?;
    if count>=20 {return Err(ChatError::new("REQUEST_UNRESOLVED","有较多未完成的重新生成记录，请先恢复输入或核对后处理"));}
    let skip_edit=skip_edit==Some(true);
    if message_id==0 || revision==0 || (!skip_edit && (content.trim().is_empty() || content.len()>128*1024)) {return Err(ChatError::new("INVALID_INPUT","消息修订或内容无效"));}
    let session=super::session(&app,&token).await?;
    // 优先使用本地已缓存的会话元信息，避免每次重 Roll / 编辑前多跑一次串行 GET /chat/threads/:id。
    let cached=cached_thread(&app,&token,&thread_id).filter(|data| {
        data["thread"]["channel"]=="desktop"
            && data["thread"]["agentId"].as_str().is_some_and(|id|!id.is_empty() && (agent_id.is_empty() || id==agent_id))
            && (thread_kind.is_none() || data["thread"]["threadKind"].as_str()==thread_kind.as_deref())
    });
    let (actual_agent,resolved_kind)=if let Some(data)=cached {
        (data["thread"]["agentId"].as_str().unwrap_or_default().to_owned(),data["thread"]["threadKind"].as_str().unwrap_or("").to_owned())
    } else if skip_edit && !agent_id.is_empty() && thread_kind.as_deref()==Some("main") {
        // 主会话原地重 Roll 直接交给 /regenerate 校验，1 次 HTTP 完成。
        (agent_id.clone(),"main".to_owned())
    } else {
        let thread=super::perform(&session,Query::Thread {id:thread_id.clone()}.route()?).await?;
        let actual_agent=thread["thread"]["agentId"].as_str().ok_or_else(super::inactive)?;
        if thread["thread"]["channel"]!="desktop" {return Err(ChatError::new("INVALID_INPUT","此重新生成流程仅用于普通会话，群聊请使用房间操作"));}
        if !agent_id.is_empty() && actual_agent!=agent_id {return Err(ChatError::new("REMOTE_CONFLICT","角色与目标会话不一致"));}
        (actual_agent.to_owned(),thread["thread"]["threadKind"].as_str().unwrap_or("").to_owned())
    };
    let agent_id=actual_agent;
    if skip_edit && resolved_kind=="main" {
        let mut plan=Plan {
            regeneration_source:Some(RegenerationSource {message_id,revision}),
            id:uuid::Uuid::new_v4().to_string(),
            token:token.clone(),
            thread_id,
            agent_id,
            message_id,
            input:json!({"content":content,"attachments":[]}),
            preview:Value::Null,
            phase:"saved".into(),
            rewind_request_id:None,
            send_request_id:None,
        };
        save(&app,&plan)?;
        return regenerate_saved_message(&app,&token,&mut plan).await;
    }
    if skip_edit {
        // 侧会话原地重 Roll：跳过无意义的 PATCH 编辑，并行读取本轮输入与回滚预览。
        let cursor=message_id.checked_add(1).ok_or_else(||ChatError::new("REMOTE_PROTOCOL","消息身份超出范围"))?;
        let proj_route=Query::Conversation {id:thread_id.clone(),before_cursor:Some(cursor.to_string()),page_size:6}.route()?;
        let preview_route=Action::RewindPreview {id:thread_id.clone(),message_id:Some(message_id),whole_thread:false}.route()?;
        let (snapshot_res,preview_res)=tokio::join!(super::perform(&session,proj_route),super::perform(&session,preview_route));
        let (input_message_id,input)=input_from_projection(&snapshot_res?,message_id)?;
        let preview_value=preview_res?;
        let mut plan=Plan {regeneration_source:None,id:uuid::Uuid::new_v4().to_string(),token:token.clone(),thread_id,agent_id,message_id:input_message_id,input,preview:preview_value.clone(),phase:"ready".into(),rewind_request_id:None,send_request_id:None};
        save(&app,&plan)?;
        // 无工作区文件变更且调用方允许一键重 Roll 时直接执行回滚与重新入队，免去额外确认抽屉。
        if auto_commit==Some(true) && !has_rewind_file_impact(&preview_value) && preview_value["pairCount"].as_u64().unwrap_or(2)<=1 {
            return commit_plan(&app,&token,&mut plan,true).await;
        }
        return Ok(json!({"modeToken":token,"data":{"planId":plan.id,"state":"review","preview":plan.preview}}));
    }
    let result=super::remote_action(app.clone(),token.clone(),request_id,Action::EditMessage {thread_id:thread_id.clone(),id:message_id.to_string(),content,expected_revision:Some(revision)}).await?;
    if resolved_kind == "main" {
        let message = result["data"]["messages"].as_array().and_then(|messages| {
            messages.iter().find(|item| {
                item["messageId"].as_str().and_then(|id| id.parse::<u64>().ok())
                    .or_else(|| item["messageId"].as_u64()) == Some(message_id)
            })
        }).ok_or_else(|| ChatError::new("REMOTE_PROTOCOL", "正文已保存，请刷新消息后重新生成"))?;
        let source = RegenerationSource {
            message_id,
            revision: message["revision"].as_u64().ok_or_else(super::inactive)?,
        };
        let mut plan = Plan {
            regeneration_source: Some(source),
            id: uuid::Uuid::new_v4().to_string(),
            token: token.clone(),
            thread_id,
            agent_id,
            message_id,
            input: json!({"content":message["content"],"attachments":message["attachments"]}),
            preview: Value::Null,
            phase: "saved".into(),
            rewind_request_id: None,
            send_request_id: None,
        };
        save(&app, &plan)?;
        return regenerate_saved_message(&app, &token, &mut plan).await;
    }
    let (message_id,input)=input_from_projection(&result["data"],message_id)?;
    let mut plan=Plan {regeneration_source:None,id:uuid::Uuid::new_v4().to_string(),token:token.clone(),thread_id,agent_id,message_id,input,preview:Value::Null,phase:"saved".into(),rewind_request_id:None,send_request_id:None};
    save(&app,&plan)?;
    match preview(&app,&token,&plan.thread_id,plan.message_id).await {
        Ok(value)=> {
            plan.preview=value.clone();plan.phase="ready".into();save(&app,&plan)?;
            if auto_commit==Some(true) && !has_rewind_file_impact(&value) && value["pairCount"].as_u64().unwrap_or(2)<=1 {
                return commit_plan(&app,&token,&mut plan,true).await;
            }
        },
        Err(_)=>return Ok(json!({"modeToken":token,"data":{"planId":plan.id,"state":"saved","message":"正文已保存，回滚预览读取失败；可取消或刷新后重试。"}})),
    }
    Ok(json!({"modeToken":token,"data":{"planId":plan.id,"state":"review","preview":plan.preview}}))
}
#[tauri::command]
pub async fn remote_confirm_rewind(app:AppHandle,token:Token,request_id:String,thread_id:String,message_id:Option<u64>,whole_thread:bool,expected:Value,quick:Option<bool>)->ChatResult<Value> {
    if expected.to_string().len()>1024*1024 {return Err(ChatError::new("INVALID_INPUT","回滚清单过大，请缩小范围"));}
    let session=super::session(&app,&token).await?;
    let fresh=super::perform(&session,Action::RewindPreview {id:thread_id.clone(),message_id,whole_thread}.route()?).await?;
    super::validate_token(&app,&token)?;
    if quick==Some(true) && expected.is_null() {
        if whole_thread || has_rewind_file_impact(&fresh) || fresh["pairCount"].as_u64().unwrap_or(2)>1 {
            return Ok(json!({"modeToken":token,"data":{"state":"review","preview":fresh}}));
        }
    } else if scope(&fresh)!=scope(&expected) {
        return Ok(json!({"modeToken":token,"data":{"state":"review","preview":fresh}}));
    }
    super::remote_action(app.clone(),token.clone(),request_id,Action::Rewind {id:thread_id,message_id,whole_thread,preserve_input_attachments:false}).await?;
    Ok(json!({"modeToken":token,"data":{"state":"completed"}}))
}
#[tauri::command]
pub async fn remote_commit_regeneration(app:AppHandle,token:Token,id:String)->ChatResult<Value> {
    let state=app.state::<Workflows>();let _lock=state.0.lock().await;let mut plan=load(&app,&token,&id)?;
    if plan.regeneration_source.is_some() {return regenerate_saved_message(&app,&token,&mut plan).await;}
    commit_plan(&app,&token,&mut plan,false).await
}
async fn commit_plan(app:&AppHandle,token:&Token,plan:&mut Plan,just_verified:bool)->ChatResult<Value> {
    let id=plan.id.clone();
    if !["ready","saved","rewound"].contains(&plan.phase.as_str()) {return Err(ChatError::new("REQUEST_UNRESOLVED","重新生成已执行或结果待核对，不会重复提交"));}
    if plan.phase!="rewound" {
        if !just_verified {
            let session=super::session(app,token).await?;
            let cursor=plan.message_id.checked_add(1).ok_or_else(||ChatError::new("REMOTE_PROTOCOL","消息身份超出范围"))?;
            let conv_route=Query::Conversation {id:plan.thread_id.clone(),before_cursor:Some(cursor.to_string()),page_size:1}.route()?;
            let preview_route=Action::RewindPreview {id:plan.thread_id.clone(),message_id:Some(plan.message_id),whole_thread:false}.route()?;
            let (fresh_res,snap_res)=tokio::join!(super::perform(&session,preview_route),super::perform(&session,conv_route));
            let fresh=fresh_res?;
            if plan.phase=="saved" || scope(&fresh)!=scope(&plan.preview) {plan.preview=fresh;plan.phase="ready".into();save(app,plan)?;return Ok(json!({"modeToken":token,"data":{"state":"review","preview":plan.preview,"planId":id}}));}
            let (_,input)=input_from_projection(&snap_res?,plan.message_id)?;
            if input!=plan.input {return Err(ChatError::new("REMOTE_CONFLICT","本轮输入已由其他客户端修改，请关闭后重新编辑并确认").with_outcome("not_sent"));}
        }
        let rewind_id=uuid::Uuid::new_v4().to_string();plan.rewind_request_id=Some(rewind_id.clone());plan.phase="rewinding".into();save(app,plan)?;
        let result=super::remote_action(app.clone(),token.clone(),rewind_id,Action::Rewind {id:plan.thread_id.clone(),message_id:Some(plan.message_id),whole_thread:false,preserve_input_attachments:true}).await;
        if let Err(error)=result {
            plan.phase=if matches!(error.outcome.as_deref(),Some("not_sent"|"rejected"|"failed")) {"ready"} else {"unknown"}.into();let _=save(app,plan);return Err(error);
        }
        plan.phase="rewound".into();save(app,plan)?;
    }
    let send_id=uuid::Uuid::new_v4().to_string();plan.send_request_id=Some(send_id.clone());plan.phase="submitting".into();save(app,plan)?;
    let request=super::ChatRequest {expected_generation:None,request_id:send_id,thread_id:plan.thread_id.clone(),agent_id:plan.agent_id.clone(),content:plan.input["content"].as_str().unwrap_or_default().into(),attachment_ids:serde_json::from_value(plan.input["attachmentIds"].clone()).map_err(|_|super::inactive())?,image_mode:Some("auto".into()),workspace_context:None,generation_type:Some("regenerate".into())};
    match super::remote_chat(app.clone(),token.clone(),request).await {
        Ok(_)=> {plan.phase="completed".into();save(app,plan)?;Ok(json!({"modeToken":token,"data":{"state":"accepted","threadId":plan.thread_id}}))},
        Err(error)=> {
            plan.phase=if matches!(error.outcome.as_deref(),Some("not_sent"|"rejected"|"failed")) {"rewound"} else {"unknown"}.into();let _=save(app,plan);
            if plan.phase=="rewound" {Ok(json!({"modeToken":token,"data":{"state":"rewound","planId":id,"message":"回滚已完成，但重新生成未入队。可重试提交或恢复输入；不会再次回滚。"}}))} else {Err(error)}
        },
    }
}
// 新版服务端负责关联输入、撤回旧发布与入队，本机只保存可恢复的提交标识。
async fn regenerate_saved_message(app: &AppHandle, token: &Token, plan: &mut Plan) -> ChatResult<Value> {
    if let Some(id) = &plan.send_request_id {
        if cache::request(app, token, id).is_ok_and(|record| record["state"] == "completed") {
            plan.phase = "completed".into();
        }
    }
    if plan.phase == "completed" {
        return Ok(json!({"modeToken":token,"data":{"state":"accepted","threadId":plan.thread_id}}));
    }
    if !["saved", "submitting", "unknown"].contains(&plan.phase.as_str()) {
        return Err(ChatError::new("REQUEST_UNRESOLVED", "这次重新生成已结束，请重新选择消息"));
    }
    let source = plan.regeneration_source.clone().ok_or_else(super::inactive)?;
    let session = super::session(app, token).await?;
    let request_id = plan.send_request_id.clone().unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
    plan.send_request_id = Some(request_id.clone());
    plan.phase = "submitting".into();
    save(app, plan)?;
    cache::prepare(app, token, &request_id, &json!({"kind":"regenerate","transport":"queue","input":{
        "threadId":plan.thread_id,"agentId":plan.agent_id,"messageId":source.message_id,"revision":source.revision
    }}))?;
    let mode = app.state::<Coordinator>();
    let mut changes = mode.subscribe();
    let route = super::operations::Route {
        method: reqwest::Method::POST,
        path: format!("/chat/threads/{}/regenerate", super::operations::segment(&plan.thread_id)?),
        params: Vec::new(),
        body: Some(json!({"messageId":source.message_id,"revision":source.revision,"clientMessageId":request_id})),
    };
    let result = tokio::select! {biased;
        _ = changes.changed() => Err(super::inactive().with_outcome("unknown")),
        result = super::perform(&session, route) => result,
    }.and_then(|data| {
        super::validate_queue(&data, &plan.thread_id)?;
        Ok(data)
    });
    match cache::settle(app, token, &request_id, result) {
        Ok(data) => {
            plan.phase = "completed".into();
            save(app, plan).map_err(|error| error.with_outcome("unknown"))?;
            Ok(json!({"modeToken":token,"data":{"state":"accepted","threadId":plan.thread_id,"queue":data}}))
        }
        Err(error) => {
            if matches!(error.outcome.as_deref(), Some("not_sent"|"rejected"|"failed")) {
                plan.phase = "saved".into();
                plan.send_request_id = None;
            } else {
                plan.phase = "unknown".into();
            }
            save(app, plan).map_err(|error| error.with_outcome("unknown"))?;
            Ok(json!({"modeToken":token,"data":{"state":plan.phase,"planId":plan.id,"message":"正文已保存，生成请求暂未确认，可以重试。"}}))
        }
    }
}

#[tauri::command]
pub async fn remote_regeneration_recovery(app:AppHandle,token:Token,thread_id:String)->ChatResult<Value> {
    let workflows=app.state::<Workflows>();let _lock=workflows.0.lock().await;
    super::validate_token(&app,&token)?;let conn=connection(&app,&token)?;
    let mut stmt=conn.prepare("SELECT value FROM regeneration_plans ORDER BY created DESC LIMIT 100")?;
    let rows=stmt.query_map([],|row|row.get::<_,String>(0))?;
    let rows=rows.collect::<Result<Vec<_>,_>>()?;drop(stmt);
    let mut recovery=Value::Null;
    for row in rows {let mut plan:Plan=serde_json::from_str(&row).map_err(|_|super::inactive())?;
        let step=if plan.phase=="unknown" {if plan.send_request_id.is_some() {"submitting"} else {"rewinding"}} else {plan.phase.as_str()};
        let receipt=if step=="rewinding" {plan.rewind_request_id.as_ref()} else if step=="submitting" {plan.send_request_id.as_ref()} else {None};
        let state=receipt.and_then(|id|conn.query_row("SELECT state FROM requests WHERE id=?1",[id],|r|r.get::<_,String>(0)).ok());
        let mut next=recovered_phase(step,state.as_deref());
        if plan.regeneration_source.is_some() && next=="rewound" {next="saved".into();plan.send_request_id=None;}
        if next!=step && next!=plan.phase {plan.phase=next;let mode=app.state::<Coordinator>();let _gate=mode.gate(Some(&token),false)?;conn.execute("UPDATE regeneration_plans SET value=?2 WHERE id=?1",rusqlite::params![plan.id,serde_json::to_string(&plan).map_err(|_|super::inactive())?])?;}
        if plan.thread_id==thread_id && plan.phase!="completed" && plan.phase!="discarded" {
            recovery=json!({"planId":plan.id,"state":plan.phase,"input":plan.input,"threadId":plan.thread_id,"agentId":plan.agent_id,"canRestore":plan.phase=="rewound","canDismiss":state.as_deref()==Some("reviewed")});break;
        }
    }
    super::validate_token(&app,&token)?;Ok(json!({"modeToken":token,"data":recovery}))
}
#[tauri::command]
pub async fn remote_discard_regeneration(app:AppHandle,token:Token,id:String)->ChatResult<Value> {
    let state=app.state::<Workflows>();let _lock=state.0.lock().await;
    let mode=app.state::<Coordinator>();let _gate=mode.gate(Some(&token),false)?;let conn=connection(&app,&token)?;
    // 显式放弃只移除本机恢复草稿，不宣称撤销服务端操作。
    conn.execute("DELETE FROM regeneration_plans WHERE id=?1",[id])?;Ok(json!({"modeToken":token,"data":null}))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn previous_regeneration_plans_remain_readable_without_new_source_fields() {
        let old = json!({
            "id":"plan-a","token":{"installationId":"测试安装","epoch":1,"target":{"mode":"remote","profileId":uuid::Uuid::new_v4().to_string()}},
            "threadId":"thread-a","agentId":"pero","messageId":2,"input":{"content":"保留的输入"},
            "preview":{},"phase":"ready","rewindRequestId":null,"sendRequestId":null
        });
        let plan:Plan=serde_json::from_value(old).unwrap();
        assert!(plan.regeneration_source.is_none());
        assert_eq!(plan.input["content"],"保留的输入");
        let mut updated=plan;
        updated.regeneration_source=Some(RegenerationSource {message_id:2,revision:7});
        let restored:Plan=serde_json::from_value(json!(updated)).unwrap();
        assert_eq!(restored.regeneration_source.unwrap().revision,7);
    }
    #[test]
    fn regeneration_uses_same_pair_input_and_original_attachments() {
        let snapshot=json!({"messages":[{"messageId":"1","role":"user","pairId":"a","content":"旧轮"},{"messageId":"2","role":"user","pairId":"b","content":"修订输入","attachments":[{"id":"image"}]},{"messageId":"3","role":"assistant","pairId":"b","content":"回答"}]});
        let (id,input)=input_from_projection(&snapshot,3).unwrap();assert_eq!(id,2);assert_eq!(input["content"],"修订输入");assert_eq!(input["attachmentIds"],json!(["image"]));
        assert!(input_from_projection(&snapshot,99).is_err());
    }
    #[test]
    fn follows_infos_reasoning_level_constraints() {
        assert_eq!(effort_options("gemini-4-pro").as_array().unwrap().len(),4);
        assert_eq!(effort_options("gemini-4.0-pro").as_array().unwrap().len(),4);
        assert_eq!(effort_options("gemini-40").as_array().unwrap().len(),7);
        assert_eq!(effort_options("other-model").as_array().unwrap().len(),7);
    }
    #[test]
    fn recovery_never_assumes_an_uncertain_mutation_succeeded() {
        assert_eq!(recovered_phase("rewinding",Some("completed")),"rewound");
        assert_eq!(recovered_phase("submitting",Some("completed")),"completed");
        assert_eq!(recovered_phase("rewinding",Some("rejected")),"ready");
        assert_eq!(recovered_phase("submitting",Some("not_sent")),"rewound");
        assert_eq!(recovered_phase("submitting",Some("reviewed")),"submitting");
        assert_eq!(recovered_phase("unknown",Some("completed")),"unknown");
        assert_eq!(recovered_phase("rewinding",None),"rewinding");
    }
    #[test]
    fn rewind_confirmation_includes_scope_and_file_preservation_decisions() {
        let before=json!({"threadId":"a","wholeThread":false,"targetMessageId":1,"pairIds":["p"],"pairCount":1,"files":[{"path":"a.txt","action":"restore_edited"}]});
        let mut changed=before.clone();changed["files"][0]["action"]=json!("preserve_changed");assert_ne!(scope(&before),scope(&changed));
        changed=before.clone();changed["targetMessageId"]=json!(2);assert_ne!(scope(&before),scope(&changed));
        changed=before.clone();changed["createdCount"]=json!(1);assert_ne!(scope(&before),scope(&changed));
        changed=before.clone();changed["editedCount"]=json!(1);assert_ne!(scope(&before),scope(&changed));
        changed=before.clone();changed["generatedAt"]=json!("later");assert_eq!(scope(&before),scope(&changed));
    }
    #[test]
    fn rewind_file_impact_detects_workspace_changes_and_warnings() {
        assert!(!has_rewind_file_impact(&json!({"pairCount":1,"createdCount":0,"editedCount":0,"files":[],"forceWarning":false})));
        assert!(has_rewind_file_impact(&json!({"pairCount":1,"files":[{"path":"a.txt","action":"restore_edited"}]})));
        assert!(has_rewind_file_impact(&json!({"pairCount":1,"createdCount":1,"files":[]})));
        assert!(has_rewind_file_impact(&json!({"pairCount":1,"files":[],"forceWarning":true})));
    }
}
