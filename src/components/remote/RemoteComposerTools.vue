<template>
  <div ref="root" class="chat-composer-content">
    <button v-if="recovery" type="button" class="chat-recovery-chip" @click="recoveryOpen = true"><RemoteIcon name="refresh" /><span>{{ recovery.canRestore ? t('有一段输入可以恢复') : ['saved', 'ready'].includes(recovery.state) ? t('消息修改已保存') : t('上次回复需要确认') }}</span><RemoteIcon name="arrow" /></button>
    <Transition name="soft-popover">
      <section v-if="trayOpen" class="chat-composer-tray" :aria-label="t('更多输入选项')">
        <div class="chat-tray-pills">
          <RemoteModelControls compact :thread-id="threadId" :disabled="blocked || running" @changed="$emit('changed')" @capabilities="$emit('capabilities', $event)" @pending="$emit('pending')" @busy="$emit('busy', $event)" />
          <div class="chat-tray-pill-row" data-ui-tone="blue">
            <RemoteSelect compact :model-value="interactionMode || 'chat'" :label="t('对话模式')" :options="modeOptions" :disabled="modeDisabled" @update:model-value="$emit('interaction', $event)"><template #prefix><RemoteIcon :name="modeIcon" /></template></RemoteSelect>
            <button type="button" class="chat-context-meter" data-ui-tone="mint" :aria-label="t('查看上下文用量')" @click="trayOpen = false; budgetOpen = true"><RemoteIcon name="pulse" /><span>{{ budgetLabel }}</span><RemoteIcon name="next" /></button>
          </div>
        </div>
        <div class="chat-tray-grid">
          <button type="button" data-ui-tone="rose" :disabled="attachDisabled" @click="pick('attach')"><RemoteIcon name="image" /><span>{{ t('图片/文件') }}</span></button>
          <button type="button" data-ui-tone="blue" :disabled="blocked" @click="pick('settings')"><RemoteIcon name="tools" /><span>{{ t('会话设置') }}</span></button>
          <button type="button" data-ui-tone="amber" @click="pick('workbench')"><RemoteIcon name="folder" /><span>{{ t('工作台') }}</span></button>
          <button type="button" data-ui-tone="mint" :disabled="blocked || running" @click="pick('new-thread')"><RemoteIcon name="plus" /><span>{{ t('新建会话') }}</span></button>
          <button type="button" data-ui-tone="rose" :disabled="blocked" @click="pick('voice')"><RemoteIcon name="mic" /><span>{{ t('语音输入') }}</span></button>
          <button type="button" data-ui-tone="violet" @click="pick('image-mode')"><RemoteIcon name="tuning" /><span>{{ imageLabel || t('识图方式') }}</span></button>
          <button type="button" data-ui-tone="violet" :disabled="blocked" @click="trayOpen = false; answerPreferencesOpen = true"><RemoteIcon name="edit" /><span>{{ tr('预填充') }}</span></button>
          <button v-if="content" type="button" data-ui-tone="danger" @click="pick('clear')"><RemoteIcon name="close" /><span>{{ t('清空输入') }}</span></button>
          <button v-else type="button" data-ui-tone="blue" @click="pick('actions')"><RemoteIcon name="more" /><span>{{ t('会话操作') }}</span></button>
        </div>
      </section>
    </Transition>
    <slot />
    <RemoteAnswerPreferences v-if="answerPreferencesOpen" ref="answerPreferences" prefill-only @close="answerPreferencesOpen = false" @pending="$emit('pending')" />
    <RoomDrawer v-if="budgetOpen" :title="t('上下文用量')" @close="budgetOpen = false"><section class="chat-context-details">
      <template v-if="budget"><strong>{{ compact(budget.usedTokens) }}<small v-if="budget.maxInputTokens > 0"> / {{ compact(budget.maxInputTokens) }} Token</small></strong><progress v-if="budget.maxInputTokens > 0" :value="budget.usedTokens || 0" :max="budget.maxInputTokens" :aria-label="t('预计上下文占用')" /><p>{{ budget.maxInputTokens > 0 ? t('预计用量，实际使用可能略有变化。') : t('当前模型尚未设置上下文大小。') }}</p></template>
      <template v-else><p>{{ running ? t('角色正在回复，完成后会更新用量。') : blocked ? t('连接恢复后可以查看用量。') : t('暂时没有可用的估算。') }}</p><RemoteAction icon="refresh" :disabled="blocked || running" @click="loadBudget">{{ t('重新估算') }}</RemoteAction></template>
    </section></RoomDrawer>
    <RoomDrawer v-if="recoveryOpen && recovery" :title="t('继续上次的对话')" @close="recoveryOpen = false"><p class="remote-help">{{ recovery.canRestore ? t('上次重新生成没有完成，可以把原输入放回输入框。') : ['saved', 'ready'].includes(recovery.state) ? t('消息修改已经保存，还没有重新生成。') : t('先看看对应会话的回复，避免重复发送。') }}</p><RemoteFeedback :message="recoveryError" /><div class="remote-purpose-actions"><RemoteAction v-if="recovery.canRestore" icon="edit" tone="primary" @click="$emit('restore', recovery); recoveryOpen = false">{{ t('恢复输入') }}</RemoteAction><RemoteAction v-else-if="['saved', 'ready'].includes(recovery.state) || recovery.canDismiss" icon="check" @click="clearRecovery(); recoveryOpen = false">{{ t('知道了') }}</RemoteAction><RemoteAction v-else icon="bell" @click="$emit('pending'); recoveryOpen = false">{{ t('查看结果') }}</RemoteAction></div></RoomDrawer>
  </div>
