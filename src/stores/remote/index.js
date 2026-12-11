import { reactive, shallowReactive } from 'vue'
import { remoteClient } from '../../services/remote'
import { currentToken, assertToken, onModeInvalidated } from '../mode'
import { applyRemoteFrame, createRemoteSurfaceState, installRemoteProjection, remoteUserSubmissionId } from '../../services/remoteSurface'
import { newerConversationSnapshot } from '../../services/remoteConversationWindow.js'
import { remoteFeedbackMessage } from '../../services/remoteFeedback.js'
import { quietlyRefreshRemoteUserAvatar } from '../../services/remoteUserAvatar'
import { invalidateAllRemoteAvatars } from '../../services/remoteMedia'
import { observeRemoteResult } from '../../services/remoteObservation.js'
import { reconcileRequestBatch } from '../../services/remoteReconciliation.js'
import { taskResultQuery, opensTaskResult } from '../../utils/taskCenter.js'

// 独立模式 Store 不参与远程数据投影；服务端是消息、任务与角色状态的权威。
// 会话首屏页长与界面一致，避免同一会话两种页长的读取互相作废缓存票据。
export const remoteConversationPageSize = 24
export const remoteState = shallowReactive({ connection: 'offline', sessionId: null, agents: [], activeAgentId: null, pendingTaskResult: null, error: null, pendingError: null, notificationError: null, ready: false, initializing: false, restoringView: false, hasReadableData: false })
export const remoteViews = reactive(new Map())
export const remoteExecutions = reactive(new Map())
export const remoteOutgoingMessages = reactive(new Map())
export const remoteThreadGenerations = reactive(new Map())
export const remotePendingRequests = reactive(new Map())
export const remoteNotifications = reactive(new Map())
export const remoteUnavailableThreads = reactive(new Set())
const pendingReads = new Map()
const terminalReads = new Map()
let readVersion = 0
let focusedThread = null
let disposeEvents = null
let listener = null
let generation = 0
let refreshTimer = null
let refreshAt = 0
let bootstrapTimer = null
let initialization = null
let pendingVersion = 0
let reconciliation = null
let notificationTimer = null
let notificationVersion = 0
let resuming = null
let lastResumeAt = 0
let queuedFrames = []
let queuedFrame = null
let foregroundTimer = null
let focusedSync = null
let resumeNeeded = false
let suspendedAt = 0
let lastForegroundSyncAt = 0
let recoveryEpoch = 0
const blockedCodes = new Set(['REMOTE_CERTIFICATE_CHANGED', 'REMOTE_CERTIFICATE_UNTRUSTED', 'REMOTE_CERTIFICATE_EXPIRED', 'REMOTE_CERTIFICATE_INVALID', 'REMOTE_AUTH_REQUIRED', 'REMOTE_IDENTITY_CHANGED', 'REMOTE_INCOMPATIBLE', 'CREDENTIAL_UNAVAILABLE', 'PROFILE_NOT_FOUND', 'INVALID_PROFILE'])
const offlineCodes = new Set(['REMOTE_NETWORK', 'REMOTE_HTTP', 'REMOTE_RATE_LIMIT'])

function blockConnection(error) {
  if (!blockedCodes.has(error.code)) return false
  remoteState.connection = ['REMOTE_AUTH_REQUIRED', 'CREDENTIAL_UNAVAILABLE'].includes(error.code) ? 'auth_required' : 'incompatible'
  remoteState.ready = false; remoteState.error = error.message
  clearTimeout(bootstrapTimer); bootstrapTimer = null
  return true
}

