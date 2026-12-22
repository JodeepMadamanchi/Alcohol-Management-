import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../i18n';

export function ThemeToggle({ className = '' }) {
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === 'dark' ? t('app.switchLight') : t('app.switchDark')}
      title={theme === 'dark' ? t('app.switchLight') : t('app.switchDark')}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-full border border-sage-200 bg-cream-50 text-forest-900 transition hover:bg-sage-100 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-marigold-300 dark:hover:bg-charcoal-700 ${className}`}
    >
      {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
