A Page can follow and can be followed independent of the linked account. A page can follow account and also a page and can be followed by both personal account and page.

a page linked to a user should not be shown public on page profile, unless user allows it. So page setting should have showing of user page linked set on /off .

- The statement PDF download fails on web , it crash to 404 error on app

It produces crash word documents with  missing logo and stamp and heading . 

So both the PDF and word document download failed in both app and web

- you failed to test and stop live stream studio upload to crash or replace live stream video.
- 
priority 1: Problem 513: My app show loading profile on signin which usually fails to load profile but sign in sucessfully, this happens after logout for a while and sign in again later . The load profile fails on sign in especially on first signin, but on logout and signin retry it loads profile successful.  This is not giving a good vibe. My app default auto sign out is 30 with ability of user to set it between 15mins to 8hrs .   How do Facebook, Tiktok handle this

apply the Facebook, Tiktok Solutions:

The problem is a classic race condition combined with stale token/cache state after an idle period.
Why Your App Fails on First Sign-In
When a user returns after being logged out for a while, three things usually cause that first profile fetch to fail while the second one works:
Token Storage Race Condition: On sign-in, your app triggers fetchProfile() before the new auth token is fully written to storage (like AsyncStorage, SharedPreferences, or Keychain) or attached to your HTTP client's interceptor. On the retry, the token is already sitting in memory, so it succeeds.
Stale Connection / Cold Backend: After 30+ minutes of inactivity, the app’s underlying HTTP connection pool might be dead, or a serverless backend/database cold-starts. The first request times out or drops, while the retry hits a warm connection.

1. Aggressive Auto-Logout Timer: A 30-minute default auto-logout forces users through the login flow constantly, magnifying any minor auth bugs.

How Facebook & TikTok Handle This

Consumer apps like Facebook and TikTok never make a user wait on a "Loading Profile" screen after logging in, nor do they force logouts after 30 minutes. Here is how they architect it:

1. Dual-Token Architecture (No Forced Logouts)

Instead of a 30-minute session timeout, they use two tokens:
• Short-Lived Access Token (15–60 mins): Sent with every API request.

• Long-Lived Refresh Token (30–90+ days): Stored securely on the device. When the access token expires, an HTTP interceptor silently catches the 401 Unauthorized error in the background, exchanges the refresh token for a new access token, and retries the failed profile request automatically. The user never sees an error or gets logged out.

2. Returning the Profile Inside the Login Payload

Facebook and TikTok do not do POST /login followed by GET /profile.
• The /login endpoint validates credentials and immediately returns the user's basic profile object (name, avatar, user ID, preferences) alongside the auth tokens in a single network round-trip.
• This eliminates the race condition entirely because the app already has the profile data the exact millisecond login succeeds.


3. Local-First Caching (Stale-While-Revalidate)

• Both apps persist the user's profile locally on the device (SQLite / local cache).
• When the app opens or signs in, it immediately renders the cached profile so the UI feels instant.
• Simultaneously, it fetches fresh profile data in the background and silently updates the UI if anything changed.

4. Automatic Exponential Backoff Retries

If the /profile network call fails due to a dropped connection or brief timeout, their networking layer automatically retries the request 2 to 3 times (e.g., waiting 500ms, then 1s, then 2s) before ever showing an error to the user.

How to Fix Your App Quickly

Change	Implementation	Impact
Pass token directly	Pass the new token directly into fetchProfile(token) from the login response instead of reading it from local storage.	Fixes the race condition immediately.
Bundle the profile	Have your backend /login endpoint return { tokens, userProfile } in one response.	Eliminates the extra loading screen.
Add silent retries	Configure your HTTP client (e.g., Axios, Retrofit, URLSession) to automatically retry GET /profile up to 2 times on failure.	Hides cold-start or network hiccups.
Relax the timeout	Unless your app is a banking/fintech app, replace the 30-minute auto-logout with silent refresh tokens.	Stops annoying users with frequent logins.