function key(query) { return JSON.stringify(query) }
function noteReadable(query, data) {
  if (query.kind === 'agents' && Array.isArray(data) && data.length || query.kind === 'conversation' && data?.protocolVersion === 1) remoteState.hasReadableData = true
}
function queryThread(query) {
  if (['thread', 'conversation', 'queue', 'queue_live', 'thread_tools'].includes(query.kind)) return query.id
  return query.threadId || null
}
function missingThread() { return Object.assign(new Error('这段对话已不可用，请选择其他会话。'), { code: 'REMOTE_NOT_FOUND' }) }
export function focusRemoteThread(id) {
  const next = id && !remoteUnavailableThreads.has(id) ? id : null
  focusedThread = next
  if (next && remoteState.connection === 'online') { scheduleRefresh(); scheduleForegroundSync(150) }
  else { clearTimeout(foregroundTimer); foregroundTimer = null }
}
export function suspendRemote() {
  resumeNeeded = true
  suspendedAt = Date.now()
  clearTimeout(foregroundTimer); foregroundTimer = null
  cancelAnimationFrame(queuedFrame); queuedFrame = null; queuedFrames = []
}
function replaceStalledReads() {
  recoveryEpoch++; pendingVersion++; notificationVersion++; reconciliation = null
  resuming = null; lastResumeAt = 0
  remoteClient.resetReads(); pendingReads.clear(); focusedSync = null
  // 新读取拥有新代次；迟到的旧响应不能盖回恢复后的消息和队列。
  for (const view of remoteViews.values()) {
    if (terminalReads.has(key(view.query))) continue
    Object.assign(view, { requestVersion: ++readVersion, loading: false, stale: true, retryAfter: 0 })
  }
}
async function synchronizeFocusedThread() {
  const threadId = focusedThread
  if (!threadId || document.hidden || remoteState.connection !== 'online' || !remoteState.ready || remoteUnavailableThreads.has(threadId)) return
  if (focusedSync?.threadId === threadId) return focusedSync.promise
  const token = currentToken()
  const read = query => terminalReads.has(key(query)) ? Promise.resolve(null) : readRemote(query, { allowCached: false })
  const promise = (async () => {
    lastForegroundSyncAt = Date.now()
    await Promise.allSettled([
      read({ kind: 'conversation', id: threadId, pageSize: remoteConversationPageSize, beforeCursor: null }),
      read({ kind: 'queue', id: threadId }),
      read({ kind: 'active_executions' }),
    ])
    assertToken(token, 'remote')
    const queue = remoteViews.get(key({ kind: 'queue', id: threadId }))
    if (!queue?.cached && (queue?.data?.active || queue?.data?.items?.some(item => item.state === 'running'))) await read({ kind: 'queue_live', id: threadId })
    if ([...remotePendingRequests.values()].some(item => item.state === 'unknown' && item.context?.kind === 'chat' && item.context?.input?.threadId === threadId)) await reconcileRemotePendingRequests()
  })()
  focusedSync = { threadId, promise }
  try { await promise } finally { if (focusedSync?.promise === promise) focusedSync = null }
}
function scheduleForegroundSync(delay = 15000) {
  clearTimeout(foregroundTimer); foregroundTimer = null
  if (!focusedThread || document.hidden || ['auth_required', 'incompatible'].includes(remoteState.connection)) return
  const token = currentToken()
  foregroundTimer = setTimeout(async () => {
    foregroundTimer = null
    try {
      assertToken(token, 'remote')
      if (document.hidden) return
      if (remoteState.connection === 'online' && remoteState.ready) await synchronizeFocusedThread()
      else await resumeRemote()
    } catch { /* 网络提示由连接状态承担，后台补收不重复弹出错误。 */ }
    try { assertToken(token, 'remote'); scheduleForegroundSync() } catch { /* 模式切换后不继续同步旧连接。 */ }
  }, delay)
}
export function retryRemoteThreadReads(id) {
  if (!id || remoteUnavailableThreads.has(id)) return
  for (const [name, view] of remoteViews) if (queryThread(view.query) === id) {
    terminalReads.delete(name); Object.assign(view, { errorCode: null, retryAfter: 0, failures: 0, stale: true })
  }
  scheduleRefresh()
}
export function retireRemoteThread(id) {
  if (!id) return
  remoteUnavailableThreads.add(id)
  if (focusedThread === id) focusedThread = null
  // 只释放展示和刷新记录；原生草稿、未确认请求及服务端执行均不在这里删除。
  for (const [name, view] of remoteViews) if (queryThread(view.query) === id) { remoteViews.delete(name); terminalReads.delete(name) }
  for (const [name, execution] of remoteExecutions) if (execution.threadId === id) remoteExecutions.delete(name)
  for (const [requestId, message] of remoteOutgoingMessages) if (message.threadId === id) remoteOutgoingMessages.delete(requestId)
}
function assertReadable(query) { if (remoteUnavailableThreads.has(queryThread(query))) throw missingThread() }
function queryOnce(query, cachedOnly, token) {
  const name = `${cachedOnly ? 'cache' : 'server'}:${JSON.stringify(Object.keys(query).sort().map(name => [name, query[name]]))}`
  if (pendingReads.has(name)) return pendingReads.get(name)
  const request = remoteClient.query(query, { cachedOnly, token }).finally(() => { if (pendingReads.get(name) === request) pendingReads.delete(name) })
  pendingReads.set(name, request)
  return request
}
function autoRefreshable(view, ignoreDelay = false) {
  const thread = queryThread(view.query)
  return view.stale && !view.loading && !terminalReads.has(key(view.query)) && !remoteUnavailableThreads.has(thread)
    && (!thread || thread === focusedThread) && (ignoreDelay || !view.retryAfter || view.retryAfter <= Date.now())
    && !(view.query.kind === 'conversation' && view.query.beforeCursor)
}
export function clearRemoteState() {
  generation++
  recoveryEpoch++
  remoteClient.resetReads()
  clearTimeout(foregroundTimer); foregroundTimer = null; focusedSync = null; resumeNeeded = false; suspendedAt = 0; lastForegroundSyncAt = 0
  cancelAnimationFrame(queuedFrame); queuedFrame = null; queuedFrames = []
  clearTimeout(refreshTimer)
  refreshTimer = null
  refreshAt = 0
  clearTimeout(bootstrapTimer)
  bootstrapTimer = null
  initialization = null
  pendingVersion++
  reconciliation = null
  remoteState.connection = 'offline'
  remoteState.sessionId = null
  remoteState.agents = []
  remoteState.activeAgentId = null
  remoteState.pendingTaskResult = null
  remoteState.error = null
  remoteState.pendingError = null
  remoteState.ready = false
  remoteState.initializing = false
  remoteState.restoringView = false
  remoteState.hasReadableData = false
  remoteViews.clear()
  remoteUnavailableThreads.clear(); pendingReads.clear(); terminalReads.clear(); focusedThread = null
  remoteExecutions.clear()
  remoteOutgoingMessages.clear()
  remoteThreadGenerations.clear()
  remotePendingRequests.clear()
  clearTimeout(notificationTimer); notificationTimer = null; notificationVersion++
  remoteNotifications.clear(); remoteState.notificationError = null
  resuming = null
  lastResumeAt = 0
}
onModeInvalidated(clearRemoteState)

export async function refreshRemoteNotifications() {
  const token = currentToken(), request = ++notificationVersion
  const result = await remoteClient.notifications(token)
  assertToken(token, 'remote')
  if (request !== notificationVersion) return
  if (!Array.isArray(result.data?.items)) throw new Error('暂时没能载入通知，请稍后再试。')
  remoteNotifications.clear()
  for (const item of result.data.items) remoteNotifications.set(`${item.principalId}:${item.notificationId}`, item)
  remoteState.notificationError = null
}
function scheduleNotifications() {
  if (notificationTimer) return
  const token = currentToken()
  notificationTimer = setTimeout(() => {
    notificationTimer = null
    try { assertToken(token, 'remote') } catch { return }
    refreshRemoteNotifications().catch(error => { try { assertToken(token, 'remote'); remoteState.notificationError = error.message } catch { /* 旧连接错误不写入新页面。 */ } })
  }, 150)
}
export async function acknowledgeRemoteNotification(item) {
  const token = currentToken()
  await remoteClient.ackNotification(item.principalId, { notificationId: item.notificationId, revision: item.revision }, token)
  assertToken(token, 'remote')
  await refreshRemoteNotifications()
}

function scheduleBootstrap(delay = 5000) {
  if (bootstrapTimer) return
  let token
  try { token = currentToken(); assertToken(token, 'remote') } catch { return }
  bootstrapTimer = setTimeout(() => {
    bootstrapTimer = null
    try { assertToken(token, 'remote') } catch { return }
    initializeRemote().catch(error => {
      try { assertToken(token, 'remote') } catch { return }
      remoteState.error = error.message
    })
  }, delay)
}

export async function refreshRemotePendingRequests() {
  const token = currentToken()
  const version = ++pendingVersion
  const pending = await remoteClient.pendingRequests(token)
  assertToken(token, 'remote')
  if (version !== pendingVersion) return
  if (!Array.isArray(pending)) throw new Error('暂时没能读取操作记录，请稍后再试。')
  remotePendingRequests.clear()
  for (const item of pending) remotePendingRequests.set(item.requestId, item)
  remoteState.pendingError = null
}

export async function dismissRemoteRequest(requestId) {
  const token = currentToken()
  assertToken(token, 'remote')
  const pending = remotePendingRequests.get(requestId)
  if (!pending || pending.state !== 'unknown') throw new Error('操作状态已更新，请刷新。')
  await remoteClient.reviewRequest(requestId, pending.fingerprint, '', token)
  assertToken(token, 'remote')
  await refreshRemotePendingRequests()
}

