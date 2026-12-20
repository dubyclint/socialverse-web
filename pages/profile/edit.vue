<template>
  <div class="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 py-8 px-4">
    <div class="max-w-2xl mx-auto">
      <div class="mb-8">
        <NuxtLink to="/profile" class="inline-flex items-center gap-2 text-slate-400 hover:text-white transition-colors mb-4">
          <Icon name="mdi:arrow-left" class="w-5 h-5" />
          {{ $t('ui.back_to_profile_a858', 'Back to Profile') }}
        </NuxtLink>
        <h1 class="text-4xl font-bold text-white">{{ $t('ui.edit_profile_cd28', 'Edit Profile') }}</h1>
        <p class="text-slate-400 mt-2">{{ $t('ui.update_your_profile_information__7e18', 'Update your profile information and preferences') }}</p>
      </div>

      <div v-if="isLoadingProfile" class="bg-slate-800 rounded-lg p-8 text-center border border-slate-700">
        <div class="inline-block">
          <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
        </div>
        <p class="text-slate-400 mt-4">{{ $t('ui.loading_your_profile_f146', 'Loading your profile...') }}</p>
      </div>

      <div v-else-if="formError" class="bg-red-900/20 border border-red-500/50 rounded-lg p-4 mb-6">
        <div class="flex items-start gap-3">
          <Icon name="mdi:alert-circle" class="w-6 h-6 text-red-500 flex-shrink-0 mt-0.5" />
          <div>
            <h3 class="text-red-400 font-semibold">{{ $t('ui.error_loading_profile_197b', 'Error Loading Profile') }}</h3>
            <p class="text-red-300 text-sm mt-1">{{ formError }}</p>
          </div>
        </div>
      </div>

      <form v-else @submit.prevent="handleSubmit" class="space-y-6" ref="formRef">
        <div class="bg-slate-800 rounded-lg p-6 border border-slate-700">
          <h2 class="text-xl font-semibold text-white mb-4">{{ $t('ui.profile_picture_ea91', 'Profile Picture') }}</h2>
          <div class="flex items-center gap-6">
            <div class="flex-shrink-0">
              <div class="relative">
                <img
                  v-if="avatarPreview || profile?.avatar_url"
                  :src="avatarPreview || profile?.avatar_url || ''"
                  :alt="formData.full_name || 'Avatar'"
                  class="w-24 h-24 rounded-full object-cover border-2 border-slate-600"
                />
                <div
                  v-else
                  class="w-24 h-24 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center border-2 border-slate-600"
                >
                  <Icon name="mdi:account" class="w-12 h-12 text-white" />
                </div>
                <label class="absolute bottom-0 right-0 bg-blue-600 hover:bg-blue-700 rounded-full p-2 cursor-pointer transition-colors">
                  <Icon name="mdi:camera" class="w-5 h-5 text-white" />
                  <input
                    type="file"
                    accept="image/*"
                    class="hidden"
                    @change="handleAvatarChange"
                    :disabled="isUploadingAvatar || isSubmitting"
                  />
                </label>
              </div>
            </div>
            <div class="flex-1">
              <p class="text-slate-300 text-sm mb-2"><strong>{{ $t('ui.supported_formats_f0ce', 'Supported formats:') }}</strong> {{ $t('ui.jpeg_png_gif_webp_a6a1', 'JPEG, PNG, GIF, WebP') }}</p>
              <p class="text-slate-400 text-sm mb-4"><strong>{{ $t('ui.max_size_e401', 'Max size:') }}</strong> {{ $t('ui.5mb_ff40', '5MB') }}</p>
              <div v-if="isUploadingAvatar" class="space-y-2">
                <div class="w-full bg-slate-700 rounded-full h-2">
                  <div class="bg-blue-500 h-2 rounded-full" style="width: 50%"></div>
                </div>
                <p class="text-blue-400 text-sm">{{ $t('ui.uploading_avatar_dd3d', 'Uploading avatar...') }}</p>
              </div>
              <div v-else-if="avatarError" class="text-red-400 text-sm">{{ avatarError }}</div>
              <div v-else-if="avatarPreview" class="text-green-400 text-sm">{{ $t('ui.new_avatar_selected_a1dc', '✓ New avatar selected') }}</div>
            </div>
          </div>
        </div>

        <div class="bg-slate-800 rounded-lg p-6 border border-slate-700 space-y-4">
          <h2 class="text-xl font-semibold text-white mb-4">{{ $t('ui.basic_information_b0d5', 'Basic Information') }}</h2>

          <div ref="fullNameFieldRef">
            <label class="block text-sm font-medium text-slate-300 mb-2">{{ $t('ui.full_name_6434', 'Full Name') }} <span class="text-red-500">*</span></label>
            <input
              v-model="formData.full_name"
              type="text"
              :placeholder="$t('ui.enter_your_full_name_5c4c', 'Enter your full name')"
              :disabled="!!nextNameChange"
              class="w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            />
            <p v-if="nextNameChange" class="text-slate-400 text-sm mt-1">
              {{ $t('ui.you_can_change_your_full_name_ag_e4e7', 'You can change your full name again on') }} {{ nextNameChange.toDateString() }}.
            </p>
            <p v-else class="text-slate-500 text-sm mt-1">{{ $t('ui.after_a_change_your_full_name_is_a375', 'After a change, your full name is locked for 4 months.') }}</p>
            <p v-if="fieldErrors.full_name" class="text-red-400 text-sm mt-1">{{ fieldErrors.full_name }}</p>
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-300 mb-2">{{ $t('ui.username_84c2', 'Username') }}</label>
            <div class="relative">
              <span class="absolute left-4 top-2 text-slate-500">@</span>
              <input
                v-model="formData.username"
                type="text"
                :placeholder="$t('ui.username_249b', 'username')"
                class="w-full pl-8 pr-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <p class="text-slate-500 text-xs mt-1">
              {{ $t('ui.one_change_every_6_months_approv_28f4', 'One change every 6 months, approved by Viorp staff. Your previous username stays reserved for you for 90 days.') }}
            </p>
            <p v-if="pendingUsername" class="text-amber-400 text-xs mt-1">
              {{ $t('ui.waiting_for_admin_approval_8dc7', 'Waiting for admin approval: @') }}{{ pendingUsername }}
            </p>
            <div v-if="usernameChanged" class="mt-3">
              <label class="block text-sm font-medium text-slate-300 mb-2">{{ $t('ui.current_password_19df', 'Current password') }}</label>
              <input
                v-model="currentPassword"
                type="password"
                autocomplete="current-password"
                :placeholder="$t('ui.confirm_it_s_you_6619', 'Confirm it\'s you')"
                class="w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-300 mb-2">{{ $t('ui.email_address_09ba', 'Email Address') }}</label>
            <input
              :value="profile?.email"
              type="email"
              disabled
              class="w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-slate-400 cursor-not-allowed opacity-75"
            />
            <p class="text-slate-500 text-xs mt-1">{{ $t('ui.email_cannot_be_changed_dfa8', 'Email cannot be changed') }}</p>
          </div>
        </div>

        <div class="bg-slate-800 rounded-lg p-6 border border-slate-700 space-y-4">
          <h2 class="text-xl font-semibold text-white mb-4">{{ $t('ui.about_you_821d', 'About You') }}</h2>

          <div ref="bioFieldRef">
            <label class="block text-sm font-medium text-slate-300 mb-2">{{ $t('ui.bio_b31f', 'Bio') }} <span class="text-red-500">*</span></label>
            <textarea
              v-model="formData.bio"
              :placeholder="$t('ui.tell_us_about_yourself_157a', 'Tell us about yourself...')"
              rows="4"
              class="w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            />
            <div class="flex justify-between items-center mt-1">
              <p v-if="fieldErrors.bio" class="text-red-400 text-sm">{{ fieldErrors.bio }}</p>
              <p class="text-slate-500 text-xs">{{ formData.bio?.length || 0 }}/500</p>
            </div>
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-300 mb-2">{{ $t('ui.location_d219', 'Location') }}</label>
            <input
              v-model="formData.location"
              type="text"
              :placeholder="$t('ui.city_country_4b98', 'City, Country')"
              class="w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-300 mb-2">{{ $t('ui.phone_number_8961', 'Phone number') }}</label>
            <div class="flex gap-2">
              <select
                v-model="formData.phone_country"
                :aria-label="$t('ui.country_code_2eb6', 'Country code')"
                class="w-28 shrink-0 px-2 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-blue-500"
              >
                <option v-for="country in callingCountries" :key="country.code" :value="country.code">
                  {{ country.code }} +{{ country.dial }}
                </option>
              </select>
              <input
                v-model="formData.phone"
                type="tel"
                inputmode="tel"
                autocomplete="tel-national"
                placeholder="803 123 4567"
                class="flex-1 min-w-0 w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                @input="phoneState = 'idle'"
              />
            </div>
            <div class="flex gap-2 mt-2">
              <button
                type="button"
                :disabled="!formData.phone.trim() || phoneState === 'saving' || phoneState === 'saved'"
                :class="['px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed', phoneButtonClass]"
                @click="updatePhone"
              >
                {{ phoneState === 'saving' ? 'Updating…' : phoneState === 'saved' ? 'Updated' : 'Update' }}
              </button>
              <button
                v-if="needsVerification"
                type="button"
                :disabled="isVerifying"
                class="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-600 disabled:cursor-not-allowed transition-colors"
                @click="startVerification"
              >
                {{ isVerifying ? 'Waiting…' : 'Verify' }}
              </button>
              <span v-else-if="phoneStatus?.phone_verified" class="self-center text-emerald-400 text-sm inline-flex items-center gap-1">
                <Icon name="mdi:check-decagram" class="w-4 h-4" /> {{ $t('ui.verified_aed3', 'Verified') }}
              </span>
              <button
                v-if="phoneStatus?.revert_until"
                type="button"
                class="px-3 py-2 rounded-lg text-sm text-slate-300 hover:text-white"
                @click="revertPhone"
              >
                {{ $t('ui.undo_change_4fb8', 'Undo change') }}
              </button>
            </div>
            <p v-if="phoneMessage" :class="['text-xs mt-1', phoneState === 'error' ? 'text-red-400' : 'text-slate-400']">
              {{ phoneMessage }}
            </p>
            <p v-if="phoneStatus?.pending_phone" class="text-amber-400 text-xs mt-1">
              {{ phoneStatus.pending_phone }} {{ $t('ui.is_waiting_for_verification_1f38', 'is waiting for verification.') }}
            </p>
            <p v-if="!profile?.phone && !phoneStatus?.pending_phone" class="text-amber-400 text-xs mt-1">
              {{ $t('ui.add_your_phone_number_so_friends_2523', 'Add your phone number so friends who have it can find you.') }}
            </p>
            <p class="text-slate-500 text-sm mt-1">
              {{ $t('ui.lets_people_who_already_have_you_5d71', 'Lets people who already have your number find you in Chat and PAL. Never shown on your profile.') }}
            </p>
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-300 mb-2">{{ $t('ui.website_2e8a', 'Website') }}</label>
            <input
              v-model="formData.website"
              type="url"
              placeholder="https://example.com"
              class="w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-300 mb-2">{{ $t('ui.date_of_birth_dd_mm_yy_31a7', 'Date of birth (DD/MM/YY)') }}</label>
            <input
              v-model="formData.birth_date"
              type="text"
              inputmode="numeric"
              maxlength="10"
              :placeholder="DOB_PLACEHOLDER"
              class="w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              @input="formData.birth_date = maskDob(formData.birth_date)"
            />
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-300 mb-2">{{ $t('ui.gender_8a75', 'Gender') }}</label>
            <select
              v-model="formData.gender"
              class="w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            >
              <option value="">{{ $t('ui.not_specified_60f1', 'Not specified') }}</option>
              <option value="male">{{ $t('ui.male_3f3a', 'Male') }}</option>
              <option value="female">{{ $t('ui.female_b7c1', 'Female') }}</option>
              <option value="other">{{ $t('ui.other_6e6a', 'Other') }}</option>
              <option value="prefer-not-to-say">{{ $t('ui.prefer_not_to_say_0e4b', 'Prefer not to say') }}</option>
            </select>
          </div>
        </div>

        <div class="bg-slate-800 rounded-lg p-6 border border-slate-700 space-y-4">
          <h2 class="text-xl font-semibold text-white mb-1">{{ $t('ui.personal_info_87a4', 'Personal Info') }}</h2>
          <p class="text-slate-500 text-sm mb-2">{{ $t('ui.tick_public_to_show_a_detail_on__4c8e', 'Tick "Public" to show a detail on your profile. Unticked details are only visible to you.') }}</p>
          <div>
            <label class="block text-sm font-medium text-slate-300 mb-2">{{ $t('ui.marital_status_c2f8', 'Marital status') }}</label>
            <div class="flex items-center gap-3">
              <select v-model="formData.marital_status" class="flex-1 min-w-0 px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-blue-500">
                <option value="">{{ $t('ui.not_specified_60f1', 'Not specified') }}</option>
                <option v-for="status in maritalStatuses" :key="status" :value="status">{{ status }}</option>
              </select>
              <label class="vis-toggle"><input v-model="formData.field_visibility.marital_status" type="checkbox" /> {{ $t('ui.public_dc5e', 'Public') }}</label>
            </div>
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-300 mb-2">{{ $t('ui.university_school_1cbb', 'University / school') }}</label>
            <div class="flex items-center gap-3">
              <input v-model="formData.university" type="text" maxlength="120" :placeholder="$t('ui.e_g_university_of_lagos_1085', 'e.g. University of Lagos')" class="flex-1 min-w-0 px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-blue-500" />
              <label class="vis-toggle"><input v-model="formData.field_visibility.university" type="checkbox" /> {{ $t('ui.public_dc5e', 'Public') }}</label>
            </div>
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-300 mb-2">{{ $t('ui.work_business_723c', 'Work / business') }}</label>
            <div class="flex items-center gap-3">
              <input v-model="formData.work" type="text" maxlength="120" :placeholder="$t('ui.e_g_designer_at_viorp_4bf2', 'e.g. Designer at Viorp')" class="flex-1 min-w-0 px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-blue-500" />
              <label class="vis-toggle"><input v-model="formData.field_visibility.work" type="checkbox" /> {{ $t('ui.public_dc5e', 'Public') }}</label>
            </div>
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-300 mb-2">{{ $t('ui.religion_denomination_13d5', 'Religion / denomination') }}</label>
            <div class="flex items-center gap-3">
              <input v-model="formData.religion" type="text" maxlength="120" :placeholder="$t('ui.e_g_christianity_catholic_7f44', 'e.g. Christianity — Catholic')" class="flex-1 min-w-0 px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-blue-500" />
              <label class="vis-toggle"><input v-model="formData.field_visibility.religion" type="checkbox" /> {{ $t('ui.public_dc5e', 'Public') }}</label>
            </div>
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-300 mb-2">{{ $t('ui.interests_3fc5', 'Interests') }}</label>
            <div class="flex flex-wrap gap-2 mb-2">
              <span v-for="tag in formData.interest_tags" :key="tag" class="inline-flex items-center gap-1 bg-blue-900/40 border border-blue-500/40 text-blue-200 text-sm rounded-full px-3 py-1">
                {{ tag }}
                <button type="button" class="text-blue-300 hover:text-white" :aria-label="`Remove ${tag}`" @click="removeInterest(tag)">×</button>
              </span>
            </div>
            <div class="flex items-center gap-3">
              <input
                v-model="interestDraft"
                type="text"
                maxlength="40"
                :placeholder="$t('ui.type_an_interest_and_press_enter_90fb', 'Type an interest and press Enter')"
                class="flex-1 min-w-0 px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                @keydown.enter.prevent="addInterest"
                @keydown.,.prevent="addInterest"
              />
              <label class="vis-toggle"><input v-model="formData.field_visibility.interests" type="checkbox" /> {{ $t('ui.public_dc5e', 'Public') }}</label>
            </div>
            <p class="text-slate-500 text-xs mt-1">{{ formData.interest_tags.length }}/20</p>
          </div>
          <div class="border-t border-slate-700 pt-4">
            <h3 class="text-sm font-semibold text-slate-300 mb-2">{{ $t('ui.show_these_on_my_profile_fe20', 'Show these on my profile') }}</h3>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label v-for="key in basicVisibilityFields" :key="key" class="vis-toggle justify-between bg-slate-900/50 rounded-lg px-3 py-2">
                <span>{{ fieldLabels[key] }}</span>
                <input v-model="formData.field_visibility[key]" type="checkbox" />
              </label>
            </div>
          </div>
        </div>

        <div class="bg-slate-800 rounded-lg p-6 border border-slate-700 space-y-4">
          <h2 class="text-xl font-semibold text-white mb-4">{{ $t('ui.privacy_notifications_756d', 'Privacy & Notifications') }}</h2>

          <label class="flex items-center gap-3 cursor-pointer">
            <input
              v-model="formData.profile_locked"
              type="checkbox"
              class="w-4 h-4 rounded border-slate-600 bg-slate-700 text-blue-600 focus:ring-blue-500 cursor-pointer"
              :disabled="isSubmitting"
            />
            <span class="text-slate-300">
              {{ $t('ui.lock_my_profile_d239', 'Lock my profile') }}
              <p class="text-slate-500 text-sm">{{ $t('ui.people_who_aren_t_your_pals_only_8003', 'People who aren\'t your PALs only see your name, photo, bio and counts — no personal info or posts.') }}</p>
            </span>
          </label>

          <label class="flex items-center gap-3 cursor-pointer">
            <input
              v-model="formData.show_online"
              type="checkbox"
              class="w-4 h-4 rounded border-slate-600 bg-slate-700 text-blue-600 focus:ring-blue-500 cursor-pointer"
              :disabled="isSubmitting"
            />
            <span class="text-slate-300">
              {{ $t('ui.show_when_i_m_online_1b9e', 'Show when I\'m online') }}
              <p class="text-slate-500 text-sm">{{ $t('ui.when_off_nobody_sees_you_as_onli_8888', 'When off, nobody sees you as online or your last-seen time, on your profile or in chat.') }}</p>
            </span>
          </label>

          <label class="flex items-center gap-3 cursor-pointer">
            <input
              v-model="formData.is_private"
              type="checkbox"
              class="w-4 h-4 rounded border-slate-600 bg-slate-700 text-blue-600 focus:ring-blue-500 cursor-pointer"
              :disabled="isSubmitting"
            />
            <span class="text-slate-300">
              {{ $t('ui.make_my_profile_private_c2a8', 'Make my profile private') }}
              <p class="text-slate-500 text-sm">{{ $t('ui.only_approved_followers_can_see__6454', 'Only approved followers can see your profile') }}</p>
            </span>
          </label>

          <label class="flex items-center gap-3 cursor-pointer">
            <input
              v-model="formData.hide_following"
              type="checkbox"
              class="w-4 h-4 rounded border-slate-600 bg-slate-700 text-blue-600 focus:ring-blue-500 cursor-pointer"
              :disabled="isSubmitting"
            />
            <span class="text-slate-300">
              {{ $t('ui.hide_the_accounts_i_follow_3b89', 'Hide the accounts I follow') }}
              <p class="text-slate-500 text-sm">{{ $t('ui.others_still_see_your_following__d662', 'Others still see your following count, but not the list. Your followers stay public.') }}</p>
            </span>
          </label>

          <label class="flex items-center gap-3 cursor-pointer">
            <input
              v-model="formData.email_notifications"
              type="checkbox"
              class="w-4 h-4 rounded border-slate-600 bg-slate-700 text-blue-600 focus:ring-blue-500 cursor-pointer"
              :disabled="isSubmitting"
            />
            <span class="text-slate-300">
              {{ $t('ui.receive_email_notifications_5614', 'Receive email notifications') }}
              <p class="text-slate-500 text-sm">{{ $t('ui.get_updates_about_your_account_a_da1a', 'Get updates about your account activity') }}</p>
            </span>
          </label>
        </div>

        <div v-if="formError" class="bg-red-900/20 border border-red-500/50 rounded-lg p-4">
          <div class="flex items-start gap-3">
            <Icon name="mdi:alert-circle" class="w-6 h-6 text-red-500 flex-shrink-0 mt-0.5" />
            <div>
              <h3 class="text-red-400 font-semibold">{{ $t('ui.error_saving_profile_ab34', 'Error Saving Profile') }}</h3>
              <p class="text-red-300 text-sm mt-1">{{ formError }}</p>
            </div>
          </div>
        </div>

        <div v-if="formSuccess" class="bg-green-900/20 border border-green-500/50 rounded-lg p-4">
          <div class="flex items-start gap-3">
            <Icon name="mdi:check-circle" class="w-6 h-6 text-green-500 flex-shrink-0 mt-0.5" />
            <div>
              <h3 class="text-green-400 font-semibold">{{ $t('ui.profile_updated_0662', 'Profile Updated') }}</h3>
              <p class="text-green-300 text-sm mt-1">{{ successText }}</p>
            </div>
          </div>
        </div>

        <p v-if="submitError" class="text-red-400 text-sm">{{ submitError }}</p>

        <div class="flex gap-4 pt-4">
          <button
            type="submit"
            :disabled="isSubmitting || !isFormDirty"
            class="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-600 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
          >
            <Icon v-if="isSubmitting" name="mdi:loading" class="w-5 h-5 animate-spin" />
            <span>{{ isSubmitting ? 'Saving...' : 'Save Changes' }}</span>
          </button>

          <NuxtLink
            to="/profile"
            class="px-6 py-3 bg-slate-700 hover:bg-slate-600 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
          >
            <Icon name="mdi:close" class="w-5 h-5" />
            <span>{{ $t('ui.cancel_77df', 'Cancel') }}</span>
          </NuxtLink>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { DOB_PLACEHOLDER, formatDob, maskDob } from '~/shared/dob'
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useProfileStore } from '~/stores/profile'
import { CALLING_COUNTRIES, DEFAULT_CALLING_COUNTRY } from '~/utils/calling-codes'
import { api } from '~/services/http'
import {
  MARITAL_STATUSES,
  PRIVATE_PROFILE_FIELDS,
  PROFILE_FIELD_LABELS,
  isFieldPublic,
  type PrivateProfileField
} from '~/shared/profile-fields'

