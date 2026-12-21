<!-- ============================================================================ -->
<!-- FILE: /pages/signup.vue -->
<!-- ============================================================================ -->
<template>
  <div class="min-h-screen bg-slate-950 flex items-center justify-center p-4">
    <div class="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl">
      <div class="text-center mb-8">
        <h1 class="text-2xl font-black text-white mb-2">{{ $t('ui.create_account_eff4', 'Create Account') }}</h1>
        <p class="text-slate-400 text-sm">{{ $t('ui.join_our_community_today_5a73', 'Join our community today') }}</p>
      </div>

      <!-- Alerts -->
      <div v-if="localError || authError" class="mb-6 p-3 bg-rose-900/20 border border-rose-900/50 rounded-xl">
        <p class="text-rose-400 text-xs font-medium">{{ localError || authError }}</p>
      </div>

      <div v-if="success" class="mb-6 p-3 bg-emerald-900/20 border border-emerald-900/50 rounded-xl">
        <p class="text-emerald-400 text-xs font-medium">{{ success }}</p>
      </div>

      <form @submit.prevent="handleSignup" class="space-y-4">
        <div>
          <label class="block text-[10px] uppercase font-bold text-slate-500 mb-1.5">{{ $t('ui.email_84ad', 'Email') }}</label>
          <input v-model="formData.email" type="email" required :disabled="isAuthLoading"
            class="w-full bg-slate-950 text-xs text-white border border-slate-800 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none transition" />
        </div>

        <div>
          <label class="block text-[10px] uppercase font-bold text-slate-500 mb-1.5">{{ $t('ui.username_84c2', 'Username') }}</label>
          <input v-model="formData.username" type="text" required :disabled="isAuthLoading"
            class="w-full bg-slate-950 text-xs text-white border border-slate-800 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none transition" />
        </div>

        <div>
          <label class="block text-[10px] uppercase font-bold text-slate-500 mb-1.5">{{ $t('ui.phone_number_ab25', 'Phone Number') }}</label>
          <div class="flex gap-2">
            <select v-model="formData.phoneCountry" :disabled="isAuthLoading" :aria-label="$t('ui.country_code_2eb6', 'Country code')"
              class="w-28 shrink-0 bg-slate-950 text-xs text-white border border-slate-800 rounded-xl px-2 py-3 focus:ring-2 focus:ring-indigo-500 outline-none transition">
              <option v-for="country in callingCountries" :key="country.code" :value="country.code">
                {{ country.code }} +{{ country.dial }}
              </option>
            </select>
            <input v-model="formData.phone" type="tel" inputmode="tel" autocomplete="tel-national" required :disabled="isAuthLoading" placeholder="803 123 4567"
              class="flex-1 min-w-0 w-full bg-slate-950 text-xs text-white border border-slate-800 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none transition" />
          </div>
          <p class="mt-1 text-[10px] text-slate-500">{{ $t('ui.used_so_people_who_have_your_num_2355', 'Used so people who have your number can find you. Never shown publicly.') }}</p>
        </div>

        <div>
          <label class="block text-[10px] uppercase font-bold text-slate-500 mb-1.5">{{ $t('ui.bio_b31f', 'Bio') }}</label>
          <textarea v-model="formData.bio" required minlength="2" maxlength="300" rows="2" :disabled="isAuthLoading" :placeholder="$t('ui.tell_people_a_little_about_yours_21a2', 'Tell people a little about yourself')"
            class="w-full bg-slate-950 text-xs text-white border border-slate-800 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none transition resize-none" />
          <p class="mt-1 text-[10px] text-slate-500 text-right">{{ formData.bio.length }}/300</p>
        </div>

        <div>
          <label class="block text-[10px] uppercase font-bold text-slate-500 mb-1.5">{{ $t('ui.location_d219', 'Location') }}</label>
          <input v-model="formData.location" type="text" required :disabled="isAuthLoading"
            class="w-full bg-slate-950 text-xs text-white border border-slate-800 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none transition" />
        </div>

        <div>
          <label class="block text-[10px] uppercase font-bold text-slate-500 mb-1.5">{{ $t('ui.password_8be3', 'Password') }}</label>
          <div class="relative">
            <input 
              v-model="formData.password" 
              :type="showPassword ? 'text' : 'password'" 
              required 
              minlength="6" 
              :disabled="isAuthLoading"
              class="w-full bg-slate-950 text-xs text-white border border-slate-800 rounded-xl px-4 py-3 pr-10 focus:ring-2 focus:ring-indigo-500 outline-none transition" 
            />
            <button 
              type="button" 
              @click="showPassword = !showPassword" 
              class="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-500 hover:text-white transition-colors"
              tabindex="-1"
              :aria-label="$t('ui.toggle_password_visibility_d233', 'Toggle password visibility')"
            >
              <Icon :name="showPassword ? 'eye-off' : 'eye'" size="16" />
            </button>
          </div>
        </div>

        <!-- Terms & Conditions Checkbox -->
        <div class="pt-1">
          <label class="flex items-start gap-3 cursor-pointer select-none group">
            <div class="relative flex items-center shrink-0 mt-0.5">
              <input 
                v-model="formData.acceptTerms" 
                type="checkbox" 
                required 
                :disabled="isAuthLoading"
                class="peer appearance-none w-4 h-4 rounded-md bg-slate-950 border border-slate-800 checked:bg-indigo-600 checked:border-indigo-600 focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 focus:ring-offset-slate-900 outline-none transition cursor-pointer disabled:cursor-not-allowed" 
              />
              <svg 
                class="absolute w-3 h-3 text-white pointer-events-none opacity-0 peer-checked:opacity-100 left-0.5 top-0.5 transition-opacity" 
                fill="none" 
                stroke="currentColor" 
                viewBox="0 0 24 24" 
                xmlns="http://www.w3.org/2000/svg"
              >
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
              </svg>
            </div>
            <span class="text-xs text-slate-400 leading-snug group-hover:text-slate-300 transition-colors">
              {{ $t('ui.i_am_at_least_13_years_old_or_th_d7c3', 'I am at least 13 years old (or the minimum age in my country) and I agree to the') }}
              <NuxtLink to="/terms" target="_blank" class="text-indigo-400 hover:text-indigo-300 underline underline-offset-2 transition-colors">{{ $t('ui.terms_a55a', 'Terms') }}</NuxtLink> {{ $t('ui.and_cffa', 'and') }}
              <NuxtLink to="/privacy" target="_blank" class="text-indigo-400 hover:text-indigo-300 underline underline-offset-2 transition-colors">{{ $t('ui.privacy_policy_9db1', 'Privacy Policy') }}</NuxtLink>.
            </span>
          </label>
        </div>

        <button type="submit" :disabled="isAuthLoading"
          class="w-full bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-bold text-xs py-3.5 rounded-xl transition-all">
          {{ isAuthLoading ? 'Creating Account...' : 'Sign Up' }}
        </button>
      </form>

      <div class="mt-6 text-center">
        <p class="text-slate-500 text-xs">
          {{ $t('ui.already_have_an_account_8559', 'Already have an account?') }} 
          <NuxtLink to="/signin" class="text-indigo-400 hover:text-indigo-300 font-bold">{{ $t('ui.log_in_f7c4', 'Log in') }}</NuxtLink>
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { navigateTo } from '#app'
import { storeToRefs } from 'pinia'
import { useUserStore } from '~/stores/user'
import { api } from '~/lib/api'
import type { AuthUser } from '~/types/user'
import { CALLING_COUNTRIES, DEFAULT_CALLING_COUNTRY } from '~/utils/calling-codes'