export async function reconcileRemotePendingRequests() {
  const token = currentToken()
  assertToken(token, 'remote')
  const version = generation
  if (reconciliation?.version === version) return reconciliation.promise
  const promise = (async () => {
    await refreshRemotePendingRequests()
    const candidates = [...remotePendingRequests.values()].filter(item => item.state === 'unknown' && (item.context?.transport === 'queue' || item.context?.kind === 'chat' && item.result?.messageId))
    if (!candidates.length) return
    const { connectionError, requestErrors } = await reconcileRequestBatch(candidates,
      id => remoteClient.reconcileRequest(id, token), () => assertToken(token, 'remote'),
      error => blockedCodes.has(error.code) || error.code === 'REMOTE_NETWORK' || error.code === 'REMOTE_RATE_LIMIT')
    assertToken(token, 'remote')
    await refreshRemotePendingRequests()
    for (const [requestId, error] of requestErrors) {
      const item = remotePendingRequests.get(requestId)
      if (item?.state === 'unknown') item.reconcileError = error.message || '操作状态暂时未能同步。'
    }
    if (connectionError) remoteState.pendingError = connectionError.message || '操作状态暂时未能同步。'
  })()
  reconciliation = { version, promise }
  try { await promise } finally { if (reconciliation?.promise === promise) reconciliation = null }
}

function scheduleRefresh(delay = 150) {
  const due = Date.now() + delay
  if (refreshTimer && refreshAt <= due) return
  clearTimeout(refreshTimer); refreshAt = due
  const token = currentToken()
  refreshTimer = setTimeout(async () => {
    refreshTimer = null
    refreshAt = 0
    try { assertToken(token, 'remote') } catch { return }
    if (document.hidden || remoteState.connection !== 'online') return
    const queries = [...remoteViews.values()].filter(view => autoRefreshable(view)).map(view => view.query)
    // 只刷新显示投影，限制并发；从不重新发送聊天、审批或任务派发。
    const workers = Array.from({ length: Math.min(4, queries.length) }, async () => {
      while (queries.length) {
        try { assertToken(token, 'remote') } catch { return }
        if (document.hidden || remoteState.connection !== 'online') return
        const query = queries.shift(), view = remoteViews.get(key(query))
        if (view && autoRefreshable(view)) await readRemote(query).catch(() => {})
      }
    })
    await Promise.all(workers)
    try { assertToken(token, 'remote') } catch { return }
    const retries = [...remoteViews.values()].filter(view => autoRefreshable(view, true) && view.retryAfter > Date.now())
    if (retries.length) scheduleRefresh(Math.max(150, Math.min(...retries.map(view => view.retryAfter)) - Date.now()))
  }, delay)
}