interface PhoneStatus {
  phone: string | null
  phone_country: string | null
  phone_verified: boolean
  pending_phone: string | null
  verifying: boolean
  awaiting_contact: boolean
  revert_until: string | null
}

type PhoneState = 'idle' | 'saving' | 'saved' | 'error'

definePageMeta({
  middleware: 'auth',
  layout: 'default'
})

const router = useRouter()
const profileStore = useProfileStore()
const callingCountries = CALLING_COUNTRIES
const { profile, isLoading: isLoadingProfile } = storeToRefs(profileStore)

const formData = ref({
  full_name: '',
  username: '',
  bio: '',
  location: '',
  phone: '',
  phone_country: DEFAULT_CALLING_COUNTRY,
  website: '',
  birth_date: '',
  gender: '',
  is_private: false,
  hide_following: false,
  email_notifications: true,
  marital_status: '',
  university: '',
  work: '',
  religion: '',
  interest_tags: [] as string[],
  profile_locked: false,
  show_online: true,
  field_visibility: Object.fromEntries(PRIVATE_PROFILE_FIELDS.map(f => [f, true])) as Record<PrivateProfileField, boolean>
})

const maritalStatuses = MARITAL_STATUSES
const fieldLabels = PROFILE_FIELD_LABELS
const basicVisibilityFields: PrivateProfileField[] = ['gender', 'birth_date', 'location', 'website', 'joined']
const interestDraft = ref('')
const addInterest = () => {
  const tag = interestDraft.value.trim().replace(/,$/, '')
  interestDraft.value = ''
  if (!tag || formData.value.interest_tags.length >= 20) return
  if (formData.value.interest_tags.some(t => t.toLowerCase() === tag.toLowerCase())) return
  formData.value.interest_tags = [...formData.value.interest_tags, tag]
}
const removeInterest = (tag: string) => {
  formData.value.interest_tags = formData.value.interest_tags.filter(t => t !== tag)
}

