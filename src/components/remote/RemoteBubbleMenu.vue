<template>
  <Teleport to="body">
    <div v-if="open" class="remote-bubble-menu-root" @pointerdown.self="onBackdropTap" @click.self="onBackdropTap" @contextmenu.prevent @selectstart.prevent>
      <Transition name="soft-popover" appear>
        <div ref="panel" class="remote-bubble-menu remote-themed" role="menu" data-ui="soft" :data-remote-theme="theme?.mode || 'light'" :data-journal="theme?.mode || 'light'" :data-reduce-motion="theme?.reduceMotion ? 'true' : undefined" :style="[theme?.style, menuStyle]" @click.stop>
          <button v-for="item in items" :key="item.id" type="button" role="menuitem" :data-ui-tone="tones[item.id] || 'blue'" :class="{ 'is-danger': item.danger, 'is-active': item.active }" :disabled="item.disabled" @click="choose(item)">
            <RemoteIcon :name="item.icon" />
            <span>{{ item.label }}</span>
          </button>
        </div>
      </Transition>
    </div>
  </Teleport>
</template>

<script setup>
import { inject, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import RemoteIcon from './RemoteIcon.vue'
import { REMOTE_THEME } from '../../services/remoteTheme'

const tones = { copy: 'blue', quote: 'mint', detail: 'violet', speech: 'rose', regenerate: 'mint', edit: 'amber', rewind: 'danger' }
const props = defineProps({
  open: Boolean,
  anchor: { type: Object, default: null },
  items: { type: Array, default: () => [] },
})
const emit = defineEmits(['close', 'select'])

const theme = inject(REMOTE_THEME, null)
const panel = ref(null)
const menuStyle = ref({ left: '-9999px', top: '-9999px' })
let openedAt = 0

function onBackdropTap() {
  // 防止长按刚弹出浮窗时手指抬起瞬间误触遮罩导致立刻关闭。
  if (Date.now() - openedAt < 220) return
  emit('close')
}

// 按气泡或点击位置就近定位，优先贴在气泡上方并自动避让屏幕边界。
function positionMenu() {
  const el = panel.value
  const anchor = props.anchor
  if (!el || !anchor) return
  const vw = window.innerWidth
  const vh = window.innerHeight
  const margin = 12
  const rect = el.getBoundingClientRect()
  const w = rect.width || 240
  const h = rect.height || 64
  const centerX = anchor.rect ? anchor.rect.left + anchor.rect.width / 2 : anchor.x
  const left = Math.max(margin, Math.min(vw - w - margin, centerX - w / 2))
  const preferAbove = anchor.rect ? anchor.rect.top - h - 10 : anchor.y - h - 12
  const preferBelow = anchor.rect ? anchor.rect.bottom + 10 : anchor.y + 12
  let top = preferAbove
  if (top < margin + 44) {
    top = preferBelow + h <= vh - margin ? preferBelow : Math.max(margin, vh - h - margin)
  }
  menuStyle.value = { left: `${Math.round(left)}px`, top: `${Math.round(top)}px` }
}

function choose(item) {
  if (item.disabled) return
  emit('select', item.id)
}

function onKeydown(event) {
  if (props.open && event.key === 'Escape') {
    event.preventDefault()
    emit('close')
  }
}

function onViewportChange() {
  if (props.open) emit('close')
}

watch(() => [props.open, props.anchor], async ([isOpen]) => {
  if (!isOpen) return
  openedAt = Date.now()
  await nextTick()
  positionMenu()
}, { flush: 'post' })

window.addEventListener('keydown', onKeydown)
window.addEventListener('resize', onViewportChange)
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', onViewportChange)
})
</script>

<style>
.remote-bubble-menu-root {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: transparent;
  -webkit-touch-callout: none;
  -webkit-user-select: none;
  user-select: none;
}
.remote-bubble-menu {
  position: fixed;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 2px;
  max-width: min(318px, calc(100vw - 24px));
  padding: 6px;
  border: 1px solid var(--ui-line);
  border-radius: 16px;
  background: color-mix(in srgb, var(--ui-raised) 96%, transparent);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  box-shadow: 0 10px 30px color-mix(in srgb, var(--ui-ink) 14%, transparent), 0 2px 8px color-mix(in srgb, var(--ui-ink) 6%, transparent);
}
.remote-bubble-menu > button {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: 56px;
  padding: 7px 8px;
  border: 0;
  border-radius: 11px;
  background: transparent;
  color: var(--ui-ink);
  font: inherit;
  font-size: 11px;
  line-height: 1.25;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms, color 140ms, transform 160ms var(--ui-spring);
}
.remote-bubble-menu > button > svg {
  width: 19px;
  height: 19px;
  color: var(--ui-tone);
}
.remote-bubble-menu > button:hover:not(:disabled) {
  background: var(--ui-soft);
  color: var(--ui-accent);
}
.remote-bubble-menu > button:hover:not(:disabled) > svg {
  color: var(--ui-accent);
}
.remote-bubble-menu > button.is-active {
  color: var(--ui-accent);
  background: var(--ui-soft);
}
.remote-bubble-menu > button.is-active > svg {
  color: var(--ui-accent);
}
.remote-bubble-menu > button.is-danger {
  color: var(--danger);
}
.remote-bubble-menu > button.is-danger > svg {
  color: var(--danger);
}
.remote-bubble-menu > button.is-danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--danger) 10%, transparent);
}
.remote-bubble-menu > button:disabled {
  opacity: .38;
  cursor: default;
}
</style>