async function listenOnce() {
  if (disposeEvents) return
  if (!listener) listener = remoteClient.listen(event => {
    if (event.kind === 'connection') {
      if (event.data.state === 'offline' && (event.data.sessionId !== remoteState.sessionId || remoteState.connection === 'auth_required')) return
      remoteState.connection = event.data.state
      if (event.data.state === 'online') {
        for (const view of remoteViews.values()) view.stale = true
        scheduleForegroundSync(150)
        remoteState.sessionId = event.data.sessionId
        if (event.data.principalId) remoteState.activeAgentId = event.data.principalId
        if (!remoteState.ready) scheduleBootstrap(150)
        const token = currentToken()
        reconcileRemotePendingRequests().catch(error => {
          try { assertToken(token, 'remote') } catch { return }
          remoteState.pendingError = error.message
        })
      }
      if (event.data.state === 'online') remoteState.error = null
      else if (event.data.message) remoteState.error = remoteFeedbackMessage({ code: event.data.code, message: event.data.message })
      if (['auth_required', 'incompatible'].includes(event.data.state)) { clearTimeout(bootstrapTimer); bootstrapTimer = null }
      if (event.data.state !== 'online') {
        remoteState.ready = false
        for (const view of remoteViews.values()) view.stale = true
      } else scheduleRefresh()
    }
    if (event.kind === 'gateway' || event.kind === 'snapshot_required') {
      if (event.data?.payload?.action === 'thread_reset') {
        trackThreadGeneration(event.data.payload.threadId, event.data.payload.generation)
      }
      if (event.kind === 'snapshot_required') invalidateAllRemoteAvatars()
      if (event.kind === 'snapshot_required' || event.data?.payload?.ownerAvatarChanged === true) quietlyRefreshRemoteUserAvatar()
      if (event.data?.payload?.action === 'state_update' && event.data.payload.ownerAvatarChanged === true && Object.keys(event.data.payload).length === 2) return
      // 群聊增量由据点视图逐帧消费，避免每个字都触发单聊和管理页面的全量重读。
      if (event.kind === 'gateway' && event.data?.payload?.action?.startsWith('stronghold_')) {
        if (['stronghold_round_completed', 'stronghold_agent_completed'].includes(event.data.payload.action)) {
          for (const view of remoteViews.values()) if (['rooms', 'room'].includes(view.query.kind)) view.stale = true
        }
        return
      }
      if (event.kind === 'gateway' && event.data?.payload?.action === 'surface') {
        scheduleQueuedSurface(event.data.payload.frame)
        return
      }
      // 持久通知只需刷新收件箱，不触发全量聊天与队列重读。
      if (event.kind === 'gateway' && event.data?.payload?.action === 'durable_notification') {
        scheduleNotifications()
        return
      }
      const action = event.data?.payload?.action
      const payloadThread = event.data?.payload?.threadId || null
      if (event.kind === 'gateway' && action === 'state_update') {
        markViewsStale({ kinds: ['agent_state'], threadId: payloadThread })
      } else if (event.kind === 'gateway' && typeof action === 'string' && action.startsWith('task_')) {
        markViewsStale({ kinds: ['tasks', 'task_counts', 'task', 'task_projection', 'task_deliveries'] })
      } else if (event.kind === 'gateway' && typeof action === 'string' && action.startsWith('queue_')) {
        markViewsStale({ kinds: ['queue', 'queue_live', 'active_executions'], threadId: payloadThread })
      } else {
        // 其余未细分事件或 snapshot_required 回退为按需失效，保证投影权威性。
        markViewsStale()
      }
      const taskQuery = taskResultQuery(event.data?.payload, event.data?.replayed === true)
      if (taskQuery) {
        const requestGeneration = generation
        readRemote(taskQuery, { allowCached: false }).then(task => {
          if (requestGeneration === generation && opensTaskResult(task)) remoteState.pendingTaskResult = task
        }).catch(() => { /* 暂时读取失败仍可从任务历史和持久通知查看，不重放完成动作。 */ })
      }
      if (event.kind === 'snapshot_required') scheduleNotifications()
      return
    }
    const execution = remoteExecutions.get(event.requestId)
    if (!execution) return
    if (event.kind === 'surface') {
      const frame = event.data
      try {
        applyRemoteFrame(execution.presentation, frame)
        if (frame.operation?.snapshot) reconcileOutgoingMessages(frame.operation.snapshot)
        execution.needsRefresh ||= execution.presentation.needsRefresh
        execution.frame = frame
        execution.revision++
      } catch (error) { execution.needsRefresh = true; execution.error = error.message }
    } else if (event.kind === 'done' || event.kind === 'error') {
      // 事件仅表示观察结果，命令和持久化回执决定最终操作状态。
      execution.observedState = event.kind === 'done' ? 'completed' : 'failed'
      execution.needsRefresh = true
    }
  }).then(dispose => { disposeEvents = dispose }).finally(() => { listener = null })
  await listener
}
export async function readRemote(query, { cachedOnly = false, allowCached = true, retryUnavailable = false } = {}) {
  const token = currentToken()
  assertToken(token, 'remote')
  if (!(retryUnavailable && query.kind === 'thread')) assertReadable(query)
  const id = key(query)
  // 同一个分页请求也可能先后收到网络和磁盘结果，不能用重生成之前的缓存覆盖新记录。
  const currentData = data => {
    if (query.kind !== 'conversation' || !data) return data
    const current = remoteViews.get(id)?.data
    return newerConversationSnapshot(current, data) ? current : data
  }
  if (!cachedOnly && terminalReads.has(id)) {
    if (!retryUnavailable) throw terminalReads.get(id)
    terminalReads.delete(id)
  }
  if (!remoteViews.has(id) && remoteViews.size >= 64) {
    const disposable = [...remoteViews].find(([, view]) => !view.loading)
    if (disposable) { remoteViews.delete(disposable[0]); terminalReads.delete(disposable[0]) }
    else throw new Error('正在载入其他内容，稍等一下再试吧。')
  }
  const previous = remoteViews.get(id)
  cachedOnly ||= allowCached && ['offline', 'connecting', 'reconnecting'].includes(remoteState.connection)
  if (cachedOnly && previous) {
    const saved = await queryOnce(query, true, token)
    assertToken(token, 'remote'); assertReadable(query)
    const current = remoteViews.get(id)
    // 离线补读不创建新的请求代次，避免截断已经在途的服务端刷新。
    if (current === previous && saved.data != null && (current.data == null || !current.loading && remoteState.connection !== 'online')) Object.assign(current, { data: currentData(saved.data), cached: true, stale: true })
    noteReadable(query, current?.data ?? saved.data)
    return current?.data ?? saved.data
  }
  const requestVersion = ++readVersion
  const observersAtRead = ['queue', 'queue_live'].includes(query.kind) ? new Set(queueObservers(query.id)) : null
  remoteViews.set(id, { ...previous, query, requestVersion, loading: true, error: null })
  try {
    if (!cachedOnly && allowCached && previous?.data == null) {
      // 并行读取本地缓存与远端权威投影：不让本地 SQLite I/O 阻塞网络首包发出。
      queryOnce(query, true, token).then(saved => {
        try { assertToken(token, 'remote'); assertReadable(query) } catch { return }
        const view = remoteViews.get(id)
        if (saved?.data != null && view?.requestVersion === requestVersion && view.loading) Object.assign(view, { data: currentData(saved.data), cached: true, stale: true })
        noteReadable(query, saved?.data)
      }).catch(() => {})
    }
    const reply = await queryOnce(query, cachedOnly, token)
    assertToken(token, 'remote')
    const generation = query.kind === 'thread' ? reply.data?.thread?.generation : reply.data?.threadGeneration
    if (['conversation', 'thread'].includes(query.kind) && !trackThreadGeneration(query.id, generation)) {
      throw Object.assign(new Error('正在读取重置后的会话'), { code: 'REMOTE_STALE_READ' })
    }
    const result = { ...reply, data: currentData(reply.data) }
    if (query.kind === 'conversation' && !result.cached) reconcileOutgoingMessages(result.data)
    noteReadable(query, result.data)
    if (retryUnavailable && query.kind === 'thread' && !cachedOnly && remoteViews.get(id)?.requestVersion === requestVersion) remoteUnavailableThreads.delete(query.id)
    assertReadable(query)
    if (remoteViews.get(id)?.requestVersion === requestVersion) {
      remoteViews.set(id, { query, requestVersion, loading: false, data: result.data, cached: result.cached, stale: result.cached, error: null })
      if (!result.cached && !cachedOnly && query.kind === 'queue_live') installQueuedLive(result.data, query.id, observersAtRead)
      if (!result.cached && !cachedOnly && query.kind === 'queue' && !result.data?.active && !result.data?.items?.some(item => item.state === 'running')) installQueuedLive(null, query.id, observersAtRead)
      if (query.kind === 'conversation' && !query.beforeCursor && !result.cached && !cachedOnly) {
        for (const execution of remoteExecutions.values()) {
          if (execution.threadId !== query.id) continue
          const confirmed = result.data?.surfaces?.filter(surface => {
            const live = execution.presentation.surfaces.get(surface.surfaceId)
            return live && live.generation === surface.generation && surface.revision >= live.revision && surface.state !== 'open'
          }) || []
          // 终态快照优先于漏掉提交帧的旧直播，不能让旧直播继续盖住已经保存的回复。
          if (execution.state === 'observing' && confirmed.length) {
            installRemoteProjection(execution.presentation, { ...result.data, surfaces: confirmed }, { complete: false })
            execution.state = 'completed'; execution.revision++
          }
          if (execution.state !== 'observing') execution.needsRefresh = false
        }
      }
      if (query.kind === 'agents' && Array.isArray(result.data)) remoteState.agents = result.data
    }
    return result.data
  } catch (error) {
    try { assertToken(token, 'remote') } catch { throw error }
    if (error.superseded) { error.message = ''; throw error }
    if (!cachedOnly && allowCached && offlineCodes.has(error.code)) {
      try {
        const cached = await queryOnce(query, true, token)
        assertToken(token, 'remote'); assertReadable(query)
        if (cached.data !== null && cached.data !== undefined) {
          const data = currentData(cached.data)
          noteReadable(query, data)
          if (remoteViews.get(id)?.requestVersion === requestVersion) {
            const failures = (previous?.failures || 0) + 1, delay = Math.min(30000, 1000 * 2 ** Math.min(failures, 5))
            remoteViews.set(id, { query, requestVersion, loading: false, data, cached: true, stale: true, error: error.message, errorCode: error.code, failures, retryAfter: Date.now() + delay })
            scheduleRefresh(delay)
            if (query.kind === 'agents' && Array.isArray(cached.data)) remoteState.agents = cached.data
          }
          return data
        }
      } catch { /* 原网络错误保留给调用者，不把缓存读取失败伪装成成功。 */ }
    }
    assertToken(token, 'remote')
    const view = remoteViews.get(id)
    const terminal = ['REMOTE_NOT_FOUND', 'REMOTE_FORBIDDEN', 'REMOTE_INCOMPATIBLE', 'REMOTE_PROTOCOL', 'REMOTE_INVALID_INPUT'].includes(error.code)
    if (!cachedOnly && view?.requestVersion === requestVersion) {
      if (terminal) terminalReads.set(id, error)
      if (['REMOTE_NOT_FOUND', 'REMOTE_FORBIDDEN'].includes(error.code)) Object.assign(view, { data: null, cached: false })
      const failures = (previous?.failures || 0) + 1
      Object.assign(view, { loading: false, error: error.message, errorCode: error.code, stale: !terminal, failures, retryAfter: terminal ? 0 : Date.now() + Math.min(30000, 1000 * 2 ** Math.min(failures, 5)), syncing: error.code === 'REMOTE_STALE_READ' })
      if (error.code === 'REMOTE_NOT_FOUND') {
        if (query.kind === 'thread') retireRemoteThread(query.id)
        else if (['conversation', 'queue', 'queue_live'].includes(query.kind)) {
          // 队列或消息接口不支持不代表会话被删，只用会话详情确认失效。
          readRemote({ kind: 'thread', id: query.id }, { allowCached: false }).catch(() => {})
        }
      }
    } else if (cachedOnly && view?.requestVersion === requestVersion) Object.assign(view, { loading: false, stale: false, error: error.message })
    blockConnection(error)
    if (!terminal && !cachedOnly) scheduleRefresh(Math.max(1500, (view?.retryAfter || 0) - Date.now()))
    throw error
  }
}
export async function initializeRemote() {
  const token = currentToken()
  assertToken(token, 'remote')
  const version = generation
  const epoch = recoveryEpoch
  const assertInitialization = () => {
    assertToken(token, 'remote')
    if (epoch !== recoveryEpoch) throw Object.assign(new Error('正在同步最新内容。'), { code: 'REMOTE_STALE_READ', superseded: true })
  }
  if (initialization?.version === version && initialization.epoch === epoch) return initialization.promise
  remoteState.initializing = true
  if (!['online', 'auth_required', 'incompatible'].includes(remoteState.connection)) remoteState.connection = 'connecting'
  const promise = (async () => {
    try {
      await listenOnce()
      assertInitialization()
      // 本机辅助记录读取失败单独展示，不阻断设备鉴权和 Gateway 恢复。
      await refreshRemotePendingRequests().catch(error => { assertInitialization(); remoteState.pendingError = error.message })
      await refreshRemoteNotifications().catch(error => { assertInitialization(); remoteState.notificationError = error.message })
      const cached = await readRemote({ kind: 'agents' }, { cachedOnly: true }).catch(() => null)
      assertInitialization()
      if (Array.isArray(cached)) {
        remoteState.agents = cached
      }
      // 优先恢复本连接的上次会话角色；没有选择时交给原生保存的主体或服务端发现。
      if (!remoteState.activeAgentId) {
        const home = await remoteClient.uiRead({ kind: 'home' }, token).catch(error => { assertInitialization(); remoteState.error = error.message; return null })
        assertInitialization()
        if (!remoteState.activeAgentId && home?.data?.agentId) remoteState.activeAgentId = home.data.agentId
      }
      // 原生先持有恢复目标；即使没有缓存角色且此刻离线，也会继续尝试发现角色。
      const connected = await remoteClient.connect(remoteState.activeAgentId, token)
      assertInitialization()
      remoteState.sessionId = connected.sessionId
      remoteState.connection = 'online'
      remoteState.activeAgentId = connected.principalId
      const agents = await readRemote({ kind: 'agents' }, { allowCached: false })
      assertInitialization()
      if (version !== generation) return
      if (!Array.isArray(agents)) throw new Error('暂时没能载入角色，请稍后再试。')
      remoteState.agents = agents
      const principal = agents.find(agent => agent.id === remoteState.activeAgentId)?.id || agents.find(agent => agent.isEnabled)?.id || agents[0]?.id
      if (!principal) throw Object.assign(new Error('服务端尚无可用角色'), { code: 'REMOTE_NOT_FOUND' })
      if (principal !== remoteState.activeAgentId) {
        const selected = await remoteClient.connect(principal, token)
        assertInitialization()
        remoteState.activeAgentId = selected.principalId
        remoteState.sessionId = selected.sessionId
      }
      remoteState.ready = true
      remoteState.error = null
      clearTimeout(bootstrapTimer)
      bootstrapTimer = null
      scheduleRefresh()
      reconcileRemotePendingRequests().catch(error => {
        try { assertToken(token, 'remote') } catch { return }
        remoteState.pendingError = error.message
      })
    } catch (error) {
      assertToken(token, 'remote')
      if (epoch !== recoveryEpoch || error.superseded) return
      remoteState.ready = false
      remoteState.error = error.message
      if (!blockConnection(error)) { remoteState.connection = 'offline'; scheduleBootstrap() }
    }
  })()
  initialization = { version, epoch, promise }
  try { await promise } finally { if (initialization?.promise === promise) { initialization = null; remoteState.initializing = false } }
}
/** @typedef {{ kinds: string[], threadId?: string | null }} RemoteViewFilter */
/** @typedef {{ all: true } | RemoteViewFilter | null} RemoteWriteScope */