const cloneForm = <T>(value: T): T => JSON.parse(JSON.stringify(value))
const originalFormData = ref(cloneForm(formData.value))
const fieldErrors = ref<Record<string, string>>({})
const formError = ref<string | null>(null)
const formSuccess = ref(false)
const successText = ref('Your profile has been saved successfully')
const pendingUsername = ref<string | null>(null)
const loadPendingUsername = async () => {
  try {
    pendingUsername.value = (await $fetch<{ request: { new_username: string } | null }>('/api/profile/username-request')).request?.new_username ?? null
  } catch { pendingUsername.value = null }
}
const isSubmitting = ref(false)

const avatarPreview = ref<string | null>(null)
const avatarFile = ref<File | null>(null)
const avatarError = ref<string | null>(null)
const isUploadingAvatar = ref(false)

const currentPassword = ref('')
const usernameChanged = computed(() =>
  formData.value.username.trim().toLowerCase() !== originalFormData.value.username.trim().toLowerCase()
)

const phoneStatus = ref<PhoneStatus | null>(null)
const phoneState = ref<PhoneState>('idle')
const phoneMessage = ref('')
const isVerifying = ref(false)
let verifyPoll: ReturnType<typeof setInterval> | null = null

const errorMessage = (err: unknown, fallback: string): string => {
  const data = (err as { data?: { statusMessage?: string; message?: string } })?.data
  return data?.statusMessage || data?.message || fallback
}

