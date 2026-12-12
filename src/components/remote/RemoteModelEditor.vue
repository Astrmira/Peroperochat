<template>
  <div ref="editorRoot" class="model-editor" @invalid.capture="revealInvalid">
    <nav class="model-editor-tabs" :aria-label="t('模型配置分区')"><button v-for="item in tabs" :key="item.id" type="button" :class="{ selected: tab === item.id }" :aria-pressed="tab === item.id" :aria-controls="`${panelId}-${item.id}`" @click="changeTab(item.id)"><RemoteIcon :name="item.icon" />{{ t(item.label) }}</button></nav>

    <section v-show="tab === 'main'" :id="`${panelId}-main`" data-model-panel="main" class="model-editor-panel" :class="{ 'is-active': tab === 'main' }" :aria-label="t('模型')">
      <label v-if="has('name')" class="model-name-field">
        <span>{{ t('显示名称') }}</span>
        <span class="model-value-control">
          <BrandIcon :brand="brand" :size="21" fallback="model" />
          <input :value="modelValue.name || ''" :disabled="disabled" required maxlength="100" autocomplete="off" @input="set('name', inputValue($event))" />
        </span>
      </label>
      <RemoteModelCatalog kind="models" :active="tab === 'main'" :model-value="modelValue" :record-id="recordId" :max-length="pick(['modelId'])[0]?.max" :disabled="disabled" @input="set('modelId', $event)" @select="selectModel" />
      <button type="button" class="model-connection-link" @click="changeTab('connection')">
        <RemoteIcon name="connection" /><span>{{ t(sharedConnection ? '共享连接' : '独立连接') }}</span><strong>{{ connectionName }}</strong><RemoteIcon name="next" />
      </button>
      <section class="model-summary">
        <header><h4>{{ t('模型能力') }}</h4><button type="button" @click="changeTab('response')"><RemoteIcon name="tuning" />{{ t('调参') }}</button></header>
        <div class="model-editor-glance">
          <span data-ui-tone="violet"><RemoteIcon name="thought" />{{ t('思考') }} · {{ reasoningLabel }}</span>
          <span data-ui-tone="mint"><RemoteIcon name="pulse" />{{ t(modelValue.stream ? '流式回复' : '完整回复') }}</span>
          <span v-if="modelValue.enableVision" data-ui-tone="blue"><RemoteIcon name="image" />{{ t('图片理解') }}</span>
          <span v-if="modelValue.enableAudioInput" data-ui-tone="rose"><RemoteIcon name="mic" />{{ t('音频输入') }}</span>
        </div>
        <button v-if="has('contextWindowTokens')" type="button" class="model-connection-link" @click="changeTab('response')">
          <RemoteIcon name="notebook" /><span>{{ t('上下文窗口') }}</span><strong>{{ modelValue.contextWindowTokens || t('默认') }}</strong><RemoteIcon name="next" />
        </button>
      </section>
      <RemoteFields v-if="has('isDefault')" :model-value="modelValue" :fields="pick(['isDefault'])" :disabled="disabled" @update:model-value="update" />
    </section>

    <section v-show="tab === 'response'" :id="`${panelId}-response`" data-model-panel="response" class="model-editor-panel" :class="{ 'is-active': tab === 'response' }" :aria-label="t('回复与能力')">
      <div v-if="has('reasoningEffort')" class="model-editor-section model-reasoning-section"><header><span class="model-section-icon"><ReasoningIcon :level="reasoningLevel(modelValue.reasoningEffort)" /></span><div><h4>{{ t('思考强度') }}</h4><p>{{ t('默认时不额外指定强度') }}</p></div></header><ReasoningPicker :model-value="modelValue.reasoningEffort || ''" :options="reasoningChoices" :disabled="disabled" @update:model-value="set('reasoningEffort', $event || null)" /></div>
      <div class="model-editor-section model-sampling-section"><header><span class="model-section-icon"><RemoteIcon name="sampling" /></span><div><h4>{{ t('回复参数') }}</h4><p>{{ t('留空沿用默认，按需微调') }}</p></div></header><div class="model-number-grid"><RemoteModelNumber v-for="item in visibleNumbers" :key="item.key" v-bind="item" :value="modelValue[item.key]" :disabled="disabled" @change="set(item.key, $event)" /></div></div>
      <div class="model-editor-section model-capability-section"><header><span class="model-section-icon"><RemoteIcon name="sparkle" /></span><div><h4>{{ t('输入与输出') }}</h4><p>{{ t('按模型实际支持的能力开启') }}</p></div></header><div class="model-capability-list"><label v-for="item in visibleCapabilities" :key="item.key" class="model-capability" :data-ui-tone="item.tone" :class="{ enabled: modelValue[item.key] }" :title="t(item.help)"><span class="model-capability-icon"><RemoteIcon :name="item.icon" /></span><span><strong>{{ t(item.label) }}</strong><small>{{ t(item.help) }}</small></span><RoomSwitch :model-value="!!modelValue[item.key]" :label="t(item.label)" :disabled="disabled" @update:model-value="set(item.key, $event)" /></label></div></div>
      <details v-if="pick(['maxReActTurns', 'reasoningDialect']).length" class="model-advanced"><summary><RemoteIcon name="settings" /><span>{{ t('更多回复设置') }}</span><RemoteIcon name="down" /></summary><RemoteFields :model-value="modelValue" :fields="pick(['maxReActTurns', 'reasoningDialect']).map(field => field.key === 'maxReActTurns' ? { ...field, min: 1, label: t('工具调用轮数') } : field)" :disabled="disabled" @update:model-value="update" /></details>
    </section>

    <section v-show="tab === 'connection'" :id="`${panelId}-connection`" data-model-panel="connection" class="model-editor-panel" :class="{ 'is-active': tab === 'connection' }" :aria-label="t('连接')">
      <div class="model-editor-section model-source-section"><header><span class="model-section-icon"><RemoteIcon name="connection" /></span><div><h4>{{ t('服务商连接') }}</h4><p>{{ t('复用已保存的连接，或单独配置') }}</p></div></header><RemoteFields :model-value="modelValue" :fields="pick(['providerConnectionId']).map(field => ({ ...field, label: t('选择连接') }))" :disabled="disabled" @update:model-value="update" /><RemoteFields v-if="modelValue.providerConnectionId" :model-value="modelValue" :fields="pick(['connectionOverride']).map(field => ({ ...field, label: t('单独设置此模型的连接') }))" :disabled="disabled" @update:model-value="update" /><div v-if="sharedConnection" class="model-shared-note"><RemoteIcon name="shield" /><span>{{ t('使用服务商中保存的地址与密钥') }}</span></div></div>
      <div v-if="!sharedConnection" class="model-editor-section model-credentials-section"><header><span class="model-section-icon"><RemoteIcon name="shield" /></span><div><h4>{{ t('连接信息') }}</h4></div></header><RemoteFields :model-value="modelValue" :fields="pick(['provider', 'connectionProtocol', 'connectionAuthMode', 'apiBase', 'apiKey']).map(field => ({ ...field, label: ({ provider: t('服务类型'), connectionProtocol: t('API 协议'), connectionAuthMode: t('授权方式'), apiBase: t('API 地址'), apiKey: t('API 密钥') })[field.key] }))" :disabled="disabled" @update:model-value="update" /></div>
      <details v-if="pick(['wireApi', 'providerType', 'brand']).length" class="model-advanced"><summary><RemoteIcon name="settings" /><span>{{ t('接口与兼容') }}</span><RemoteIcon name="down" /></summary><RemoteFields :model-value="modelValue" :fields="pick(['wireApi', 'providerType', 'brand'])" :disabled="disabled" @update:model-value="update" /></details>
      <details v-if="remaining.length" class="model-advanced" :open="remaining.some(field => field.required) || undefined"><summary><RemoteIcon name="settings" /><span>{{ t('其他参数') }}</span><RemoteIcon name="down" /></summary><RemoteFields :model-value="modelValue" :fields="remaining" :disabled="disabled" @update:model-value="update" /></details>
    </section>
  </div>
