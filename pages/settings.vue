<template>
  <div class="min-h-screen bg-slate-950 text-slate-100 font-sans p-2 sm:p-4 md:p-8">
    <main class="max-w-3xl mx-auto bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-5 md:p-8 shadow-2xl">
      <div class="mb-3 sm:mb-6 border-b border-slate-800 pb-3 sm:pb-5 flex items-center gap-3">
        <button class="text-slate-400 hover:text-white" :aria-label="$t('ui.back_b52b', 'Back')" @click="goBack"><Icon name="arrow-left" size="20" /></button>
        <div>
          <h1 class="text-xl sm:text-2xl font-black tracking-tight text-white">{{ $t('settings.title') }}</h1>
          <p class="text-xs text-slate-400 mt-1">{{ $t('ui.everything_here_saves_to_your_ac_828a', 'Everything here saves to your account right away.') }}</p>
        </div>
      </div>

      <div class="flex gap-1.5 border-b border-slate-800 mb-3 sm:mb-6 pb-2 overflow-x-auto no-scrollbar -mx-1 px-1">
        <button v-for="tab in tabs" :key="tab.id" :class="['px-3 py-1.5 sm:px-4 sm:py-2 text-xs font-bold rounded-full whitespace-nowrap border flex-shrink-0', activeTab === tab.id ? 'tab-active' : 'tab-inactive']" @click="setTab(tab.id)">
          {{ tab.label }}
        </button>
      </div>

      <div class="space-y-2 sm:space-y-3">
        <template v-if="activeTab === 'account'">
          <NuxtLink v-for="link in accountLinks" :key="link.to" :to="link.to" class="row">
            <span class="flex items-center gap-3 min-w-0"><Icon :name="link.icon" size="18" class="text-indigo-400 flex-shrink-0" /><span class="min-w-0"><span class="block text-sm font-bold text-white">{{ link.label }}</span><span class="block text-[11px] text-slate-400 truncate">{{ link.hint }}</span></span></span>
            <Icon name="chevron-right" size="16" class="text-slate-500 flex-shrink-0" />
          </NuxtLink>
          <div class="row">
            <span class="min-w-0"><span class="block text-sm font-bold text-white">{{ $t('ui.wallet_lock_7afc', 'Wallet lock') }}</span><span class="block text-[11px] text-slate-400">{{ $t('ui.ask_for_your_password_to_open_th_9977', 'Ask for your password to open the wallet, withdraw or use P2P after this long without activity. You stay signed in.') }}</span></span>
            <select :value="Math.min(userSettings.general.idleLogoutMinutes || 30, 480)" class="sel" @change="updateUserSettings('general', { idleLogoutMinutes: Number(($event.target as HTMLSelectElement).value) })">
              <option v-for="m in [15, 30, 60, 120, 240, 480]" :key="m" :value="m">{{ m < 60 ? `${m} min` : `${m / 60} h` }}</option>
            </select>
          </div>
        </template>

        <template v-if="activeTab === 'privacy'">
          <div class="row">
            <span class="min-w-0"><span class="block text-sm font-bold text-white">{{ $t('ui.who_can_see_my_status_2c4c', 'Who can see my status') }}</span><span class="block text-[11px] text-slate-400">{{ $t('ui.everyone_also_lets_suggested_pal_385e', '"Everyone" also lets suggested PALs see it') }}</span></span>
            <select :value="userSettings.privacy.status" class="sel" @change="updateUserSettings('privacy', { status: ($event.target as HTMLSelectElement).value as 'everyone' | 'contacts' | 'nobody' })">
              <option value="everyone">{{ $t('ui.everyone_c756', 'Everyone') }}</option>
              <option value="contacts">{{ $t('ui.my_pals_41a7', 'My PALs') }}</option>
              <option value="nobody">{{ $t('ui.nobody_148b', 'Nobody') }}</option>
            </select>
          </div>
          <div class="row">
            <span class="min-w-0"><span class="block text-sm font-bold text-white">{{ $t('ui.message_button_pals_only_90e0', 'Message button: PALs only') }}</span><span class="block text-[11px] text-slate-400">{{ messagePrivacyHint }}</span></span>
            <button v-if="!messagePrivacy || ['rejected', 'revoked', 'cancelled'].includes(messagePrivacy.status)" type="button" class="sel" :disabled="messagePrivacyBusy" @click="setMessagePrivacy('request')">{{ $t('ui.request_4aed', 'Request') }}</button>
            <button v-else type="button" class="sel" :disabled="messagePrivacyBusy" @click="setMessagePrivacy('cancel')">{{ messagePrivacy.status === 'approved' ? 'Turn off' : 'Withdraw' }}</button>
          </div>
          <div v-for="field in visibilityFields" :key="field.key" class="row">
            <span class="min-w-0"><span class="block text-sm font-bold text-white">{{ field.label }}</span><span class="block text-[11px] text-slate-400">{{ field.hint }}</span></span>
            <select :value="userSettings.privacy[field.key]" class="sel" @change="updateUserSettings('privacy', { [field.key]: ($event.target as HTMLSelectElement).value as 'everyone' | 'contacts' | 'nobody' })">
              <option value="everyone">{{ $t('ui.everyone_c756', 'Everyone') }}</option>
              <option value="contacts">{{ $t('ui.my_pals_41a7', 'My PALs') }}</option>
              <option value="nobody">{{ $t('ui.nobody_148b', 'Nobody') }}</option>
            </select>
          </div>
          <label class="row cursor-pointer">
            <span class="min-w-0"><span class="block text-sm font-bold text-white">{{ $t('ui.read_receipts_3259', 'Read receipts') }}</span><span class="block text-[11px] text-slate-400">{{ $t('ui.off_others_don_t_see_when_you_ve_e1f0', 'Off: others don\'t see when you\'ve read their messages, and you don\'t see theirs') }}</span></span>
            <input type="checkbox" class="tog" :checked="userSettings.privacy.readReceipts" @change="updateUserSettings('privacy', { readReceipts: !userSettings.privacy.readReceipts })">
          </label>
          <label class="row cursor-pointer">
            <span class="min-w-0"><span class="block text-sm font-bold text-white">{{ $t('ui.private_account_1eb7', 'Private account') }}</span><span class="block text-[11px] text-slate-400">{{ $t('ui.only_approved_followers_see_your_5927', 'Only approved followers see your posts') }}</span></span>
            <input type="checkbox" class="tog" :checked="userSettings.privacy.isPrivateAccount" @change="updateUserSettings('privacy', { isPrivateAccount: !userSettings.privacy.isPrivateAccount })">
          </label>
          <NuxtLink to="/profile/edit" class="row">
            <span class="min-w-0"><span class="block text-sm font-bold text-white">{{ $t('ui.profile_fields_online_status_4104', 'Profile fields & online status') }}</span><span class="block text-[11px] text-slate-400">{{ $t('ui.choose_which_profile_details_are_a465', 'Choose which profile details are public and whether you appear online') }}</span></span>
            <Icon name="chevron-right" size="16" class="text-slate-500 flex-shrink-0" />
          </NuxtLink>
        </template>

        <template v-if="activeTab === 'notifications'">
          <label class="row cursor-pointer">
            <span class="min-w-0"><span class="block text-sm font-bold text-white">{{ $t('ui.notification_sound_f76c', 'Notification sound') }}</span><span class="block text-[11px] text-slate-400">{{ $t('ui.play_a_sound_when_a_new_notifica_f400', 'Play a sound when a new notification arrives') }}</span></span>
            <input type="checkbox" class="tog" :checked="userSettings.notifications.sound !== false" @change="updateUserSettings('notifications', { sound: userSettings.notifications.sound === false })">
          </label>
          <label class="row cursor-pointer">
            <span class="min-w-0"><span class="block text-sm font-bold text-white">{{ $t('ui.conversation_tones_f285', 'Conversation tones') }}</span><span class="block text-[11px] text-slate-400">{{ $t('ui.play_a_sound_for_new_chat_messag_ca92', 'Play a sound for new chat messages') }}</span></span>
            <input type="checkbox" class="tog" :checked="userSettings.notifications.conversationTones !== false" @change="updateUserSettings('notifications', { conversationTones: userSettings.notifications.conversationTones === false })">
          </label>
          <div class="row">
            <span class="min-w-0"><span class="block text-sm font-bold text-white">{{ $t('ui.message_ringtone_bac1', 'Message ringtone') }}</span><span class="block text-[11px] text-slate-400">{{ $t('ui.tap_a_tone_to_hear_it_d443', 'Tap a tone to hear it') }}</span></span>
            <select class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-white" :value="userSettings.notifications.messageTone || 'chime'" @change="pickTone(($event.target as HTMLSelectElement).value)">
              <option v-for="(t, key) in MESSAGE_TONES" :key="key" :value="key">{{ t.label }}</option>
            </select>
          </div>
          <div v-if="webPush.supported" class="row">
            <span class="min-w-0"><span class="block text-sm font-bold text-white">{{ $t('ui.call_alerts_in_this_browser_10ea', 'Call alerts in this browser') }}</span><span class="block text-[11px] text-slate-400">{{ webPush.permission.value === 'denied' ? 'Blocked: allow notifications for viorp.com in your browser settings' : 'Calls show a notification even when the Viorp tab is closed' }}</span></span>
            <button v-if="!webPush.subscribed.value" type="button" class="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold disabled:opacity-50" :disabled="webPush.permission.value === 'denied'" @click="webPush.enable()">{{ $t('ui.turn_on_2656', 'Turn on') }}</button>
            <span v-else class="text-xs font-bold text-emerald-400">{{ $t('ui.on_e004', 'On') }}</span>
          </div>
          <div class="row">
            <span class="min-w-0"><span class="block text-sm font-bold text-white">{{ $t('ui.call_ringtone_0618', 'Call ringtone') }}</span><span class="block text-[11px] text-slate-400">{{ $t('ui.plays_for_incoming_voice_and_vid_1427', 'Plays for incoming voice and video calls') }}</span></span>
            <select class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-white" :value="userSettings.notifications.callTone || 'system'" @change="pickCallTone(($event.target as HTMLSelectElement).value)">
              <option v-for="(t, key) in CALL_TONES" :key="key" :value="key">{{ t.label }}</option>
            </select>
          </div>
        </template>

        <template v-if="activeTab === 'media'">
          <div class="row flex-col !items-stretch gap-2">
            <span class="min-w-0"><span class="block text-sm font-bold text-white">{{ $t('settings.appLanguage') }}</span><span class="block text-[11px] text-slate-400">{{ $t('settings.appLanguageHint') }}</span></span>
            <LanguagePicker />
          </div>
          <div v-if="langs" class="row flex-col !items-stretch gap-2">
            <span class="min-w-0"><span class="block text-sm font-bold text-white">{{ $t('ui.content_languages_3899', 'Content languages') }}</span><span class="block text-[11px] text-slate-400">{{ $t('ui.feed_and_veep_render_your_langua_c1f7', 'Feed and Veep render your languages first, across borders. New languages get priority for 24 hours.') }}</span></span>
            <label class="flex items-center justify-between gap-2 text-xs text-slate-300">{{ $t('ui.primary_a9a9', 'Primary') }}
              <select v-model="langs.primary" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-white" @change="saveLangs">
                <option v-for="l in [...langs.core, ...langs.official]" :key="l.code" :value="l.code">{{ l.name }}</option>
              </select>
            </label>
            <div class="flex flex-wrap gap-1.5">
              <button v-for="c in langs.custom" :key="c" type="button" class="px-2 py-1 rounded-full bg-violet-700 text-white text-xs" @click="langs.custom = langs.custom.filter(x => x !== c); saveLangs()">{{ langName(c) }} ✕</button>
            </div>
            <select v-if="langs.custom.length < langs.max" class="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-white" value="" @change="addLang(($event.target as HTMLSelectElement).value); ($event.target as HTMLSelectElement).value = ''">
              <option value="">{{ $t('ui.add_a_language_5c31', '+ Add a language (') }}{{ langs.custom.length }}/{{ langs.max }})</option>
              <option v-for="l in [...langs.core, ...langs.official].filter(l => l.code !== langs!.primary && !langs!.custom.includes(l.code))" :key="l.code" :value="l.code">{{ l.name }}</option>
            </select>
            <p v-if="langMsg" class="text-[11px] text-slate-400">{{ langMsg }}</p>
          </div>
          <label class="row cursor-pointer">
            <span class="min-w-0"><span class="block text-sm font-bold text-white">{{ $t('ui.highest_quality_uploads_2be6', 'Highest quality uploads') }}</span><span class="block text-[11px] text-slate-400">{{ $t('ui.off_resizes_photos_to_1600px_for_9f23', 'Off resizes photos to 1600px for faster uploads on mobile data') }}</span></span>
            <input type="checkbox" class="tog" :checked="userSettings.storage_data.uploadQuality === 'original'" @change="updateUserSettings('storage_data', { uploadQuality: ($event.target as HTMLInputElement).checked ? 'original' : 'standard' })">
          </label>
          <NuxtLink to="/chat" class="row">
            <span class="min-w-0"><span class="block text-sm font-bold text-white">{{ $t('ui.chat_theme_wallpaper_820b', 'Chat theme & wallpaper') }}</span><span class="block text-[11px] text-slate-400">{{ $t('ui.open_a_chat_then_theme_backgroun_dd91', 'Open a chat, then ⋮ → Theme & background') }}</span></span>
            <Icon name="chevron-right" size="16" class="text-slate-500 flex-shrink-0" />
          </NuxtLink>
        </template>

        <template v-if="activeTab === 'live'">
          <p v-if="liveLoading" class="text-xs text-slate-400">{{ $t('ui.checking_your_live_access_8e57', 'Checking your live access…') }}</p>
          <p v-else-if="liveError" class="text-xs text-rose-400">{{ liveError }}</p>
          <template v-else-if="live">
            <div class="bg-slate-950 border border-slate-800 rounded-xl p-4">
              <p class="text-sm font-bold text-white">{{ liveHeadline }}</p>
              <p class="text-[11px] text-slate-400 mt-1">{{ liveDetail }}</p>
              <div class="flex gap-2 mt-3 flex-wrap">
                <NuxtLink v-if="live.canGoLive" to="/stream/broadcast" class="btn-primary">{{ $t('ui.go_live_b8d1', 'Go live') }}</NuxtLink>
                <NuxtLink to="/stream/requirements" class="btn-secondary">{{ $t('ui.requirements_09a4', 'Requirements') }}</NuxtLink>
              </div>
            </div>
            <div v-if="live.mode !== 'waived' && live.mode !== 'denied'" class="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
              <p class="text-xs font-bold text-slate-300">{{ $t('ui.progress_toward_permanent_live_a_7fca', 'Progress toward permanent live access') }}</p>
              <div v-for="p in liveProgress" :key="p.label">
                <div class="flex justify-between text-[11px] text-slate-400"><span>{{ p.label }}</span><span>{{ p.have }} / {{ p.need }}</span></div>
                <div class="h-1.5 bg-slate-800 rounded-full mt-1 overflow-hidden"><div class="h-full bg-indigo-500" :style="{ width: `${Math.min(100, p.need ? (p.have / p.need) * 100 : 100)}%` }"></div></div>
              </div>
            </div>
            <div class="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
              <p class="text-xs font-bold text-slate-300">{{ $t('ui.my_live_defaults_a4f1', 'My live defaults') }}</p>
              <label class="block text-[11px] text-slate-400">{{ $t('ui.default_title_324a', 'Default title') }}
                <input v-model="streamDefaults.defaultTitle" maxlength="100" class="mt-1 w-full bg-slate-900 text-sm text-white border border-slate-700 rounded-lg px-3 py-2" @change="saveStream({ defaultTitle: streamDefaults.defaultTitle })">
              </label>
              <label class="flex items-center justify-between gap-3 text-sm text-white cursor-pointer">{{ $t('ui.allow_viewers_to_chat_2eb1', 'Allow viewers to chat') }}
                <input type="checkbox" class="tog" :checked="streamDefaults.allowComments" @change="saveStream({ allowComments: !streamDefaults.allowComments })">
              </label>
              <label class="flex items-center justify-between gap-3 text-sm text-white cursor-pointer">{{ $t('ui.allow_pew_gifts_4bc3', 'Allow PEW gifts') }}
                <input type="checkbox" class="tog" :checked="streamDefaults.allowGifts" @change="saveStream({ allowGifts: !streamDefaults.allowGifts })">
              </label>
            </div>
          </template>
        </template>

        <template v-if="activeTab === 'security'">
          <TwoFactorSettings />
          <DeviceSecurity />
          <div class="row">
            <span class="min-w-0"><span class="block text-sm font-bold text-white">{{ $t('ui.change_password_8c68', 'Change password') }}</span><span class="block text-[11px] text-slate-400">{{ $t('ui.we_email_you_a_secure_link_to_se_8f95', 'We email you a secure link to set a new password') }}</span></span>
            <button class="btn-secondary flex-shrink-0" :disabled="resetSending" @click="sendPasswordReset">{{ resetSending ? 'Sending…' : 'Send link' }}</button>
          </div>
          <NuxtLink to="/settings/delete-account" class="row">
            <span class="min-w-0"><span class="block text-sm font-bold text-rose-400">{{ $t('ui.delete_account_1753', 'Delete account') }}</span><span class="block text-[11px] text-slate-400">{{ $t('ui.permanently_remove_your_account_cbc8', 'Permanently remove your account') }}</span></span>
            <Icon name="chevron-right" size="16" class="text-slate-500 flex-shrink-0" />
          </NuxtLink>
        </template>

        <p v-if="settingsError" class="text-xs text-rose-400">{{ settingsError }}</p>
        <p v-else-if="settingsSaving" class="text-xs text-slate-400">{{ $t('ui.saving_56a2', 'Saving…') }}</p>
      </div>
    </main>

    <div v-if="toast.message" :class="['fixed bottom-5 right-5 p-4 rounded-xl shadow-2xl text-xs font-bold text-white', toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600']">
      {{ toast.message }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useUserSettings } from '~/composables/use-user-settings'
