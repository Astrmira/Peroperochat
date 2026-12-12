// infOS Surface v1 的展示合成器。只合并服务端帧，不解释或执行工具参数与可执行节点。
import { newerConversationSnapshot } from './remoteConversationWindow.js'

const operationTypes = new Set(['surface.open', 'surface.append-text', 'surface.append-tool-arguments', 'surface.upsert-node', 'surface.patch-node', 'surface.commit', 'surface.publish', 'surface.settled', 'surface.fail', 'surface.dispose'])
const supportedKinds = new Set(['markdown', 'native-reasoning', 'thinking', 'model-retry', 'code', 'math', 'mermaid', 'tool-call', 'tool-result', 'status', 'error', 'attachment', 'approval', 'progress', 'input', 'panel', 'table', 'notification', 'document'])

function protocolError() { return Object.assign(new Error('远程 Surface 数据不兼容，请刷新权威投影'), { code: 'REMOTE_PROTOCOL' }) }
function nodeView(node) {
  if (!node || typeof node.nodeId !== 'string' || typeof node.kind !== 'string' || !node.props || typeof node.props !== 'object') throw protocolError()
  return { ...node, props: { ...node.props }, unsupported: !supportedKinds.has(node.kind) }
}
function descriptorView(surface) {
  if (!surface || typeof surface.surfaceId !== 'string' || typeof surface.generation !== 'string' || typeof surface.threadId !== 'string' || typeof surface.principalId !== 'string' ||
      !Number.isSafeInteger(surface.revision) || !Number.isSafeInteger(surface.sequence) || !['open', 'committed', 'failed', 'disposed'].includes(surface.state) ||
      !Array.isArray(surface.nodes) || surface.nodes.length > 1000) throw protocolError()
  return { ...surface, nodes: surface.nodes.map(nodeView), operationIds: new Set(), needsRefresh: false }
}
export function createRemoteSurfaceState() { return { surfaces: new Map(), messages: new Map(), retired: new Map(), deletedMessageIds: new Set(), latestSnapshot: null, threadId: null, threadGeneration: 0, needsRefresh: false } }

function retirePreview(state, frame) {
  const current = state.surfaces.get(frame.surfaceId)
  if (current && current.generation !== frame.generation) return
  if (!current?.messageId) state.surfaces.delete(frame.surfaceId)
  state.retired.set(frame.surfaceId, frame.generation)
  if (state.retired.size > 500) state.retired.delete(state.retired.keys().next().value)
}

// 完成工具交付后，中间叙述可在详情查看；分段续写保留各段，只收起已被最终正文完整覆盖的部分。
export function interimNarrationIds(nodes, processCollapsed = false) {
  const markdown = nodes.filter(node => node.kind === 'markdown' && typeof node.props.source === 'string' && node.props.source.trim())
  // 主对话的预览和过渡叙述只在详情展示，兼容旧记录中未标记阶段的正文。
  if (processCollapsed === true) {
    return new Set(markdown.filter(({ props }) => props.final === false || (props.phase === 'preview' && props.final !== true))
      .map(node => node.nodeId))
  }
  const final = markdown.filter(node => node.props.final === true)
  const interim = markdown.filter(node => node.props.final === false)
  if (!final.length || !interim.length) return new Set()
  const texts = new Set(final.map(node => node.props.source.trim()))
  const grouped = texts.has(interim.map(node => node.props.source).join('').trim())
  const delivered = nodes.some(node => node.kind === 'tool-call' && node.props.name === 'finish_task' && node.props.state === 'completed')
  return new Set(interim.filter(node => delivered || grouped || texts.has(node.props.source.trim())).map(node => node.nodeId))
}

// 只按服务端明确给出的消息对身份衔接侧对话预览，文案相同的独立回复各自保留。
export function matchesSideReply(preview, message, committed) {
  if (!message || !committed) return false
  return typeof preview.pairId === 'string' && !!preview.pairId && preview.pairId === message.pairId &&
    message.role === 'assistant' && message.threadId === preview.threadId && message.messageId === committed.messageId &&
    committed.threadId === preview.threadId && committed.principalId === preview.principalId &&
    committed.threadGeneration === preview.threadGeneration && ['committed', 'failed'].includes(committed.state)
}

// 主会话按发布身份确认输入，侧会话沿用消息对身份，送达依据为持久提交身份。
export function remoteUserSubmissionId(message, threadId, threadGeneration) {
  if (message?.role !== 'user' || message.threadId !== threadId) return null
  if (typeof message.pairId === 'string' && message.pairId.startsWith('queue_')) return message.pairId.slice(6) || null
  const publication = message.publicationId
  const prefix = `conversation:${threadId}:`
  if (typeof publication !== 'string' || !publication.startsWith(prefix) || !publication.endsWith(':input')) return null
  const identity = publication.slice(prefix.length, -6)
  const separator = identity.indexOf(':')
  const generation = Number(identity.slice(0, separator))
  if (separator < 1 || !Number.isSafeInteger(generation) || generation < 1 ||
      (Number.isSafeInteger(threadGeneration) && generation !== threadGeneration)) return null
  return identity.slice(separator + 1) || null
}