</template>

<script setup>
import { computed, ref, useId, nextTick } from 'vue'
import BrandIcon from '../companion/BrandIcon.vue'
import { inputValue } from '../../utils/domEvents'
import RoomSwitch from '../companion/RoomSwitch.vue'
import RemoteFields from './RemoteFields.vue'
import RemoteIcon from './RemoteIcon.vue'
import ReasoningIcon from '../companion/ReasoningIcon.vue'
import ReasoningPicker from '../companion/ReasoningPicker.vue'
import { reasoningLevel } from '../../utils/reasoningAppearance'
import RemoteModelCatalog from './RemoteModelCatalog.vue'
import RemoteModelNumber from './RemoteModelNumber.vue'
import { resolveModelBrand, resolveProviderBrand } from '../../utils/modelBrands'
import { t, remoteChoiceLabel } from '../../i18n/remote'

const props = defineProps({ modelValue: { type: Object, required: true }, fields: { type: /** @type {import('vue').PropType<import('../../types/ui').FormField[]>} */ (Array), default: () => [] }, recordId: [String, Number], disabled: Boolean })
const emit = defineEmits(['update:modelValue'])
const tab = ref('main'), panelId = `model-panel-${useId()}`
const editorRoot = ref(null)
const tabs = [{ id: 'main', label: '基础', icon: 'model-chip' }, { id: 'response', label: '调参', icon: 'tuning' }, { id: 'connection', label: '连接', icon: 'connection' }]
const brand = computed(() => resolveModelBrand(props.modelValue.modelId) || resolveProviderBrand(props.modelValue.provider, props.modelValue.apiBase))
const sharedConnection = computed(() => !!props.modelValue.providerConnectionId && !props.modelValue.connectionOverride)
const connectionName = computed(() => {
  const id = props.modelValue.providerConnectionId
  if (sharedConnection.value) return props.fields.find(field => field.key === 'providerConnectionId')?.choices?.filter(choice => typeof choice !== 'string').find(choice => String(choice.value) === String(id))?.label || t('已保存的连接')
  if (props.modelValue.apiBase) { try { return new URL(props.modelValue.apiBase).host || t('自定义连接') } catch { return t('自定义连接') } }
  return props.modelValue.provider || t('选择服务商连接')
})
const reasoningLabel = computed(() => props.modelValue.reasoningEffort == null ? t('默认') : remoteChoiceLabel(props.modelValue.reasoningEffort))
const reasoningChoices = computed(() => [{ value: null, label: t('默认') }, ...(props.fields.find(field => field.key === 'reasoningEffort')?.choices || []).map(choice => {
  const value = typeof choice === 'object' ? choice.value : choice
  return { value, label: typeof choice === 'object' && choice.label ? t(choice.label) : remoteChoiceLabel(value) }
})])
const numbers = [
  { key: 'temperature', label: '温度', help: '较低更稳，较高更灵活', icon: 'sampling', min: 0, max: 2 },
  { key: 'topP', label: 'Top P', help: '控制用词的选择范围', icon: 'filter', min: 0, max: 1 },
  { key: 'maxTokens', label: '最大输出', help: '一次回复的长度上限', icon: 'reply-length', min: 1, unit: 'Token', integer: true },
  { key: 'contextWindowTokens', label: '上下文窗口', help: '可使用的完整上下文', icon: 'context-window', min: 1, unit: 'Token', integer: true },
]
const capabilities = [
  { key: 'enableVision', label: '图片理解', help: '允许模型读取图片', icon: 'image' },
  { key: 'enableAudioInput', label: '音频输入', help: '使用模型原生音频能力', icon: 'audio' },
  { key: 'stream', label: '流式回复', help: '边生成，边显示', icon: 'pulse' },
  { key: 'returnNativeReasoning', label: '显示思考', help: '请求模型返回思考摘要', icon: 'model-thought' },
]
const tones = { temperature: 'rose', topP: 'mint', maxTokens: 'blue', contextWindowTokens: 'violet', enableVision: 'blue', enableAudioInput: 'rose', stream: 'mint', returnNativeReasoning: 'violet' }
const visibleNumbers = computed(() => numbers.filter(item => has(item.key)).map(item => ({ ...item, tone: tones[item.key] })))
const visibleCapabilities = computed(() => capabilities.filter(item => has(item.key)).map(item => ({ ...item, tone: tones[item.key] })))
const knownKeys = new Set(['name', 'modelId', 'isDefault', 'reasoningEffort', 'providerConnectionId', 'connectionOverride', 'provider', 'connectionProtocol', 'connectionAuthMode', 'apiBase', 'apiKey', 'maxReActTurns', 'reasoningDialect', 'wireApi', 'providerType', 'brand', ...numbers.map(item => item.key), ...capabilities.map(item => item.key)])
const remaining = computed(() => props.fields.filter(field => !knownKeys.has(field.key)))
function has(key) { return props.fields.some(field => field.key === key) }
function pick(keys) { return keys.flatMap(key => props.fields.filter(field => field.key === key)) }
function update(value) { emit('update:modelValue', value) }
function set(key, value) { update({ ...props.modelValue, [key]: value }) }
function selectModel(id) { update({ ...props.modelValue, modelId: id, ...(!props.modelValue.name?.trim() ? { name: id } : {}) }) }
async function changeTab(value) {
  if (tab.value === value) return
  tab.value = value
  await nextTick()
  const root = editorRoot.value, scroller = root?.closest('.room-drawer-content')
  if (scroller) scroller.scrollTop = Math.max(0, scroller.scrollTop + root.getBoundingClientRect().top - scroller.getBoundingClientRect().top)
}
async function revealInvalid(event) {
  const input = event.target, panel = input.closest('[data-model-panel]')
  // 浏览器校验遇到其他分区的必填项时，先切过去，避免焦点落在隐藏输入上。
  if (panel && (panel.dataset.modelPanel !== tab.value || input.closest('.model-advanced:not([open])'))) {
    event.preventDefault(); tab.value = panel.dataset.modelPanel
    const fold = input.closest('details'); if (fold) fold.open = true
    await nextTick(); input.focus()
  }
}
</script>