import { CALL_TONES, MESSAGE_TONES, useRingtone } from '~/composables/use-ringtone'
import TwoFactorSettings from '~/components/settings/two-factor-settings.vue'
import LanguagePicker from '~/components/language-picker.vue'
import DeviceSecurity from '~/components/settings/device-security.vue'

definePageMeta({ middleware: ['auth'], layout: 'default' })

interface LiveAccess {
  mode: 'waived' | 'qualified' | 'trial' | 'locked' | 'denied'
  canGoLive: boolean
  trialSecondsLeft: number
  progress: { accountDays: number, followers: number, pewAdded: number, pewReceived: number, activeDays: number, transactions: number }
  rules: { min_followers: number, min_account_days: number, min_pew_added: number, min_pew_received: number, min_active_days: number, min_transactions: number }
}

// "Hide my Message button from non-PALs" needs admin approval; the server enforces it once approved.
const messagePrivacy = ref<{ status: string, review_note?: string | null } | null>(null)
const messagePrivacyBusy = ref(false)
const messagePrivacyHint = computed(() => ({
  pending: 'Waiting for admin approval',
  approved: 'On: only PALs can message or call you',
  rejected: `Not approved${messagePrivacy.value?.review_note ? `: ${messagePrivacy.value.review_note}` : ''}`,
  revoked: `Turned off by admin${messagePrivacy.value?.review_note ? `: ${messagePrivacy.value.review_note}` : ''}`
} as Record<string, string>)[messagePrivacy.value?.status ?? ''] || 'Ask admin to hide your Message button from people who are not your PALs')
const loadMessagePrivacy = async () => {
  try { messagePrivacy.value = (await $fetch<{ request: { status: string, review_note?: string | null } | null }>('/api/profile/message-privacy')).request } catch { /* optional */ }
}
const setMessagePrivacy = async (action: 'request' | 'cancel') => {
  messagePrivacyBusy.value = true
  try {
    messagePrivacy.value = (await $fetch<{ request: { status: string } }>('/api/profile/message-privacy', { method: 'POST', body: { action } })).request
  } catch { /* shown by status */ } finally { messagePrivacyBusy.value = false }
}
onMounted(loadMessagePrivacy)

