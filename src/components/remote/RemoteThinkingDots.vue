<template>
  <button v-if="expandable" type="button" class="chat-thinking-dots" aria-haspopup="dialog" :aria-label="`${thinking} · ${t('查看详情')}`" @click="$emit('expand')">
    <i /><i /><i />
  </button>
  <span v-else class="chat-thinking-dots" role="status" :aria-label="thinking"><i /><i /><i /></span>
</template>

<script setup>
import { computed } from 'vue'
import { t } from '../../i18n/remote'

defineProps({ expandable: Boolean })
defineEmits(['expand'])
const thinking = computed(() => t('思考中', [], 'renewal'))
</script>

<style scoped>
.chat-thinking-dots {
  display: flex;
  width: fit-content;
  min-height: 40px;
  align-items: center;
  gap: 5px;
  padding: 0 15px;
  border: 0;
  border-radius: 7px 19px 19px;
  color: var(--dialogue-key);
  background: var(--dialogue-bubble);
}
[data-background='active'] .chat-thinking-dots { background: var(--bg-reading-fill); }
button.chat-thinking-dots { cursor: pointer; }
.chat-thinking-dots i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  animation: chat-thinking 1.2s ease-in-out infinite;
}
.chat-thinking-dots i:nth-child(2) { animation-delay: .15s; }
.chat-thinking-dots i:nth-child(3) { animation-delay: .3s; }
@keyframes chat-thinking {
  0%, 60%, 100% { opacity: .4; transform: none; }
  30% { opacity: 1; transform: translateY(-3px); }
}
</style>