definePageMeta({ layout: 'blank', middleware: 'guest' })

const userStore = useUserStore()
const { isLoading: isAuthLoading, error: authError } = storeToRefs(userStore)

const callingCountries = CALLING_COUNTRIES
const showPassword = ref(false)

const formData = ref({
  email: '',
  username: '',
  phone: '',
  phoneCountry: DEFAULT_CALLING_COUNTRY,
  location: '',
  bio: '',
  password: '',
  acceptTerms: false
})
const localError = ref('')
const success = ref('')

const handleSignup = async () => {
  localError.value = ''
  success.value = ''
  if (formData.value.bio.trim().length < 2) {
    localError.value = 'Please add a short bio'
    return
  }
  if (!formData.value.acceptTerms) {
    localError.value = 'Please confirm your age and accept the Terms to continue'
    return
  }

  try {
    const response = await api<{ success: boolean; error?: string; user: AuthUser | null }>('/auth/signup', {
      method: 'POST',
      body: {
        email: formData.value.email.trim(),
        password: formData.value.password,
        username: formData.value.username.trim().toLowerCase(),
        phone: formData.value.phone.trim(),
        phoneCountry: formData.value.phoneCountry,
        location: formData.value.location.trim(),
        bio: formData.value.bio.trim(),
        acceptTerms: formData.value.acceptTerms
      }
    })

    if (!response.success || !response.user) {
      localError.value = response.error || 'Registration failed'
      return
    }

    userStore.setUser(response.user)

    const session = await userStore.signIn(formData.value.email.trim(), formData.value.password)
    if (!session.success) {
      localError.value = session.message || 'Account created, but sign-in failed. Please sign in.'
      return
    }

    success.value = 'Account created successfully! Redirecting...'
    setTimeout(() => navigateTo('/feed'), 800)
  } catch (err: any) {
    localError.value = err?.data?.message || 'Registration failed'
  }
}
</script>

<style scoped>
input, button {
  transition: all 0.2s ease-in-out;
}

.auth-card {
  background: white;
  border-radius: 12px;
  box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1);
  border: 1px solid #e2e8f0;
}

input:focus {
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.2);
}

.alert-box {
  padding: 1rem;
  border-radius: 8px;
  font-size: 0.875rem;
  margin-bottom: 1rem;
}

button:disabled {
  cursor: not-allowed;
  filter: grayscale(0.4);
}

@media (max-width: 640px) {
  .auth-card {
    padding: 1.5rem;
  }
}
</style>
