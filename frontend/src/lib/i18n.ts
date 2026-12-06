export interface LanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
  bcp47: string;
  rtl?: boolean;
}

export const SOURCE_LANGUAGES: LanguageOption[] = [
  { code: 'auto', label: 'Auto-Detect', nativeLabel: 'Auto', bcp47: 'en-US' },
  { code: 'en', label: 'English', nativeLabel: 'English', bcp47: 'en-US' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', bcp47: 'ta-IN' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', bcp47: 'hi-IN' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', bcp47: 'es-ES' },
  { code: 'fr', label: 'French', nativeLabel: 'Français', bcp47: 'fr-FR' },
  { code: 'de', label: 'German', nativeLabel: 'Deutsch', bcp47: 'de-DE' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', bcp47: 'ar-SA', rtl: true },
];

export const OUTPUT_LANGUAGES: LanguageOption[] = [
  { code: 'same', label: 'Match Client Language', nativeLabel: 'Client Lang', bcp47: 'en-US' },
  ...SOURCE_LANGUAGES.filter((l) => l.code !== 'auto'),
];

export function getBcp47(code: string): string {
  const match = SOURCE_LANGUAGES.find((lang) => lang.code === code);
  return match?.bcp47 ?? 'en-US';
}

export function getLanguageLabel(code: string): string {
  const match =
    SOURCE_LANGUAGES.find((lang) => lang.code === code) ??
    OUTPUT_LANGUAGES.find((lang) => lang.code === code);
  return match ? match.label : code.toUpperCase();
}

export function isRtlLanguage(code: string): boolean {
  return code === 'ar' || code === 'he' || code === 'fa' || code === 'ur';
}

export interface SamplePrompt {
  id: string;
  title: string;
  badge: string;
  sourceLanguage: string;
  outputLanguage: string;
  text: string;
}

export const SAMPLE_PROMPTS: SamplePrompt[] = [
  {
    id: 'website',
    title: 'Website',
    badge: 'Sample',
    sourceLanguage: 'en',
    outputLanguage: 'en',
    text: 'Build a modern website for my bakery. Include a homepage, menu and contact page. Launch ASAP.',
  },
  {
    id: 'ecommerce',
    title: 'E-commerce',
    badge: 'Sample',
    sourceLanguage: 'en',
    outputLanguage: 'en',
    text: 'I need an online store for clothing with payment options and product filtering.',
  },
  {
    id: 'mobile-app',
    title: 'Mobile application',
    badge: 'Sample',
    sourceLanguage: 'en',
    outputLanguage: 'en',
    text: 'Build a simple mobile app for managing customer bookings.',
  },
  {
    id: 'ta-en-mix',
    title: 'Tamil-English boutique',
    badge: 'Sample · Tamil + EN',
    sourceLanguage: 'ta',
    outputLanguage: 'en',
    text: 'Vanakkam! Enga Chennai boutique-ku oru simple e-commerce website venum. 25 silk saree products list pannanum, WhatsApp order button and UPI payment irukanum. Delivery fast-ah venum, next month Pongal-ku munadi launch panna mudiyuma? Photos naanga anupuvom, domain enga kitta illa.',
  },
];
