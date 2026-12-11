import test from 'node:test'
import assert from 'node:assert/strict'
import { createRemoteSurfaceState, applyRemoteFrame, installRemoteProjection, remoteUserSubmissionId, matchesSideReply } from '../src/services/remoteSurface.js'
import { remoteConversationPages } from '../src/services/remoteConversationWindow.js'

function snapshot(generation, messages, deletedMessageIds = []) {
  return {
    protocolVersion: 1, threadId: 'thread-a', threadGeneration: generation, messages, deletedMessageIds,
    surfaces: messages.map(message => ({
      surfaceId: `message:${message.messageId}`, messageId: message.messageId, generation: 'publication',
      threadId: 'thread-a', principalId: 'pero', state: 'committed', revision: message.revision,
      sequence: 1, nodes: [],
    })),
  }
}
function frame(type, projection) {
  return { protocolVersion: 1, surfaceId: 'execution:a', generation: 'execution', threadId: 'thread-a',
    threadGeneration: projection.threadGeneration, operationId: `${type}:1`, sequence: 1, revision: 1,
    operation: { type, snapshot: projection } }
}

const headQuery = { kind: 'conversation', id: 'thread-a', beforeCursor: null, pageSize: 2 }

test('侧对话预览只匹配同一消息对、角色和会话代次的持久回复', () => {
  const state = createRemoteSurfaceState()
  const message = { messageId: '20', role: 'assistant', threadId: 'thread-a', pairId: 'queue_2', revision: 1 }
  const projection = snapshot(3, [message])
  const committed = { ...projection.surfaces[0], threadGeneration: 3 }
  const open = { ...frame('surface.open', projection), operation: {
    type: 'surface.open', threadId: 'thread-a', principalId: 'pero', pairId: 'queue_2',
  } }
  applyRemoteFrame(state, open)
  const preview = state.surfaces.get(open.surfaceId)
  assert.equal(matchesSideReply(preview, message, committed), true)
  assert.equal(matchesSideReply(preview, { ...message, role: 'user' }, committed), false)
  assert.equal(matchesSideReply(preview, { ...message, pairId: 'queue_1' }, committed), false)
  assert.equal(matchesSideReply(preview, message, { ...committed, threadGeneration: 2 }), false)
  assert.equal(matchesSideReply(preview, message, { ...committed, principalId: 'another' }), false)
  assert.equal(matchesSideReply({ ...preview, pairId: undefined }, message, committed), false)

  for (const terminal of ['surface.settled', 'surface.dispose']) {
    const run = createRemoteSurfaceState()
    applyRemoteFrame(run, open)
    applyRemoteFrame(run, { ...frame(terminal, projection), sequence: 2, revision: 2 })
    applyRemoteFrame(run, open)
    installRemoteProjection(run, { ...projection, surfaces: [committed, preview] }, { merge: true })
    assert.deepEqual([...run.surfaces.keys()], [committed.surfaceId])
  }
})
const page = (data, beforeCursor = null) => ({ data, query: { ...headQuery, beforeCursor } })
function history(ids, seconds, hasMoreBefore = false) {
  return { ...snapshot(1, ids.map(messageId => ({ messageId, revision: 1 }))),
    generatedAt: new Date(seconds * 1000).toISOString(), hasMoreBefore, beforeCursor: ids.find(id => /^\d+$/.test(id)) }
}

test('发送回执夹带更早的记录时，保留当前页长和服务端的执行记录顺序', () => {
  const receipt = history(['8', '9', '10', 'execution:a', '11'], 2)
  const [head] = remoteConversationPages([page(history(['9', '10'], 1, true))], headQuery, [receipt])
  assert.deepEqual(head.data.messages.map(m => m.messageId), ['10', 'execution:a', '11'])
  assert.deepEqual(head.data.surfaces.map(s => s.messageId), ['10', 'execution:a', '11'])
  assert.equal(head.data.hasMoreBefore, true)
  assert.equal(head.data.beforeCursor, '10')
})

test('重生成后的首页没有删除清单时也移除旧回复，迟到的回执不会把它加回来', () => {
  const state = createRemoteSurfaceState()
  const previous = history(['6', '7', '8', '9'], 1)
  const rerolled = history(['6', '10'], 2)
  applyRemoteFrame(state, frame('surface.settled', rerolled))
  applyRemoteFrame(state, frame('surface.publish', previous))
  for (const [head, receipts] of [[previous, [state.latestSnapshot]], [rerolled, [previous]]]) {
    const pages = remoteConversationPages([page(history(['4', '5'], 1), '6'), page(head)], headQuery, receipts)
    assert.deepEqual(pages.flatMap(p => p.data.surfaces.map(s => s.messageId)), ['6', '10'])
  }
  const [empty] = remoteConversationPages([page(previous)], headQuery, [history([], 3)])
  assert.deepEqual(empty.data.messages, [])
})

test('回执只接上已加载的相邻页，保留已保存的编辑和内容相同的两条独立消息', () => {
  const first = history(['6', '7'], 1)
  const current = history(['8', '9'], 2, true)
  current.messages[0] = { ...current.messages[0], revision: 2, content: '已编辑' }
  const receipt = history(['6', '7', '8', '9', '10'], 3)
  receipt.messages[3].content = receipt.messages[4].content = '相同正文'
  const records = remoteConversationPages([page(first, '8'), page(current)], headQuery, [receipt])
    .flatMap(p => p.data.messages)
  assert.deepEqual(records.map(m => m.messageId), ['6', '7', '8', '9', '10'])
  assert.equal(records[2].content, '已编辑')
})