</template>
<script setup>
import RemoteFeedback from './RemoteFeedback.vue'
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import RoomDrawer from '../companion/RoomDrawer.vue'
import RemoteSelect from './RemoteSelect.vue'
import RemoteModelControls from './RemoteModelControls.vue'
import RemoteIcon from './RemoteIcon.vue'
import RemoteAction from './RemoteAction.vue'
import RemoteAnswerPreferences from './RemoteAnswerPreferences.vue'
import { t } from '../../i18n/remote'
import { remoteClient } from '../../services/remote'
import { currentToken, assertToken, sameToken } from '../../stores/mode'

const props = defineProps({ threadId: String, agentId: String, content: String, blocked: Boolean, attachDisabled: Boolean, running: Boolean, modeDisabled: Boolean, interactionMode: String, imageLabel: String })
const emit = defineEmits(['attach', 'actions', 'interaction', 'image-mode', 'settings', 'voice', 'new-thread', 'clear', 'workbench', 'changed', 'capabilities', 'pending', 'restore', 'busy'])

const token = currentToken(), root = ref(null), budget = ref(null), budgetError = ref(''), budgetOpen = ref(false), trayOpen = ref(false), recovery = ref(null)
const recoveryOpen = ref(false)
const answerPreferencesOpen = ref(false), answerPreferences = ref(null)
const tr = source => t(source, [], 'answer-preferences')
const modeOptions = computed(() => [
  { value: 'solo', icon: 'heart', label: t('单聊', [], 'ui'), description: t('专注对话，角色直接回复') },
  { value: 'minimal', icon: 'leaf', label: t('极简'), description: t('轻量对话') },
  { value: 'chat', icon: 'chat', label: t('聊天'), description: t('日常交流') },
  { value: 'work', icon: 'code', label: t('工作'), description: t('处理任务与工具操作') },
])
const modeIcon = computed(() => modeOptions.value.find(option => option.value === props.interactionMode)?.icon || 'chat')
const budgetLabel = computed(() => budget.value?.maxInputTokens > 0 ? `${compact(budget.value.usedTokens)} / ${compact(budget.value.maxInputTokens)}` : props.running ? t('生成中') : t('上下文'))
let timer, request = 0, disposed = false