export function installRemoteProjection(state, projection, { merge = false, complete = true } = {}) {
  if (projection?.protocolVersion !== 1 || !Array.isArray(projection.surfaces) || projection.surfaces.length > 500) throw protocolError()
  if (state.threadId && projection.threadId !== state.threadId) throw protocolError()
  state.threadId = projection.threadId
  if (projection.threadGeneration !== undefined && projection.threadGeneration < state.threadGeneration) return
  const reset = projection.threadGeneration !== undefined && projection.threadGeneration > state.threadGeneration
  if (reset) {
    state.surfaces.clear(); state.messages.clear(); state.retired.clear(); state.deletedMessageIds.clear()
    state.latestSnapshot = null
    state.threadGeneration = projection.threadGeneration
  }
  const next = merge ? new Map(state.surfaces) : new Map()
  const messages = merge ? new Map(state.messages) : new Map()
  for (const id of projection.deletedMessageIds || []) state.deletedMessageIds.add(id)
  const deleted = state.deletedMessageIds
  for (const id of deleted) messages.delete(id)
  for (const [id, surface] of next) if (deleted.has(surface.messageId)) next.delete(id)
  for (const message of projection.messages || []) {
    const current = messages.get(message.messageId)
    if (!deleted.has(message.messageId) && (!current || (message.revision || 0) >= (current.revision || 0))) messages.set(message.messageId, message)
  }
  for (const descriptor of projection.surfaces) {
    const surface = descriptorView(descriptor)
    if (surface.state === 'open' && state.retired.get(surface.surfaceId) === surface.generation) continue
    if (deleted.has(surface.messageId)) continue
    const current = next.get(surface.surfaceId)
    if (current?.generation === surface.generation && current.revision > surface.revision) continue
    next.set(surface.surfaceId, surface)
  }
  state.surfaces = next
  state.messages = messages
  if (complete && newerConversationSnapshot(projection, state.latestSnapshot)) state.latestSnapshot = projection
  state.needsRefresh = false
}
function upsert(surface, node) {
  const view = nodeView(node)
  const index = surface.nodes.findIndex(item => item.nodeId === node.nodeId)
  if (index < 0) surface.nodes.push(view)
  else surface.nodes[index] = view
  if (surface.nodes.length > 1000) throw protocolError()
}