/** @param {RemoteViewFilter | null} [scope] */
function markViewsStale(scope = null) {
  let touched = false
  for (const view of remoteViews.values()) {
    if (!scope) { view.stale = true; touched = true; continue }
    const { kinds, threadId } = scope
    if (kinds && !kinds.includes(view.query.kind)) continue
    const viewThread = queryThread(view.query)
    if (threadId && viewThread && viewThread !== threadId) continue
    view.stale = true
    touched = true
  }
  if (touched) scheduleRefresh()
}
function patchThreadMetadata(id, updater) {
  const query = { kind: 'thread', id }
  const current = remoteViews.get(key(query))
  if (!current?.data?.thread) return
  const nextThread = updater({ ...current.data.thread })
  remoteViews.set(key(query), { ...current, data: { ...current.data, thread: nextThread }, cached: false, stale: false })
}
function patchConversationProjection(threadId, projection) {
  if (!threadId || projection?.protocolVersion !== 1 || !Array.isArray(projection.messages) || !Array.isArray(projection.surfaces)) return false
  const updatedMessages = new Map(projection.messages.map(item => [item.messageId, item]))
  const updatedSurfaces = new Map(projection.surfaces.map(item => [item.surfaceId, item]))
  let patched = false
  for (const [name, view] of remoteViews) {
    if (view.query.kind !== 'conversation' || view.query.id !== threadId || !view.data) continue
    const messages = (view.data.messages || []).map(item => updatedMessages.get(item.messageId) || item)
    const surfaces = (view.data.surfaces || []).map(item => updatedSurfaces.get(item.surfaceId) || item)
    remoteViews.set(name, { ...view, data: { ...view.data, messages, surfaces }, cached: false, stale: false })
    patched = true
  }
  return patched
}
/** @returns {RemoteWriteScope} */
function actionStaleScope(action) {
  const threadId = action.threadId || action.id || null
  switch (action.kind) {
    case 'edit_message': return { kinds: ['agent_state'], threadId }
    case 'interaction_mode':
    case 'execution_mode':
    case 'thread_tools': return { kinds: ['thread', 'thread_tools'], threadId }
    case 'rename_thread': return { kinds: ['threads'], threadId: null }
    case 'create_thread':
    case 'fork_thread':
    case 'delete_thread': return { kinds: ['threads'], threadId: null }
    case 'stop_chat':
    case 'queue_item':
    case 'queue_control':
    case 'queue_order': return { kinds: ['queue', 'queue_live', 'active_executions'], threadId }
    case 'rewind':
    case 'reset_thread': return { kinds: ['conversation', 'queue', 'queue_live', 'active_executions', 'agent_state', 'plan', 'threads'], threadId }
    case 'dispatch_task':
    case 'task_control': return { kinds: ['tasks', 'task_counts', 'task', 'task_projection', 'task_deliveries'] }
    case 'room_message': return { kinds: ['rooms', 'room'] }
    case 'latest_thread': return null
    default: return { all: true }
  }
}
/** @returns {RemoteWriteScope} */
function manageStaleScope(request) {
  const op = request?.operation || ''
  const threadId = request?.id || request?.body?.threadId || null
  if (op === 'thread.save_models' || op === 'thread.save_skills') return { kinds: ['thread', 'thread_tools'], threadId }
  if (op.startsWith('thread.')) return { kinds: ['thread', 'thread_tools', 'active_executions', 'agent_state'], threadId }
  if (op.startsWith('agents.')) return { kinds: ['agents', 'agent', 'agent_state', 'tools'] }
  if (op.startsWith('owner_avatar')) return { kinds: ['owner_avatar'] }
  if (op.startsWith('memories.')) return { kinds: ['memories', 'memory_source'] }
  if (op.startsWith('documents.')) return { kinds: ['documents', 'document'] }
  if (op.startsWith('tasks.')) return { kinds: ['tasks', 'task_counts', 'task', 'task_projection', 'task_deliveries'] }
  if (op.startsWith('rooms.') || op.startsWith('facilities.') || op.startsWith('butler.')) return { kinds: ['rooms', 'room', 'room_members'] }
  if (op.startsWith('scheduler.')) return { kinds: ['reminders'] }
  if (op.startsWith('workspace.')) return { kinds: ['workspace_tree', 'workspace_file'] }
  if (op.startsWith('mcp.') || op.startsWith('packages.') || op.startsWith('skills.')) return { kinds: ['tools', 'thread_tools'] }
  if (op.startsWith('reset.')) return { all: true }
  // configs/models/providers/prompts/voice/terminals/tarot 等管理配置不污染会话投影视图。
  return null
}
export async function performRemote(action, options) {
  const token = options?.token || currentToken()
  assertToken(token, 'remote')
  let failed = false
  let scope = actionStaleScope(action)
  try {
    const result = await remoteClient.action(action, { ...options, token })
    assertToken(token, 'remote')
    if (action.kind === 'delete_thread') retireRemoteThread(action.id)
    if (action.kind === 'reset_thread') {
      trackThreadGeneration(action.id, result.data?.thread?.generation, true)
      const query = { kind: 'thread', id: action.id }
      remoteViews.set(key(query), { query, data: result.data, cached: false, stale: true, loading: false })
    }
    // 直接用服务端权威返回局部更新内存视图，避免界面再空等一轮全量拉取。
    if (action.kind === 'edit_message' && !patchConversationProjection(action.threadId, result.data)) {
      scope = { kinds: ['conversation', 'agent_state'], threadId: action.threadId }
    }
    if (action.kind === 'interaction_mode') {
      patchThreadMetadata(action.id, thread => ({ ...thread, ...(result.data?.thread || {}), interactionMode: result.data?.interactionMode ?? result.data?.thread?.interactionMode ?? action.mode }))
    }
    if (action.kind === 'execution_mode') {
      patchThreadMetadata(action.id, thread => ({ ...thread, ...(result.data?.thread || {}), executionMode: result.data?.thread?.executionMode || action.mode }))
    }
    if (action.kind === 'rename_thread') {
      const nextTitle = result.data?.thread?.title || action.title
      patchThreadMetadata(action.id, thread => ({ ...thread, title: nextTitle }))
      for (const [name, view] of remoteViews) {
        if (view.query.kind === 'threads' && Array.isArray(view.data?.items)) {
          remoteViews.set(name, { ...view, data: { ...view.data, items: view.data.items.map(item => item.id === action.id ? { ...item, title: nextTitle } : item) } })
        }
      }
    }
    if (['queue_item', 'queue_control', 'queue_order'].includes(action.kind) && result.data?.threadId === action.threadId && Array.isArray(result.data?.items)) {
      const query = { kind: 'queue', id: action.threadId }
      remoteViews.set(key(query), { query, data: result.data, cached: false, stale: false, loading: false })
    }
    return result.data
  }
  catch (error) { failed = true; throw error }
  finally { await settleRemoteWrite(token, failed, scope) }
}
export async function manageRemote(request, options) {
  const token = options?.token || currentToken()
  assertToken(token, 'remote')
  let failed = false
  const scope = manageStaleScope(request)
  try { return (await remoteClient.manage(request, { ...options, token })).data }
  catch (error) { failed = true; throw error }
  finally { await settleRemoteWrite(token, failed, scope) }
}
export async function submitRemoteInput(input, options) {
  const token = currentToken()
  let failed = false
  const scope = { kinds: ['approvals', 'questions', 'conversation', 'queue', 'queue_live', 'active_executions', 'tasks', 'task_counts', 'task', 'task_projection'] }
  try { return (await remoteClient.submitInput(input, { ...options, token })).data.projection }
  catch (error) { failed = true; throw error }
  finally { await settleRemoteWrite(token, failed, scope) }
}
// 成功的写入立即交还调用方，待核对记录与视图刷新在后台完成；
// 失败时结果可能未知，调用方会据此锁定重复提交，因此仍等待待核对记录刷新后再抛出。
/** @param {RemoteWriteScope} [scope] */
async function settleRemoteWrite(token, failed, scope = { all: true }) {
  const follow = afterRemoteWrite(token, failed, scope)
  if (failed) await follow
}
/** @param {RemoteWriteScope} [scope] */
async function afterRemoteWrite(token, failed = false, scope = { all: true }) {
  try {
    assertToken(token, 'remote')
    if (scope) markViewsStale('all' in scope ? null : scope)
    // 成功写入已由原生落盘为 completed；仅在失败或已有待核对记录时才读取并核对 pending 表，避免无谓的多次 SQLite 扫描。
    if (failed || remotePendingRequests.size > 0) {
      await refreshRemotePendingRequests()
      if (remoteState.connection === 'online' && [...remotePendingRequests.values()].some(item => item.state === 'unknown')) {
        reconcileRemotePendingRequests().catch(error => {
          try { assertToken(token, 'remote') } catch { return }
          remoteState.pendingError = error.message
        })
      }
    }
  } catch (error) {
    try { assertToken(token, 'remote') } catch { return }
    // 保留原命令结果，单独公开核对记录刷新错误，供后续界面展示。
    remoteState.pendingError = error.message
  }
}
export function applyRemoteQueueSnapshot(threadId, data) {
  if (!threadId || data?.threadId !== threadId || !Array.isArray(data?.items)) return
  const query = { kind: 'queue', id: threadId }
  remoteViews.set(key(query), { query, data, cached: false, stale: false, loading: false })
}
export function stageRemoteChat(input, requestId) {
  assertToken(currentToken(), 'remote')
  const previous = remoteOutgoingMessages.get(requestId)
  if (previous) return Object.assign(previous, input, { state: 'sending', error: '' })
  const message = reactive({ ...input, requestId, createdAt: Date.now(), state: 'sending', error: '' })
  remoteOutgoingMessages.set(requestId, message)
  return message
}
export async function sendRemoteChat(input, { requestId = crypto.randomUUID() } = {}) {
  const token = currentToken()
  assertToken(token, 'remote')
  const outgoing = stageRemoteChat(input, requestId)
  const execution = reactive({ requestId, threadId: input.threadId, input: { ...input }, startedAt: Date.now(), state: 'observing', frame: null, presentation: createRemoteSurfaceState(), revision: 0, needsRefresh: false, error: null })
  let submitted = false
  let failed = false
  try {
    assertReadable({ kind: 'thread', id: input.threadId })
    // 展示缓存可以释放，待确认操作由独立的持久化记录恢复。
    for (const [id, item] of remoteExecutions) {
      if (remoteExecutions.size < 30 || remoteExecutions.has(requestId)) break
      if (item.state !== 'observing') remoteExecutions.delete(id)
    }
    if (remoteExecutions.size >= 30 && !remoteExecutions.has(requestId)) throw new Error('同时观察的远程执行过多，请稍后再试')
    remoteExecutions.set(requestId, execution)
    await listenOnce()
    assertToken(token, 'remote')
    submitted = true
    const result = await observeRemoteResult(remoteClient.chat(input, { requestId, token }), {
      timeout: 90000,
      error: () => Object.assign(new Error('正在确认消息是否送达。'), { code: 'REMOTE_NETWORK', outcome: 'unknown', requestId }),
    })
    assertToken(token, 'remote')
    execution.state = 'accepted'
    outgoing.state = 'accepted'
    const query = { kind: 'queue', id: input.threadId }
    remoteViews.set(key(query), { query, data: result.data, cached: false, stale: false, loading: false })
  } catch (error) {
    failed = true
    try { assertToken(token, 'remote') } catch { throw error }
    if (!submitted) error.outcome = 'not_sent'
    execution.state = ['not_sent', 'rejected', 'failed'].includes(error.outcome) ? error.outcome : 'unknown'
    execution.error = error.message
    Object.assign(outgoing, { state: execution.state, error: error.message })
    throw error
  } finally {
    // 回执先交还输入框，仅精准刷新当前会话相关投影，不再全量标脏其他视图。
    if (submitted) afterRemoteWrite(token, failed, { kinds: ['active_executions', 'agent_state'], threadId: input.threadId }).catch(() => {})
    const refresh = async () => { try {
      assertToken(token, 'remote')
      execution.needsRefresh = true
      const projection = await readRemote({ kind: 'conversation', id: input.threadId, pageSize: remoteConversationPageSize, beforeCursor: null }, { allowCached: false })
      installRemoteProjection(execution.presentation, projection)
      execution.needsRefresh = false
    } catch { /* 网络恢复后继续读取持久记录。 */ } }
    if (submitted) refresh().catch(() => {})
  }
  return execution
}

