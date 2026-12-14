<template>
  <div class="flex flex-col gap-2">
    <input
      v-model="query"
      type="search"
      :placeholder="$t('settings.searchLanguages')"
      class="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
    >
    <ul class="max-h-64 overflow-y-auto rounded-lg border border-slate-800 divide-y divide-slate-800" role="listbox" :aria-label="$t('settings.appLanguage')">
      <li v-for="l in filtered" :key="l.code">
        <button
          type="button"
          role="option"
          :aria-selected="l.code === currentLang"
          class="w-full flex items-center justify-between gap-2 px-3 py-2 text-start text-sm hover:bg-slate-800"
          :class="l.code === currentLang ? 'text-indigo-300 font-bold' : 'text-slate-200'"
          @click="setLanguage(l.code)"
        >
          <span :dir="l.rtl ? 'rtl' : 'ltr'">{{ l.native }}</span>
          <span class="text-[11px] text-slate-500">{{ l.english }}</span>
        </button>
      </li>
      <li v-if="!filtered.length" class="px-3 py-2 text-xs text-slate-500">{{ $t('settings.noLanguageMatch') }}</li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { APP_LOCALES } from '~/shared/locales'
import { currentLang, setLanguage } from '~/composables/use-I18n'

const query = ref('')
const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return q ? APP_LOCALES.filter(l => `${l.english} ${l.native} ${l.code}`.toLowerCase().includes(q)) : APP_LOCALES
})
</script>
