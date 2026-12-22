import React from 'react';
import { useLanguage } from '../../i18n';

export function LanguageToggle({ className = '' }) {
  const { lang, setLang, t } = useLanguage();

  return (
    <div
      role="group"
      aria-label={t('app.langSwitcher')}
      className={`inline-flex shrink-0 items-center rounded-full border border-sage-200 bg-cream-50 p-0.5 text-[11px] font-bold dark:border-charcoal-700 dark:bg-charcoal-800 ${className}`}
    >
      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
        className={`rounded-full px-2.5 py-1 transition ${
          lang === 'en'
            ? 'bg-[#0B3423] text-white dark:bg-marigold-400 dark:text-charcoal-950'
            : 'text-charcoal-600 hover:text-[#0B3423] dark:text-sage-300 dark:hover:text-cream-50'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang('kn')}
        aria-pressed={lang === 'kn'}
        className={`rounded-full px-2.5 py-1 transition ${
          lang === 'kn'
            ? 'bg-[#0B3423] text-white dark:bg-marigold-400 dark:text-charcoal-950'
            : 'text-charcoal-600 hover:text-[#0B3423] dark:text-sage-300 dark:hover:text-cream-50'
        }`}
      >
        ಕನ್ನಡ
      </button>
    </div>
  );
}
