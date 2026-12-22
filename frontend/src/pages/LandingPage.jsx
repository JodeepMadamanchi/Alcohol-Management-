import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  ChevronDown,
  EyeOff,
  FileCheck2,
  HeartHandshake,
  Landmark,
  Lock,
  Radar,
  Scale,
  ShieldCheck,
  Sparkles,
  Store,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { BrandMark } from '../components/ui/BrandMark';
import { LanguageToggle } from '../components/ui/LanguageToggle';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { HeroOrbCanvas } from '../components/landing/HeroOrbCanvas';
import { useLanguage } from '../i18n';

const PORTALS = [
  {
    id: 'citizen',
    labelKey: 'landing.portal.citizen.label',
    badgeKey: 'landing.portal.citizen.badge',
    ctaKey: 'landing.portal.citizen.cta',
    icon: UserCheck,
    headlineKey: 'landing.portal.citizen.headline',
    summaryKey: 'landing.portal.citizen.summary',
    pointKeys: [
      'landing.portal.citizen.p1',
      'landing.portal.citizen.p2',
      'landing.portal.citizen.p3',
    ],
    accent: 'bg-forest-900 text-cream-50',
  },
  {
    id: 'shopkeeper',
    labelKey: 'landing.portal.shopkeeper.label',
    badgeKey: 'landing.portal.shopkeeper.badge',
    ctaKey: 'landing.portal.shopkeeper.cta',
    icon: Store,
    headlineKey: 'landing.portal.shopkeeper.headline',
    summaryKey: 'landing.portal.shopkeeper.summary',
    pointKeys: [
      'landing.portal.shopkeeper.p1',
      'landing.portal.shopkeeper.p2',
      'landing.portal.shopkeeper.p3',
    ],
    accent: 'bg-forest-800 text-cream-50',
  },
  {
    id: 'admin',
    labelKey: 'landing.portal.admin.label',
    badgeKey: 'landing.portal.admin.badge',
    ctaKey: 'landing.portal.admin.cta',
    icon: Landmark,
    headlineKey: 'landing.portal.admin.headline',
    summaryKey: 'landing.portal.admin.summary',
    pointKeys: [
      'landing.portal.admin.p1',
      'landing.portal.admin.p2',
      'landing.portal.admin.p3',
    ],
    accent: 'bg-charcoal-900 text-cream-50',
  },
  {
    id: 'healthcare',
    labelKey: 'landing.portal.healthcare.label',
    badgeKey: 'landing.portal.healthcare.badge',
    ctaKey: 'landing.portal.healthcare.cta',
    icon: HeartHandshake,
    headlineKey: 'landing.portal.healthcare.headline',
    summaryKey: 'landing.portal.healthcare.summary',
    pointKeys: [
      'landing.portal.healthcare.p1',
      'landing.portal.healthcare.p2',
      'landing.portal.healthcare.p3',
    ],
    accent: 'bg-forest-700 text-cream-50',
  },
];

const AI_MODULES = [
  {
    tagKey: 'landing.ai.m1.tag',
    titleKey: 'landing.ai.m1.title',
    descKey: 'landing.ai.m1.desc',
    icon: Sparkles,
  },
  {
    tagKey: 'landing.ai.m2.tag',
    titleKey: 'landing.ai.m2.title',
    descKey: 'landing.ai.m2.desc',
    icon: Radar,
  },
  {
    tagKey: 'landing.ai.m3.tag',
    titleKey: 'landing.ai.m3.title',
    descKey: 'landing.ai.m3.desc',
    icon: Activity,
  },
  {
    tagKey: 'landing.ai.m4.tag',
    titleKey: 'landing.ai.m4.title',
    descKey: 'landing.ai.m4.desc',
    icon: TrendingUp,
  },
];

const TRUST_CARDS = [
  {
    icon: ShieldCheck,
    titleKey: 'landing.trust.c1.title',
    bodyKey: 'landing.trust.c1.body',
  },
  {
    icon: Scale,
    titleKey: 'landing.trust.c2.title',
    bodyKey: 'landing.trust.c2.body',
  },
  {
    icon: EyeOff,
    titleKey: 'landing.trust.c3.title',
    bodyKey: 'landing.trust.c3.body',
  },
  {
    icon: FileCheck2,
    titleKey: 'landing.trust.c4.title',
    bodyKey: 'landing.trust.c4.body',
  },
  {
    icon: Lock,
    titleKey: 'landing.trust.c5.title',
    bodyKey: 'landing.trust.c5.body',
  },
  {
    icon: HeartHandshake,
    titleKey: 'landing.trust.c6.title',
    bodyKey: 'landing.trust.c6.body',
  },
];