function compact(value) { if (!Number.isFinite(value)) return '—'; return value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value) }
function toggleTray() { trayOpen.value = !trayOpen.value }
function closeTray() { trayOpen.value = false }
function pick(event) { trayOpen.value = false; emit(event) }

// 仅在打开工具面板或查看上下文详情时估算 Token，避免日常打字产生无意义的后台请求。
async function loadBudget() {
  const serial = ++request, id = props.threadId
  if (props.blocked || props.running || document.hidden || !id || (!trayOpen.value && !budgetOpen.value)) return
  try { const { data } = await remoteClient.manage({ operation: 'thread.tokens', id, params: {}, body: { agentId: props.agentId, content: props.content || '' } }, { token }); assertToken(token, 'remote'); if (!disposed && serial === request && id === props.threadId) { budget.value = data; budgetError.value = '' } }
  catch (failure) { if (!disposed && serial === request) { budget.value = null; budgetError.value = failure.message } }
}
function schedule(delay = 240) { request++; clearTimeout(timer); if (props.blocked || props.running || (!trayOpen.value && !budgetOpen.value)) return; timer = setTimeout(loadBudget, delay) }
async function loadRecovery() { if (!props.threadId || props.blocked) return; const id = props.threadId; try { const { data } = await remoteClient.regenerationRecovery(id, token); if (!disposed && id === props.threadId) recovery.value = data } catch { /* 本机恢复记录不可用时不影响普通发送。 */ } }
const recoveryError = ref('')
async function clearRecovery() { if (!recovery.value) return; try { assertToken(token, 'remote'); await remoteClient.discardRegeneration(recovery.value.planId, token); if (!disposed) { recovery.value = null; recoveryError.value = '' } } catch (failure) { if (!disposed) recoveryError.value = failure.message } }
function refresh(event) { if (event?.detail && (!sameToken(event.detail.token, token) || event.detail.threadId && event.detail.threadId !== props.threadId)) return; schedule(); loadRecovery() }

function onOutsidePointer(event) {
  if (!trayOpen.value) return
  if (root.value?.contains(event.target)) return
  if (event.target?.closest?.('.remote-compact-popover, .reasoning-compact-popover, .remote-popover-backdrop, .reasoning-popover-backdrop, .room-drawer-overlay')) return
  trayOpen.value = false
}
function onKeydown(event) {
  if (trayOpen.value && event.key === 'Escape') trayOpen.value = false
}

watch(() => [trayOpen.value, budgetOpen.value], ([tray, detail]) => { if (tray || detail) schedule(60) })
watch(() => [props.threadId, props.blocked, props.running], () => { if (trayOpen.value || budgetOpen.value) schedule(240) })
watch(() => props.threadId, () => { budget.value = null; recovery.value = null; trayOpen.value = false; loadRecovery() }, { immediate: true })
watch(() => props.blocked, value => { if (!value) loadRecovery() })

onMounted(() => {
  window.addEventListener('ppc:conversation-changed', refresh)
  window.addEventListener('ppc:thread-model-changed', refresh)
  window.addEventListener('ppc:answer-preferences-changed', refresh)
  document.addEventListener('visibilitychange', refresh)
  document.addEventListener('pointerdown', onOutsidePointer, true)
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  disposed = true; request++; clearTimeout(timer)
  window.removeEventListener('ppc:conversation-changed', refresh)
  window.removeEventListener('ppc:thread-model-changed', refresh)
  window.removeEventListener('ppc:answer-preferences-changed', refresh)
  document.removeEventListener('visibilitychange', refresh)
  document.removeEventListener('pointerdown', onOutsidePointer, true)
  window.removeEventListener('keydown', onKeydown)
})

defineExpose({ trayOpen, toggleTray, closeTray, clearRecovery, refresh: loadRecovery, prepareLeave: () => answerPreferences.value?.prepareLeave?.() })
</script>