<style scoped>
.model-editor { min-width: 0; }
.model-editor-tabs { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); margin-bottom: 20px; }
.model-editor-tabs button, .model-summary header button, .model-connection-link {
  display: flex; align-items: center; justify-content: center; gap: 6px; min-width: 0;
  padding: 0 6px; border: 0; background: none; color: var(--ui-accent); font: inherit; cursor: pointer;
}
.model-editor-tabs button svg { width: 17px; height: 17px; }
.model-editor-panel { min-width: 0; }
.model-editor-panel.is-active { display: grid; gap: 18px; }
.model-name-field { display: grid; gap: 7px; min-width: 0; font-size: 13px; font-weight: 550; }
.model-connection-link { justify-content: flex-start; padding: 0; gap: 10px; min-height: 44px; color: var(--ui-ink); font-size: 14px; text-align: start; }
.model-connection-link > svg { flex: none; width: 19px; height: 19px; color: var(--ui-blue); }
.model-connection-link > strong { margin-inline-start: auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 450; color: var(--ui-muted); }
.model-connection-link > svg:last-child { width: 15px; color: var(--ui-muted); }
.model-summary { min-width: 0; padding-block: 8px 2px; border-block: 1px solid var(--ui-line); }
.model-summary header, .model-editor-section > header, .model-advanced summary { display: flex; align-items: center; gap: 9px; }
.model-summary header { justify-content: space-between; }
.model-summary header button { min-height: 38px; font-size: 13px; }
.model-summary header svg { width: 15px; height: 15px; }
.model-summary .model-connection-link { width: 100%; }
.model-editor-glance { display: flex; gap: 8px; flex-wrap: wrap; padding-block: 6px 10px; }
.model-editor-glance > span { display: inline-flex; align-items: center; gap: 5px; min-height: 26px; padding: 4px 9px; font-size: 12px; line-height: 1.5; border-radius: 8px; color: var(--ui-tone); background: var(--ui-tone-soft); }
.model-editor-glance svg { width: 15px; height: 15px; }
.model-editor-section { display: grid; gap: 14px; min-width: 0; }
.model-editor h4 { margin: 0; color: var(--ui-ink); font-size: 15px; font-weight: 650; }
.model-editor-section header p { margin: 3px 0 0; color: var(--ui-muted); font-size: 12px; }
.model-section-icon, .model-capability-icon { display: inline-flex; color: var(--ui-tone,var(--ui-accent)); }
.model-section-icon > svg, .model-capability-icon > svg { width: 20px; height: 20px; }
.model-number-grid { display: grid; gap: 16px; grid-template-columns: repeat(2,minmax(0,1fr)); }
.model-capability { display: flex; align-items: center; gap: 10px; padding: 9px 0; min-height: 48px; }
.model-capability + .model-capability { border-top: 1px solid var(--ui-line); }
.model-capability > span:nth-child(2) { flex: 1; min-width: 0; }
.model-capability strong { font-size: 14px; font-weight: 500; }
.model-capability small, .model-shared-note { display: block; font-size: 12px; color: var(--ui-muted); }
.model-advanced { border-top: 1px solid var(--ui-line); }
.model-advanced summary { list-style: none; min-height: 48px; cursor: pointer; font-size: 14px; }
.model-advanced summary svg, .model-shared-note svg { width: 17px; height: 17px; color: var(--ui-blue); vertical-align: middle; }
.model-advanced summary svg:last-child { margin-inline-start: auto; }
.model-advanced[open] summary svg:last-child { transform: rotate(180deg); }
</style>