You must read check way to apply this and yet see to security concern of logout of users if inactive for hours , this app is social yes but it have wallet for security.   Every consideration should be balance yet user experience important.
On chat message URL links can't be open they exist as text that's wrong fix.

The chat message box spacing between each other should not be inconsistent or jump , example box spacing jumps if audio or file  . The spacing should consistent.

When chat box is tapped lightly it opens options like edit copy and others.... But when tapped twice or hard it opens same options but other missing options from the first . Unify this fix it.
 "Implement personalized in-app notifications that display the sender's actual name, profile picture, and notification activity whenever someone sends a PAL request, accepts a PAL request, or follows a user."

There are other things on notification you must add ,check Facebook and add other things necessary.

- the gifting notification for receiver is not working well , receiver should see money rain on screen once , no matter  where on app the user is , the money rain  signals credit gift alert , the receiver wallet should show state of unopened new inflows until user opens it , then wallet icon comes to normal wallet icon.
-
User can request  from admin to remove the message button on profile for its non friends not to message him . So non friends can't message him or chat him just like Facebook. Admin can approve and revoke it anytime 

- without admin permission on chat message settings user can restrict any of its friend from messaging him  or calling or video calling for a set time .

priority 2: I want global language on this web / app project at the best Using i18n .i18n is chosen ,  I want zero cost, since strings.xml is for app only

-Use an i18n (internationalization) JSON setup for a unified web and app project, as it is completely free, works across both platforms, and lets you reuse the exact same translation files.
If you are building a native Android-only app (Java/Kotlin), strings.xml is the standard choice. However, because you are running both a website (viorp.com) and an app, strings.xml only works on Android, whereas i18n with JSON files handles your website and cross-platform apps (like React Native or Flutter) simultaneously at zero cost.


How to Set Up Zero-Cost Global Languages (i18n)

1. Extract Hardcoded Text into JSON Files:
Instead of writing "Sign Up" directly inside your buttons, create an en.json file:{
  "signup_title": "Create your Viorp account",
  "signup_button": "Sign Up"
}
2. Generate Target Languages for Free:
Pass your en.json file into any free LLM or a free VS Code extension (such as i18n Ally or Auto Translate JSON) to instantly generate pt.json (Portuguese), es.json (Spanish), fr.json (French), etc., in seconds.
3. Auto-Detect User Language:
	• On Web: Configure i18next-browser-languagedetector (free) to read the visitor's browser language (navigator.language). If someone in Portugal opens https://viorp.com, it automatically loads pt.json.
	• On App: Use expo-localization or react-native-localize (free) to read the phone's device language on startup and load the matching JSON file.

1. Always Set English as the Fallback:
Set fallbackLng: 'en' in your i18n config. If a user visits from a country whose language you haven't added yet, the app gracefully defaults to English instead of showing blank text or error keys.

When You Should Still Use strings.xml

Even if you use i18n for your app's screens, keep a tiny strings.xml file in your Android project solely for OS-level permissions and app name (like camera/notification permission popups), which Google Play Console will translate for free under Grow users -> Translations.

1. Always Set English as the Fallback:
Set fallbackLng: 'en' in your i18n config. If a user visits from a country whose language you haven't added yet, the app gracefully defaults to English instead of showing blank text or error keys.

When You Should Still Use strings.xml

Even if you use i18n for your app's screens, keep a tiny strings.xml file in your Android project solely for OS-level permissions and app name (like camera/notification permission popups), which Google Play Console will translate for free under Grow users -> Translations.

With Nuxt/Vue + Capacitor JS, you are in an ideal position: because Capacitor wraps your Nuxt web app into Android, iOS, and PWA, setting up @nuxtjs/i18n once automatically translates all four platforms at zero cost.
You do not need strings.xml for your UI—one single set of JSON files will power your website (viorp.com), your PWA, your Android app, and your iOS app.

1. Install the Official Module ($0)

Run this in your Nuxt project root:

npx nuxi@latest module add i18n


2. Create Your Translation Files