const tabs = [
  { id: 'account', label: 'Account' },
  { id: 'privacy', label: 'Privacy' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'media', label: 'Media & chat' },
  { id: 'live', label: 'Live' },
  { id: 'security', label: 'Security' }
]
const accountLinks = [
  { to: '/profile/edit', icon: 'user', label: 'Edit profile', hint: 'Name, photo, cover, bio and details' },
  { to: '/pages', icon: 'flag', label: 'My Pages', hint: 'Pages you run and follow' },
  { to: '/wallet', icon: 'wallet', label: 'Wallet', hint: 'PEW balance, deposits and withdrawals' },
  { to: '/ads', icon: 'megaphone', label: 'Ads Manager', hint: 'Create and track ad campaigns' },
  { to: '/verification/terms', icon: 'badge-check', label: 'Verification', hint: 'Badge fees and how to apply' }
]

const visibilityFields = [
  { key: 'lastSeen', label: 'Last seen & online', hint: 'Who sees when you were last active' },
  { key: 'profilePhoto', label: 'Profile photo', hint: 'Who can see your photo' },
  { key: 'about', label: 'About', hint: 'Who can read your bio' }
] as const

const route = useRoute()
const router = useRouter()
const validTab = (t: unknown) => tabs.some(x => x.id === t) ? String(t) : 'account'
const activeTab = ref(validTab(route.query.tab))
const setTab = (id: string) => { activeTab.value = id; router.replace({ query: { ...route.query, tab: id } }) }
const goBack = () => (window.history.length > 1 ? router.back() : navigateTo('/feed'))

