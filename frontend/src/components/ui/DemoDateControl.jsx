import React from 'react';
import { CalendarDays, RotateCcw } from 'lucide-react';
import { formatDisplayDate, useEventRequests } from '../../context/EventRequestsContext';
import { translateOffsetTag, useLanguage } from '../../i18n';

export function DemoDateControl({ compact = false }) {
  const { lang, t } = useLanguage();
  const {
    baseDemoDate,
    activeDemoDate,
    demoDayOffset,
    setActiveDemoDate,
    setDemoDateOffset,
    resetDemoDate,
  } = useEventRequests();

  const presets = [
    { label: t('date.today'), offset: 0 },
    { label: t('date.nextDay'), offset: 1 },
    { label: t('date.day5'), offset: 5 },
  ];

  const offsetTag = translateOffsetTag(demoDayOffset, lang);

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E3DA] bg-white px-3.5 py-2 text-xs shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900 ${
        compact ? 'w-full' : ''
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 font-bold text-[#0B3423] dark:text-cream-50">
          <CalendarDays className="h-3.5 w-3.5 shrink-0 text-forest-700 dark:text-marigold-300" />
          <span className="whitespace-normal break-words">{t('date.label')}</span>
        </span>
        <span className="rounded-full border border-[#D6D3C8] bg-[#FAF9F5] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#0B3423] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-marigold-300">
          {formatDisplayDate(activeDemoDate)} · {offsetTag}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {presets.map((p) => {
          const active = demoDayOffset === p.offset;
          return (
            <button
              key={p.offset}
              type="button"
              onClick={() => setDemoDateOffset(p.offset)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold leading-snug whitespace-normal break-words transition ${
                active
                  ? 'bg-[#0B3423] text-white dark:bg-marigold-400 dark:text-charcoal-950'
                  : 'border border-[#E5E3DA] bg-[#FAF9F5] text-charcoal-700 hover:bg-[#EFEEE7] dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200'
              }`}
            >
              {p.label}
            </button>
          );
        })}
        <input
          type="date"
          aria-label={t('app.customDemoDate')}
          value={activeDemoDate}
          onChange={(e) => setActiveDemoDate(e.target.value)}
          className="rounded-full border border-[#D6D3C8] bg-[#FAF9F5] px-2.5 py-0.5 text-[11px] font-medium text-[#0B3423] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-cream-100"
        />
        {activeDemoDate !== baseDemoDate && (
          <button
            type="button"
            onClick={resetDemoDate}
            title={t('app.resetDemoDateTitle')}
            className="inline-flex items-center gap-1 rounded-full border border-sage-200 px-2.5 py-1 text-[11px] font-semibold whitespace-normal text-charcoal-700 hover:bg-sage-100 dark:border-charcoal-600 dark:text-sage-200 dark:hover:bg-charcoal-800"
          >
            <RotateCcw className="h-3 w-3 shrink-0" />
            {t('date.reset')}
          </button>
        )}
      </div>
    </div>
  );
}
