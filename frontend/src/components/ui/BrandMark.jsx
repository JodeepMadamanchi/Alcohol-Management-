import React from 'react';

export function BrandMark({
  light = false,
  showLabel = true,
  size = 'default',
  subtitle = 'Civic Prototype',
}) {
  const isHeader = size === 'header';
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={isHeader ? 39 : 34}
        height={isHeader ? 39 : 34}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={isHeader ? 'h-[37px] w-[37px] shrink-0 sm:h-[39px] sm:w-[39px]' : 'shrink-0'}
      >
        <rect
          width="36"
          height="36"
          rx="11"
          fill={light ? '#FBF8F1' : '#133429'}
        />
        <circle
          cx="18"
          cy="18"
          r="9"
          stroke={light ? '#133429' : '#E3EAE4'}
          strokeWidth="2.2"
          strokeDasharray="42 16"
          strokeLinecap="round"
        />
        <circle cx="18" cy="18" r="3.6" fill="#E5A93C" />
        <path
          d="M24.2 11.8L26.5 9.5"
          stroke="#E5A93C"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
      {showLabel && (
        <div className="flex flex-col leading-none">
          <span
            className={`${isHeader ? 'text-[17px] sm:text-lg' : 'text-base'} font-extrabold tracking-tight ${
              light ? 'text-cream-50' : 'text-forest-900 dark:text-cream-50'
            }`}
          >
            CiviTrack
          </span>
          <span
            className={`text-[10px] font-semibold uppercase tracking-[0.16em] ${
              light ? 'text-sage-200/80' : 'text-forest-600/80 dark:text-sage-300/75'
            }`}
          >
            {subtitle}
          </span>
        </div>
      )}
    </div>
  );
}