const phoneButtonClass = computed(() => {
  if (phoneState.value === 'saved') return 'bg-slate-500'
  if (phoneState.value === 'error') return 'bg-red-600 hover:bg-red-700'
  return 'bg-blue-600 hover:bg-blue-700 disabled:bg-slate-600'
})

const needsVerification = computed(() =>
  Boolean(phoneStatus.value?.pending_phone || (phoneStatus.value?.phone && !phoneStatus.value.phone_verified))
)

const loadPhoneStatus = async () => {
  phoneStatus.value = await api<PhoneStatus>('/profile/phone/status')
}

const updatePhone = async () => {
  phoneState.value = 'saving'
  phoneMessage.value = ''
  try {
    const res = await api<{ status: string; phone: string | null; message: string }>('/profile/phone', {
      method: 'POST',
      body: { phone: formData.value.phone, phone_country: formData.value.phone_country }
    })
    phoneMessage.value = res.message
    phoneState.value = res.status === 'updated' || res.status === 'unchanged' ? 'saved' : 'error'
    if (res.phone && phoneState.value === 'saved') formData.value.phone = res.phone
    originalFormData.value.phone = formData.value.phone
    originalFormData.value.phone_country = formData.value.phone_country
    await loadPhoneStatus()
  } catch (err: unknown) {
    phoneState.value = 'error'
    phoneMessage.value = errorMessage(err, 'Could not update your phone number')
  }
}