const { settings: userSettings, saving: settingsSaving, error: settingsError, load: loadUserSettings, update: updateUserSettings } = useUserSettings()
const toneRinger = useRingtone()
const webPush = useWebPush()
const pickCallTone = (key: string) => {
  useRingtone().preview(key)
  void updateUserSettings('notifications', { callTone: key })
}
const pickTone = (key: string) => {
  toneRinger.ping('message', key)
  void updateUserSettings('notifications', { messageTone: key })
}

type LangOpt = { code: string, name: string }
const langs = ref<{ primary: string, custom: string[], overrides: string[], core: LangOpt[], official: LangOpt[], max: number } | null>(null)
const langMsg = ref('')
const langName = (code: string) => [...(langs.value?.core ?? []), ...(langs.value?.official ?? [])].find(l => l.code === code)?.name ?? code
const saveLangs = async () => {
  if (!langs.value) return
  langMsg.value = ''
  try {
    const r = await $fetch<{ overrides: string[] }>('/api/user/languages', { method: 'PUT', body: { primary: langs.value.primary, custom: langs.value.custom } })
    langMsg.value = r.overrides.length ? `${r.overrides.map(langName).join(', ')} prioritized for the next 24 hours.` : 'Saved'
  } catch (e) { langMsg.value = (e as { data?: { statusMessage?: string } })?.data?.statusMessage || 'Could not save languages' }
}
const addLang = (code: string) => { if (code && langs.value && !langs.value.custom.includes(code)) { langs.value.custom.push(code); void saveLangs() } }