Create a locales/ folder in your project root and add your language JSON files:
• locales/en.json (Base language)
• locales/pt.json (Portuguese)
• locales/es.json (Spanish), locales/fr.json (French), etc.
Example (locales/en.json): {
  "auth": {
    "signup_title": "Create your Viorp account",
    "signup_button": "Sign Up"
  }
}


3. Configure nuxt.config.ts for Web + Capacitor

Because Capacitor builds static files (npx nuxt generate) to bundle into Android/iOS, configure @nuxtjs/i18n with strategy: 'no_prefix' so your Capacitor mobile routes don't break with /pt/signup URL paths, while still detecting the user's browser or phone language automatically:

export default defineNuxtConfig({
  modules: ['@nuxtjs/i18n'],
  i18n: {
    locales: [
      { code: 'en', name: 'English', file: 'en.json' },
      { code: 'pt', name: 'Português', file: 'pt.json' },
      { code: 'fr', name: 'Français', file: 'fr.json' },
      { code: 'es', name: 'Español', file: 'es.json' }
    ],
    defaultLocale: 'en',
    lazy: true,
    langDir: '../locales', // Adjust path depending on Nuxt 3/4 srcDir
    strategy: 'no_prefix', // Best for Capacitor Android/iOS + PWA compatibility
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'viorp_lang',
      fallbackLocale: 'en',
      alwaysRedirect: false
    }
  }
})


4. Use It in Your Vue Components (signup.vue)

Replace hardcoded English strings with $t():

<template>
  <div>
    <h1>{{ $t('auth.signup_title') }}</h1>
    <button>{{ $t('auth.signup_button') }}</button>
  </div>
</template>


5. Bonus Tip for Capacitor (Android/iOS)

In Capacitor WebViews, navigator.language usually matches the user's phone settings, except on some Android versions where WebView defaults to English. To guarantee 100% accuracy on Android/iOS, install Capacitor's free Device plugin:

npm install @capacitor/device

Then, in your app.vue onMounted() hook, check the native phone language and sync it if the user hasn't manually picked a language yet:

import { Device } from '@capacitor/device'

const { setLocale } = useI18n()

onMounted(async () => {
  if (!localStorage.getItem('user_picked_lang')) {
    const info = await Device.getLanguageCode() // Returns 'pt', 'fr', 'en', etc.
    const supported = ['en', 'pt', 'fr', 'es']
    if (supported.includes(info.value)) {
      await setLocale(info.value)
    }
  }
})

How to Translate All Files for $0
Once you finish writing locales/en.json, paste the entire JSON block into an AI prompt (or use the free i18n Ally extension in VS Code) and ask it to translate the values into Portuguese, French, Spanish, Arabic, etc., while keeping the JSON keys intact. When you run npx nuxt generate && npx cap sync, all languages bundle directly into your Android AAB, iOS IPA, PWA, and website.

To support all languages (including right-to-left languages like Arabic, Hebrew, and Urdu) across your Nuxt + Capacitor app at zero cost, combine a persistent language switcher with automatic RTL layout flipping and lazy-loading.

1. Configure nuxt.config.ts with dir Support

Add a dir ('ltr' or 'rtl') property to each locale in nuxt.config.ts. Because you are adding many languages, keeping lazy: true is critical—it ensures a user in Portugal only downloads pt.json instead of downloading 50+ JSON files at once (keeping your app and web bundle fast).

export default defineNuxtConfig({
  modules: ['@nuxtjs/i18n'],
  i18n: {
    locales: [
      { code: 'en', name: 'English', dir: 'ltr', file: 'en.json' },
      { code: 'pt', name: 'Português', dir: 'ltr', file: 'pt.json' },
      { code: 'fr', name: 'Français', dir: 'ltr', file: 'fr.json' },
      { code: 'es', name: 'Español', dir: 'ltr', file: 'es.json' },
      { code: 'ar', name: 'العربية', dir: 'rtl', file: 'ar.json' },
      { code: 'hi', name: 'हिन्दी', dir: 'ltr', file: 'hi.json' },
      { code: 'zh', name: '中文', dir: 'ltr', file: 'zh.json' }
      // Add as many languages as you need here
    ],
    defaultLocale: 'en',
    lazy: true,
    langDir: '../locales',
    strategy: 'no_prefix',
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'viorp_lang',
      fallbackLocale: 'en',
      alwaysRedirect: false
    }
  }
})


