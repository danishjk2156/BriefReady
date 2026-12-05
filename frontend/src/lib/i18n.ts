export interface SupportedLanguage {
  code: string
  label: string
  nativeLabel: string
  speechBcp47?: string
  rtl?: boolean
}

/**
 * Form creation / audit languages (multi-language supported).
 */
export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  { code: 'auto', label: 'Auto-Detect', nativeLabel: 'Auto' },
  { code: 'en', label: 'English', nativeLabel: 'English', speechBcp47: 'en-US' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', speechBcp47: 'ta-IN' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', speechBcp47: 'hi-IN' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español' },
  { code: 'fr', label: 'French', nativeLabel: 'Français' },
  { code: 'de', label: 'German', nativeLabel: 'Deutsch' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', rtl: true },
]

export const OUTPUT_LANGUAGES = SUPPORTED_LANGUAGES.filter((l) => l.code !== 'auto')

/**
 * Speech-to-text initially supports Tamil, English, and Hindi only.
 */
export const SPEECH_LANGUAGES: Array<{
  code: 'en' | 'ta' | 'hi'
  label: string
  nativeLabel: string
  speechBcp47: string
}> = [
  { code: 'en', label: 'English', nativeLabel: 'English', speechBcp47: 'en-US' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', speechBcp47: 'ta-IN' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', speechBcp47: 'hi-IN' },
]

export function getSpeechLocale(code: string): string {
  return SPEECH_LANGUAGES.find((l) => l.code === code)?.speechBcp47 ?? 'en-US'
}

export function isRtlLanguage(code?: string | null): boolean {
  if (!code) return false
  const normalized = code.toLowerCase().split('-')[0]
  return normalized === 'ar' || normalized === 'he'
}

export interface SamplePrompt {
  id: string
  label: string
  language: string
  text: string
}

export const SAMPLE_CLIENT_PROMPTS: SamplePrompt[] = [
  {
    id: 'en-website',
    label: 'English Website Redesign',
    language: 'en',
    text: 'Hey! Need a modern portfolio website ASAP with 5 pages (Home, Work, About, Blog, Contact) and a contact form that emails me. Keep it super clean and fast. Budget around $1,800 if we launch before the investor meetup.',
  },
  {
    id: 'ta-en-mix',
    label: 'Tamil–English Storefront',
    language: 'ta',
    text: 'Hi bro, எங்க boutique-க்கு ஒரு simple ecommerce website venum. Razorpay payment + WhatsApp order alert irukanum. Product photos naanga next week anuppurom, delivery next month kulla ready aaganum.',
  },
  {
    id: 'mobile-mvp',
    label: 'Mobile App MVP',
    language: 'en',
    text: 'We want an iOS & Android fitness booking app MVP with trainer profiles, Stripe subscriptions, and push reminders. Admin should manage slots from a dashboard. Needs to feel premium and launch in 4 weeks; hosting details TBD.',
  },
]
