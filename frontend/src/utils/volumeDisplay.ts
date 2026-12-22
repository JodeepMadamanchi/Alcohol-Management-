export const ML_PER_UNIT = 30;
export const SPIRITS_REF_ABV = 42.8;

/** Convert internal `units` to whole spirits-equivalent ml (42.8% ABV). */
export function unitsToMl(units: number | string | null | undefined): number {
  const num = Number(units);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * ML_PER_UNIT);
}

/** Convert whole spirits-equivalent ml back to internal `units` for backend payloads. */
export function mlToUnits(ml: number | string | null | undefined): number {
  const num = Number(ml);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round((num / ML_PER_UNIT) * 100) / 100;
}

/** Compute spirits-equivalent ml from drink volume & ABV%. */
export function computeSpiritsEqMl(volumeMl: number, abvPercent: number): number {
  return Math.round(volumeMl * (abvPercent / SPIRITS_REF_ABV));
}

/** Format a whole ml number with Indian digit grouping (e.g., `1,500 ml`). */
export function formatMlRaw(ml: number | string | null | undefined): string {
  const rounded = Math.max(0, Math.round(Number(ml) || 0));
  return `${rounded.toLocaleString('en-IN')} ml`;
}

/** Format internal `units` directly as whole spirits-equivalent ml. */
export function formatMl(units: number | string | null | undefined): string {
  return formatMlRaw(unitsToMl(units));
}

/**
 * Format aggregate totals for Healthcare / Admin charts & KPIs:
 * values >= 1,000 ml display cleanly as liters (e.g., `28.3 L`).
 */
export function formatAggregateVolume(
  units: number | string | null | undefined,
  options: { decimals?: number; preferLiters?: boolean } = {}
): string {
  const ml = unitsToMl(units);
  const { decimals = 1, preferLiters = false } = options;
  if (preferLiters || ml >= 1000) {
    const liters = ml / 1000;
    const formatted = liters.toFixed(liters >= 100 ? 1 : decimals);
    return `${formatted} L`;
  }
  return formatMlRaw(ml);
}

export function formatAggregateMlRaw(ml: number | string | null | undefined, decimals = 1): string {
  const rounded = Math.max(0, Math.round(Number(ml) || 0));
  if (rounded >= 1000) {
    return `${(rounded / 1000).toFixed(decimals)} L`;
  }
  return formatMlRaw(rounded);
}

export const VOLUME_TOOLTIP_EN = 'ml (spirits 42.8% eq. — beer & wine auto-adjusted by strength)';
export const VOLUME_TOOLTIP_KN = 'ml (42.8% ಸ್ಪಿರಿಟ್ಸ್ ಸಮಾನ — ಬಿಯರ್ ಮತ್ತು ವೈನ್ ಶಕ್ತಿಗೆ ಅನುಗುಣವಾಗಿ ಹೊಂದಿಸಲಾಗಿದೆ)';

export interface RetailPack {
  id: string;
  category: 'spirits' | 'mild_beer' | 'strong_beer' | 'wine';
  labelEn: string;
  labelKn: string;
  sizeLabel: string;
  volumeMl: number;
  abv: number;
  eqMl: number;
  units: number;
}

export const RETAIL_PACK_CATEGORIES: Array<{
  id: RetailPack['category'];
  labelEn: string;
  labelKn: string;
  abvNote: string;
}> = [
  { id: 'spirits', labelEn: 'Spirits', labelKn: 'ಸ್ಪಿರಿಟ್ಸ್', abvNote: '42.8% ABV · 1:1' },
  { id: 'mild_beer', labelEn: 'Mild Beer', labelKn: 'ಮೈಲ್ಡ್ ಬಿಯರ್', abvNote: '5% ABV' },
  { id: 'strong_beer', labelEn: 'Strong Beer', labelKn: 'ಸ್ಟ್ರಾಂಗ್ ಬಿಯರ್', abvNote: '8% ABV' },
  { id: 'wine', labelEn: 'Wine', labelKn: 'ವೈನ್', abvNote: '12% ABV' },
];

