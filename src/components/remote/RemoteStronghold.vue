<template>
  <section class="phase2 phase-rooms" :class="{ 'is-in-room': current }">
    <RemoteFeedback v-if="active && !operation" :message="error" /><RemoteFeedback v-if="active" :message="notice" tone="success" /><RemoteFeedback v-if="active" :message="storageError" />
    <template v-if="!current">
      <section class="phase-room-overview" data-ui-tone="mint">
        <RemoteIcon name="home" />
        <div>
          <h2>{{ selectedFacility?.name || t('我的据点') }}</h2>
          <p>{{ selectedFacility?.description || t('{0} 个房间', [facilityRooms.length]) }}</p>
        </div>
        <div v-if="presentAgentIds.length" class="chromatic-room-presence">
          <RemoteAvatar v-for="id in presentAgentIds" :key="id" :id="id" :label="agentName(id)" fit="cover" />
        </div>
      </section>
      <RemoteSelect v-if="facilities.length > 1" v-model="facilityId" :label="t('选择据点')" :options="facilities.map(item => ({ value: String(item.id), label: item.name }))" :disabled="busy" />
      <label class="phase-search"><RemoteIcon name="search" /><input v-model="search" :placeholder="t('查找房间')" :aria-label="t('查找房间')" /></label>
      <h3 class="phase-section-title"><RemoteIcon name="home" />{{ t('房间') }}<button type="button" class="room-text-button" :disabled="busy || uncertain" @click="configure(facilities.length ? 'create' : 'facility')"><RemoteIcon name="plus" />{{ t(facilities.length ? '新房间' : '请先创建一个据点') }}</button></h3>
      <div class="phase-room-grid"><button v-for="room in visibleRooms" :key="room.id" class="phase-room-tile" data-ui-tone="mint" :disabled="busy" @click="enter(room)"><span class="chromatic-room-thumbnail"><img v-if="roomPicture(room.name)" :src="roomPicture(room.name)" alt="" width="54" height="57" loading="lazy" decoding="async" /><RemoteIcon v-else name="home" /></span><span class="chromatic-room-copy"><strong>{{ room.name }}</strong><span class="chromatic-room-description">{{ room.description || t('进入群聊') }}</span><span class="phase-room-avatars"><RemoteAvatar v-for="id in (room.agents || []).slice(0, 3)" :key="id" :id="id" :label="agentName(id)" fit="cover" /><small>{{ room.agents?.length ? t('{0} 位角色在场', [room.agents.length]) : t('暂时无人') }}</small></span></span><RemoteIcon name="next" /></button></div>
      <p v-if="!visibleRooms.length && !busy" class="phase-empty">{{ t('没有找到对应内容') }}</p><button v-if="!rooms.length && !busy" class="room-secondary-button" @click="configure(facilities.length ? 'create' : 'facility')"><RemoteIcon name="plus" />{{ t('创建房间') }}</button>
      <details class="phase-fold"><summary><RemoteIcon name="shield" />{{ t('设施与管家') }}<RemoteIcon name="down" /></summary><div class="remote-purpose-actions"><RemoteAction icon="plus" :disabled="busy || uncertain" @click="configure('facility')">{{ t('创建设施') }}</RemoteAction><RemoteAction icon="settings" :disabled="busy || uncertain" @click="configure('butler')">{{ t('管家设置') }}</RemoteAction><RemoteAction icon="refresh" :disabled="busy" @click="run(load)">{{ t('刷新') }}</RemoteAction></div></details>
    </template>
    <template v-else>
      <div class="phase-room-stage">
        <header class="phase-room-heading room-conversation-bar">
          <button type="button" class="chat-float-circle" :aria-label="t('返回')" :disabled="busy" @click="exitRoom"><RemoteIcon name="back" /></button>
          <button type="button" class="chat-side-title" @click="operation = round && !round.completed ? 'round' : 'members'">
            <img v-if="roomPicture(current.name)" :src="roomPicture(current.name)" alt="" />
            <RemoteIcon v-else name="home" />
            <span><strong>{{ current.name }}</strong>
              <small><RemoteIcon name="people" />{{ round && !round.completed ? roundLabel : t('{0} 位角色在场', [members.length]) }}<RemoteIcon name="down" /></small>
            </span>
          </button>
          <button type="button" class="chat-float-action room-weather" :aria-label="t('房间环境')" :disabled="busy || uncertain" :title="environment.slice(0, 2).map(item => item[1]).join(' · ')" @click="configure('environment')"><RemoteIcon name="sun" /></button>
          <button type="button" class="chat-float-action" :aria-label="t('房间设置')" @click="operation = 'members'"><RemoteIcon name="more" /></button>
        </header>
        <RemoteFeedback v-if="active" :message="uncertain ? t('发送结果待确认') : ''" :action-label="t('去核对')" @action="$emit('pending')" />
        <div ref="history" class="phase-room-history" style="overflow-anchor: none" @scroll.passive="savePosition">
          <p v-if="loadingRoom && !projection" class="phase-empty" role="status">{{ t('正在读取…') }}</p>
          <p v-else-if="!rows.length" class="phase-empty">{{ t(members.length ? '这里还没有消息' : '先邀请角色进来，就能一起聊天。') }}<button v-if="!members.length" class="room-text-button" @click="configure('member')">{{ t('邀请角色') }}</button></p>
          <article v-for="row in rows" :key="row.message.messageId" :data-chat-message="row.message.messageId" class="phase-group-message" :class="{ mine: isOwnGroupMessage(row.message), system: row.message.role === 'system' && !isOwnGroupMessage(row.message) }">
            <RemoteAvatar v-if="!isOwnGroupMessage(row.message) && row.message.role === 'assistant'" :id="row.message.senderId" :label="agentName(row.message.senderId)" fit="cover" />
            <div>
              <header v-if="!isOwnGroupMessage(row.message)"><strong>{{ agentName(row.message.senderId) }}</strong><time>{{ time(row.message.timestamp) }}</time></header>
              <div class="phase-group-bubble" v-bind="bubbleBindings(row)" :class="{ 'is-pressing': pressingSurfaceId === messageKey(row), 'is-menu-target': bubbleMenu.open && messageKey(bubbleMenu.row) === messageKey(row) }"><RemoteSurface v-if="row.surface" :surface="row.surface" :minimal="row.message.role === 'assistant'" :disabled="!online || !active" @resource="$emit('resource', $event)" @updated="refreshProjection" @resize="followLatest" /><RemoteRichText v-else :source="row.message.content || ''" :node-id="'room-message-' + row.message.messageId" @resource="$emit('resource', $event)" @resize="followLatest" /></div>
              <footer v-if="row.message.role === 'user'" class="phase-group-mine-meta"><time>{{ time(row.message.timestamp) }}</time><button type="button" class="phase-group-more-btn" :aria-label="t('消息操作')" @click="openMessageMenu($event, row)"><RemoteIcon name="more" /></button></footer>
            </div>
          </article>
          <button v-if="round && (!round.completed || failedRound)" type="button" class="room-round-status" :class="{ 'has-failure': failedRound }" @click="operation = 'round'">
            <RemoteIcon :name="failedRound ? 'alert' : 'people'" /><span>{{ failedRound && round.completed ? t('部分角色回复失败') : roundLabel }}</span>
            <small>{{ round.agents.filter(agent => ['completed', 'failed'].includes(agent.status)).length }} / {{ round.agents.length }}</small><RemoteIcon name="next" />
          </button>
          <article v-for="agent in draftReplies" :key="agent.id" :data-chat-message="`draft:${agent.id}`" class="phase-group-message"><RemoteAvatar :id="agent.id" :label="agentName(agent.id)" fit="cover" /><div><header><strong>{{ agentName(agent.id) }}</strong><small>{{ t(agent.status === 'failed' ? '回复失败' : agent.status === 'completed' ? '接话结束' : '正在回复') }}</small></header><div class="phase-group-bubble"><RemoteStreamText :source="agent.draft" :active="agent.status === 'streaming'" @resource="$emit('resource', $event)" @resize="followLatest" /></div></div></article>
        </div>
        <Transition name="soft-float"><button v-if="!atEnd" class="phase-room-latest" @click="jumpLatest"><RemoteIcon name="down" />{{ t('回到最新') }}</button></Transition>
      </div>
      <form class="phase-group-composer" @submit.prevent="send">
        <button v-if="!enabledMembers.length && !loadingRoom" type="button" class="room-invite-action" :disabled="busy || uncertain || !online" @click="configure('member')"><RemoteIcon name="plus" />{{ t('邀请角色') }}</button>
        <template v-else>
          <div v-if="quotePrefix" class="chat-quoted-draft">
            <RemoteIcon name="quote" /><span>{{ quotePrefix.slice(2).trim() }}</span>
            <button type="button" :disabled="busy || loadingRoom" :aria-label="t('取消引用')" @click="clearQuote"><RemoteIcon name="close" /></button>
          </div>
          <div v-if="mention" class="room-recipient">
            <button type="button" :disabled="busy || loadingRoom" @click="operation = 'mention'">@ {{ activeMentionLabel }}</button>
            <button type="button" :disabled="busy || loadingRoom" :aria-label="t('取消提及')" @click="selectMention('')"><RemoteIcon name="close" /></button>
          </div>
          <div class="phase-compose-line">
            <button type="button" class="phase-mention-trigger" :class="{ 'is-active': !!mention }" aria-haspopup="dialog" :aria-expanded="operation === 'mention'" :aria-label="t('选择回复对象：{0}', [activeMentionLabel])" :disabled="busy || loadingRoom" @click="operation = 'mention'"><RemoteIcon name="at" /></button>
            <textarea ref="composer" v-model="draftText" rows="1" :maxlength="16000 - quotePrefix.length" :placeholder="t('和大家说点什么…')" :aria-label="t('群聊')" :disabled="busy || loadingRoom || !online" @input="editDraft" @keydown="composeKey" />
            <button class="phase-group-send" type="submit" :aria-label="t('发送')" :disabled="busy || loadingRoom || !online || uncertain || !enabledMembers.length || !draftText.trim()"><RemoteIcon name="send" /></button>
          </div>
        </template>
      </form>
    </template>
    <RemoteBubbleMenu :open="bubbleMenu.open" :anchor="bubbleMenu.anchor" :items="messageActions" @close="closeBubbleMenu" @select="handleMessageAction" />
    <RoomDrawer v-if="operation" :variant="operation === 'members' ? 'page' : 'default'" :title="t(titles[operation] || '房间设置')" :busy="busy" :before-close="beforeCloseOperation" @close="operation = null"><RemoteFeedback :message="error" />
      <template v-if="operation === 'detail'">
        <template v-if="detailRow">
          <p class="remote-help">{{ agentName(detailRow.message.senderId) }} · {{ time(detailRow.message.timestamp) }}</p>
          <div v-if="detailRow.surface" class="chat-detail-process">
            <RemoteSurface :surface="detailRow.surface" process-only :disabled="!online || !active" @resource="$emit('resource', $event)" />
          </div>
          <div class="chat-detail-selectable">{{ rowCopyText(detailRow) }}</div>
        </template>
        <p v-else class="room-empty">{{ t('没有找到对应内容') }}</p>
      </template>
      <div v-else-if="operation === 'mention'" class="room-people-list">
        <button v-for="item in mentionOptions" :key="item.value" type="button" :aria-pressed="mention === item.value" :disabled="busy || loadingRoom" @click="selectMention(item.value)">
          <RemoteAvatar v-if="item.value && item.value !== '@all'" :id="item.value" :label="item.label" fit="cover" />
          <RemoteIcon v-else :name="item.value === '@all' ? 'people' : 'chat'" />
          <span>{{ item.label }}</span><RemoteIcon v-if="mention === item.value" name="check" />
        </button>
      </div>
      <div v-else-if="operation === 'round'" class="room-people-list">
        <div v-for="agent in round?.agents" :key="agent.id" :data-state="agent.status">
          <RemoteAvatar :id="agent.id" :label="agentName(agent.id)" fit="cover" />
          <span>{{ agentName(agent.id) }}</span>
          <small>{{ t(agent.status === 'queued' ? '准备接话' : agent.status === 'tool' ? '正在使用工具' : agent.status === 'completed' ? '接话结束' : agent.status === 'failed' ? '回复失败' : '正在回复') }}</small>
        </div>
        <p v-if="!round?.agents.length" class="remote-help">{{ t(round ? '准备接话' : '接话结束') }}</p>
      </div>
      <template v-else-if="operation === 'members' && current">
        <div class="room-profile">
          <img v-if="roomPicture(current.name)" :src="roomPicture(current.name)" alt="" />
          <RemoteIcon v-else name="home" />
          <div><strong>{{ current.name }}</strong><small>{{ current.description || t('{0} 位角色在场', [members.length]) }}</small></div>
        </div>
        <h3 class="room-member-title">{{ t('房间里的大家') }} · {{ members.length }}</h3>
        <div class="room-member-grid">
          <button v-for="member in members" :key="member.agentId" type="button" :disabled="!enabledMembers.includes(member)" :aria-label="t('选择回复对象：{0}', [agentName(member.agentId)])" @click="selectMention(member.agentId)">
            <RemoteAvatar :id="member.agentId" :label="agentName(member.agentId)" fit="cover" /><span>{{ agentName(member.agentId) }}</span>
          </button>
          <button type="button" :disabled="busy || uncertain" @click="configure('member')"><RemoteIcon name="plus" /><span>{{ t('邀请角色') }}</span></button>
        </div>
        <div class="conversation-actions room-settings-actions">
          <button v-for="item in roomActions" :key="item.key" type="button" :data-ui-tone="item.tone" :disabled="busy || uncertain" @click="configure(item.key)">
            <RemoteIcon :name="item.icon" /><span>{{ t(titles[item.key]) }}</span><RemoteIcon name="next" />
          </button>
        </div>
      </template>
      <form v-else @submit.prevent="submit"><p v-if="operation === 'member'" class="remote-help">{{ t('角色会移动到当前房间。') }}</p><p v-if="['delete', 'delete_message'].includes(operation)" class="remote-operation-scope">{{ t(operation === 'delete' ? '确认删除此房间及其聊天记录？' : '删除这轮用户发言及关联回复。') }}</p><RemoteFormSections v-model="form" kind="rooms" :fields="fields" :disabled="busy" /><RemoteAction :icon="operation.startsWith('delete') ? 'trash' : 'check'" :tone="operation.startsWith('delete') ? 'danger' : 'primary'" type="submit" :disabled="busy || uncertain || operation === 'member' && !form.agentId">{{ t(operation.startsWith('delete') ? '确认删除' : '保存') }}</RemoteAction></form>
    </RoomDrawer>
    <RoomDrawer v-if="discardOperation" :title="t('修改还没有保存')" @close="cancelDiscard"><p>{{ t('离开后，这次未保存的修改会丢失。') }}</p><div class="remote-purpose-actions"><RemoteAction @click="cancelDiscard">{{ t('继续编辑') }}</RemoteAction><RemoteAction tone="danger" @click="operation = null; discardOperation = false; decide?.(true)">{{ t('放弃修改') }}</RemoteAction></div></RoomDrawer>
  </section>