2. Automatic RTL Layout Flipping (app.vue)

When a user switches to Arabic (ar) or Hebrew (he), your entire app layout (text alignment, sidebars, back arrows, input fields) must flip from left-to-right to right-to-left.
In your app.vue, use useLocaleHead() and Capacitor's @capacitor/device together so both Web and Android/iOS flip automatically:

<script setup lang="ts">
import { Device } from '@capacitor/device'

const { locale, locales, setLocale } = useI18n()

// Automatically updates <html lang="ar" dir="rtl"> whenever locale changes
const head = useLocaleHead({
  addDirAttribute: true,
  addSeoAttributes: true
})

useHead(() => ({
  htmlAttrs: {
    lang: head.value.htmlAttrs?.lang,
    dir: head.value.htmlAttrs?.dir
  }
}))

// Sync native phone language on Capacitor (Android/iOS) on first launch
onMounted(async () => {
  const savedLang = localStorage.getItem('viorp_user_lang')
  const availableCodes = locales.value.map((l: any) => l.code)

  if (savedLang && availableCodes.includes(savedLang)) {
    await setLocale(savedLang)
    return
  }

  try {
    const info = await Device.getLanguageCode() // e.g., 'pt', 'ar', 'fr'
    if (availableCodes.includes(info.value)) {
      await setLocale(info.value)
    }
  } catch (e) {
    // Fallback handled automatically by browser detection on Web
  }
})
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>


3. Ready-to-Use Language Switcher Component (LanguageSwitcher.vue)

Place this component in your signup page header, footer, or settings menu. When a user manually picks a language, it saves their preference in localStorage so it persists across sessions on Web, PWA, Android, and iOS.

<script setup lang="ts">
const { locale, locales, setLocale } = useI18n()

const onLanguageChange = async (event: Event) => {
  const selectedCode = (event.target as HTMLSelectElement).value
  await setLocale(selectedCode)
  localStorage.setItem('viorp_user_lang', selectedCode)
}
</script>

<template>
  <div class="language-switcher">
    <select 
      :value="locale" 
      @change="onLanguageChange" 
      aria-label="Select Language"
      class="lang-select"
    >
      <option 
        v-for="item in locales" 
        :key="item.code" 
        :value="item.code"
      >
        {{ item.name }}
      </option>
    </select>
  </div>
</template>

<style scoped>
.lang-select {
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid #ccc;
  background-color: transparent;
  cursor: pointer;
}
</style>


4. Critical CSS Rule for Global + RTL Apps

If you use Tailwind CSS or standard CSS, stop using left and right for margins and padding, because they break when Arabic flips the screen. Use CSS Logical Properties instead:


Avoid (Breaks in Arabic/RTL)	Use Instead (Auto-flips for all languages)	Tailwind CSS Equivalent
margin-left: 16px	margin-inline-start: 16px	ms-4 (instead of ml-4)
margin-right: 16px	margin-inline-end: 16px	me-4 (instead of mr-4)
padding-left: 12px	padding-inline-start: 12px	ps-3 (instead of pl-3)
text-align: left	text-align: start	text-start (instead of text-left)


5. Zero-Cost Workflow for Generating 50+ Languages
1. Write locales/en.json completely first before generating other languages so you don't have to re-translate repeatedly.
2. Use a free Node.js script or VS Code extension: Install the free i18n Ally extension in VS Code, or run a free translation script using @vitalets/google-translate-api (free npm package) to auto-generate all target JSON files from en.json in one terminal command.
3. Keep Dynamic Content Untranslated: Only translate UI labels (buttons, menus, error messages). User-generated posts, usernames, and comments should remain in whatever language the user wrote them in.