export const RETAIL_PACKS: RetailPack[] = [
  // Spirits (42.8% ABV — 1:1)
  { id: 'sp-90', category: 'spirits', labelEn: 'Nip', labelKn: 'ನಿಪ್', sizeLabel: '90 ml', volumeMl: 90, abv: 42.8, eqMl: 90, units: mlToUnits(90) },
  { id: 'sp-180', category: 'spirits', labelEn: 'Quarter', labelKn: 'ಕ್ವಾರ್ಟರ್', sizeLabel: '180 ml', volumeMl: 180, abv: 42.8, eqMl: 180, units: mlToUnits(180) },
  { id: 'sp-375', category: 'spirits', labelEn: 'Half', labelKn: 'ಹಾಫ್', sizeLabel: '375 ml', volumeMl: 375, abv: 42.8, eqMl: 375, units: mlToUnits(375) },
  { id: 'sp-750', category: 'spirits', labelEn: 'Full', labelKn: 'ಫುಲ್', sizeLabel: '750 ml', volumeMl: 750, abv: 42.8, eqMl: 750, units: mlToUnits(750) },
  { id: 'sp-1000', category: 'spirits', labelEn: 'Bottle', labelKn: 'ಬಾಟಲಿ', sizeLabel: '1 L', volumeMl: 1000, abv: 42.8, eqMl: 1000, units: mlToUnits(1000) },
  // Mild Beer (5% ABV)
  { id: 'mb-330', category: 'mild_beer', labelEn: 'Can', labelKn: 'ಕ್ಯಾನ್', sizeLabel: '330 ml', volumeMl: 330, abv: 5, eqMl: computeSpiritsEqMl(330, 5), units: mlToUnits(computeSpiritsEqMl(330, 5)) },
  { id: 'mb-500', category: 'mild_beer', labelEn: 'Can', labelKn: 'ಕ್ಯಾನ್', sizeLabel: '500 ml', volumeMl: 500, abv: 5, eqMl: computeSpiritsEqMl(500, 5), units: mlToUnits(computeSpiritsEqMl(500, 5)) },
  { id: 'mb-650', category: 'mild_beer', labelEn: 'Bottle', labelKn: 'ಬಾಟಲಿ', sizeLabel: '650 ml', volumeMl: 650, abv: 5, eqMl: computeSpiritsEqMl(650, 5), units: mlToUnits(computeSpiritsEqMl(650, 5)) },
  // Strong Beer (8% ABV)
  { id: 'sb-330', category: 'strong_beer', labelEn: 'Can', labelKn: 'ಕ್ಯಾನ್', sizeLabel: '330 ml', volumeMl: 330, abv: 8, eqMl: computeSpiritsEqMl(330, 8), units: mlToUnits(computeSpiritsEqMl(330, 8)) },
  { id: 'sb-500', category: 'strong_beer', labelEn: 'Can', labelKn: 'ಕ್ಯಾನ್', sizeLabel: '500 ml', volumeMl: 500, abv: 8, eqMl: computeSpiritsEqMl(500, 8), units: mlToUnits(computeSpiritsEqMl(500, 8)) },
  { id: 'sb-650', category: 'strong_beer', labelEn: 'Bottle', labelKn: 'ಬಾಟಲಿ', sizeLabel: '650 ml', volumeMl: 650, abv: 8, eqMl: computeSpiritsEqMl(650, 8), units: mlToUnits(computeSpiritsEqMl(650, 8)) },
  // Wine (12% ABV)
  { id: 'wn-375', category: 'wine', labelEn: 'Half', labelKn: 'ಹಾಫ್', sizeLabel: '375 ml', volumeMl: 375, abv: 12, eqMl: computeSpiritsEqMl(375, 12), units: mlToUnits(computeSpiritsEqMl(375, 12)) },
  { id: 'wn-750', category: 'wine', labelEn: 'Bottle', labelKn: 'ಬಾಟಲಿ', sizeLabel: '750 ml', volumeMl: 750, abv: 12, eqMl: computeSpiritsEqMl(750, 12), units: mlToUnits(computeSpiritsEqMl(750, 12)) },
];

