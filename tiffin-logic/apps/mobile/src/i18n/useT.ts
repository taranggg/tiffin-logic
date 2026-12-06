/**
 * English and Hindi copy for the first-run journey (intro, welcome, planner),
 * the tab bar, the Today card and the week wrap-up. Other screens are still
 * English-only; their strings move here as they are translated.
 *
 *   const { t, lang, display } = useT();
 *   t('planner.q.days')               // "For how many days?" / "कितने दिनों के लिए?"
 *   t('today.title', { weekday, day }) // {name} placeholders are filled in
 *
 * Fraunces has no Devanagari, so `display` is the font for headings in the
 * current language (Mukta Bold for Hindi).
 */
import { useApp } from '../providers/AppStateProvider';
import type { Lang } from '../services';
import { translate, type Key } from '../logic';
import { font } from '../theme';

export function useT() {
  const { settings, setSettings } = useApp();
  const lang: Lang = settings.lang ?? 'en';
  return {
    lang,
    setLang: (next: Lang) => setSettings({ ...settings, lang: next }),
    t: (key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars),
    /** Heading face that can draw the current script. */
    display: lang === 'hi' ? font.bodyBold : font.display,
  };
}

export { DIET_HI, GOAL_HI, WEEKDAY_HI, type Key } from '../logic';
