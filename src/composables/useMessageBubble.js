import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { interimNarrationIds } from '../services/remoteSurface'

// 仅引用正式正文，保留在文本草稿中，恢复后可直接编辑。
export function rowCopyText(row) {
  const nodes = row?.surface?.nodes || []
  const interim = interimNarrationIds(nodes, row?.surface?.processCollapsed)
  if (!interim.size && row?.message?.content) return row.message.content
  return nodes.filter(node => node.kind === 'markdown' && node.props?.source && !interim.has(node.nodeId))
    .map(node => node.props.source).join('\n\n')
}

export function useQuotedDraft(draft, limit, changed) {
  const quotePrefix = ref('')
  const draftText = computed({
    get: () => (draft.value || '').slice(quotePrefix.value.length),
    set: value => { draft.value = quotePrefix.value + value },
  })
  watch(draft, value => { if (!value?.startsWith(quotePrefix.value)) quotePrefix.value = '' }, { flush: 'sync' })
  function clearQuote() {
    const text = draftText.value
    quotePrefix.value = ''
    draft.value = text
    changed()
  }
  function addQuote(row) {
    const text = draftText.value
    const characters = Array.from(rowCopyText(row).trim().replace(/\s+/g, ' '))
    if (!characters.length) return false
    const prefix = `> ${characters.slice(0, 180).join('')}${characters.length > 180 ? '…' : ''}\n\n`
    if (prefix.length + text.length > limit) return false
    quotePrefix.value = prefix
    draft.value = prefix + text
    changed()
    return true
  }
  return { quotePrefix, draftText, clearQuote, addQuote }
}

// 私聊和据点的长按手势共用触摸取消、桌面右键与松手防误触处理。
export function useMessageBubble() {
  const pressingSurfaceId = ref(null)
  const bubbleMenu = reactive({ open: false, row: null, anchor: null })
  const messageKey = row => row?.surface?.surfaceId ?? row?.message?.messageId
  let longPressTimer = null, longPressOrigin = null, suppressNextBubbleClick = false, clickTimer = null
  function clearBubblePress() {
    clearTimeout(longPressTimer)
    longPressTimer = null
    longPressOrigin = null
    pressingSurfaceId.value = null
  }
  function openBubbleMenuFor(row, anchor) {
    bubbleMenu.row = row
    bubbleMenu.anchor = anchor
    bubbleMenu.open = true
  }
  function closeBubbleMenu() {
    clearBubblePress()
    bubbleMenu.open = false
    bubbleMenu.row = null
    bubbleMenu.anchor = null
  }
  function bubbleRectFromEvent(event) {
    const target = event.target?.closest?.('.remote-rich-text, .chat-process, .phase-group-bubble') || event.currentTarget?.querySelector?.('.remote-surface') || event.currentTarget
    return target?.getBoundingClientRect ? target.getBoundingClientRect() : null
  }
  function startBubblePress(x, y, rect, row) {
    clearBubblePress()
    longPressOrigin = { x, y }
    pressingSurfaceId.value = messageKey(row)
    longPressTimer = setTimeout(() => {
      longPressTimer = null
      pressingSurfaceId.value = null
      suppressNextBubbleClick = true
      clearTimeout(clickTimer)
      clickTimer = setTimeout(() => { suppressNextBubbleClick = false }, 420)
      if (navigator.vibrate) try { navigator.vibrate(10) } catch { /* 忽略不支持震动的环境。 */ }
      openBubbleMenuFor(row, { x: longPressOrigin?.x ?? x, y: longPressOrigin?.y ?? y, rect })
    }, 320)
  }
  function onBubbleTouchStart(event, row) {
    if (event.touches?.length !== 1) { clearBubblePress(); return }
    if (event.target?.closest?.('button, a, input, textarea, select, summary, audio, video, .remote-file-card, .remote-input-card')) return
    const touch = event.touches[0]
    startBubblePress(touch.clientX, touch.clientY, bubbleRectFromEvent(event), row)
  }
  function onBubbleTouchMove(event) {
    if (!longPressTimer || !longPressOrigin || !event.touches?.length) return
    const touch = event.touches[0]
    if (Math.hypot(touch.clientX - longPressOrigin.x, touch.clientY - longPressOrigin.y) > 12) clearBubblePress()
  }
  function onBubblePointerDown(event, row) {
    // 触摸端改由 touchstart 接管，避免 Android WebView 在长按途中触发 pointercancel 取消计时器。
    if (event.pointerType === 'touch') return
    if (event.button && event.button !== 0) return
    if (event.target?.closest?.('button, a, input, textarea, select, summary, audio, video, .remote-file-card, .remote-input-card')) return
    startBubblePress(event.clientX, event.clientY, bubbleRectFromEvent(event), row)
  }
  function onBubblePointerEnd(event) {
    if (event.pointerType !== 'touch') clearBubblePress()
  }
  function onBubblePointerMove(event) {
    if (event.pointerType === 'touch' || !longPressTimer || !longPressOrigin) return
    if (Math.hypot(event.clientX - longPressOrigin.x, event.clientY - longPressOrigin.y) > 12) clearBubblePress()
  }
  function onBubbleContextMenu(event, row) {
    if (event.target?.closest?.('input, textarea, select')) return
    const isTouchDevice = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches
    // 桌面端已选中局部文字时保留浏览器原生右键菜单；触摸端统一弹出气泡操作浮窗。
    if (!isTouchDevice && window.getSelection?.()?.toString()?.trim()) return
    event.preventDefault()
    clearBubblePress()
    if (bubbleMenu.open && messageKey(bubbleMenu.row) === messageKey(row)) return
    openBubbleMenuFor(row, { x: event.clientX, y: event.clientY, rect: bubbleRectFromEvent(event) })
  }
  function onBubbleClickCapture(event) {
    if (!suppressNextBubbleClick) return
    suppressNextBubbleClick = false
    event.preventDefault()
    event.stopPropagation()
  }
  function bubbleBindings(row) {
    return {
      onTouchstartPassive: event => onBubbleTouchStart(event, row),
      onTouchmovePassive: onBubbleTouchMove,
      onTouchend: clearBubblePress,
      onTouchcancel: clearBubblePress,
      onPointerdown: event => onBubblePointerDown(event, row),
      onPointermove: onBubblePointerMove,
      onPointerup: onBubblePointerEnd,
      onPointercancel: onBubblePointerEnd,
      onContextmenu: event => onBubbleContextMenu(event, row),
      onClickCapture: onBubbleClickCapture,
    }
  }
  onBeforeUnmount(() => { clearBubblePress(); clearTimeout(clickTimer) })
  return { bubbleMenu, bubbleBindings, pressingSurfaceId, closeBubbleMenu, openBubbleMenuFor, messageKey }
}