export function formatPackSummary(
  pack: RetailPack | null | undefined,
  lang: 'en' | 'kn' = 'en'
): string {
  if (!pack) return lang === 'kn' ? 'ಕಸ್ಟಮ್ ಸ್ಪಿರಿಟ್ಸ್' : 'Custom Spirits';
  if (pack.category === 'spirits') {
    return lang === 'kn'
      ? `${pack.sizeLabel} ಸ್ಪಿರಿಟ್ಸ್ (${pack.labelKn})`
      : `${pack.sizeLabel} Spirits (${pack.labelEn})`;
  }
  const catLabel =
    lang === 'kn'
      ? pack.category === 'mild_beer'
        ? 'ಮೈಲ್ಡ್ ಬಿಯರ್'
        : pack.category === 'strong_beer'
          ? 'ಸ್ಟ್ರಾಂಗ್ ಬಿಯರ್'
          : 'ವೈನ್'
      : pack.category === 'mild_beer'
        ? 'Mild Beer'
        : pack.category === 'strong_beer'
          ? 'Strong Beer'
          : 'Wine';
  return lang === 'kn'
    ? `${pack.sizeLabel} ${catLabel} (${pack.eqMl} ml ಸಮಾನ)`
    : `${pack.sizeLabel} ${catLabel} (${pack.eqMl} ml eq.)`;
}

/**
 * Dynamic plain-language fit line rendered directly under remaining-limit cards (no click needed).
 */
export function getFitLine(remainingMl: number, lang: 'en' | 'kn' = 'en'): string {
  const ml = Math.max(0, Math.round(Number(remainingMl) || 0));
  if (ml < 39) {
    return lang === 'kn'
      ? 'ಇಂದು ಮಿತಿ ತಲುಪಿದೆ (ಬೇರೆ ಯಾವುದೇ ಪ್ಯಾಕ್ ಹೊಂದುವುದಿಲ್ಲ)'
      : 'Limit reached — no standard pack fits right now';
  }

  const options: string[] = [];
  if (ml >= 750) {
    const fullCount = Math.floor(ml / 750);
    options.push(
      lang === 'kn'
        ? `${fullCount} × 750 ml ಫುಲ್`
        : `${fullCount} × 750 ml full${fullCount > 1 ? 's' : ''}`
    );
  } else if (ml >= 375) {
    options.push(lang === 'kn' ? '1 × 375 ml ಹಾಫ್' : '1 × 375 ml half');
  } else if (ml >= 180) {
    const qCount = Math.floor(ml / 180);
    options.push(
      lang === 'kn'
        ? `${qCount} × 180 ml ಕ್ವಾರ್ಟರ್`
        : `${qCount} × 180 ml quarter${qCount > 1 ? 's' : ''}`
    );
  } else if (ml >= 90) {
    options.push(lang === 'kn' ? '1 × 90 ml ನಿಪ್' : '1 × 90 ml nip');
  }

  const strong650 = Math.floor(ml / 121);
  if (strong650 >= 1 && options.length < 3 && ml < 750) {
    options.push(
      lang === 'kn'
        ? `${strong650} × 650 ml ಸ್ಟ್ರಾಂಗ್ ಬಿಯರ್`
        : `${strong650} × 650 ml strong beer${strong650 > 1 ? 's' : ''}`
    );
  }

  const mild650 = Math.floor(ml / 76);
  if (mild650 >= 1 && options.length < 3) {
    options.push(
      lang === 'kn'
        ? `${mild650} × 650 ml ಮೈಲ್ಡ್ ಬಿಯರ್`
        : `${mild650} × 650 ml mild beer${mild650 > 1 ? 's' : ''}`
    );
  } else if (options.length === 0) {
    const mild330 = Math.floor(ml / 39);
    const strong330 = Math.floor(ml / 62);
    if (strong330 >= 1) {
      options.push(
        lang === 'kn' ? '1 × 330 ml ಸ್ಟ್ರಾಂಗ್ ಬಿಯರ್' : '1 × 330 ml strong beer'
      );
    }
    if (mild330 >= 1) {
      options.push(
        lang === 'kn' ? '1 × 330 ml ಮೈಲ್ಡ್ ಬಿಯರ್' : '1 × 330 ml mild beer'
      );
    }
  }

  if (options.length === 0) {
    return lang === 'kn' ? `${formatMlRaw(ml)} ಉಳಿದಿದೆ` : `${formatMlRaw(ml)} remaining`;
  }
  const prefix = lang === 'kn' ? 'ಹೊಂದುವ ಪ್ಯಾಕ್: ' : 'Fits: ';
  const sep = lang === 'kn' ? ' · ಅಥವಾ ' : ' · OR ';
  return `${prefix}${options.slice(0, 3).join(sep)}`;
}

