import type { SupportedLocale } from '@/i18n';

export interface LocalizedText {
  en?: string;
  es?: string;
  [key: string]: string | undefined;
}

export function localizeContent(
  content: LocalizedText | string | null | undefined,
  locale: SupportedLocale,
): string {
  if (!content) return '';
  if (typeof content === 'string') return content;
  return content[locale] ?? content.en ?? content.es ?? '';
}