const stopVerifyPoll = () => {
  if (verifyPoll) clearInterval(verifyPoll)
  verifyPoll = null
  isVerifying.value = false
}

const startVerification = async () => {
  phoneMessage.value = ''
  try {
    const res = await api<{ status: string; link: string | null; expiresInMinutes: number; message: string }>(
      '/profile/phone/verify',
      { method: 'POST' }
    )
    phoneMessage.value = res.message
    if (!res.link) {
      await loadPhoneStatus()
      return
    }
    window.open(res.link, '_blank', 'noopener')
    isVerifying.value = true
    const deadline = Date.now() + res.expiresInMinutes * 60_000
    stopVerifyPoll()
    isVerifying.value = true
    verifyPoll = setInterval(async () => {
      await loadPhoneStatus()
      const status = phoneStatus.value
      if (status?.phone_verified && !status.pending_phone) {
        stopVerifyPoll()
        phoneState.value = 'saved'
        phoneMessage.value = 'Phone number verified and linked to your account.'
        if (status.phone) formData.value.phone = status.phone
        originalFormData.value.phone = formData.value.phone
      } else if (Date.now() > deadline) {
        stopVerifyPoll()
        phoneMessage.value = 'Verification link expired. Tap Verify to try again.'
      }
    }, 3000)
  } catch (err: unknown) {
    phoneState.value = 'error'
    phoneMessage.value = errorMessage(err, 'Could not start verification')
  }
}