a free Node.js script is the best fit for your setup, because it lets you generate all your language files in seconds at zero cost, keeps your app bundle lightweight, and handles variable placeholders ({username}) without breaking your Vue code.
However, because you want to support all global languages across Nuxt/Vue + Capacitor (Web, Android, iOS, PWA), there are two critical rules your script must follow so it doesn't break your app or get blocked:

1. Protect Vue i18n Placeholders & HTML

If your en.json has dynamic variables like "Welcome back, {name}!" or "<b>{count}</b> followers", a basic translation script might accidentally translate {name} into {nombre} (Spanish), which crashes your Vue UI. Your script needs to mask {variables} before translating and restore them afterward.


2. Avoid Rate-Limits & Bloated App Sizes

• Rate Limiting: Free public translation endpoints block requests if you fire 50 languages at once. The script must add a small delay (e.g., 300ms) between requests and skip keys that are already translated so re-running it later only translates new text you added.
• Capacitor Bundle Size: Adding 100+ languages increases your Android .aab and iOS .ipa file sizes. Stick to the top 30–40 global languages (which cover over 95% of global internet users, including Portuguese, French, Spanish, Arabic, Hindi, Chinese, Swahili, Hausa, Yoruba, Igbo, etc.) rather than 150+ rarely used dialects.


Ready-to-Use Zero-Cost Node.js Translation Script


Step 1: Install the Free Package

Run this in your Nuxt project root as a dev dependency (so it never adds weight to your production app): npm install -D @vitalets/google-translate-api


Step 2: Save scripts/translate.mjs

Create a scripts folder and save this script. It reads locales/en.json, preserves {placeholders}, skips already-translated strings, and generates every target language automatically:

import fs from 'fs';
import path from 'path';
import { translate } from '@vitalets/google-translate-api';

const LOCALES_DIR = path.resolve('locales');
const SOURCE_FILE = path.join(LOCALES_DIR, 'en.json');

// Add all target language codes you want to generate
const TARGET_LANGUAGES = [
  'pt', 'fr', 'es', 'ar', 'de', 'it', 'ru', 'zh-CN', 'ja', 'ko',
  'hi', 'bn', 'ur', 'tr', 'vi', 'th', 'id', 'ms', 'sw', 'ha', 'yo', 'ig'
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Protects {variables} like {name} from being translated
async function safeTranslate(text, targetLang) {
  if (!text || typeof text !== 'string') return text;

  const placeholders = [];
  const maskedText = text.replace(/\{([^}]+)\}/g, (match) => {
    placeholders.push(match);
    return `__VAR_${placeholders.length - 1}__`;
  });

  try {
    const res = await translate(maskedText, { from: 'en', to: targetLang });
    let translated = res.text;

    placeholders.forEach((placeholder, index) => {
      const regex = new RegExp(`__VAR_${index}__`, 'gi');
      translated = translated.replace(regex, placeholder);
    });

    return translated;
  } catch (err) {
    console.warn(`⚠️ Failed to translate "${text}" to ${targetLang}, keeping English.`);
    return text;
  }
}

// Recursively translates nested JSON objects without overwriting existing keys
async function translateObject(sourceObj, existingObj = {}, targetLang) {
  const result = { ...existingObj };

  for (const [key, value] of Object.entries(sourceObj)) {
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      result[key] = await translateObject(value, existingObj[key] || {}, targetLang);
    } else if (!existingObj[key]) {
      result[key] = await safeTranslate(value, targetLang);
      await sleep(250); // Prevents free API rate-limiting
    }
  }
  return result;
}

async function run() {
  const sourceData = JSON.parse(fs.readFileSync(SOURCE_FILE, 'utf-8'));

  for (const lang of TARGET_LANGUAGES) {
    const targetPath = path.join(LOCALES_DIR, `${lang}.json`);
    const existingData = fs.existsSync(targetPath)
      ? JSON.parse(fs.readFileSync(targetPath, 'utf-8'))
      : {};

    console.log(`🌍 Translating ${lang}.json...`);
    const translatedData = await translateObject(sourceData, existingData, lang);
    fs.writeFileSync(targetPath, JSON.stringify(translatedData, null, 2), 'utf-8');
  }

  console.log('✅ All languages generated successfully!');
}