test('同一流拒绝重复的操作身份，缺帧时可用原操作补齐', () => {
  const state = createRemoteSurfaceState()
  const base = { protocolVersion: 1, surfaceId: 's', threadId: 't', generation: 'g' }
  applyRemoteFrame(state, { ...base, sequence: 1, revision: 1, operationId: 'open',
    operation: { type: 'surface.open', threadId: 't', principalId: 'p' } })
  function append(sequence, operationId, delta) {
    applyRemoteFrame(state, { ...base, sequence, revision: sequence, operationId,
      operation: { type: 'surface.append-text', nodeId: 'n', delta } })
  }
  append(2, 'a', '甲')
  append(3, 'a', '重复')
  append(4, 'c', '丙')
  append(3, 'b', '乙')
  append(4, 'c', '丙')
  assert.equal(state.surfaces.get('s').nodes[0].props.source, '甲乙丙')
})

test('主线发布与侧线消息对均按提交身份确认用户输入，失败结算也能确认', () => {
  const state = createRemoteSurfaceState()
  const user = { messageId: '1', threadId: 'thread-a', role: 'user', pairId: null,
    publicationId: 'conversation:thread-a:3:request-a:input', revision: 1, content: '你好呀' }
  const failure = { messageId: 'execution:failed', threadId: 'thread-a', role: 'assistant',
    revision: 1, content: '', failureMessage: 'HTTP_400_INVALID_TOOL_SCHEMA' }
  applyRemoteFrame(state, frame('surface.settled', snapshot(3, [user, failure])))
  const confirmed = [...state.messages.values()].map(message => remoteUserSubmissionId(message, 'thread-a', 3))
  assert.deepEqual(confirmed, ['request-a', null])
  assert.equal(remoteUserSubmissionId({ ...user, pairId: 'queue_side-request', publicationId: null }, 'thread-a', 3), 'side-request')
  assert.equal(remoteUserSubmissionId({ ...user, publicationId: null }, 'thread-a', 3), null)
  assert.equal(remoteUserSubmissionId({ ...user, role: 'assistant' }, 'thread-a', 3), null)
  assert.equal(remoteUserSubmissionId(user, 'thread-b', 3), null)
  assert.equal(remoteUserSubmissionId(user, 'thread-a', 4), null)
  assert.equal(remoteUserSubmissionId({ ...user, publicationId: 'conversation:thread-a:x:request-a:input' }, 'thread-a', 3), null)
  assert.equal(remoteUserSubmissionId({ ...user, publicationId: 'conversation:thread-a:3:request-a:final' }, 'thread-a', 3), null)
})

test('发布与结算保留消息身份、角色及修订，重复回执不会生成重复记录', () => {
  const state = createRemoteSurfaceState()
  applyRemoteFrame(state, {
    protocolVersion: 1, surfaceId: 'execution:a', generation: 'execution', threadGeneration: 1,
    operationId: 'open:1', sequence: 1, revision: 1,
    operation: { type: 'surface.open', threadId: 'thread-a', principalId: 'pero', nodes: [] },
  })
  const user = { messageId: '1', role: 'user', pairId: 'queue_original', revision: 1, content: '原输入' }
  const reply = { messageId: '2', role: 'assistant', revision: 1, content: '第一份发布' }
  applyRemoteFrame(state, frame('surface.publish', snapshot(1, [user, reply])))
  applyRemoteFrame(state, frame('surface.settled', snapshot(1, [user, { ...reply, revision: 2, content: '完整发布' }])))
  applyRemoteFrame(state, frame('surface.publish', snapshot(1, [user, reply])))
  assert.equal(state.messages.size, 2)
  assert.equal(state.surfaces.size, 2)
  assert.deepEqual(state.messages.get('1'), user)
  assert.equal(state.messages.get('2').content, '完整发布')
})

test('撤回墓碑和会话代次拒绝过期历史，其他会话不能混入当前记录', () => {
  const state = createRemoteSurfaceState()
  const old = { messageId: '1', role: 'user', revision: 1, content: '已撤回' }
  installRemoteProjection(state, snapshot(1, [old]))
  applyRemoteFrame(state, frame('surface.settled', snapshot(1, [], ['1'])))
  installRemoteProjection(state, snapshot(1, [old]), { merge: true })
  assert.equal(state.messages.has('1'), false)
  assert.equal(state.surfaces.has('message:1'), false)
  applyRemoteFrame(state, frame('surface.publish', snapshot(2, [{ ...old, messageId: '2', content: '新会话代次' }])))
  applyRemoteFrame(state, frame('surface.publish', snapshot(1, [old])))
  assert.deepEqual([...state.messages.keys()], ['2'])
  assert.throws(() => installRemoteProjection(state, { ...snapshot(2, []), threadId: 'thread-b' }), { code: 'REMOTE_PROTOCOL' })
})

test('迟到的提交回执保留较新修订，并遵守已经确认的删除记录', () => {
  const state = createRemoteSurfaceState()
  const original = { messageId: '1', role: 'assistant', revision: 1, content: '旧回复' }
  const old = snapshot(1, [original])
  installRemoteProjection(state, snapshot(1, [{ ...original, revision: 2, content: '已修订' }]))
  const commit = {
    ...frame('surface.commit', old),
    operation: { type: 'surface.commit', surface: old.surfaces[0], message: original, snapshot: old },
  }
  applyRemoteFrame(state, commit)
  assert.equal(state.messages.get('1').content, '已修订')
  assert.equal(state.surfaces.get('message:1').revision, 2)
  installRemoteProjection(state, snapshot(1, [], ['1']))
  applyRemoteFrame(state, { ...commit, surfaceId: 'execution:b' })
  assert.equal(state.messages.has('1'), false)
  assert.equal(state.surfaces.has('message:1'), false)
})
