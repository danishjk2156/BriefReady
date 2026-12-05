export interface SupportedLanguage {
  code: string
  label: string
  nativeLabel: string
  speechBcp47: string
  rtl?: boolean
}

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  { code: 'auto', label: 'Auto-Detect', nativeLabel: 'Auto', speechBcp47: 'en-US' },
  { code: 'en', label: 'English', nativeLabel: 'English', speechBcp47: 'en-US' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', speechBcp47: 'ta-IN' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', speechBcp47: 'hi-IN' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', speechBcp47: 'es-ES' },
  { code: 'fr', label: 'French', nativeLabel: 'Français', speechBcp47: 'fr-FR' },
  { code: 'de', label: 'German', nativeLabel: 'Deutsch', speechBcp47: 'de-DE' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', speechBcp47: 'ar-SA', rtl: true },
]

export const OUTPUT_LANGUAGES = SUPPORTED_LANGUAGES.filter((l) => l.code !== 'auto')

export function getSpeechLocale(code: string): string {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code)?.speechBcp47 ?? 'en-US'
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

/**
 * 3 one-click sample messy client prompts (PRD.md Section 5):
 * English website, Tamil-English mix, Mobile MVP.
 */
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