run();


Step 3: Run It in One Command

Add "translate": "node scripts/translate.mjs" to your package.json scripts, then run: npm run translate

Whenever you add new screens or buttons to en.json in the future, run npm run translate again—it will only translate the brand-new lines and leave your existing files intact.

For specific regional languages (such as Nigerian/African languages like Yoruba, Igbo, Hausa, Swahili, or specific European/Asian dialects) in your nuxt.config.ts locale list and match the exact codes .

Here is the complete nuxt.config.ts configuration and matching scripts/translate.mjs array tailored to include major global languages alongside Nigerian and African languages (Yoruba, Igbo, Hausa, Swahili, Amharic, Zulu), with proper dir: 'rtl' flags for right-to-left languages (Arabic, Urdu, Hebrew, Persian).


1. Updated nuxt.config.ts Locales Array

Copy and paste this locales list directly into your i18n config in nuxt.config.ts. Each language uses its native script name so users can easily recognize their language in the dropdown:

export default defineNuxtConfig({
  modules: ['@nuxtjs/i18n'],
  i18n: {
    locales: [
      // Global & European Languages
      { code: 'en', name: 'English', dir: 'ltr', file: 'en.json' },
      { code: 'pt', name: 'Português', dir: 'ltr', file: 'pt.json' },
      { code: 'fr', name: 'Français', dir: 'ltr', file: 'fr.json' },
      { code: 'es', name: 'Español', dir: 'ltr', file: 'es.json' },
      { code: 'de', name: 'Deutsch', dir: 'ltr', file: 'de.json' },
      { code: 'it', name: 'Italiano', dir: 'ltr', file: 'it.json' },
      { code: 'nl', name: 'Nederlands', dir: 'ltr', file: 'nl.json' },
      { code: 'ru', name: 'Русский', dir: 'ltr', file: 'ru.json' },
      { code: 'tr', name: 'Türkçe', dir: 'ltr', file: 'tr.json' },
      { code: 'pl', name: 'Polski', dir: 'ltr', file: 'pl.json' },

      // Nigerian & African Languages
      { code: 'yo', name: 'Yorùbá', dir: 'ltr', file: 'yo.json' },
      { code: 'ig', name: 'Igbo', dir: 'ltr', file: 'ig.json' },
      { code: 'ha', name: 'Hausa', dir: 'ltr', file: 'ha.json' },
      { code: 'sw', name: 'Kiswahili', dir: 'ltr', file: 'sw.json' },
      { code: 'am', name: 'አማርኛ (Amharic)', dir: 'ltr', file: 'am.json' },
      { code: 'zu', name: 'isiZulu', dir: 'ltr', file: 'zu.json' },

      // Middle Eastern & RTL Languages
      { code: 'ar', name: 'العربية', dir: 'rtl', file: 'ar.json' },
      { code: 'ur', name: 'اردو', dir: 'rtl', file: 'ur.json' },
      { code: 'fa', name: 'فارسی', dir: 'rtl', file: 'fa.json' },
      { code: 'he', name: 'עברית', dir: 'rtl', file: 'he.json' },

      // Asian Languages
      { code: 'hi', name: 'हिन्दी', dir: 'ltr', file: 'hi.json' },
      { code: 'bn', name: 'বাংলা', dir: 'ltr', file: 'bn.json' },
      { code: 'zh-CN', name: '简体中文', dir: 'ltr', file: 'zh-CN.json' },
      { code: 'ja', name: '日本語', dir: 'ltr', file: 'ja.json' },
      { code: 'ko', name: '한국어', dir: 'ltr', file: 'ko.json' },
      { code: 'id', name: 'Bahasa Indonesia', dir: 'ltr', file: 'id.json' },
      { code: 'ms', name: 'Bahasa Melayu', dir: 'ltr', file: 'ms.json' },
      { code: 'vi', name: 'Tiếng Việt', dir: 'ltr', file: 'vi.json' },
      { code: 'th', name: 'ไทย', dir: 'ltr', file: 'th.json' }
    ],
    defaultLocale: 'en',
    lazy: true,
    langDir: '../locales',
    strategy: 'no_prefix',
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'viorp_lang',
      fallbackLocale: 'en',
      alwaysRedirect: false
    }
  }
})