const revertPhone = async () => {
  try {
    const res = await api<{ phone: string | null }>('/profile/phone/revert', { method: 'POST' })
    formData.value.phone = res.phone ?? ''
    originalFormData.value.phone = formData.value.phone
    phoneState.value = 'idle'
    phoneMessage.value = 'Your previous phone number was restored.'
    await loadPhoneStatus()
  } catch (err: unknown) {
    phoneState.value = 'error'
    phoneMessage.value = errorMessage(err, 'Could not revert the change')
  }
}

const FULL_NAME_LOCK_DAYS = 120
const nextNameChange = computed(() => {
  const changedAt = profile.value?.full_name_changed_at
  if (!changedAt) return null
  const next = new Date(new Date(changedAt).getTime() + FULL_NAME_LOCK_DAYS * 86_400_000)
  return next > new Date() ? next : null
})

const isFormDirty = computed(() =>
  JSON.stringify(formData.value) !== JSON.stringify(originalFormData.value) || avatarFile.value !== null
)

const loadProfile = async () => {
  try {
    await profileStore.fetchProfile()
    if (profile.value) {
      const p = profile.value
      formData.value = {
        full_name: p.full_name || '',
        username: p.username || '',
        bio: p.bio || '',
        location: p.location || '',
        phone: p.phone || '',
        phone_country: p.phone_country || DEFAULT_CALLING_COUNTRY,
        website: p.website || '',
        birth_date: formatDob(p.birth_date),
        gender: p.gender || '',
        is_private: !!p.is_private,
        hide_following: !!p.hide_following,
        email_notifications: p.email_notifications !== false,
        marital_status: p.marital_status || '',
        university: p.university || '',
        work: p.work || '',
        religion: p.religion || '',
        interest_tags: Array.isArray(p.interest_tags) ? [...p.interest_tags] : [],
        profile_locked: !!p.profile_locked,
        show_online: p.show_online !== false,
        field_visibility: Object.fromEntries(
          PRIVATE_PROFILE_FIELDS.map(f => [f, isFieldPublic(p.field_visibility, f)])
        ) as Record<PrivateProfileField, boolean>
      }
      originalFormData.value = cloneForm(formData.value)
    }
  } catch (err: any) {
    formError.value = 'Failed to load profile'
  }
}

