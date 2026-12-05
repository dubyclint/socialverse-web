/** Rendering-engine language registry (Chasi task 6). Codes are ISO 639-1 (or 639-2 where no 639-1 exists). */
export interface LanguageOption { code: string, name: string }

/** The 10 core system languages. */
export const CORE_LANGUAGES: LanguageOption[] = [
  { code: 'en', name: 'English' }, { code: 'es', name: 'Spanish' }, { code: 'pt', name: 'Portuguese' },
  { code: 'ar', name: 'Arabic' }, { code: 'fr', name: 'French' }, { code: 'hi', name: 'Hindi' },
  { code: 'id', name: 'Indonesian' }, { code: 'zh', name: 'Chinese' }, { code: 'ja', name: 'Japanese' },
  { code: 'ko', name: 'Korean' }
]

/** Official national/sovereign languages users may add (max 5) on top of the core matrix. */
export const OFFICIAL_LANGUAGES: LanguageOption[] = [
  { code: 'af', name: 'Afrikaans' }, { code: 'am', name: 'Amharic' }, { code: 'az', name: 'Azerbaijani' },
  { code: 'be', name: 'Belarusian' }, { code: 'bg', name: 'Bulgarian' }, { code: 'bn', name: 'Bengali' },
  { code: 'bs', name: 'Bosnian' }, { code: 'ca', name: 'Catalan' }, { code: 'cs', name: 'Czech' },
  { code: 'da', name: 'Danish' }, { code: 'de', name: 'German' }, { code: 'dv', name: 'Dhivehi' },
  { code: 'dz', name: 'Dzongkha' }, { code: 'el', name: 'Greek' }, { code: 'et', name: 'Estonian' },
  { code: 'fa', name: 'Persian' }, { code: 'fi', name: 'Finnish' }, { code: 'fil', name: 'Filipino' },
  { code: 'ga', name: 'Irish' }, { code: 'he', name: 'Hebrew' }, { code: 'hr', name: 'Croatian' },
  { code: 'ht', name: 'Haitian Creole' }, { code: 'ha', name: 'Hausa' }, { code: 'hu', name: 'Hungarian' },
  { code: 'hy', name: 'Armenian' }, { code: 'ig', name: 'Igbo' }, { code: 'is', name: 'Icelandic' },
  { code: 'it', name: 'Italian' }, { code: 'ka', name: 'Georgian' }, { code: 'kk', name: 'Kazakh' },
  { code: 'km', name: 'Khmer' }, { code: 'ky', name: 'Kyrgyz' }, { code: 'lb', name: 'Luxembourgish' },
  { code: 'lo', name: 'Lao' }, { code: 'lt', name: 'Lithuanian' }, { code: 'lv', name: 'Latvian' },
  { code: 'mg', name: 'Malagasy' }, { code: 'mk', name: 'Macedonian' }, { code: 'mn', name: 'Mongolian' },
  { code: 'ms', name: 'Malay' }, { code: 'mt', name: 'Maltese' }, { code: 'my', name: 'Burmese' },
  { code: 'ne', name: 'Nepali' }, { code: 'nl', name: 'Dutch' }, { code: 'no', name: 'Norwegian' },
  { code: 'ny', name: 'Chichewa' }, { code: 'pl', name: 'Polish' }, { code: 'ps', name: 'Pashto' },
  { code: 'ro', name: 'Romanian' }, { code: 'ru', name: 'Russian' }, { code: 'rw', name: 'Kinyarwanda' },
  { code: 'si', name: 'Sinhala' }, { code: 'sk', name: 'Slovak' }, { code: 'sl', name: 'Slovenian' },
  { code: 'sm', name: 'Samoan' }, { code: 'sn', name: 'Shona' }, { code: 'so', name: 'Somali' },
  { code: 'sq', name: 'Albanian' }, { code: 'sr', name: 'Serbian' }, { code: 'st', name: 'Sesotho' },
  { code: 'sv', name: 'Swedish' }, { code: 'sw', name: 'Swahili' }, { code: 'ta', name: 'Tamil' },
  { code: 'tg', name: 'Tajik' }, { code: 'th', name: 'Thai' }, { code: 'ti', name: 'Tigrinya' },
  { code: 'tk', name: 'Turkmen' }, { code: 'tn', name: 'Setswana' }, { code: 'to', name: 'Tongan' },
  { code: 'tr', name: 'Turkish' }, { code: 'uk', name: 'Ukrainian' }, { code: 'ur', name: 'Urdu' },
  { code: 'uz', name: 'Uzbek' }, { code: 'vi', name: 'Vietnamese' }, { code: 'xh', name: 'Xhosa' },
  { code: 'yo', name: 'Yoruba' }, { code: 'zu', name: 'Zulu' }
]

/** "No language" (ISO 639-2 zxx): music, ambient sound or purely visual content. */
export const NO_LANGUAGE: LanguageOption = { code: 'zxx', name: 'No language (music / visual only)' }
export const MAX_CUSTOM_LANGUAGES = 5
export const ALL_LANGUAGES: LanguageOption[] = [...CORE_LANGUAGES, ...OFFICIAL_LANGUAGES]
const CODES = new Set(ALL_LANGUAGES.map(l => l.code))
export const isLanguageCode = (code: unknown): code is string => typeof code === 'string' && CODES.has(code)
export const isPostLanguageCode = (code: unknown): code is string => code === NO_LANGUAGE.code || isLanguageCode(code)
export const languageName = (code: string | null | undefined) => ALL_LANGUAGES.find(l => l.code === code)?.name ?? (code === 'zxx' ? 'No language' : code ?? '')