2. Matching TARGET_LANGUAGES in scripts/translate.mjs

Update the TARGET_LANGUAGES array in your scripts/translate.mjs file so every single code in nuxt.config.ts (except 'en', which is your source file) gets generated automatically:

const TARGET_LANGUAGES = [
  'pt', 'fr', 'es', 'de', 'it', 'nl', 'ru', 'tr', 'pl',
  'yo', 'ig', 'ha', 'sw', 'am', 'zu',
  'ar', 'ur', 'fa', 'he',
  'hi', 'bn', 'zh-CN', 'ja', 'ko', 'id', 'ms', 'vi', 'th'
];


3. Two Quick Checks Before Building for Play Store / App Store

• Capacitor Device Language Mapping (app.vue): On Android/iOS, Device.getLanguageCode() returns 'zh' for Chinese instead of 'zh-CN'. Add a quick fallback check in app.vue:

let phoneLang = info.value // e.g., 'yo', 'pt', 'zh'
if (phoneLang === 'zh') phoneLang = 'zh-CN'

Build & Sync: Once you run npm run translate and verify that all 28 .json files appear in your locales/ folder, run npx nuxt generate && npx cap sync so Capacitor copies the new JSON files into your Android and iOS builds.

mobile-friendly searchable language picker modal for Nuxt/Vue alongside the Capacitor build checklist to ensure your multi-language update builds cleanly and helps your 14-day Google Play closed test.

1. Searchable Language Picker Component (LanguageModal.vue)

When you offer 28+ languages, a standard HTML <select> dropdown feels clunky on Android and iOS. This modal component gives users a fast search bar (so someone can type "Yoruba", "Português", or "pt") and highlights their active selection.

<script setup lang="ts">
import { ref, computed } from 'vue'

const { locale, locales, setLocale } = useI18n()
const isOpen = ref(false)
const searchQuery = ref('')

const currentLanguageName = computed(() => {
  const found = (locales.value as any[]).find((l) => l.code === locale.value)
  return found ? found.name : 'English'
})

const filteredLocales = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return locales.value as any[]
  return (locales.value as any[]).filter(
    (l) =>
      l.name.toLowerCase().includes(q) ||
      l.code.toLowerCase().includes(q)
  )
})

const selectLanguage = async (code: string) => {
  await setLocale(code)
  localStorage.setItem('viorp_user_lang', code)
  isOpen.value = false
  searchQuery.value = ''
}
</script>