const handleAvatarChange = (event: Event) => {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  if (file.size > 5 * 1024 * 1024) {
    avatarError.value = 'Max 5MB'
    return
  }

  avatarFile.value = file
  avatarPreview.value = URL.createObjectURL(file)
}

const submitError = ref<string | null>(null)

const handleSubmit = async () => {
  submitError.value = null
  isSubmitting.value = true
  
  try {
    // 1. Upload avatar if changed
    let avatar_url = profile.value?.avatar_url
    if (avatarFile.value) {
      avatar_url = await profileStore.uploadAvatar(avatarFile.value)
    }

    // 2. Update profile (the phone number is saved by its own Update button)
    const { phone: _phone, phone_country: _country, ...fields } = formData.value
    const requestedUsername = usernameChanged.value ? formData.value.username.trim().replace(/^@/, '').toLowerCase() : null
    await profileStore.updateProfile({
      ...fields,
      avatar_url,
      current_password: usernameChanged.value ? currentPassword.value : undefined
    })
    currentPassword.value = ''
    if (requestedUsername) {
      pendingUsername.value = requestedUsername
      formData.value.username = profile.value?.username || originalFormData.value.username
      successText.value = `Saved. Your new username @${requestedUsername} is waiting for admin approval.`
    } else {
      successText.value = 'Your profile has been saved successfully'
    }

    originalFormData.value = cloneForm(formData.value)
    formSuccess.value = true
    setTimeout(() => router.push('/profile'), requestedUsername ? 3000 : 1000)
  } catch (err: unknown) {
    submitError.value = errorMessage(err, 'Update failed')
  } finally {
    isSubmitting.value = false
  }
}