const FAQS = [
  { qKey: 'landing.faq.q1', aKey: 'landing.faq.a1' },
  { qKey: 'landing.faq.q2', aKey: 'landing.faq.a2' },
  { qKey: 'landing.faq.q3', aKey: 'landing.faq.a3' },
  { qKey: 'landing.faq.q4', aKey: 'landing.faq.a4' },
];

export default function LandingPage() {
  const { t, tr } = useLanguage();
  const [activePortal, setActivePortal] = useState('citizen');
  const [openFaq, setOpenFaq] = useState(0);

  const currentPortal = PORTALS.find((p) => p.id === activePortal) || PORTALS[0];

  return (
    <div className="min-h-screen bg-cream-100 text-charcoal-900 dark:bg-charcoal-950 dark:text-cream-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-sage-200/70 bg-cream-100/85 backdrop-blur-md dark:border-charcoal-800 dark:bg-charcoal-950/85">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-8">
          <Link to="/" className="focus:outline-none">
            <BrandMark size="header" subtitle={t('landing.brandSubtitle')} />
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-charcoal-600 dark:text-sage-200/85 lg:flex">
            <a href="#portals" className="whitespace-normal break-words leading-snug transition hover:text-forest-900 dark:hover:text-cream-50">
              {t('landing.nav.portals')}
            </a>
            <a href="#ai" className="whitespace-normal break-words leading-snug transition hover:text-forest-900 dark:hover:text-cream-50">
              {t('landing.nav.ai')}
            </a>
            <a href="#trust" className="whitespace-normal break-words leading-snug transition hover:text-forest-900 dark:hover:text-cream-50">
              {t('landing.nav.trust')}
            </a>
            <a href="#faq" className="whitespace-normal break-words leading-snug transition hover:text-forest-900 dark:hover:text-cream-50">
              {t('landing.nav.faq')}
            </a>
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <LanguageToggle />
            <ThemeToggle />
            <Link to="/login" className="btn-primary whitespace-normal break-words px-5 py-2.5 text-xs leading-snug sm:text-sm">
              {t('landing.nav.launchDemo')}
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </Link>
          </div>
        </div>
      </header>

      {/* Editorial Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-cream-100 via-cream-100 to-sage-50/70 dark:from-charcoal-950 dark:via-charcoal-950 dark:to-charcoal-900">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-12 lg:pb-24 lg:pt-20">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6"
          >
            <div className="civic-pill mb-5">
              <span className="h-1.5 w-1.5 rounded-full bg-marigold-500" />
              {t('landing.hero.badge')}
            </div>

            <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight text-forest-900 dark:text-cream-50 sm:text-5xl lg:text-[3.4rem]">
              {t('landing.hero.titleBefore')}
              <span className="text-forest-600 dark:text-marigold-400">
                {t('landing.hero.titleHighlight')}
              </span>
              {t('landing.hero.titleAfter')}
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-charcoal-600 dark:text-sage-200/85 sm:text-lg">
              {t('landing.hero.subtitle')}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link to="/login" className="btn-primary">
                {t('landing.hero.ctaPrimary')}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a href="#ai" className="btn-secondary">
                {t('landing.hero.ctaSecondary')}
              </a>
            </div>

            <p className="mt-6 text-xs text-charcoal-600/80 dark:text-sage-300/70">
              {t('landing.hero.disclaimer')}
            </p>
          </motion.div>

          {/* Interactive Hero Orb + Floating Previews */}
          <div className="relative lg:col-span-6">
            <HeroOrbCanvas />

            {/* Floating Preview 1: Citizen Allowance */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: [0, -6, 0] }}
              transition={{
                opacity: { duration: 0.6, delay: 0.2 },
                y: { duration: 5.5, repeat: Infinity, ease: 'easeInOut' },
              }}
              className="civic-card absolute left-0 top-4 hidden w-56 p-3.5 sm:block"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-forest-700 dark:text-sage-200">
                <span>{t('landing.preview.weeklyAllowance')}</span>
                <span className="rounded bg-sage-100 px-1.5 py-0.5 text-[10px] dark:bg-charcoal-700">
                  {t('landing.preview.demo')}
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-2xl font-extrabold text-forest-900 dark:text-cream-50">
                  296
                </span>
                <span className="text-xs text-charcoal-600 dark:text-sage-300">
                  {t('landing.preview.mlLeft')}
                </span>
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-sage-100 dark:bg-charcoal-700">
                <div className="h-full w-[55%] rounded-full bg-forest-600 dark:bg-marigold-400" />
              </div>
            </motion.div>

            {/* Floating Preview 2: Rule-Based Advisory */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: [0, 7, 0] }}
              transition={{
                opacity: { duration: 0.6, delay: 0.35 },
                y: { duration: 6.2, repeat: Infinity, ease: 'easeInOut' },
              }}
              className="civic-card absolute bottom-8 right-0 hidden w-64 p-3.5 sm:block"
            >
              <div className="flex items-center gap-2 text-[11px] font-semibold text-marigold-600 dark:text-marigold-300">
                <Radar className="h-3.5 w-3.5" />
                <span>{t('landing.preview.advisoryTitle')}</span>
              </div>
              <p className="mt-1.5 text-xs font-medium text-charcoal-900 dark:text-cream-100">
                {t('landing.preview.advisoryRoute')}
              </p>
              <p className="mt-1 text-[11px] text-charcoal-600 dark:text-sage-300/80">
                {t('landing.preview.advisoryNote')}
              </p>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Subtle Trust Strip */}
      <div className="border-y border-sage-200/80 bg-cream-50 py-4 dark:border-charcoal-800 dark:bg-charcoal-900">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-8 gap-y-2 px-5 text-xs font-semibold uppercase tracking-[0.14em] text-forest-700/85 dark:text-sage-300/80">
          <span>{t('landing.strip.zeroAadhaar')}</span>
          <span className="h-1 w-1 rounded-full bg-marigold-500" />
          <span>{t('landing.strip.hitl')}</span>
          <span className="h-1 w-1 rounded-full bg-marigold-500" />
          <span>{t('landing.strip.commonCaps')}</span>
          <span className="h-1 w-1 rounded-full bg-marigold-500" />
          <span>{t('landing.strip.anonHealth')}</span>
          <span className="h-1 w-1 rounded-full bg-marigold-500" />
          <span>{t('landing.strip.simData')}</span>
        </div>
      </div>

      {/* Four Distinct Portals Section */}
      <section id="portals" className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
        <div className="max-w-2xl">
          <span className="text-xs font-bold uppercase tracking-[0.16em] text-marigold-600 dark:text-marigold-400">
            {t('landing.portals.eyebrow')}
          </span>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-forest-900 dark:text-cream-50 sm:text-4xl">
            {t('landing.portals.heading')}
          </h2>
          <p className="mt-3 text-base text-charcoal-600 dark:text-sage-200/80">
            {t('landing.portals.subtitle')}
          </p>
        </div>

        <div className="mt-10 flex flex-wrap gap-2.5">
          {PORTALS.map((portal) => {
            const Icon = portal.icon;
            const active = portal.id === activePortal;
            return (
              <button
                key={portal.id}
                type="button"
                onClick={() => setActivePortal(portal.id)}
                className={`inline-flex items-center gap-2 whitespace-normal break-words rounded-full px-5 py-2.5 text-left text-sm font-semibold leading-snug transition ${
                  active
                    ? 'bg-forest-900 text-cream-50 shadow-soft dark:bg-marigold-400 dark:text-charcoal-950'
                    : 'border border-sage-200 bg-cream-50 text-charcoal-600 hover:bg-sage-100 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200 dark:hover:bg-charcoal-700'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {t(portal.labelKey)}
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={currentPortal.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="civic-card mt-6 grid gap-8 p-7 sm:p-10 lg:grid-cols-12 lg:items-center"
          >
            <div className="lg:col-span-7">
              <div className="civic-pill mb-4">{t(currentPortal.badgeKey)}</div>
              <h3 className="text-2xl font-extrabold tracking-tight text-forest-900 dark:text-cream-50 sm:text-3xl">
                {t(currentPortal.headlineKey)}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-charcoal-600 dark:text-sage-200/85 sm:text-base">
                {t(currentPortal.summaryKey)}
              </p>
              <ul className="mt-6 space-y-2.5">
                {currentPortal.pointKeys.map((ptKey) => (
                  <li key={ptKey} className="flex items-start gap-2.5 text-sm font-medium text-charcoal-900 dark:text-cream-100">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-marigold-500" />
                    {t(ptKey)}
                  </li>
                ))}
              </ul>
              <div className="mt-7">
                <Link to="/login" className="btn-primary whitespace-normal break-words text-sm leading-snug">
                  {t(currentPortal.ctaKey)}
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className={`rounded-2xl p-6 shadow-elevated ${currentPortal.accent}`}>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs opacity-80">
                  <span>{t('landing.portals.previewHeader')}</span>
                  <span className="rounded-full border border-white/20 px-2 py-0.5 text-[10px]">
                    {t('landing.portals.simulated')}
                  </span>
                </div>
                <div className="mt-6 grid grid-cols-2 gap-3 tabular-nums">
                  <div className="rounded-xl bg-white/10 p-3.5">
                    <div className="text-[11px] opacity-75">{t('landing.portals.roleScope')}</div>
                    <div className="mt-1 break-words text-base font-bold leading-snug">{t(currentPortal.labelKey)}</div>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3.5">
                    <div className="text-[11px] opacity-75">{t('landing.portals.accessCheck')}</div>
                    <div className="mt-1 break-words text-base font-bold leading-snug text-marigold-300">
                      {tr('Token + Role Guard', 'ಟೋಕನ್ + ಪಾತ್ರ ರಕ್ಷಣೆ')}
                    </div>
                  </div>
                </div>
                <div className="mt-4 rounded-xl bg-white/10 p-4 text-xs leading-relaxed opacity-90">
                  {t('landing.portals.stackNote')}
                </div>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </section>

      {/* Deep Forest Green Band: AI & Analytics */}
      <section id="ai" className="bg-forest-900 py-20 text-cream-50 dark:bg-charcoal-900">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-marigold-300">
                {t('landing.ai.eyebrow')}
              </span>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
                {t('landing.ai.heading')}
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-sage-200/85">
              {t('landing.ai.subtitle')}
            </p>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {AI_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <div
                  key={mod.titleKey}
                  className="flex flex-col rounded-2xl border border-sage-200/15 bg-forest-800/60 p-6 backdrop-blur-sm dark:border-charcoal-700 dark:bg-charcoal-800/80"
                >
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-marigold-400/15 text-marigold-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-sage-200/80">
                    {t(mod.tagKey)}
                  </div>
                  <h3 className="mt-1.5 text-lg font-bold text-cream-50">{t(mod.titleKey)}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-sage-100/80">
                    {t(mod.descKey)}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Privacy & Trust Bento Grid */}
      <section id="trust" className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-bold uppercase tracking-[0.16em] text-marigold-600 dark:text-marigold-400">
            {t('landing.trust.eyebrow')}
          </span>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-forest-900 dark:text-cream-50 sm:text-4xl">
            {t('landing.trust.heading')}
          </h2>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {TRUST_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.titleKey} className="civic-card p-6">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-sage-100 text-forest-800 dark:bg-charcoal-700 dark:text-marigold-300">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-forest-900 dark:text-cream-50">
                  {t(card.titleKey)}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-charcoal-600 dark:text-sage-200/80">
                  {t(card.bodyKey)}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* FAQs Accordion */}
      <section
        id="faq"
        className="border-t border-sage-200/80 bg-cream-50 py-20 dark:border-charcoal-800 dark:bg-charcoal-900"
      >
        <div className="mx-auto max-w-3xl px-5 sm:px-8">
          <div className="text-center">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-marigold-600 dark:text-marigold-400">
              {t('landing.faq.eyebrow')}
            </span>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-forest-900 dark:text-cream-50">
              {t('landing.faq.heading')}
            </h2>
          </div>

          <div className="mt-10 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.qKey}
                  className="overflow-hidden rounded-2xl border border-sage-200 bg-cream-100/70 dark:border-charcoal-700 dark:bg-charcoal-800"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-forest-900 dark:text-cream-50 sm:text-base"
                  >
                    <span>{t(item.qKey)}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180 text-marigold-500' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className="overflow-hidden"
                      >
                        <p className="px-5 pb-4 text-sm leading-relaxed text-charcoal-600 dark:text-sage-200/85">
                          {t(item.aKey)}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-forest-950 py-12 text-sage-200 dark:bg-black">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 px-5 sm:flex-row sm:items-center sm:px-8">
          <div>
            <BrandMark light subtitle={t('landing.brandSubtitle')} />
            <p className="mt-3 max-w-md text-xs leading-relaxed text-sage-200/70">
              {t('landing.footer.description')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-semibold">
            <a href="#portals" className="hover:text-cream-50">
              {t('landing.footer.portals')}
            </a>
            <a href="#ai" className="hover:text-cream-50">
              {t('landing.footer.aiMl')}
            </a>
            <a href="#trust" className="hover:text-cream-50">
              {t('landing.footer.privacy')}
            </a>
            <Link to="/login" className="text-marigold-300 hover:text-marigold-200">
              {t('landing.footer.launchDemo')}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