</template>
<script setup>
import { computed, inject, ref, shallowRef, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useMeasuredTextarea } from '../../composables/useMeasuredTextarea'
import { rowCopyText, useMessageBubble, useQuotedDraft } from '../../composables/useMessageBubble'
import RemoteBubbleMenu from './RemoteBubbleMenu.vue'
import { useChatScroll } from '../../composables/useChatScroll'
import RemoteFeedback from './RemoteFeedback.vue'
import RemoteIcon from './RemoteIcon.vue'
import RemoteAvatar from './RemoteAvatar.vue'
import RemoteSurface from './RemoteSurface.vue'
import RemoteRichText from './RemoteRichText.vue'
import RemoteStreamText from './RemoteStreamText.vue'
import RemoteAction from './RemoteAction.vue'
import RemoteSelect from './RemoteSelect.vue'
import RemoteFormSections from './RemoteFormSections.vue'
import { REMOTE_THEME } from '../../services/remoteTheme'
import RoomDrawer from '../companion/RoomDrawer.vue'
import { field, inferFields } from '../../services/remoteManagement'
import { readPresentation, writePresentation } from '../../services/remotePresentation'
import { remoteClient } from '../../services/remote'
import { remoteState, remotePendingRequests } from '../../stores/remote'
import { useRemoteManagement } from '../../composables/useRemoteManagement'
import { t, remoteDate } from '../../i18n/remote'
const props = defineProps({ agentId: String, active: { type: Boolean, default: true } })
const emit = defineEmits(['pending', 'resource', 'room-change'])
const { token, read, write, run, guard, busy, writing, error, unresolved } = useRemoteManagement()
const rooms = ref([]), facilities = ref([]), current = ref(null), projection = shallowRef(null), facilityId = ref(''), search = ref(''), message = ref(''), mention = ref(''), operation = ref(null), form = ref(/** @type {import('../../types/ui').DataRecord} */ ({})), baseline = ref('{}'), deleting = ref(''), discardOperation = ref(false), loadingRoom = ref(false), notice = ref(''), storageError = ref(''), history = ref(null), composer = ref(null), atEnd = ref(true), round = ref(null)
const { bubbleMenu, bubbleBindings, pressingSurfaceId, closeBubbleMenu, openBubbleMenuFor, messageKey } = useMessageBubble()
const { quotePrefix, draftText, clearQuote, addQuote } = useQuotedDraft(message, 16000, editDraft)
const resizeComposer = useMeasuredTextarea(composer, () => draftText.value, 100)
const chatScroll = useChatScroll(history, atEnd, () => props.active && !loadingRoom.value)
let disposed = false, timer = null, saveTimer = null, reading = false, roomVersion = 0, projectionRequest = 0, draftRequestId = null, stopEvents = null, frame = null, events = [], decide = null, refreshing = false
const online = computed(() => remoteState.connection === 'online')
const selectedFacility = computed(() => facilities.value.find(item => String(item.id) === facilityId.value))
const facilityRooms = computed(() => rooms.value.filter(room => !facilityId.value || String(room.facilityId) === facilityId.value))
const visibleRooms = computed(() => facilityRooms.value.filter(room => `${room.name} ${room.description || ''}`.toLowerCase().includes(search.value.trim().toLowerCase())))
const theme = inject(REMOTE_THEME, null)
const roomPictures = { '客厅': ['sunlit-room.png', 'pero-night-room.png'], '卧室': ['nana-day-room.png', 'moonlit-room.png'], '书房': ['pero-twilight-room.png', 'nana-twilight-room.png'] }
function roomPicture(name) {
  if (!Object.hasOwn(roomPictures, name)) return ''
  return '/companion/' + roomPictures[name][theme?.value.mode === 'dark' ? 1 : 0]
}
const presentAgentIds = computed(() => [...new Set(facilityRooms.value.flatMap(room => room.agents || []))].slice(0, 3))
const members = computed(() => projection.value?.members || [])
const enabledMembers = computed(() => members.value.filter(member => remoteState.agents.some(agent => agent.id === member.agentId && agent.isEnabled !== false)))
const uncertain = computed(() => unresolved.value || [...remotePendingRequests.values()].some(item => item.state === 'unknown' && item.context?.operation === 'rooms.message' && String(item.context.id) === String(current.value?.id)))
const environment = computed(() => { try { const value = current.value?.environmentJson ? JSON.parse(current.value.environmentJson) : {}; return Object.entries(value).filter(([, value]) => ['string', 'number', 'boolean'].includes(typeof value)) } catch { return [] } })
const rows = computed(() => { const surfaces = new Map((projection.value?.surfaces || []).map(surface => [surface.surfaceId, surface])); return (projection.value?.messages || []).map(message => ({ message, surface: surfaces.get(message.surfaceId) })) })
const detailId = ref(null)
const detailRow = computed(() => rows.value.find(row => row.message.messageId === detailId.value))
const messageActions = computed(() => {
  const row = bubbleMenu.row
  if (!row) return []
  const items = []
  if (rowCopyText(row).trim()) {
    items.push({ id: 'copy', label: t('复制'), icon: 'copy' })
    items.push({ id: 'quote', label: t('引用'), icon: 'quote', disabled: busy.value || loadingRoom.value || !enabledMembers.value.length })
  }
  items.push({ id: 'detail', label: t('查看详情'), icon: 'detail' })
  if (row.message.role === 'user') items.push({ id: 'rewind', label: t('删除这轮群聊'), icon: 'trash', danger: true, disabled: busy.value || uncertain.value || !online.value })
  return items
})
function openMessageMenu(event, row) {
  const bubble = event.currentTarget.closest('.phase-group-message')?.querySelector('.phase-group-bubble')
  openBubbleMenuFor(row, { rect: (bubble || event.currentTarget).getBoundingClientRect() })
}
async function handleMessageAction(id) {
  const row = rows.value.find(item => item.message.messageId === bubbleMenu.row?.message.messageId)
  closeBubbleMenu()
  if (!row) return
  if (id === 'detail') { detailId.value = row.message.messageId; operation.value = 'detail' }
  if (id === 'copy') {
    const version = roomVersion
    notice.value = ''
    try {
      await navigator.clipboard.writeText(rowCopyText(row))
      if (!disposed && version === roomVersion && props.active) notice.value = t('已复制')
    }
    catch {
      if (disposed || version !== roomVersion || !props.active) return
      error.value = t('暂时没能复制，请长按文字复制。')
      detailId.value = row.message.messageId
      operation.value = 'detail'
    }
  }
  if (id === 'quote' && !busy.value && !loadingRoom.value) {
    if (!addQuote(row)) { error.value = t('输入过长，无法添加引用'); return }
    nextTick(() => composer.value?.focus())
  }
  if (id === 'rewind' && row.message.role === 'user' && !uncertain.value && online.value) {
    deleting.value = row.message.messageId
    configure('delete_message')
  }
}
const mentionOptions = computed(() => [{ value: '', label: t('自动选择') }, { value: '@all', label: t('全体成员') }, ...enabledMembers.value.map(member => ({ value: member.agentId, label: agentName(member.agentId) }))])
const activeMentionLabel = computed(() => mentionOptions.value.find(item => item.value === mention.value)?.label || t('自动选择'))
function isOwnGroupMessage(msg) { return msg?.role === 'user' || msg?.senderId === 'user' }
function selectMention(value) {
  if (!mentionOptions.value.some(item => item.value === value)) return
  mention.value = value
  operation.value = null
  queueSave()
  nextTick(() => composer.value?.focus())
}
function composeKey(event) { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && !('ontouchstart' in window)) { event.preventDefault(); send() } }
const roundLabel = computed(() => { if (round.value?.completed) return t('接话结束'); const active = round.value?.agents.find(agent => ['streaming', 'tool'].includes(agent.status)); return active ? `${agentName(active.id)} · ${t(active.status === 'tool' ? '正在使用工具' : '正在回复')}` : t('准备接话') })
const draftReplies = computed(() => (round.value?.agents || []).filter(agent => agent.draft && !projection.value?.messages?.some(message => message.role === 'assistant' && message.senderId === agent.id && message.pairId === round.value.pairId)))
const titles = { detail: '消息详情', create: '创建房间', facility: '创建设施', edit: '房间资料', member: '邀请角色', environment: '房间环境', command: '管家指令', butler: '管家设置', members: '房间设置', mention: '选择对话对象', round: '接话进度', delete: '删除房间', delete_message: '删除这轮群聊' }
const roomActions = [
  { key: 'edit', icon: 'edit', tone: 'blue' },
  { key: 'environment', icon: 'sun', tone: 'amber' },
  { key: 'command', icon: 'send', tone: 'violet' },
  { key: 'delete', icon: 'trash', tone: 'danger' },
]
const failedRound = computed(() => round.value?.agents.some(agent => agent.status === 'failed'))
const fields = computed(() => operation.value === 'create' ? [field('facilityId', 'number', { translateChoices: false, label: t('选择据点'), choices: facilities.value.map(item => ({ value: item.id, label: item.name })) }), field('name', 'text', { required: true, label: t('房间名称') }), field('description', 'long', { label: t('一句话介绍') })] : operation.value === 'member' ? [field('agentId', 'text', { translateChoices: false, label: t('选择角色'), choices: remoteState.agents.filter(item => !item.isUser && item.isEnabled !== false && !members.value.some(member => member.agentId === item.id)).map(item => ({ value: item.id, label: item.name })) })] : inferFields(form.value))
const hasChanges = computed(() => !!operation.value && !['members', 'mention', 'round', 'detail'].includes(operation.value) && JSON.stringify(form.value) !== baseline.value)
watch(() => current.value?.id, value => {
  closeBubbleMenu()
  detailId.value = null
  if (!value) operation.value = null
  emit('room-change', value || null)
})
function agentName(id) {
  if (id === 'butler') return t('管家')
  if (id === 'user') return t('你')
  return remoteState.agents.find(item => item.id === id)?.name || id || t('角色')
}
function time(value) { return remoteDate(value, { hour: '2-digit', minute: '2-digit' }) }
function snapshot() { return { draft: message.value, mention: mention.value, offset: Math.max(0, history.value?.scrollTop || 0), atEnd: atEnd.value, sendRequestId: draftRequestId } }
async function persistDraft() { clearTimeout(saveTimer); if (!current.value || loadingRoom.value) return; const id = String(current.value.id), value = snapshot(); try { await writePresentation({ kind: 'room', roomId: id }, value, token); if (!disposed) storageError.value = '' } catch (failure) { if (!disposed) { storageError.value = failure.message; throw failure } } }
function queueSave() { clearTimeout(saveTimer); saveTimer = setTimeout(() => persistDraft().catch(() => {}), 300) }
function editDraft() { draftRequestId = null; queueSave(); resizeComposer() }
function savePosition() { if (bubbleMenu.open || pressingSurfaceId.value != null) closeBubbleMenu(); if (history.value) { chatScroll.capture(); queueSave() } }
function followLatest() { chatScroll.refresh() }
function jumpLatest() { atEnd.value = true; followLatest() }
function cancelDiscard() { discardOperation.value = false; decide?.(false); decide = null }
async function prepareLeave() { if (writing.value) throw new Error(t('正在处理，请稍后再试。')); if (hasChanges.value) { discardOperation.value = true; const approved = await new Promise(resolve => { decide = resolve }); decide = null; if (!approved) throw Object.assign(new Error(''), { code: 'UI_CANCELLED' }) }; await persistDraft() }
function beforeCloseOperation() { if (hasChanges.value) { discardOperation.value = true; return false }; return true }
async function exitRoom() { try { await prepareLeave(); operation.value = null; current.value = null; projection.value = null; round.value = null; roomVersion++ } catch (failure) { if (failure.code !== 'UI_CANCELLED') error.value = failure.message } }
defineExpose({ busy, hasChanges, prepareLeave, back: () => bubbleMenu.open ? closeBubbleMenu() : exitRoom(), enter, current, configure })
async function load() { const [allRooms, allFacilities] = await Promise.all([read('rooms.list'), read('facilities.list')]); rooms.value = Array.isArray(allRooms) ? allRooms : []; facilities.value = Array.isArray(allFacilities) ? allFacilities : []; if (!facilities.value.some(item => String(item.id) === facilityId.value)) facilityId.value = String(facilities.value[0]?.id || ''); if (current.value) { const room = rooms.value.find(item => String(item.id) === String(current.value.id)); if (!room) { current.value = null; projection.value = null; round.value = null; roomVersion++ } else current.value = room } }
async function loadRoom() {
  if (!current.value || !props.active || document.hidden) return
  const id = String(current.value.id), version = roomVersion, request = ++projectionRequest
  const value = await read('rooms.projection', { id, params: { limit: 100 } })
  if (!value || value.protocolVersion !== 1 || String(value.roomId) !== id || !Array.isArray(value.messages) || !Array.isArray(value.members) || !Array.isArray(value.surfaces)) throw new Error(t('暂时没能读取，稍后再试。'))
  if (!props.active || request !== projectionRequest || version !== roomVersion || String(current.value?.id) !== id) return
  if (typeof value.roomName === 'string') current.value = { ...current.value, name: value.roomName }
  // 据点 revision 是末条消息编号，删除末轮后可能减小；只用请求顺序拦截迟到响应。
  // 工具状态也能在消息编号和正文不变时更新。
  const previous = projection.value
  if (previous && previous.revision === value.revision &&
    JSON.stringify(previous.messages) === JSON.stringify(value.messages) &&
    JSON.stringify(previous.members) === JSON.stringify(value.members) &&
    JSON.stringify(previous.surfaces) === JSON.stringify(value.surfaces)) return
  projection.value = value
  if (!mentionOptions.value.some(option => option.value === mention.value)) mention.value = ''
  await followLatest()
}
let refreshPending = false
async function refreshProjection() {
  if (disposed || !props.active || !current.value) return
  // 多位角色连续完成时，合并途中到达的刷新请求，补读最后一份记录。
  if (refreshing) { refreshPending = true; return }
  refreshing = true
  try { await loadRoom() }
  catch (failure) { if (!disposed && props.active) error.value = failure.message }
  finally {
    refreshing = false
    if (refreshPending) { refreshPending = false; refreshProjection() }
  }
}
async function enter(room) { await run(async () => { await persistDraft(); const version = ++roomVersion; clearTimeout(saveTimer); loadingRoom.value = true; current.value = room; projection.value = null; round.value = null; message.value = ''; mention.value = ''; draftRequestId = null; atEnd.value = true; try { const saved = await readPresentation({ kind: 'room', roomId: String(room.id) }, token); guard(); if (version !== roomVersion) return; message.value = saved?.draft || ''; mention.value = saved?.mention || ''; draftRequestId = saved?.sendRequestId || null; atEnd.value = saved?.atEnd !== false; await loadRoom(); await nextTick(); if (history.value && version === roomVersion) history.value.scrollTop = atEnd.value ? history.value.scrollHeight : saved?.offset || 0 } finally { if (version === roomVersion) loadingRoom.value = false } }) }
async function configure(op) { if (op === 'create' && !facilities.value.length) op = 'facility'; await run(async () => { if (op === 'butler') { const value = await read('butler.get'); form.value = { enabled: !!value.enabled } } else form.value = op === 'facility' ? { name: '', description: '' } : op === 'create' ? { facilityId: Number(facilityId.value || facilities.value[0]?.id), name: '', description: '' } : op === 'edit' ? { name: current.value.name, description: current.value.description || '' } : op === 'member' ? { agentId: '' } : op === 'environment' ? { key: '', value: '' } : op === 'command' ? { command: '' } : {}; baseline.value = JSON.stringify(form.value); operation.value = op }) }
async function submit() { let created; await run(async () => { notice.value = ''; const op = operation.value, id = String(current.value?.id || ''), map = { facility: 'facilities.create', create: 'rooms.create', edit: 'rooms.save', member: 'rooms.move', environment: 'rooms.environment', command: 'rooms.butler', butler: 'butler.save', delete: 'rooms.delete', delete_message: 'rooms.delete_message' }, body = { ...form.value }; if (op === 'member') body.roomId = current.value.id; if (['facility', 'create', 'edit'].includes(op) && !body.name?.trim()) throw new Error(t('请填写名称')); if (op === 'member' && !body.agentId) throw new Error(t('请选择角色')); const response = await write(map[op], { id: ['edit', 'environment', 'command', 'delete', 'delete_message'].includes(op) ? id : null, params: op === 'delete_message' ? { messageId: String(deleting.value) } : {}, body: Object.keys(body).length ? body : null }); if (op === 'delete') { await writePresentation({ kind: 'room', roomId: id }, null, token); current.value = null; projection.value = null; roomVersion++ }; operation.value = null; round.value = null; notice.value = op === 'command' && typeof response?.message === 'string' ? response.message : t('已保存'); if (op === 'facility' && response?.id) facilityId.value = String(response.id); await load(); await loadRoom(); if (op === 'create' && response?.id) created = rooms.value.find(room => String(room.id) === String(response.id)) }); if (created) await enter(created) }
async function send() {
  if (!online.value || !current.value || busy.value || loadingRoom.value || !draftText.value.trim() || uncertain.value || !enabledMembers.value.length) return
  await run(async () => {
    const id = String(current.value.id), version = roomVersion
    const body = { content: message.value, senderId: 'user', role: 'user', mentions: mention.value ? [mention.value] : [] }
    const requestId = crypto.randomUUID()
    draftRequestId = requestId
    await persistDraft()
    if (version !== roomVersion) return
    const result = await write('rooms.message', { id, requestId, body })
    if (version !== roomVersion) return
    message.value = ''
    mention.value = ''
    resizeComposer()
    draftRequestId = null
    atEnd.value = true
    if (result?.roundId && round.value?.id !== result.roundId) {
      const ids = result.agentIds || (result.agentId ? [result.agentId] : [])
      round.value = {
        id: result.roundId, pairId: result.pairId || result.roundId, completed: false,
        agents: ids.map(id => ({ id, status: 'queued', draft: '' })),
      }
    }
    await Promise.all([persistDraft(), loadRoom()])
  })
}
function applyEvent(payload) {
  if (!props.active || String(payload.roomId) !== String(current.value?.id) || !payload.roundId || String(payload.roundId).length > 300) return
  if (!round.value || round.value.id !== payload.roundId) round.value = { id: payload.roundId, pairId: payload.pairId || payload.roundId, completed: false, agents: [] }
  const value = round.value, action = payload.action
  if (payload.pairId) value.pairId = payload.pairId
  if (action === 'stronghold_round_started') {
    const ids = Array.isArray(payload.agentIds) ? payload.agentIds.slice(0, 100) : []
    if (ids.length) value.agents = ids.map(id => value.agents.find(agent => agent.id === id) || { id, status: 'queued', draft: '' })
  }
  else if (action === 'stronghold_round_completed') { value.completed = true; refreshProjection() }
  else if (typeof payload.agentId === 'string') {
    let agent = value.agents.find(item => item.id === payload.agentId)
    if (!agent && value.agents.length < 100) { agent = { id: payload.agentId, status: 'queued', draft: '' }; value.agents.push(agent) }
    if (!agent) return
    const states = { stronghold_agent_queued: 'queued', stronghold_agent_started: 'streaming', stronghold_agent_delta: 'streaming', stronghold_agent_tool_started: 'tool', stronghold_agent_tool_completed: 'streaming', stronghold_agent_completed: 'completed', stronghold_agent_failed: 'failed' }
    if (states[action]) agent.status = states[action]
    if (action === 'stronghold_agent_delta') agent.draft = (typeof payload.replace === 'string' ? payload.replace : agent.draft + String(payload.delta || '')).slice(-131072)
    if (['stronghold_agent_completed', 'stronghold_agent_failed'].includes(action)) refreshProjection()
  }
  followLatest()
}
async function poll() { clearTimeout(timer); if (disposed) return; if (props.active && !document.hidden && online.value && !busy.value && !reading) { reading = true; try { if (current.value) await loadRoom(); else await load() } catch (failure) { if (!disposed && props.active) error.value = failure.message } finally { reading = false } }; if (!disposed && props.active && !document.hidden) timer = setTimeout(poll, 10000) }
function visibility() { if (document.hidden) persistDraft().catch(() => {}); else if (props.active) { round.value = null; poll() } }
watch(() => props.active, active => { if (active) { round.value = null; poll() } else { closeBubbleMenu(); clearTimeout(timer); operation.value = null; error.value = ''; notice.value = ''; persistDraft().catch(() => {}) } })
watch(online, value => { round.value = null; if (value && props.active) poll() })
watch(uncertain, async (value, previous) => {
  if (value || !previous || !current.value || !draftRequestId) return
  const id = String(current.value.id), request = draftRequestId, version = roomVersion
  try { const saved = await readPresentation({ kind: 'room', roomId: id }, token); guard(); if (version === roomVersion && draftRequestId === request && saved && !saved.sendRequestId) { message.value = saved.draft || ''; draftRequestId = null } }
  catch (failure) { if (!disposed) storageError.value = failure.message }
})
onMounted(async () => {
  document.addEventListener('visibilitychange', visibility)
  await run(load)
  if (disposed) return
  try {
    const dispose = await remoteClient.listen(event => { if (!props.active || document.hidden || event.kind !== 'gateway') return; try { guard() } catch { return }; const payload = event.data?.payload; if (!payload?.action?.startsWith('stronghold_')) return; if (events.length >= 256) { events = []; refreshProjection(); return }; events.push(payload); if (frame == null) frame = requestAnimationFrame(() => { frame = null; const values = events; events = []; values.forEach(applyEvent) }) })
    if (disposed) dispose(); else stopEvents = dispose
  } catch { /* 实时监听不可用时，仍通过房间快照刷新消息。 */ }
  if (!disposed) poll()
})
onBeforeUnmount(() => { persistDraft().catch(() => {}); disposed = true; roomVersion++; clearTimeout(timer); clearTimeout(saveTimer); if (frame != null) cancelAnimationFrame(frame); stopEvents?.(); decide?.(false); document.removeEventListener('visibilitychange', visibility) })
</script>
