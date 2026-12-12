<template>
  <div class="remote-model-catalog">
    <div class="model-catalog-toolbar">
      <label v-if="kind === 'models'" :for="fieldId">{{ t('模型 ID') }}</label>
      <RemoteAction icon="refresh" :tone="kind === 'models' ? 'quiet' : 'secondary'" :busy="fetching" :disabled="disabled || !online || providerNeedsSave" @click="fetchModels">{{ t(fetching ? '获取中…' : kind === 'models' ? '获取列表' : '获取模型列表') }}</RemoteAction>
      <small v-if="loaded && models.length && kind !== 'models'">{{ t('{0} 个可用模型', [models.length]) }}</small>
    </div>
    <div v-if="kind === 'models'" class="model-value-control">
      <input :id="fieldId" :value="modelValue.modelId || ''" :disabled="disabled" :maxlength="maxLength" required autocomplete="off" autocapitalize="none" spellcheck="false" :placeholder="t('输入或从列表中选择')" @input="$emit('input', inputValue($event))" />
      <RemoteSelect v-if="models.length" ref="picker" :model-value="String(modelValue.modelId || '')" :label="t('选择模型') + ' · ' + t('{0} 个可用模型', [models.length])" :options="models.map(id => ({ value: id, label: id }))" :disabled="disabled || fetching" @update:model-value="$emit('select', $event)" />
    </div>
    <RemoteFeedback :message="error" @dismiss="error = ''" />
    <p v-if="providerNeedsSave" class="model-catalog-hint">{{ t('先保存连接，再获取模型列表。') }}</p>
    <template v-if="models.length">
      <details v-if="kind !== 'models'" class="model-catalog-results"><summary>{{ t('查看可用模型') }}<RemoteIcon name="down" /></summary><label class="model-catalog-search"><RemoteIcon name="search" /><input v-model="search" type="search" :placeholder="t('搜索模型')" :aria-label="t('搜索模型')" /></label><ul><li v-for="id in visibleModels" :key="id">{{ id }}</li></ul><p v-if="!visibleModels.length" class="model-catalog-hint">{{ t('没有找到对应内容') }}</p></details>
    </template>
    <p v-else-if="loaded" class="model-catalog-hint">{{ t('列表为空，可手动填写模型 ID。') }}</p>
  </div>
</template>

<script setup>
import { computed, ref, useId, nextTick, watch, onBeforeUnmount } from 'vue'
import { inputValue } from '../../utils/domEvents'
import RemoteAction from './RemoteAction.vue'
import RemoteFeedback from './RemoteFeedback.vue'
import RemoteIcon from './RemoteIcon.vue'
import RemoteSelect from './RemoteSelect.vue'
import { useRemoteManagement } from '../../composables/useRemoteManagement'
import { remoteState } from '../../stores/remote'
import { t } from '../../i18n/remote'

const props = defineProps({ kind: String, active: Boolean, maxLength: Number, modelValue: { type: Object, default: () => ({}) }, recordId: [String, Number], connectionDirty: Boolean, disabled: Boolean })
defineEmits(['select', 'input'])
const fieldId = `model-id-${useId()}`
const picker = ref(null)
const { read, guard } = useRemoteManagement()
const fetching = ref(false), loaded = ref(false), error = ref(''), models = ref([]), search = ref('')
const online = computed(() => remoteState.connection === 'online')
const providerNeedsSave = computed(() => props.kind === 'providers' && (!props.recordId || props.connectionDirty))
const visibleModels = computed(() => models.value.filter(id => id.toLowerCase().includes(search.value.trim().toLowerCase())))
let generation = 0, disposed = false
// 只观察连接参数；选中模型或修改名称不使已经获取的列表消失，密钥也不进入本机存储。
const connectionKey = computed(() => JSON.stringify([props.kind, props.recordId, props.connectionDirty,
  ...['providerConnectionId', 'connectionOverride', 'provider', 'connectionProtocol', 'connectionAuthMode', 'apiBase', 'apiKey'].map(key => props.modelValue[key])]))
watch(connectionKey, () => { generation++; models.value = []; loaded.value = false; error.value = ''; search.value = '' }, { flush: 'sync' })
onBeforeUnmount(() => { disposed = true; generation++ })

async function fetchModels() {
  if (fetching.value || props.disabled || !online.value || providerNeedsSave.value) return
  const request = generation, form = { ...props.modelValue }
  fetching.value = true; loaded.value = false; models.value = []; error.value = ''
  try {
    let values
    if (props.kind === 'providers' || form.providerConnectionId && !form.connectionOverride) {
      values = await read('providers.models', { id: props.kind === 'providers' ? props.recordId : form.providerConnectionId })
    } else {
      const body = { provider: form.provider || 'openai', apiKey: form.connectionAuthMode === 'none' ? '' : form.apiKey || '', connectionOverride: !!form.connectionOverride }
      if (form.apiBase?.trim()) body.apiBase = form.apiBase.trim()
      if (form.connectionProtocol) body.protocol = form.connectionProtocol
      values = await read('models.remote', { body })
    }
    guard()
    if (disposed || request !== generation) return
    if (!Array.isArray(values) || values.some(id => typeof id !== 'string')) throw new Error(t('暂时没能读取模型列表，请重试。'))
    models.value = [...new Set(values.map(id => id.trim()).filter(Boolean))]
    loaded.value = true
  } catch (failure) { if (!disposed && request === generation) error.value = failure.message }
  finally { if (!disposed) fetching.value = false }
  if (props.kind !== 'models' || !models.value.length) return
  await nextTick()
  if (!disposed && request === generation && props.active && form.modelId === props.modelValue.modelId) picker.value?.showOptions()
}
</script>

<style scoped>
.remote-model-catalog{min-width:0;margin-top:9px}
.model-catalog-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.model-catalog-toolbar>small{font-size:11px;color:var(--room-muted)}
.model-catalog-hint{font-size:11px;line-height:1.7;color:var(--room-muted);margin:8px 0}
.model-catalog-results{margin-top:12px;padding:12px;border:1px solid var(--room-line);border-radius:12px;background:var(--room-subtle)}
.model-catalog-results>summary{display:flex;align-items:center;justify-content:space-between;font-size:12px;color:var(--room-accent);cursor:pointer;list-style:none;min-height:28px}
.model-catalog-results>summary>svg{width:14px;height:14px}
.model-catalog-search{display:flex;align-items:center;gap:8px;margin-top:10px}
.model-catalog-search>svg{width:16px;height:16px;flex:none;color:var(--room-muted)}
.model-catalog-search>input{min-width:0;width:100%;min-height:40px;font:inherit;font-size:12px;padding:8px 10px;border:1px solid var(--room-line);border-radius:9px;color:var(--room-ink);background:var(--room-surface)}
.model-catalog-results>ul{max-height:240px;overflow:auto;overscroll-behavior:contain;list-style:none;padding:0;margin:10px 0 0}
.model-catalog-results li{padding:8px 2px;font-size:12px;line-height:1.6;overflow-wrap:anywhere;border-bottom:1px solid var(--room-line)}
.model-catalog-results li:last-child{border:0}
</style>
