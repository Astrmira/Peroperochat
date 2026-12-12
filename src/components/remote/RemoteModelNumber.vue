<template>
  <div class="model-number" :data-ui-tone="tone" :class="{ 'has-range': max != null }">
    <div class="model-number-heading"><RemoteIcon :name="icon" /><label :for="inputId">{{ t(label) }}</label><button v-if="!required" type="button" :disabled="disabled || value == null" :aria-label="t('将{0}恢复默认', [t(label)])" @click="$emit('change', null)">{{ t(value == null ? '默认' : '重置') }}</button></div>
    <div class="model-number-value"><input :id="inputId" :value="value ?? ''" :disabled="disabled" :required="required" type="number" :inputmode="integer ? 'numeric' : 'decimal'" :min="min" :max="max" :step="integer ? 1 : 'any'" :placeholder="t('默认')" @input="change" /><span v-if="unit">{{ unit }}</span></div>
    <input v-if="max != null" class="model-range" type="range" :aria-label="t(label)" :min="min" :max="max" :step="integer ? 1 : 0.01" :disabled="disabled" :value="value ?? min" @input="change" />
    <small>{{ t(help) }}</small>
  </div>
</template>
<script setup>
import { useId } from 'vue'
import RemoteIcon from './RemoteIcon.vue'
import { t } from '../../i18n/remote'
defineProps({ value: Number, label: String, help: String, icon: String, unit: String, min: Number, max: Number, integer: Boolean, disabled: Boolean, required: Boolean, tone: { type: String, default: 'blue' } })
const emit = defineEmits(['change'])
const inputId = `model-number-${useId()}`
function change(event) {
  if (event.target.validity.badInput) return
  const value = event.target.value === '' ? null : Number(event.target.value)
  if (value === null || Number.isFinite(value)) emit('change', value)
}
</script>
<style scoped>
.model-number { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 6px; }
.model-number.has-range { grid-column: 1 / -1; grid-template-columns: minmax(0,1fr) 82px; align-items: center; gap: 2px 14px; }
.model-number-heading { display: flex; align-items: center; gap: 6px; min-height: 32px; min-width: 0; }
.model-number-heading > svg { width: 17px; height: 17px; flex: none; color: var(--ui-tone); }
.model-number-heading label { font-size: 13px; color: var(--ui-ink); font-weight: 550; line-height: 1.4; overflow-wrap: anywhere; }
.model-number-heading button { margin-left: auto; min-height: 32px; padding: 0 2px; border: 0; background: none; color: var(--ui-accent); font: inherit; font-size: 12px; cursor: pointer; }
.model-number-heading button:disabled { visibility: hidden; }
.model-number-value { display: flex; align-items: center; min-height: 40px; padding: 0 10px; gap: 3px; background: var(--control-fill); border: 1px solid var(--ui-contour); border-radius: 10px; }
.model-number-value:focus-within { background: var(--ui-paper); border-color: var(--ui-accent); box-shadow: var(--ui-focus); }
.model-number-value input { min-width: 0; width: 100%; min-height: 36px; padding: 0; border: 0; outline: none; font: inherit; font-size: 15px; font-variant-numeric: tabular-nums; background: transparent; color: var(--ui-ink); }
.model-number-value span, .model-number small { font-size: 11px; line-height: 1.5; color: var(--ui-muted); }
.model-number small { grid-column: 1 / -1; }
.model-number .model-range { width: 100%; height: 28px; margin: 0; accent-color: var(--ui-tone); cursor: pointer; }
.has-range .model-number-value { grid-column: 2; grid-row: 1 / 3; }
@media (max-width: 359px) { .model-number { grid-column: 1 / -1; } }
</style>