<template>
  <!-- Trigger Button -->
  <button type="button" class="lang-trigger" @click="isOpen = true">
    🌐 {{ currentLanguageName }}
  </button>

  <!-- Modal Overlay -->
  <div v-if="isOpen" class="modal-backdrop" @click.self="isOpen = false">
    <div class="modal-card">
      <div class="modal-header">
        <h3>Select Language</h3>
        <button type="button" class="close-btn" @click="isOpen = false">✕</button>
      </div>

      <input
        v-model="searchQuery"
        type="text"
        placeholder="Search language (e.g., Português, Yorùbá)..."
        class="search-input"
      />

      <ul class="lang-list">
        <li
          v-for="item in filteredLocales"
          :key="item.code"
          :class="{ active: item.code === locale }"
          @click="selectLanguage(item.code)"
        >
          <span>{{ item.name }}</span>
          <span v-if="item.code === locale" class="check">✓</span>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.lang-trigger {
  padding: 8px 14px;
  border-radius: 8px;
  border: 1px solid #d1d5db;
  background: transparent;
  cursor: pointer;
  font-size: 14px;
}
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
  padding: 16px;
}
.modal-card {
  background: #ffffff;
  color: #111827;
  width: 100%;
  max-width: 400px;
  max-height: 80vh;
  border-radius: 14px;
  padding: 16px;
  display: flex;
  flex-direction: column;
}
.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}
.close-btn {
  background: none;
  border: none;
  font-size: 18px;
  cursor: pointer;
}
.search-input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  margin-bottom: 12px;
  font-size: 14px;
}
.lang-list {
  list-style: none;
  padding: 0;
  margin: 0;
  overflow-y: auto;
}
.lang-list li {
  display: flex;
  justify-content: space-between;
  padding: 12px 10px;
  border-radius: 8px;
  cursor: pointer;
}
.lang-list li:hover {
  background: #f3f4f6;
}
.lang-list li.active {
  background: #eff6ff;
  font-weight: 600;
  color: #2563eb;
}
</style>


2. Capacitor Build & Play Store Update Checklist

Before uploading this new build to your Closed Testing track in Google Play Console, verify these 4 items so your update passes review smoothly and doesn't disrupt your 14-day tester timer:
1. Check capacitor.config.ts Web Directory:
Make sure webDir matches Nuxt's static output folder (dist for Nuxt 3/4 nuxi generate):

const config: CapacitorConfig = {
  appId: 'com.viorp.app', // Keep your exact existing Play Store package ID
  appName: 'Viorp',
  webDir: 'dist'
}

2. Increment versionCode in android/app/build.gradle:
Google Play rejects any .aab upload if the versionCode isn't higher than your previous upload. Open android/app/build.gradle and increment it by 1 (e.g., versionCode 2, versionName "1.0.1").
3. Run the Exact Build Sequence:
Run these commands in order so your newly generated JSON files are bundled into the Android WebView:

npm run translate
npx nuxi generate
npx cap sync android

1. (If you use iOS, also run npx cap sync ios).
2. Upload to the Same Closed Testing Track:
In Google Play Console, go to Testing -> Closed testing -> Manage track -> Create new release. Uploading an update does not reset your 14-day clock—instead, Google views active bug-fix and feature releases during testing as a strong positive signal when you apply for production access.

bundle signin profile fix into this same release update
 So many fix on web have not been updated on app . Implement all done on web to app immediately skip nothing , I can already see fix and changes on Post creation is not implemented on app yet
On post creation : already currently there is format like photo, video, text .  Now I want you to add a viorp custom Text-on-Image / Quote Graphic format with ability of the user to choose its colour options .

- for efficiency: note: please only apply what is best and efficient. 
How to Stop Log Ingestion From Rising

Every API request, database query, auth check, and edge function generates log data. You cannot turn logs completely off on Supabase, so you need to cut down noisy events:
• Turn Off Full SQL Query Logging (log_statement). By default or during debugging, Postgres may log every single SQL query. Following the Supabase Logs Ingest Guide, set log_statement to none via the Supabase CLI or Custom Postgres Configuration unless you actively need to inspect every raw query.
• Raise the Slow Query Threshold (log_min_duration_statement). Increase this setting (e.g., to 1000ms or 2000ms) so Postgres only logs • genuinely slow queries rather than every fast routine read/write.
• Reduce Polling and Repeated API Calls. Check your frontend code for useEffect loops, aggressive polling intervals, or frequent background fetches. Every request to PostgREST or Auth creates a log entry.
• Cut Down console.log in Edge Functions. If you use Edge Functions, remove verbose console.log() statements inside loops or high-traffic endpoints, as every line printed adds to your ingested log volume.
• Cache Repeated Queries (Also Fixes Cached Egress). Since Cached Egress caused your current grace period, check if your app is repeatedly fetching large files from Supabase Storage or making identical uncached database requests. Set proper Cache-Control headers or cache data locally in the user's browser
