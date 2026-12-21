<template>
  <div class="sq">
    <p v-if="!items.length" class="sq-empty">{{ emptyText }}</p>
    <ul v-else class="sq-list">
      <li v-for="p in items" :key="p.id" class="sq-item">
        <div class="sq-row">
          <img v-if="thumb(p)" :src="thumb(p)" alt="" class="sq-thumb" loading="lazy">
          <div class="sq-body">
            <p class="sq-when">🕒 {{ formatWhen(p.scheduled_at) }}</p>
            <p v-if="editing !== p.id" class="sq-text">{{ p.content || 'Media post' }}</p>
          </div>
        </div>
        <div v-if="editing === p.id" class="sq-edit">
          <textarea v-model="draftText" rows="3" maxlength="5000" class="sq-input" />
          <div class="sq-dt">
            <input v-model="draftDate" type="date" class="sq-input" :min="toLocalParts(minAt()).date">
            <input v-model="draftTime" type="time" class="sq-input">
          </div>
          <p class="sq-tz">{{ tzLabel }}</p>
          <p v-if="error" class="sq-error">{{ error }}</p>
          <div class="sq-actions">
            <button type="button" class="sq-btn primary" :disabled="busy" @click="save(p)">{{ $t('ui.save_efc0', 'Save') }}</button>
            <button type="button" class="sq-btn" @click="editing = ''">{{ $t('ui.close_bbfa', 'Close') }}</button>
          </div>
        </div>
        <div v-else class="sq-actions">
          <button type="button" class="sq-btn" :disabled="busy" @click="startEdit(p)">{{ $t('ui.edit_reschedule_16dc', 'Edit / reschedule') }}</button>
          <button type="button" class="sq-btn" :disabled="busy" @click="act(p.id, 'publish')">{{ $t('ui.publish_now_18ad', 'Publish now') }}</button>
          <button type="button" class="sq-btn" :disabled="busy" @click="act(p.id, 'cancel')">{{ $t('ui.move_to_drafts_1c96', 'Move to drafts') }}</button>
          <button type="button" class="sq-btn danger" :disabled="busy" @click="act(p.id, 'delete')">{{ $t('ui.delete_f6fd', 'Delete') }}</button>
        </div>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { formatScheduleWhen, localPartsToIso, scheduleTimeZoneLabel, toLocalParts, minScheduleAt as minAt } from '~/utils/schedule'

interface ScheduledItem { id: string, content: string | null, media_urls?: string[] | null, scheduled_at: string }
withDefaults(defineProps<{ emptyText?: string }>(), { emptyText: 'Nothing scheduled.' })

const items = ref<ScheduledItem[]>([])
const editing = ref('')
const draftText = ref('')
const draftDate = ref('')
const draftTime = ref('')
const busy = ref(false)
const error = ref('')
const tzLabel = scheduleTimeZoneLabel()
const formatWhen = formatScheduleWhen

const thumb = (p: ScheduledItem) => (p.media_urls ?? []).find(u => !/\.(mp4|mov|webm|m3u8)(\?|$)/i.test(u)) || ''
const message = (e: unknown) => (e as { data?: { statusMessage?: string }, statusMessage?: string })?.data?.statusMessage
  || (e as { statusMessage?: string })?.statusMessage || 'Could not update the scheduled post. Try again.'

const load = async () => {
  items.value = (await $fetch<{ posts: ScheduledItem[] }>('/api/posts/scheduled').catch(() => ({ posts: [] }))).posts ?? []
}

const startEdit = (p: ScheduledItem) => {
  editing.value = p.id
  error.value = ''
  draftText.value = p.content ?? ''
  const parts = toLocalParts(new Date(p.scheduled_at))
  draftDate.value = parts.date
  draftTime.value = parts.time
}

const save = async (p: ScheduledItem) => {
  error.value = ''
  const scheduledAt = localPartsToIso(draftDate.value, draftTime.value)
  if (!scheduledAt) { error.value = 'Pick a date and time.'; return }
  busy.value = true
  try {
    const body: Record<string, string> = { scheduledAt }
    if (draftText.value !== (p.content ?? '')) body.content = draftText.value
    await $fetch(`/api/posts/${p.id}/schedule`, { method: 'POST', body })
    editing.value = ''
    await load()
  } catch (e) { error.value = message(e) } finally { busy.value = false }
}

const act = async (id: string, action: 'publish' | 'cancel' | 'delete') => {
  if (action === 'delete' && !confirm('Delete this scheduled post? This cannot be undone.')) return
  busy.value = true
  try { await $fetch(`/api/posts/${id}/schedule`, { method: 'POST', body: { action } }) } catch (e) { alert(message(e)) }
  finally { busy.value = false }
  await load()
}

defineExpose({ load, count: computed(() => items.value.length) })
onMounted(load)
</script>

<style scoped>
.sq-empty { font-size: 13px; color: #94a3b8; }
.sq-list { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px; }
.sq-item { border: 1px solid #334155; border-radius: 12px; padding: 10px; background: rgba(15, 23, 42, 0.6); }
.sq-row { display: flex; gap: 10px; align-items: flex-start; }
.sq-thumb { width: 52px; height: 52px; border-radius: 8px; object-fit: cover; flex: none; }
.sq-body { min-width: 0; flex: 1; }
.sq-when { font-size: 12px; font-weight: 600; color: #6fffd4; margin: 0 0 4px; }
.sq-text { font-size: 13px; color: #e2e8f0; margin: 0; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; word-break: break-word; }
.sq-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.sq-btn { font-size: 12px; padding: 5px 10px; border-radius: 999px; border: 1px solid #475569; color: #e2e8f0; background: transparent; }
.sq-btn.primary { background: #6fffd4; color: #0f172a; border-color: #6fffd4; font-weight: 600; }
.sq-btn.danger { color: #fca5a5; border-color: #7f1d1d; }
.sq-btn:disabled { opacity: .5; }
.sq-edit { margin-top: 8px; display: grid; gap: 6px; }
.sq-dt { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.sq-input { width: 100%; padding: 8px 10px; border-radius: 10px; background: rgba(15, 23, 42, 0.8); border: 1px solid #334155; color: #f8fafc; font-size: 16px; color-scheme: dark; }
.sq-tz { font-size: 11px; color: #94a3b8; margin: 0; }
.sq-error { font-size: 12px; color: #fca5a5; margin: 0; }
</style>
