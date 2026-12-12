<template>
  <RoomDrawer :title="t(activePanel?.label || '会话设置')" variant="page" :busy="busy || modelBusy || skillsPanel?.busy" :before-close="beforeClose" @close="emit('close')">
    <template v-if="panel === 'tools' || panel === 'skills'" #action>
      <button v-if="panel === 'tools'" class="drawer-save" type="button" :disabled="!canSaveTools" @click="saveTools">{{ t('保存') }}</button>
      <button v-else class="drawer-save" type="button" :disabled="!skillsPanel?.canSave" @click="skillsPanel?.saveSelection()">{{ t('保存') }}</button>
    </template>
    <RemoteFeedback :message="error" /><RemoteFeedback :message="notice" tone="success" /><RemoteAction v-if="unresolved" icon="alert" tone="danger" @click="$emit('pending')">{{ t('操作结果待核对') }}</RemoteAction>
    <div v-if="!initialPanel" v-show="!panel" ref="overview" class="thread-overview">
      <div class="thread-persona">
        <div>
          <strong>{{ threadTitle || agentName || t('角色') }} <RemoteIcon name="bow" /></strong>
          <small>{{ agentName }} · {{ t('仅作用于当前会话') }}</small>
        </div>
        <button type="button" :aria-label="t('重命名')" :disabled="!online || busy || modelBusy" @click="requestAction('rename')"><RemoteIcon name="edit" /></button>
        <RemoteAvatar :id="agentId" :label="agentName" fit="cover" />
      </div>
      <section class="thread-preferences">
        <h3>{{ t('对话偏好') }}</h3>
        <RemoteModelControls :thread-id="threadId" :disabled="busy" @changed="$emit('updated')" @busy="modelBusy = $event" @pending="$emit('pending')" />
        <div class="thread-mode-row"><span>{{ t('对话模式') }}</span><RemoteModePicker :interaction-mode="interactionMode" :disabled="busy || modeDisabled || modelBusy" @change="$emit('interaction', $event)" /></div>
      </section>
      <nav class="thread-categories" :aria-label="t('会话设置分类')">
        <h3>{{ t('工具与技能') }}</h3>
        <template v-for="item in panels" :key="item.id">
          <h3 v-if="item.id === 'context'">{{ t('记忆与上下文') }}</h3>
          <button type="button" :data-ui-tone="item.tone" :disabled="busy || modelBusy || skillsPanel?.busy" @click="selectPanel(item.id)">
            <RemoteIcon :name="item.icon" /><span>{{ t(item.label) }}</span>
            <small v-if="panelHint(item.id)">{{ panelHint(item.id) }}</small><RemoteIcon name="next" />
          </button>
        </template>
        <button v-for="action in recordActions" :key="action.id" type="button" :data-ui-tone="action.tone" :disabled="busy || modelBusy || action.disabled" @click="requestAction(action.id)">
          <RemoteIcon :name="action.icon" /><span>{{ t(action.label) }}</span><RemoteIcon name="next" />
        </button>
      </nav>
    </div>
    <div v-if="panel === 'tools' && toolsPaused || panel === 'skills' && skillsPaused" class="thread-paused">
      <RemoteIcon name="thought" /><span>{{ t(panel === 'tools' ? '工具已暂停，已保留选择' : '技能已暂停，已保留选择') }}</span>
      <RemoteModePicker :interaction-mode="interactionMode" :disabled="busy || modeDisabled || modelBusy" @change="$emit('interaction', $event)" />
    </div>
    <p v-if="panel === 'tools' && !settings && busy" class="remote-help" role="status">{{ t('正在读取…') }}</p>
    <RemoteAction v-else-if="panel === 'tools' && !settings" icon="refresh" @click="run(load)">{{ t('重试') }}</RemoteAction>
    <form v-if="panel === 'tools' && settings" ref="toolForm" class="thread-tool-manager" @submit.prevent="saveTools">
      <div class="thread-tool-filter">
        <label class="remote-search"><RemoteIcon name="search" /><input v-model="toolSearch" type="search" maxlength="200" :placeholder="tr('查找工具')" :aria-label="tr('查找工具')" @keydown.enter.prevent /></label>
        <small>{{ tr('共 {0} 个工具', [settings.tools?.length || 0]) }}</small>
      </div>
      <section v-for="section in toolSections" :key="section.id" class="thread-tool-section" :data-section="section.id">
        <h3><RemoteIcon :name="section.icon" /><span>{{ t(section.label) }}</span><small>{{ section.count }}</small></h3>
        <div v-for="group in section.groups" :key="group.key" class="thread-tool-family">
          <header v-if="group.tools.length > 1" class="thread-tool-family-heading"><RemoteIcon name="folder" /><code>{{ group.label }}</code><small>{{ group.tools.length }}</small></header>
          <div class="thread-tool-rows">
            <article v-for="tool in group.tools" :key="tool.name" class="thread-tool-row" :data-tool-name="tool.name" :data-state="tool.listState.visual">
              <span class="thread-tool-symbol"><RemoteIcon :name="tool.listState.system ? 'shield' : tool.listState.modeBlocked ? 'tool-lock' : tool.listState.manualDisabled ? 'tool-off' : 'tool'" /></span>
              <div class="thread-tool-copy">
                <strong>{{ tool.label || tool.display?.label || tool.name }}</strong>
                <p v-if="tool.description">{{ tool.description }}</p>
                <code v-if="tool.name !== (tool.label || tool.display?.label || tool.name)">{{ tool.name }}</code>
                <small v-if="tool.listState.modeBlocked && tool.listState.system" class="thread-tool-restriction">{{ tr('当前模式不可用') }}</small>
              </div>
              <RoomSwitch v-if="tool.listState.toggleable" :model-value="!tool.listState.manualDisabled" :disabled="toolsPaused || busy || unresolved || !online" :label="tool.label || tool.display?.label || tool.name" @update:model-value="toggleTool(tool.name, $event)" />
              <span v-else class="thread-tool-fixed" :aria-label="tr(tool.listState.modeBlocked ? '当前模式不可用' : '系统管理，不可手动关闭')" :title="tr(tool.listState.modeBlocked ? '当前模式不可用' : '系统管理，不可手动关闭')"><RemoteIcon :name="tool.listState.modeBlocked ? 'tool-lock' : 'shield'" /></span>
            </article>
          </div>
        </div>
      </section>
      <p v-if="!toolSections.length" class="room-empty">{{ tr('没有匹配的工具') }}</p>
    </form>
    <RemoteThreadSkills v-if="skillsVisited" v-show="panel === 'skills'" ref="skillsPanel" :thread-id="threadId" :paused="skillsPaused" @updated="$emit('updated')" @pending="$emit('pending')" />
    <section v-if="panel === 'execution' && settings"><form @submit.prevent="saveExecution"><h2>{{ t('工具执行方式') }}</h2><div class="remote-execution-options"><label v-for="choice in executionChoices" :key="choice.value" :class="{ selected: execution.mode === choice.value }"><input v-model="execution.mode" type="radio" :value="choice.value" name="execution-mode" :disabled="busy || unresolved" /><strong>{{ t(choice.label) }}</strong><small>{{ t(executionHelp[choice.value]) }}</small></label></div><RemoteAction icon="shield" tone="primary" type="submit" :disabled="busy || unresolved || execution.mode === savedExecution">{{ t('保存执行方式') }}</RemoteAction></form><h2>{{ t('当前执行') }}</h2><div class="remote-purpose-actions"><RemoteAction icon="stop" :disabled="busy || unresolved" @click="confirmation = 'pause'">{{ t('暂停') }}</RemoteAction><RemoteAction icon="send" :disabled="busy || unresolved" @click="confirmation = 'resume'">{{ t('继续') }}</RemoteAction></div><form @submit.prevent="inject"><label class="remote-field">{{ t('追加执行指令') }}<textarea v-model="instruction" rows="3" maxlength="16000" /></label><RemoteAction icon="send" type="submit" :disabled="busy || unresolved || !instruction.trim()">{{ t('追加指令') }}</RemoteAction></form></section>
    <section v-if="panel === 'context'"><h2>{{ t('上下文与记录') }}</h2><div class="remote-purpose-actions"><RemoteAction icon="brain" :disabled="busy" @click="inspect('thread.flow')">{{ t('查看心流') }}</RemoteAction><RemoteAction icon="tasks" :disabled="busy" @click="inspect('thread.tokens')">Token 预算</RemoteAction><RemoteAction icon="download" :disabled="busy" @click="exportHistory">{{ t('导出完整会话') }}</RemoteAction><RemoteAction v-if="exporting" icon="close" @click="cancelExport = true">{{ t('取消导出') }}</RemoteAction></div><details class="remote-secondary-operations"><summary><RemoteIcon name="shield" />{{ t('会话维护') }}</summary><p class="remote-help">{{ t('清空心流会影响此会话角色后续使用的上下文状态。') }}</p><RemoteAction icon="trash" tone="danger" :disabled="busy || unresolved" @click="confirmation = 'flow'">{{ t('清空会话心流') }}</RemoteAction></details></section>
    <RoomDrawer v-if="confirmation" :title="t('确认会话操作')" :busy="busy" @close="confirmation = null"><RemoteFeedback :message="error" /><p>{{ confirmation === 'execution' ? t(executionHelp[execution.mode]) : confirmation === 'flow' ? t('清空此会话角色的心流状态？') : confirmation === 'pause' ? t('暂停此会话的当前执行？') : t('继续此会话的执行？') }}</p><RemoteAction icon="check" :tone="confirmation === 'flow' ? 'danger' : 'primary'" :disabled="busy || unresolved" @click="confirm">{{ confirmation === 'flow' ? t('确认清空') : t('确认修改') }}</RemoteAction></RoomDrawer>
    <RoomDrawer v-if="result !== undefined" :title="t('会话状态')" @close="result = undefined"><RemoteOperationResult :value="result" :operation="resultOperation" /></RoomDrawer>
    <RoomDrawer v-if="leaving" :title="t('放弃未保存的设置？')" @close="leaving = false; pendingAction = ''"><p>{{ t('工具、Skills、执行方式或追加指令还有未提交的内容。') }}</p><RemoteAction icon="close" tone="danger" @click="confirmLeave">{{ t('放弃修改并关闭') }}</RemoteAction></RoomDrawer>
  </RoomDrawer>
