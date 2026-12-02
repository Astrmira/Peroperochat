<template>
  <button ref="trigger" type="button" class="reasoning-picker remote-select" :class="{ 'is-compact': compact }" :data-effort="shown" :disabled="disabled" :aria-label="`${tr('思考强度')}：${selectionLabel}`" aria-haspopup="dialog" :aria-expanded="open" @click="toggleOpen"><ReasoningIcon :level="shown" /><span>{{ compact ? compactLabel : selectionLabel }}</span><RemoteIcon name="down" /></button>
  <Teleport to="body">
    <div v-if="open && usePopover" class="reasoning-popover-backdrop" @click="open = false" />
    <Transition name="soft-popover">
      <section v-if="open && usePopover" class="reasoning-compact-popover remote-themed" data-ui="soft" role="dialog" :aria-label="tr('思考强度')" :data-remote-theme="remoteTheme?.mode" :data-journal="remoteTheme?.mode" :data-reduce-motion="remoteTheme?.reduceMotion" :style="[popoverStyle, remoteTheme?.style]">
        <div class="reasoning-options" :aria-label="tr('思考强度')"><button v-for="item in choices" :key="item.value" type="button" :data-effort="item.level" :aria-pressed="modelValue === item.value" :class="{ selected: modelValue === item.value }" @click="choose(item.value)"><ReasoningIcon :level="item.level" :running="open && modelValue === item.value" /><span><strong>{{ item.label }}</strong><small>{{ item.hint }}</small></span><RemoteIcon v-if="modelValue === item.value" name="check" /></button></div>
      </section>
    </Transition>
  </Teleport>
  <RoomDrawer v-if="open && !usePopover" :title="tr('这次，要想多深？')" @close="open = false"><div class="reasoning-options" :aria-label="tr('思考强度')"><button v-for="item in choices" :key="item.value" type="button" :data-effort="item.level" :aria-pressed="modelValue === item.value" :class="{ selected: modelValue === item.value }" @click="choose(item.value)"><ReasoningIcon :level="item.level" :running="open && modelValue === item.value" /><span><strong>{{ item.label }}</strong><small>{{ item.hint }}</small></span><RemoteIcon v-if="modelValue === item.value" name="check" /></button></div><p class="reasoning-picker-hint">{{ tr(inherit ? '自动会沿用默认配置，只显示当前模型支持的选项。' : '不额外指定时，不向模型发送思考强度参数。') }}</p></RoomDrawer>
</template>
<script setup>
import { computed, ref, watch, inject, onBeforeUnmount } from 'vue'
import RoomDrawer from './RoomDrawer.vue'
import RemoteIcon from '../remote/RemoteIcon.vue'
import ReasoningIcon from './ReasoningIcon.vue'
import { REMOTE_THEME } from '../../services/remoteTheme'
import { reasoningLevel, reasoningLabels, reasoningHints } from '../../utils/reasoningAppearance'
import { t } from '../../i18n/remote'
const props = defineProps({ modelValue: { type: String, default: '' }, options: { type: /** @type {import('vue').PropType<import('../../types/ui').ChoiceOption[]>} */ (Array), default: () => [] }, effective: { type: String, default: 'unknown' }, inherit: Boolean, compact: Boolean, disabled: Boolean })
const emit = defineEmits(['update:modelValue'])
const tr = (key, values) => t(key, values, 'expression')
const trigger = ref(null), open = ref(false), usePopover = ref(false), popoverStyle = ref({})
const remoteTheme = inject(REMOTE_THEME, null)
const shown = computed(() => props.modelValue ? reasoningLevel(props.modelValue) : props.inherit ? props.effective : 'default')
const selectionLabel = computed(() => tr(props.modelValue === 'minimal' ? '极低' : reasoningLabels[shown.value] || '思考'))
const compactLabel = computed(() => shown.value === 'unknown' ? tr('思考') : shown.value === 'default' ? tr('思考 · 默认') : tr('思考 · {0}', [selectionLabel.value]))
const choices = computed(() => props.options.map(item => {
  const value = String(item.value ?? ''), level = value ? reasoningLevel(value) : props.inherit ? props.effective : 'default'
  return { value, level, label: !value ? tr(props.inherit ? '自动' : '不额外指定') : value === 'minimal' ? tr('极低') : tr(reasoningLabels[level] || item.label), hint: !value && props.inherit ? tr('当前：{0}', [tr(reasoningLabels[props.effective] || '思考')]) : tr(reasoningHints[level] || '交给模型自行决定') }
}))
function onPopoverKey(event) { if (event.key === 'Escape') { event.stopPropagation(); open.value = false } }
function onViewportChange() { open.value = false }
function toggleOpen() {
  if (props.disabled) return
  if (open.value) { open.value = false; return }
  if (props.compact && remoteTheme && typeof window !== 'undefined' && window.innerWidth >= 760 && trigger.value) {
    const rect = trigger.value.getBoundingClientRect()
    const width = Math.min(300, Math.max(220, window.innerWidth - 32))
    const left = Math.max(16, Math.min(rect.left, window.innerWidth - width - 16))
    const bottom = Math.max(16, window.innerHeight - rect.top + 8)
    popoverStyle.value = { left: `${Math.round(left)}px`, bottom: `${Math.round(bottom)}px`, width: `${Math.round(width)}px` }
    usePopover.value = true
  } else {
    usePopover.value = false
  }
  open.value = true
}
function choose(value) { if (props.disabled) return; emit('update:modelValue', value); open.value = false }
watch(open, value => {
  if (typeof window === 'undefined') return
  if (value && usePopover.value) {
    window.addEventListener('keydown', onPopoverKey, true)
    window.addEventListener('resize', onViewportChange)
  } else {
    window.removeEventListener('keydown', onPopoverKey, true)
    window.removeEventListener('resize', onViewportChange)
  }
})
watch(() => props.disabled, value => { if (value) open.value = false })
onBeforeUnmount(() => {
  if (typeof window === 'undefined') return
  window.removeEventListener('keydown', onPopoverKey, true)
  window.removeEventListener('resize', onViewportChange)
})
</script>
<style scoped>
.reasoning-popover-backdrop { position:fixed; inset:0; z-index:1499; background:transparent; }
.reasoning-compact-popover { position:fixed; z-index:1500; max-height:min(360px, calc(100dvh - 96px)); overflow-y:auto; overscroll-behavior:contain; padding:8px; border:1px solid var(--room-line); border-radius:14px; background:var(--room-surface); color:var(--room-ink); box-shadow:0 12px 34px color-mix(in srgb, var(--room-ink) 16%, transparent); }
</style>
