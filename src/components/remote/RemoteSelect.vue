<template>
  <button ref="trigger" type="button" class="remote-select" :class="{ 'remote-select-chip': compact }" :disabled="disabled" :aria-label="`${label}：${selected?.label || t(placeholder)}`" aria-haspopup="dialog" :aria-expanded="open" @click="toggleOpen"><slot name="prefix" /><span>{{ displayLabel || selected?.label || t(placeholder) }}</span><RemoteIcon name="down" /></button>
  <Teleport to="body">
    <div v-if="open && usePopover" class="remote-popover-backdrop" @click="open = false" />
    <Transition name="soft-popover">
      <section v-if="open && usePopover" class="remote-compact-popover remote-themed" data-ui="soft" role="dialog" :aria-label="label" :data-remote-theme="remoteTheme?.mode" :data-journal="remoteTheme?.mode" :data-reduce-motion="remoteTheme?.reduceMotion" :style="[popoverStyle, remoteTheme?.style]">
        <label v-if="options.length > 8" class="remote-search"><RemoteIcon name="search" /><input v-model="search" type="search" :placeholder="t('输入关键词查找')" :aria-label="t('输入关键词查找')" /></label>
        <div class="remote-select-options"><button v-for="item in filtered" :key="String(item.value)" type="button" :disabled="item.disabled" :aria-disabled="item.disabled || undefined" :aria-pressed="modelValue === item.value" :class="{ selected: modelValue === item.value }" @click="choose(item.value)"><RemoteIcon v-if="item.icon" :name="item.icon" /><span>{{ item.label }}<small v-if="item.description">{{ item.description }}</small></span><RemoteIcon v-if="modelValue === item.value" name="check" /></button><p v-if="!filtered.length" class="room-empty">{{ t('没有找到对应内容') }}</p></div>
      </section>
    </Transition>
  </Teleport>
  <RoomDrawer v-if="open && !usePopover" :title="label" @close="open = false"><label v-if="options.length > 8" class="remote-search"><RemoteIcon name="search" /><input v-model="search" type="search" :placeholder="t('输入关键词查找')" :aria-label="t('输入关键词查找')" /></label><div class="remote-select-options"><button v-for="item in filtered" :key="String(item.value)" type="button" :disabled="item.disabled" :aria-disabled="item.disabled || undefined" :aria-pressed="modelValue === item.value" :class="{ selected: modelValue === item.value }" @click="choose(item.value)"><RemoteIcon v-if="item.icon" :name="item.icon" /><span>{{ item.label }}<small v-if="item.description">{{ item.description }}</small></span><RemoteIcon v-if="modelValue === item.value" name="check" /></button><p v-if="!filtered.length" class="room-empty">{{ t('没有找到对应内容') }}</p></div></RoomDrawer>
</template>
<script setup>
import { ref, computed, watch, inject, onBeforeUnmount } from 'vue'
import RoomDrawer from '../companion/RoomDrawer.vue'
import RemoteIcon from './RemoteIcon.vue'
import { REMOTE_THEME } from '../../services/remoteTheme'
import { t } from '../../i18n/remote'
const props = defineProps({ modelValue: { type: String, default: '' }, label: { type: String, default: '选择选项' }, placeholder: { type: String, default: '请选择' }, displayLabel: String, compact: Boolean, options: { type: /** @type {import('vue').PropType<import('../../types/ui').ChoiceOption[]>} */ (Array), default: () => [] }, disabled: Boolean })
const emit = defineEmits(['update:modelValue'])
const trigger = ref(null), open = ref(false), search = ref(''), usePopover = ref(false), popoverStyle = ref({})
const remoteTheme = inject(REMOTE_THEME, null)
const selected = computed(() => props.options.find(item => item.value === props.modelValue))
const filtered = computed(() => props.options.filter(item => `${item.label} ${item.description || ''}`.toLowerCase().includes(search.value.trim().toLowerCase())))
function onPopoverKey(event) { if (event.key === 'Escape') { event.stopPropagation(); open.value = false } }
function onViewportChange() { open.value = false }
function toggleOpen() {
  if (props.disabled) return
  if (open.value) { open.value = false; return }
  // 宽屏紧凑选择器使用就地浮层，避免全屏遮罩抽屉打断对话输入流。
  if (props.compact && remoteTheme && typeof window !== 'undefined' && window.innerWidth >= 760 && trigger.value) {
    const rect = trigger.value.getBoundingClientRect()
    const width = Math.min(320, Math.max(220, window.innerWidth - 32))
    const left = Math.max(16, Math.min(rect.left, window.innerWidth - width - 16))
    const bottom = Math.max(16, window.innerHeight - rect.top + 8)
    popoverStyle.value = { left: `${Math.round(left)}px`, bottom: `${Math.round(bottom)}px`, width: `${Math.round(width)}px` }
    usePopover.value = true
  } else {
    usePopover.value = false
  }
  open.value = true
}
function choose(value) { if (props.disabled || props.options.find(option => option.value === value)?.disabled) return; emit('update:modelValue', value); open.value = false }
defineExpose({ showOptions() { if (!open.value) toggleOpen() } })
watch(open, value => {
  search.value = ''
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
.remote-select { display:flex; align-items:center; justify-content:space-between; gap:12px; width:100%; min-height:44px; padding:11px 12px; border:1px solid var(--room-line); border-radius:12px 12px 12px 4px; background:var(--room-surface); color:var(--room-ink); text-align:left; font:inherit; }
.remote-select > span { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }.remote-select svg { width:15px; height:15px; color:var(--room-accent); }.remote-select:disabled { opacity:.45; }.remote-select-options { display:grid; gap:4px; }.remote-select-options > button { display:flex; align-items:center; gap:12px; min-height:42px; padding:9px 11px; border:1px solid transparent; border-radius:10px; background:transparent; color:var(--room-ink); text-align:left; font:inherit; font-size:13px; cursor:pointer; }.remote-select-options > button:hover:not(:disabled) { background:var(--room-subtle); }.remote-select-options > button.selected { border-color:var(--room-line); background:var(--room-subtle); color:var(--room-accent); }.remote-select-options > button > span { flex:1; min-width:0; overflow-wrap:anywhere; }.remote-select-options > button:disabled { opacity:.45; cursor:default; }.remote-select-options small { display:block; color:var(--room-muted); font-size:11px; margin-top:3px; }.remote-select-options svg { width:17px; height:17px; color:var(--room-accent); }
.remote-popover-backdrop { position:fixed; inset:0; z-index:1499; background:transparent; }
.remote-compact-popover { position:fixed; z-index:1500; max-height:min(360px, calc(100dvh - 96px)); overflow-y:auto; overscroll-behavior:contain; padding:8px; border:1px solid var(--room-line); border-radius:14px; background:var(--room-surface); color:var(--room-ink); box-shadow:0 12px 34px color-mix(in srgb, var(--room-ink) 16%, transparent); }
.remote-compact-popover .remote-search { margin-bottom:6px; }
</style>
<style scoped>
.remote-select-chip{width:auto;min-width:0;min-height:38px;gap:5px;padding:5px 3px;border:0;border-radius:7px;background:transparent;color:var(--room-accent);font-size:12px;line-height:1.3;font-weight:500}
.remote-select-chip:hover:not(:disabled){background:var(--room-subtle)}.remote-select-chip>span{flex:0 1 auto}.remote-select-chip>svg:last-child{width:11px;height:11px;flex:none;opacity:.65}.remote-select-chip:disabled{opacity:.6}
</style>
