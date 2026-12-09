// 页面的读取和执行回执来自同一服务端，使用快照生成时间比较，回滚后消息总数和最大编号都可能减小。
export function newerConversationSnapshot(candidate, current) {
  if (!candidate || !Array.isArray(candidate.messages) || !Array.isArray(candidate.surfaces)) return false
  if (!current) return true
  if (candidate.threadId !== current.threadId) return false
  const generation = (candidate.threadGeneration || 0) - (current.threadGeneration || 0)
  return generation ? generation > 0 : Date.parse(candidate.generatedAt) > (Date.parse(current.generatedAt) || 0)
}

function limitHead(snapshot, size, historyCursor) {
  const records = snapshot.messages.filter(message => /^\d+$/.test(message.messageId))
  if (records.length <= size) return snapshot
  const boundary = records.findIndex(message => message.messageId === historyCursor)
  const first = records[boundary < 0 ? records.length - size : Math.min(boundary, records.length - size)]
  if (first === records[0]) return snapshot
  const messages = snapshot.messages.slice(snapshot.messages.indexOf(first))
  const ids = new Set(messages.map(message => message.messageId))
  return { ...snapshot, messages, surfaces: snapshot.surfaces.filter(surface => !surface.messageId || ids.has(surface.messageId)),
    hasMoreBefore: true, beforeCursor: first.messageId, pageSize: size }
}

function retainEdits(head, previous) {
  if (!previous || head.threadGeneration !== previous.threadGeneration) return head
  const latest = (items, before, key) => {
    const known = new Map()
    for (const item of before) known.set(item[key], item)
    return items.map(item => {
      const other = known.get(item[key])
      return other?.revision > item.revision ? other : item
    })
  }
  // 编辑接口可能已经局部更新正文；仅保留仍在新快照中的较高修订。
  return { ...head, messages: latest(head.messages, previous.messages, 'messageId'), surfaces: latest(head.surfaces, previous.surfaces, 'surfaceId') }
}

// 持久记录只取一份权威首页。较宽或迟到的回执不能把已经替换的回复重新加入会话。
export function remoteConversationPages(pages, query, receipts) {
  if (!query) return pages
  const original = pages.find(page => !page.query.beforeCursor)?.data
  let newest = original
  for (const receipt of receipts) {
    if (receipt?.threadId === query.id && newerConversationSnapshot(receipt, newest)) newest = receipt
  }
  if (!newest) return pages
  const historyCursor = pages.filter(page => page.query.beforeCursor).at(-1)?.query.beforeCursor
  const head = newest === original ? original : retainEdits(limitHead(newest, query.pageSize, historyCursor), original)
  const result = [{ query, data: head }]
  // 只有边界相连的历史页才能保留。回滚改变首页边界时，沿新游标补页，避免拼入旧分支。
  let current = head
  const known = new Set(newest.messages.map(message => message.messageId))
  for (let i = pages.length - 1; i >= 0; i--) {
    const page = pages[i]
    if (!current.hasMoreBefore || !current.beforeCursor) break
    if (page.query.beforeCursor !== current.beforeCursor || page.data?.threadGeneration !== head.threadGeneration) continue
    // 若较宽回执已经覆盖旧页的一部分，被撤回的消息不能再通过这一页出现。
    const overlaps = !newest.hasMoreBefore || Number(page.query.beforeCursor) > Number(newest.beforeCursor)
    if (overlaps && page.data.messages.some(message => !known.has(message.messageId) &&
      (!newest.hasMoreBefore || Number(message.messageId) >= Number(newest.beforeCursor)))) break
    result.unshift(overlaps ? { ...page, data: retainEdits(page.data, newest) } : page)
    current = page.data
  }
  return result
}