export function applyRemoteFrame(state, frame) {
  if (frame?.protocolVersion !== 1 || typeof frame.surfaceId !== 'string' || typeof frame.generation !== 'string' || typeof frame.operationId !== 'string' ||
      !Number.isSafeInteger(frame.sequence) || !Number.isSafeInteger(frame.revision) || !operationTypes.has(frame.operation?.type)) throw protocolError()
  const operation = frame.operation
  const threadId = frame.threadId || operation.threadId || operation.surface?.threadId
  if (state.threadId && threadId && state.threadId !== threadId) throw protocolError()
  if (threadId) state.threadId = threadId
  if (frame.threadGeneration !== undefined && frame.threadGeneration < state.threadGeneration) return
  if (operation.type === 'surface.publish' || operation.type === 'surface.settled') {
    if (frame.threadId && frame.threadId !== operation.snapshot?.threadId) throw protocolError()
    installRemoteProjection(state, operation.snapshot, { merge: true })
    if (operation.type === 'surface.settled') retirePreview(state, frame)
    return
  }
  if (frame.threadGeneration !== undefined && frame.threadGeneration > state.threadGeneration) {
    state.surfaces.clear(); state.messages.clear(); state.retired.clear(); state.deletedMessageIds.clear()
    state.latestSnapshot = null
    state.threadGeneration = frame.threadGeneration
  }
  if (state.retired.get(frame.surfaceId) === frame.generation) return
  let current = state.surfaces.get(frame.surfaceId)
  if (current && current.generation !== frame.generation) {
    if (operation.type !== 'surface.open') { state.needsRefresh = true; return }
    current = null
  }
  if (current && (current.operationIds.has(frame.operationId) || frame.sequence <= current.sequence)) return
  if (operation.type === 'surface.dispose') { retirePreview(state, frame); return }
  if (current && frame.sequence !== current.sequence + 1) {
    state.needsRefresh = true
    // 出现缺帧时只接受带完整服务端描述的 commit，其他增量不拼成貌似完整的内容。
    if (operation.type !== 'surface.commit') return
  }
  if (!current && operation.type !== 'surface.open' && operation.type !== 'surface.commit') { state.needsRefresh = true; return }
  let surface
  if (operation.type === 'surface.open') {
    surface = descriptorView({ surfaceId: frame.surfaceId, generation: frame.generation, threadId: operation.threadId, principalId: operation.principalId,
      executionId: frame.executionId, pairId: operation.pairId, threadGeneration: frame.threadGeneration, processCollapsed: operation.processCollapsed === true,
      state: 'open', nodes: operation.nodes || [], sequence: frame.sequence, revision: frame.revision })
  } else if (operation.type === 'surface.commit') {
    surface = descriptorView(operation.surface)
    if (!['committed', 'failed'].includes(surface.state) || (current && (current.threadId !== surface.threadId || current.principalId !== surface.principalId))) throw protocolError()
    if (operation.snapshot) installRemoteProjection(state, operation.snapshot, { merge: true })
    if (state.deletedMessageIds.has(surface.messageId)) {
      retirePreview(state, frame)
      return
    }
    if (operation.message) {
      const previous = state.messages.get(operation.message.messageId)
      if (!previous || (operation.message.revision || 0) >= (previous.revision || 0)) state.messages.set(operation.message.messageId, operation.message)
    }
    // 流式预览与持久消息使用不同身份；最终描述的序号、版本不可被预览帧覆盖。
    if (frame.surfaceId !== surface.surfaceId) {
      retirePreview(state, frame)
    }
    const committed = state.surfaces.get(surface.surfaceId)
    if (!committed || committed.revision <= surface.revision) state.surfaces.set(surface.surfaceId, surface)
    if (state.surfaces.size > 500) { state.surfaces.delete(state.surfaces.keys().next().value); state.needsRefresh = true }
    return
  } else {
    // 同一代次共用有界去重集合；帧完整应用后才登记身份。
    surface = { ...current, nodes: current.nodes.slice() }
    // 准备阶段可先打开预览，后续帧才带上对应的执行标识。
    if (!surface.executionId && frame.executionId) surface.executionId = frame.executionId
    const existing = surface.nodes.find(node => node.nodeId === operation.nodeId)
    if (operation.type === 'surface.append-text') {
      if (typeof operation.delta !== 'string') throw protocolError()
      const source = (existing?.props.source || '') + operation.delta
      if (source.length > 2 * 1024 * 1024) throw protocolError()
      upsert(surface, { ...(existing || { nodeId: operation.nodeId, kind: 'markdown', lifecycle: 'stable' }), revision: frame.revision,
        props: { ...(existing?.props || { phase: 'preview' }), source } })
    } else if (operation.type === 'surface.append-tool-arguments') {
      if (!existing || existing.kind !== 'tool-call') { state.needsRefresh = true; return }
      const combined = (existing.props.args || '') + (operation.argumentsDelta || '')
      const args = combined.slice(0, 64000)
      upsert(surface, { ...existing, revision: frame.revision, props: { ...existing.props, name: (existing.props.name || '') + (operation.nameDelta || ''),
        args, argsPreview: args, receivedChars: operation.receivedChars, previewTruncated: existing.props.previewTruncated || operation.previewTruncated || combined.length > 64000 } })
    } else if (operation.type === 'surface.upsert-node') {
      const previous = surface.nodes.find(node => node.nodeId === operation.node?.nodeId)
      upsert(surface, { ...operation.node, props: { ...previous?.props, ...operation.node?.props } })
    } else if (operation.type === 'surface.patch-node') {
      if (!existing) { state.needsRefresh = true; return }
      upsert(surface, { ...existing, revision: frame.revision, props: { ...existing.props, ...operation.patch } })
    } else if (operation.type === 'surface.fail') {
      surface.state = 'failed'
      surface.nodes = surface.nodes.filter(node => node.kind !== 'status').map(node => node.kind === 'tool-call' && !['completed', 'failed'].includes(node.props.state)
        ? { ...node, props: { ...node.props, state: 'failed' } } : node)
      upsert(surface, { nodeId: `${surface.surfaceId}:error`, kind: 'error', revision: frame.revision, lifecycle: 'stable', props: { code: operation.code, message: operation.message } })
    }
  }
  surface.sequence = frame.sequence
  surface.revision = frame.revision
  surface.operationIds.add(frame.operationId)
  if (surface.operationIds.size > 2048) surface.operationIds.delete(surface.operationIds.values().next().value)
  state.surfaces.set(frame.surfaceId, surface)
  if (state.surfaces.size > 500) { state.surfaces.delete(state.surfaces.keys().next().value); state.needsRefresh = true }
}