/**
 * Derive a readable pack description for transaction rows in History / Admin tables.
 */
export function describeTransactionPack(
  txn: {
    pack_label?: string;
    items_summary?: string;
    total_volume_ml?: number;
    total_units?: number;
  },
  lang: 'en' | 'kn' = 'en'
): string {
  const translateLabel = (raw: string) => {
    if (lang !== 'kn') return raw;
    return raw
      .replace(/\bMild Beer\b/gi, 'ಮೈಲ್ಡ್ ಬಿಯರ್')
      .replace(/\bStrong Beer\b/gi, 'ಸ್ಟ್ರಾಂಗ್ ಬಿಯರ್')
      .replace(/\bSpirits\b/gi, 'ಸ್ಪಿರಿಟ್ಸ್')
      .replace(/\bWine\b/gi, 'ವೈನ್')
      .replace(/\bQuarter\b/gi, 'ಕ್ವಾರ್ಟರ್')
      .replace(/\bHalf\b/gi, 'ಹಾಫ್')
      .replace(/\bFull\b/gi, 'ಫುಲ್')
      .replace(/\bNip\b/gi, 'ನಿಪ್')
      .replace(/\bCan\b/gi, 'ಕ್ಯಾನ್')
      .replace(/\bBottle\b/gi, 'ಬಾಟಲಿ')
      .replace(/\bDrink\b/gi, 'ಪಾನೀಯ')
      .replace(/\bCustom\b/gi, 'ಕಸ್ಟಮ್')
      .replace(/\beq\./gi, 'ಸಮಾನ');
  };
  if (txn?.pack_label) return translateLabel(txn.pack_label);
  if (txn?.items_summary) return translateLabel(txn.items_summary);
  const eqMl = unitsToMl(txn?.total_units);
  const volMl = Math.round(Number(txn?.total_volume_ml || 0));
  if (volMl > 0 && Math.abs(volMl - eqMl) <= 3) {
    const nick =
      lang === 'kn'
        ? volMl === 90
          ? ' (ನಿಪ್)'
          : volMl === 180
            ? ' (ಕ್ವಾರ್ಟರ್)'
            : volMl === 375
              ? ' (ಹಾಫ್)'
              : volMl === 750
                ? ' (ಫುಲ್)'
                : ''
        : volMl === 90
          ? ' (Nip)'
          : volMl === 180
            ? ' (Quarter)'
            : volMl === 375
              ? ' (Half)'
              : volMl === 750
                ? ' (Full)'
                : '';
    return lang === 'kn' ? `${volMl} ml ಸ್ಪಿರಿಟ್ಸ್${nick}` : `${volMl} ml Spirits${nick}`;
  }
  if (volMl > 0 && eqMl > 0) {
    const impliedAbv = (eqMl / volMl) * SPIRITS_REF_ABV;
    if (impliedAbv <= 6.2)
      return lang === 'kn'
        ? `${volMl} ml ಮೈಲ್ಡ್ ಬಿಯರ್ (${eqMl} ml ಸಮಾನ)`
        : `${volMl} ml Mild Beer (${eqMl} ml eq.)`;
    if (impliedAbv <= 9.8)
      return lang === 'kn'
        ? `${volMl} ml ಸ್ಟ್ರಾಂಗ್ ಬಿಯರ್ (${eqMl} ml ಸಮಾನ)`
        : `${volMl} ml Strong Beer (${eqMl} ml eq.)`;
    if (impliedAbv <= 15)
      return lang === 'kn'
        ? `${volMl} ml ವೈನ್ (${eqMl} ml ಸಮಾನ)`
        : `${volMl} ml Wine (${eqMl} ml eq.)`;
    return lang === 'kn'
      ? `${volMl} ml ಪಾನೀಯ (${eqMl} ml ಸಮಾನ)`
      : `${volMl} ml Drink (${eqMl} ml eq.)`;
  }
  return lang === 'kn' ? `${eqMl} ml ಸ್ಪಿರಿಟ್ಸ್ ಸಮಾನ` : `${eqMl} ml spirits eq.`;
}
