<template>
  <section class="remote-thread-skills">
    <RemoteFeedback :message="error" />
    <RemoteFeedback :message="notice" tone="success" />
    <div class="thread-tool-filter">
      <label class="remote-search"><RemoteIcon name="search" /><input v-model="search" type="search" :placeholder="tr('查找技能')" :aria-label="tr('查找技能')" /></label>
      <button type="button" class="room-icon-button" :aria-label="t('刷新')" :disabled="busy || !online || hasChanges" @click="run(load)"><RemoteIcon name="refresh" /></button>
    </div>
    <RemoteAction v-if="unresolved" icon="alert" @click="$emit('pending')">{{ tr('查看操作状态') }}</RemoteAction>
    <section v-if="data" class="thread-tool-section" data-section="skills">
      <h3><RemoteIcon name="skill" /><span>{{ t('可选技能') }}</span><small>{{ selected.length }} / {{ data.skills.length }}</small></h3>
      <article v-for="skill in visible" :key="skill.id" class="thread-tool-row" :data-state="selected.includes(skill.id) ? 'skill' : 'manual-disabled'">
        <span class="thread-tool-symbol"><RemoteIcon name="skill" /></span>
        <div class="thread-tool-copy"><strong>{{ skill.name || skill.id }}</strong><p v-if="skill.description">{{ skill.description }}</p></div>
        <RoomSwitch :model-value="selected.includes(skill.id)" :label="skill.name || skill.id" :disabled="paused || busy || unresolved || !online" @update:model-value="toggle(skill.id, $event)" />
      </article>
      <p v-if="!visible.length" class="room-empty">{{ data.skills.length ? t('没有找到对应内容') : tr('当前会话没有可选技能') }}</p>
    </section>
    <p v-else-if="busy" class="remote-help" role="status">{{ t('正在读取…') }}</p>
  </section>
</template>
<script setup>
import { computed, onMounted, ref } from 'vue'
import RoomSwitch from '../companion/RoomSwitch.vue'
import RemoteAction from './RemoteAction.vue'
import RemoteFeedback from './RemoteFeedback.vue'
import RemoteIcon from './RemoteIcon.vue'
import { useRemoteManagement } from '../../composables/useRemoteManagement'
import { remoteState } from '../../stores/remote'
import { t } from '../../i18n/remote'

const props = defineProps({ threadId: { type: String, required: true }, paused: Boolean })
const emit = defineEmits(['updated', 'pending'])
const { read, write, run, guard, busy, error, unresolved } = useRemoteManagement()
const tr = (source, values = []) => t(source, values, 'alignment')
const data = ref(null), selected = ref([]), search = ref(''), notice = ref('')
const online = computed(() => remoteState.connection === 'online')
const visible = computed(() => (data.value?.skills || []).filter(skill => `${skill.name} ${skill.id} ${skill.description}`.toLowerCase().includes(search.value.trim().toLowerCase())))
const hasChanges = computed(() => JSON.stringify([...selected.value].sort()) !== JSON.stringify([...(data.value?.enabledSkills || [])].sort()))

function toggle(id, enabled) {
  selected.value = enabled ? [...new Set([...selected.value, id])] : selected.value.filter(value => value !== id)
}
function install(value) {
  if (value?.threadId !== props.threadId || !Array.isArray(value.skills) || !Array.isArray(value.enabledSkills)) throw new Error(tr('技能配置响应不完整，请重新读取'))
  data.value = value
  selected.value = [...value.enabledSkills]
}
async function load() {
  if (hasChanges.value) throw new Error(tr('请先保存技能选择，再重新读取'))
  install(await read('thread.skills', { id: props.threadId }))
}
async function save() {
  if (props.paused) return
  const value = await write('thread.save_skills', { id: props.threadId, body: { enabledSkills: [...selected.value] } })
  guard(); install(value)
  notice.value = tr('技能选择已保存，下次回复生效')
  emit('updated')
}
const canSave = computed(() => !props.paused && online.value && !busy.value && !unresolved.value && hasChanges.value)
function saveSelection() { if (canSave.value) return run(save) }
defineExpose({ busy, hasChanges, canSave, saveSelection })
onMounted(() => run(load))
</script>