function reconcileOutgoingMessages(snapshot) {
  if (!snapshot?.threadId) return
  const deleted = new Set(snapshot.deletedMessageIds || [])
  const confirmed = new Set((snapshot.messages || []).filter(message => !deleted.has(message.messageId))
    .map(message => remoteUserSubmissionId(message, snapshot.threadId, snapshot.threadGeneration)).filter(Boolean))
  for (const [id, message] of remoteOutgoingMessages) {
    if (message.threadId === snapshot.threadId && confirmed.has(id)) remoteOutgoingMessages.delete(id)
  }
}
function trackThreadGeneration(threadId, value, reset = false) {
  if (!threadId || !Number.isSafeInteger(value)) return true
  const previous = remoteThreadGenerations.get(threadId)
  if (previous !== undefined && value < previous) return false
  remoteThreadGenerations.set(threadId, value)
  if (!reset && (previous === undefined || previous === value)) return true
  for (const view of remoteViews.values()) if (queryThread(view.query) === threadId) Object.assign(view, { data: null, stale: true })
  for (const [id, execution] of remoteExecutions) if (execution.threadId === threadId) remoteExecutions.delete(id)
  for (const [id, message] of remoteOutgoingMessages) if (message.threadId === threadId) remoteOutgoingMessages.delete(id)
  return true
}
function queueExecution(id, threadId) {
  if (remoteUnavailableThreads.has(threadId)) return null
  const key = `queue-live:${id}`
  if (!remoteExecutions.has(key)) {
    for (const [existing, value] of remoteExecutions) {
      if (remoteExecutions.size < 30) break
      if (value.state !== 'observing') remoteExecutions.delete(existing)
    }
    if (remoteExecutions.size >= 30) return null
    remoteExecutions.set(key, reactive({ requestId: key, threadId, state: 'observing', presentation: createRemoteSurfaceState(), revision: 0, needsRefresh: false, error: null }))
  }
  return remoteExecutions.get(key)
}
function queueObservers(threadId) {
  return [...remoteExecutions.values()].filter(execution => execution.threadId === threadId &&
    execution.requestId.startsWith('queue-live:') && execution.state === 'observing')
}
function installQueuedLive(surface, threadId, observersAtRead) {
  if (!threadId || (surface && surface.threadId !== threadId)) return
  if (!trackThreadGeneration(threadId, surface?.threadGeneration)) return
  // 已结束的旧回合可能还有轮询在途，先丢弃它，避免顺带关闭正在运行的下一回合。
  const known = surface && remoteExecutions.get(`queue-live:${surface.surfaceId}`)
  if (known && (known.presentation.retired.get(surface.surfaceId) === surface.generation ||
    (known.state !== 'observing' && known.presentation.surfaces.get(surface.surfaceId)?.generation === surface.generation))) return
  const observers = queueObservers(threadId)
  if (observers.some(execution => execution !== known && !observersAtRead.has(execution))) return
  let retired = false
  for (const execution of observers) {
    if (surface?.state === 'open' && execution.requestId === `queue-live:${surface.surfaceId}`) continue
    execution.state = 'completed'; execution.needsRefresh = true; retired = true
  }
  if (retired) {
    for (const view of remoteViews.values()) if (view.query.kind === 'conversation' && view.query.id === threadId) view.stale = true
    scheduleRefresh()
  }
  if (!surface || surface.state !== 'open') return
  const execution = queueExecution(surface.surfaceId, surface.threadId)
  if (!execution) return
  const current = execution.presentation.surfaces.get(surface.surfaceId)
  if (current?.generation === surface.generation && current.sequence >= surface.sequence) return
  installRemoteProjection(execution.presentation, { protocolVersion: 1, threadId: surface.threadId, threadGeneration: surface.threadGeneration, surfaces: [surface] })
  execution.state = 'observing'; execution.revision++
}
function applyQueuedSurface(frame) {
  if (!frame?.surfaceId || !frame.operation) return
  const operation = frame.operation
  const snapshot = operation.snapshot
  const threadId = frame.threadId || operation.threadId || snapshot?.threadId
  if (!trackThreadGeneration(threadId, frame.threadGeneration ?? snapshot?.threadGeneration)) return
  const execution = operation.type === 'surface.open'
    ? queueExecution(frame.surfaceId, operation.threadId)
    : remoteExecutions.get(`queue-live:${frame.surfaceId}`) || (snapshot ? queueExecution(frame.surfaceId, snapshot.threadId) : null)
  if (!execution) return
  try {
    applyRemoteFrame(execution.presentation, frame); execution.frame = frame; execution.revision++
    if (snapshot) reconcileOutgoingMessages(snapshot)
    execution.needsRefresh ||= execution.presentation.needsRefresh
    if (['surface.commit', 'surface.settled', 'surface.fail', 'surface.dispose'].includes(operation.type)) {
      execution.state = operation.type === 'surface.fail' ? 'failed' : 'completed'; execution.needsRefresh = true
      markViewsStale({ kinds: ['conversation', 'queue', 'queue_live', 'agent_state', 'active_executions'], threadId })
    }
  } catch (error) { execution.needsRefresh = true; execution.error = error.message }
}
function scheduleQueuedSurface(frame) {
  if (document.hidden) { suspendRemote(); return }
  if (queuedFrames.length >= 256) {
    queuedFrames = []
    for (const view of remoteViews.values()) view.stale = true
    scheduleRefresh()
    return
  }
  queuedFrames.push(frame)
  if (queuedFrame !== null) return
  const token = currentToken()
  // 保留帧顺序，每个显示帧统一合成一次；后台积压超限时回到权威快照。
  queuedFrame = requestAnimationFrame(() => {
    queuedFrame = null
    const frames = queuedFrames; queuedFrames = []
    try { assertToken(token, 'remote') } catch { return }
    for (const item of frames) applyQueuedSurface(item)
  })
}
export async function reconnectRemote() {
  const token = currentToken()
  await remoteClient.connect(remoteState.activeAgentId, token, true)
  assertToken(token, 'remote')
  await initializeRemote()
  assertToken(token, 'remote')
  if (!remoteState.ready) throw new Error(remoteState.error || '服务端尚未就绪，请稍后再试')
}
export async function resumeRemote() {
  if (document.hidden) return
  const wasSuspended = resumeNeeded
  const hiddenDuration = wasSuspended && suspendedAt ? Date.now() - suspendedAt : 0
  if (wasSuspended) { resumeNeeded = false; suspendedAt = 0 }
  if (resuming) return resuming
  if (['auth_required', 'incompatible'].includes(remoteState.connection)) return
  // 桌面切窗口聚焦或短暂切后台回来时，若连接仍然在线就绪，不再触发重连与全量刷新风暴。
  if (remoteState.connection === 'online' && remoteState.ready && (!wasSuspended || hiddenDuration < 15000)) {
    if (wasSuspended || Date.now() - lastForegroundSyncAt > 20000) {
      scheduleForegroundSync(150)
    } else {
      scheduleForegroundSync()
    }
    return
  }
  if (wasSuspended) replaceStalledReads()
  if (Date.now() - lastResumeAt < 4000) { scheduleRefresh(); scheduleForegroundSync(150); return }
  lastResumeAt = Date.now()
  const token = currentToken(), epoch = recoveryEpoch
  const promise = (async () => {
    try {
      try { await remoteClient.sessionStatus(token) }
      catch (error) { if (error.code !== 'REMOTE_NOT_FOUND') throw error }
      assertToken(token, 'remote')
      if (epoch !== recoveryEpoch) return
      await reconnectRemote()
      assertToken(token, 'remote')
      if (epoch !== recoveryEpoch) return
      for (const view of remoteViews.values()) view.stale = true
      scheduleRefresh(); scheduleNotifications()
      await reconcileRemotePendingRequests().catch(error => { assertToken(token, 'remote'); remoteState.pendingError = error.message })
      await synchronizeFocusedThread()
    } catch (error) {
      try { assertToken(token, 'remote') } catch { return }
      if (epoch !== recoveryEpoch || error.superseded) return
      remoteState.error = error.message
      if (!blockConnection(error)) { remoteState.connection = 'offline'; remoteState.ready = false; scheduleBootstrap() }
    }
  })()
  resuming = promise
  try { await promise } finally { if (resuming === promise) { resuming = null; scheduleForegroundSync() } }
}