const toast = ref({ message: '', type: 'success' as 'success' | 'error' })
const triggerToast = (msg: string, type: 'success' | 'error' = 'success') => {
  toast.value = { message: msg, type }
  setTimeout(() => { toast.value.message = '' }, 3500)
}
const errMsg = (e: unknown, fallback: string) => (e as { data?: { statusMessage?: string } })?.data?.statusMessage || fallback

const live = ref<LiveAccess | null>(null)
const liveLoading = ref(false)
const liveError = ref('')
const streamDefaults = reactive({ defaultTitle: '', allowComments: true, allowGifts: true })
const loadLive = async () => {
  if (live.value || liveLoading.value) return
  liveLoading.value = true
  liveError.value = ''
  try {
    const [access, prefs] = await Promise.all([
      $fetch<{ data: LiveAccess }>('/api/stream/live-access'),
      $fetch<{ data: { defaultTitle: string, allowComments: boolean, allowGifts: boolean } }>('/api/stream/settings')
    ])
    live.value = access.data
    Object.assign(streamDefaults, { defaultTitle: prefs.data.defaultTitle, allowComments: prefs.data.allowComments, allowGifts: prefs.data.allowGifts })
  } catch (e) {
    liveError.value = errMsg(e, 'Could not load your live settings')
  } finally {
    liveLoading.value = false
  }
}
const saveStream = async (patch: Partial<typeof streamDefaults>) => {
  try {
    const res = await $fetch<{ data: typeof streamDefaults }>('/api/stream/settings', { method: 'POST', body: patch })
    Object.assign(streamDefaults, { defaultTitle: res.data.defaultTitle, allowComments: res.data.allowComments, allowGifts: res.data.allowGifts })
    triggerToast('Saved')
  } catch (e) {
    triggerToast(errMsg(e, 'Could not save'), 'error')
  }
}
const liveHeadline = computed(() => ({
  waived: 'Live access granted by Viorp',
  qualified: 'You qualify to go live',
  trial: 'Free live trial',
  locked: 'Trial used up',
  denied: 'Live streaming is disabled on your account'
})[live.value?.mode ?? 'locked'])
const liveDetail = computed(() => {
  const l = live.value
  if (!l) return ''
  if (l.mode === 'trial') return `${Math.ceil(l.trialSecondsLeft / 60)} minutes of free live time left.`
  if (l.mode === 'locked') return 'Meet the requirements below to keep going live. Joining other streams is always free.'
  if (l.mode === 'denied') return 'Contact support if you think this is a mistake.'
  return 'Keep your activity up to keep your access.'
})
const liveProgress = computed(() => {
  const l = live.value
  if (!l) return []
  return [
    { label: 'Followers', have: l.progress.followers, need: l.rules.min_followers },
    { label: 'Account age (days)', have: l.progress.accountDays, need: l.rules.min_account_days },
    { label: 'PEW added', have: l.progress.pewAdded, need: l.rules.min_pew_added },
    { label: 'PEW received (alternative)', have: l.progress.pewReceived, need: l.rules.min_pew_received },
    { label: 'Active days', have: l.progress.activeDays, need: l.rules.min_active_days },
    { label: 'Transactions', have: l.progress.transactions, need: l.rules.min_transactions }
  ]
})