onMounted(() => {
  loadProfile()
  void loadPendingUsername()
  loadPhoneStatus().catch(() => { phoneStatus.value = null })
})
onBeforeUnmount(stopVerifyPoll)
</script>
              
<style scoped>
.vis-toggle { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; color: #cbd5e1; font-size: 0.8rem; cursor: pointer; }
.vis-toggle input { width: 16px; height: 16px; accent-color: #3b82f6; }
/* Better defaults for form controls in this page */
input:disabled,
textarea:disabled,
select:disabled {
  opacity: 0.75;
  cursor: not-allowed;
}

input:focus,
textarea:focus,
select:focus {
  outline: none;
}

/* Spinner utility */
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.animate-spin {
  animation: spin 1s linear infinite;
}

/* Smoother card + section visuals */
.bg-slate-800 {
  backdrop-filter: blur(6px);
}

/* Better checkbox alignment with multiline labels */
label.flex.items-center.gap-3 {
  align-items: flex-start;
}

label.flex.items-center.gap-3 input[type='checkbox'] {
  margin-top: 0.2rem;
  flex-shrink: 0;
}

/* File input camera button polish */
label[for],
label.absolute.bottom-0.right-0 {
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
}

/* Input consistency */
input[type='text'],
input[type='url'],
input[type='email'],
input[type='date'],
textarea,
select {
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
}

/* Accessible focus ring fallback (in case utility classes don’t load) */
input:focus-visible,
textarea:focus-visible,
select:focus-visible,
button:focus-visible,
a:focus-visible {
  outline: 2px solid rgba(59, 130, 246, 0.9);
  outline-offset: 2px;
  border-radius: 0.5rem;
}

/* Avatar image safety */
img {
  image-rendering: auto;
}

/* Error/success message readability */
.text-red-300,
.text-green-300 {
  line-height: 1.45;
}

/* Responsive tune */
@media (max-width: 640px) {
  .max-w-2xl {
    max-width: 100%;
  }

  .flex.gap-4.pt-4 {
    flex-direction: column;
  }

  .flex.items-center.gap-6 {
    flex-direction: column;
    align-items: flex-start;
  }

  .w-24.h-24 {
    width: 5rem;
    height: 5rem;
  }
}
</style>