</template>
<script setup>
import RemoteFeedback from './RemoteFeedback.vue'
import { ref, computed, onMounted, nextTick, watch } from 'vue'
import RoomDrawer from '../companion/RoomDrawer.vue'
import RoomSwitch from '../companion/RoomSwitch.vue'
import RemoteAction from './RemoteAction.vue'
import RemoteIcon from './RemoteIcon.vue'
import RemoteModelControls from './RemoteModelControls.vue'
import RemoteAvatar from './RemoteAvatar.vue'
import RemoteModePicker from './RemoteModePicker.vue'
import RemoteThreadSkills from './RemoteThreadSkills.vue'
import RemoteOperationResult from './RemoteOperationResult.vue'
import { useRemoteManagement } from '../../composables/useRemoteManagement'
import { exportRemoteThread } from '../../services/remoteManagement'
import { readRemote, performRemote, remoteState } from '../../stores/remote'
import { groupToolList, toolListState } from '../../utils/toolList'
import { t } from '../../i18n/remote'
const tr = (key, values = []) => t(key, values, 'tools')
const online = computed(() => remoteState.connection === 'online')
const props = defineProps({ threadId: { type: String, required: true }, agentId: String, agentName: String, threadTitle: String, recordActions: { type: /** @type {import('vue').PropType<import('../../types/ui').DataRecord[]>} */ (Array), default: () => [] }, interactionMode: String, modeDisabled: Boolean, initialPanel: String })
const emit = defineEmits(['close', 'updated', 'pending', 'interaction', 'manage'])
const { token, read, write, run, guard, busy, error, unresolved, fail } = useRemoteManagement()
const settings = ref(null), execution = ref({ mode: 'manual' }), disabledTools = ref([]), instruction = ref(''), result = ref(undefined), confirmation = ref(null), notice = ref('')
const toolsPaused = computed(() => (props.interactionMode || settings.value?.interactionMode) === 'solo')
const skillsPaused = computed(() => ['solo', 'minimal'].includes(props.interactionMode || settings.value?.interactionMode))
const skillsPanel = ref(null), skillsVisited = ref(false)
const panel = ref(props.initialPanel || ''), toolSearch = ref(''), savedTools = ref('[]'), savedExecution = ref('manual'), leaving = ref(false), resultOperation = ref('')
const overview = ref(null), pendingAction = ref('')
let overviewScroll = 0
function selectPanel(id) {
  const container = overview.value?.closest('.room-drawer-content')
  if (id && container) overviewScroll = container.scrollTop
  panel.value = id
  if (id === 'skills') skillsVisited.value = true
  if (container) nextTick(() => { container.scrollTop = id ? 0 : overviewScroll })
}
const panels = [
  { id: 'tools', label: '工具管理', icon: 'tools', tone: 'mint' },
  { id: 'skills', label: '技能管理', icon: 'skill', tone: 'violet' },
  { id: 'execution', label: '执行权限', icon: 'shield', tone: 'amber' },
  { id: 'context', label: '上下文与记录', icon: 'notebook', tone: 'blue' },
]
const activePanel = computed(() => panels.find(item => item.id === panel.value))
function panelHint(id) {
  if (id === 'skills') return skillsPanel.value?.hasChanges ? t('未保存') : skillsPaused.value ? t('已暂停') : ''
  if (id === 'tools') {
    if (toolsDirty.value) return t('未保存')
    if (props.interactionMode === 'solo') return t('已暂停')
    return settings.value?.tools ? tr('共 {0} 个工具', [settings.value.tools.length]) : ''
  }
  if (id === 'execution' && settings.value) {
    if (execution.value.mode !== savedExecution.value || instruction.value.trim()) return t('未保存')
    return t(executionChoices.find(choice => choice.value === execution.value.mode)?.label || '')
  }
  return ''
}
const toolForm = ref(null)
const toolSections = computed(() => groupToolList(settings.value?.tools || [], disabledTools.value, toolSearch.value, { groupByAvailability: true }))
const toolsDirty = computed(() => JSON.stringify([...disabledTools.value].sort()) !== savedTools.value)
const canSaveTools = computed(() => online.value && !unresolved.value && !busy.value && !toolsPaused.value && toolsDirty.value)
const executionChoices = [{ value: 'manual', label: '手动审批' }, { value: 'auto', label: '自动执行' }, { value: 'auto_approve', label: '自动审批' }, { value: 'full', label: '完整权限' }]
const exporting = ref(false), cancelExport = ref(false)
const modelBusy = ref(false)
const executionHelp = { manual: '需要确认的操作由你审批。', auto: '普通工具自动执行，终端与工作区外删除仍需你确认。', auto_approve: '终端与工作区外删除交给审批模型判断。', full: '已开放的工具直接执行，不再进行审批或风险拦截。' }
async function load() {
  const value = await readRemote({ kind: 'thread_tools', id: props.threadId }, { allowCached: false })
  guard()
  // 模式切换可能改变可用工具，刷新时保留尚未提交的选择和执行方式。
  const preserveExecution = execution.value.mode !== savedExecution.value
  const preserveTools = toolsDirty.value
  settings.value = value
  savedExecution.value = value.executionMode || (value.autoExecuteTools ? 'auto' : 'manual')
  if (!preserveExecution) execution.value.mode = savedExecution.value
  const disabled = value.disabledTools || (value.tools || []).filter(item => item.userEnabled === false).map(item => item.name)
  savedTools.value = JSON.stringify([...disabled].sort())
  if (!preserveTools) disabledTools.value = disabled
}
async function action(input) { try { guard(); const value = await performRemote(input, { token }); guard(); return value } catch (failure) { fail(failure); throw failure } }
async function toggleTool(name, enabled) {
  const tool = settings.value?.tools?.find(item => item.name === name)
  if (!tool || toolsPaused.value || busy.value || unresolved.value || !online.value || !toolListState(tool, new Set(disabledTools.value)).toggleable) return
  const focused = document.activeElement?.closest('[data-tool-name]')?.getAttribute('data-tool-name') === name
  disabledTools.value = enabled ? disabledTools.value.filter(item => item !== name) : [...new Set([...disabledTools.value, name])]
  await nextTick()
  if (focused) toolForm.value?.querySelector(`[data-tool-name="${CSS.escape(name)}"] input`)?.focus({ preventScroll: true })
}
async function saveExecution() {
  // 仅升级为高风险“完整权限”时弹二次确认；常规模式直接保存，减少一层抽屉点击。
  if (execution.value.mode === 'full') { confirmation.value = 'execution'; return }
  await run(async () => {
    await action({ kind: 'execution_mode', id: props.threadId, mode: execution.value.mode })
    savedExecution.value = execution.value.mode
    notice.value = '会话设置已更新'
    emit('updated')
  })
}
async function saveTools() { if (!canSaveTools.value) return; await run(async () => { const snapshot = [...disabledTools.value]; await action({ kind: 'thread_tools', id: props.threadId, disabledTools: snapshot }); savedTools.value = JSON.stringify([...snapshot].sort()); notice.value = tr('工具设置已保存'); emit('updated') }) }
const dirty = computed(() => skillsPanel.value?.hasChanges || toolsDirty.value || execution.value.mode !== savedExecution.value || !!instruction.value.trim())
function beforeClose() {
  if (skillsPanel.value?.busy) return false
  if (panel.value && !props.initialPanel) { selectPanel(''); return false }
  if (dirty.value) { leaving.value = true; return false }
  return true
}
function requestAction(id) {
  if (dirty.value) { pendingAction.value = id; leaving.value = true; return }
  emit('manage', id)
}
function confirmLeave() {
  leaving.value = false
  if (pendingAction.value) emit('manage', pendingAction.value)
  else emit('close')
  pendingAction.value = ''
}
async function inspect(operation) { await run(async () => { resultOperation.value = operation; result.value = await read(operation, { id: props.threadId, ...(operation === 'thread.flow' ? { params: { agentId: props.agentId } } : { body: { agentId: props.agentId } }) }) }) }
async function confirm() { await run(async () => { if (confirmation.value === 'execution') { await action({ kind: 'execution_mode', id: props.threadId, mode: execution.value.mode }); savedExecution.value = execution.value.mode } else if (confirmation.value === 'flow') await write('thread.clear_flow', { id: props.threadId, params: { agentId: props.agentId } }); else await write(`thread.${confirmation.value}`, { body: { threadId: props.threadId } }); confirmation.value = null; notice.value = '会话设置已更新'; emit('updated') }) }
async function inject() { await run(async () => { await write('thread.inject', { body: { threadId: props.threadId, instruction: instruction.value } }); instruction.value = ''; notice.value = '指令已追加'; emit('updated') }) }
async function exportHistory() { await run(async () => { exporting.value = true; cancelExport.value = false; try { const data = await exportRemoteThread(read, props.threadId, { onProgress: (count, total) => { notice.value = t('正在读取记录 {0} / {1}', [count, total]) }, cancelled: () => cancelExport.value }); notice.value = data?.cancelled ? '已取消保存' : '导出文件已交给系统保存' } finally { exporting.value = false } }) }
let loadedMode
function refreshMode() {
  if (busy.value) return
  loadedMode = props.interactionMode
  run(load)
}
onMounted(refreshMode)
watch([() => props.interactionMode, busy], ([mode, pending]) => {
  if (!pending && mode !== loadedMode) refreshMode()
})
</script>