const resetSending = ref(false)
const sendPasswordReset = async () => {
  const email = useSupabaseUser().value?.email
  if (!email) return triggerToast('No email on this account', 'error')
  resetSending.value = true
  try {
    await $fetch('/api/auth/reset-password', { method: 'POST', body: { email } })
    triggerToast(`Reset link sent to ${email}`)
  } catch (e) {
    triggerToast(errMsg(e, 'Could not send the link'), 'error')
  } finally {
    resetSending.value = false
  }
}

watch(activeTab, (t) => { if (t === 'live') void loadLive() }, { immediate: true })
onMounted(() => {
  void loadUserSettings()
  $fetch<NonNullable<typeof langs.value>>('/api/user/languages').then((r) => { langs.value = r }).catch(() => {})
})
</script>

<style scoped>
.no-scrollbar::-webkit-scrollbar { display: none; }
.no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
.tab-active { @apply bg-indigo-600/10 text-indigo-400 border-indigo-500/30; }
.tab-inactive { @apply text-slate-400 border-transparent hover:bg-slate-800/60; }
.row { @apply flex items-center justify-between gap-3 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 sm:px-4 sm:py-3; }
.row > span:first-child { @apply flex-1 min-w-0; }
.sel { max-width: 46%; }
.tog { @apply flex-shrink-0 cursor-pointer; appearance: none; -webkit-appearance: none; width: 2.25rem; height: 1.25rem; border-radius: 9999px; background: #334155; position: relative; transition: background .15s; min-height: 0; min-width: 0; max-height: 1.25rem; padding: 0; box-sizing: border-box; }
.tog::after { content: ''; position: absolute; top: 2px; left: 2px; width: 1rem; height: 1rem; border-radius: 9999px; background: #fff; transition: transform .15s; }
.tog:checked { background: #6366f1; }
.tog:checked::after { transform: translateX(1rem); }
.sel { @apply flex-shrink-0 bg-slate-900 text-xs text-white border border-slate-700 rounded-lg px-2 py-2; }
.btn-primary { @apply bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs px-4 py-2 rounded-lg; }
.btn-secondary { @apply bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs px-4 py-2 rounded-lg; }
</style>
