<template>
  <RemoteSelect :compact="compact" :model-value="interactionMode" :label="t('对话模式')" :options="modeOptions" :disabled="disabled" @update:model-value="$emit('change', $event)">
    <template #prefix><RemoteIcon :name="modeIcon" /></template>
  </RemoteSelect>
</template>

<script setup>
import { computed } from 'vue'
import RemoteSelect from './RemoteSelect.vue'
import RemoteIcon from './RemoteIcon.vue'
import { t } from '../../i18n/remote'

const props = defineProps({ interactionMode: { type: String, default: 'chat' }, disabled: Boolean, compact: Boolean })
defineEmits(['change'])
const modeOptions = computed(() => [
  { value: 'solo', icon: 'heart', label: t('单聊', [], 'ui'), description: t('专注对话，角色直接回复') },
  { value: 'minimal', icon: 'leaf', label: t('极简'), description: t('轻量对话') },
  { value: 'chat', icon: 'chat', label: t('聊天'), description: t('日常交流') },
  { value: 'work', icon: 'code', label: t('工作'), description: t('处理任务与工具操作') },
])
const modeIcon = computed(() => modeOptions.value.find(option => option.value === props.interactionMode)?.icon || 'chat')
</script>
