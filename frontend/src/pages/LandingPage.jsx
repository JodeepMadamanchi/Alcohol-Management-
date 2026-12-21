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

const PORTALS = [
  {
    id: 'citizen',
    label: 'Citizen',
    icon: UserCheck,
    headline: 'Full clarity over your own allowance, alerts & voluntary caps.',
    summary:
      'Citizens view remaining daily, weekly, and monthly limits, inspect a 30-day purchase log, challenge suspicious flags, and opt into confidential support whenever they choose.',
    points: [
      '30-day personal history with plain-English alert explanations',
      'Voluntary lower personal caps (never above common policy)',
      'One-click transaction disputes and privacy toggles',
    ],
    accent: 'bg-forest-900 text-cream-50',
  },
  {
    id: 'shopkeeper',
    label: 'Shopkeeper',
    icon: Store,
    headline: 'Fast, privacy-safe purchase verification at the counter.',
    summary:
      'Designed around a prominent Quick Verify action. Shopkeepers see eligibility and remaining allowance buckets — never a citizen’s cross-shop personal history.',
    points: [
      'Simulated CiviTrack ID verification in under 2 seconds',
      'Automatic stock deduction & low-stock alerts',
      'Advisory warnings never auto-block or punish customers',
    ],
    accent: 'bg-forest-800 text-cream-50',
  },
  {
    id: 'admin',
    label: 'Government Admin',
    icon: Landmark,
    headline: 'Regional oversight, demand forecasting & human-reviewed alerts.',
    summary:
      'Monitor Karnataka and Bengaluru zones, review flagged proxy or anomaly alerts with contributing factors, adjust common demo policy settings, and audit every action.',
    points: [
      'Interactive zone analytics & 14-day simulated forecasts',
      'Human-in-the-loop alert clearing & dispute resolution',
      'Versioned common policy limits with immutable audit logs',
    ],
    accent: 'bg-charcoal-900 text-cream-50',
  },
  {
    id: 'healthcare',
    label: 'Healthcare & Support',
    icon: HeartHandshake,
    headline: 'Anonymised public-health trends — zero identifiable histories.',
    summary:
      'Public-health teams plan voluntary outreach using district and age-band aggregates only. Small cohorts below 5 distinct citizens are suppressed at the API level.',
    points: [
      'Strict aggregate-only APIs with minimum cohort suppression',
      'Anonymous voluntary referral demand by area',
      'Demand planning without linking back to individuals',
    ],
    accent: 'bg-forest-700 text-cream-50',
  },
];

const AI_MODULES = [
  {
    tag: 'Transparent Rule-Based Checks',
    title: 'Unusual Purchase Detection',
    description:
      'Evaluates purchase size, amount, hour, weekend context, and ratio vs. recent average to surface statistical outliers with plain-English deviations.',
    icon: Sparkles,
  },
  {
    tag: 'Deterministic Rule Engine',
    title: 'Proxy & Geo-Jump Detection',
    description:
      'Computes Haversine GPS distance and elapsed minutes between purchases — flagging impossible travel (e.g., >8 km in 30 min) or rapid bursts for review.',
    icon: Radar,
  },
  {
    tag: 'Statistical Baseline',
    title: 'Behavioural & Early-Warning',
    description:
      'Compares the last 14 days against a prior 60-day rolling baseline to spot gradual shifts. Framed strictly as optional wellness check-ins — never diagnoses.',
    icon: Activity,
  },
  {
    tag: 'Statistical Baseline · Pure JS',
    title: 'Area Demand Forecasting',
    description:
      'Blends day-of-week averages with trailing 7-day rolling and lag values per Bengaluru zone, reporting holdout MAE/RMSE backtest metrics on simulated data.',
    icon: TrendingUp,
  },
];

const TRUST_CARDS = [
  {
    icon: ShieldCheck,
    title: 'Zero Real Aadhaar or Biometrics',
    body: 'Uses fictional CiviTrack IDs and anonymous tokens (e.g., CTK-89F2-BLR) only. No UIDAI or government integration.',
  },
  {
    icon: Scale,
    title: 'Common, Non-Discriminatory Limits',
    body: 'Purchase caps are configurable demo policy settings — never derived from income, BPL/APL status, caste, or welfare eligibility.',
  },
  {
    icon: EyeOff,
    title: 'Healthcare Privacy by Design',
    body: 'Healthcare roles can never query individual citizen histories. All aggregates suppress cohorts below 5 distinct citizens.',
  },
  {
    icon: FileCheck2,
    title: 'Human Review & Right to Dispute',
    body: 'AI flags never trigger automatic punishment. Every alert defaults to pending_review and citizens can dispute any transaction.',
  },
  {
    icon: Lock,
    title: 'Append-Only Redacted Audit Trail',
    body: 'Every policy edit, alert review, and login event is logged immutably while automatically redacting secrets and 12-digit ID patterns.',
  },
  {
    icon: HeartHandshake,
    title: 'Strictly Voluntary Support',
    body: 'Wellness tips are opt-in, dismissible, and never presented as medical diagnoses. Anonymous referrals store zero citizen IDs.',
  },
];

const FAQS = [
  {
    q: 'Does CiviTrack connect to real Aadhaar or government databases?',
    a: 'No. CiviTrack is a completely fictional, simulated hackathon prototype. All identities, masked references, shops, maps, statistics, and forecasts are synthetic demo data.',
  },
  {
    q: 'Can an AI score automatically block or punish a citizen?',
    a: 'Never. All rule-based anomaly and proxy flags are strictly advisory. Purchases still complete and queue a pending_review alert for human review, and citizens can dispute any transaction.',
  },
  {
    q: 'Are the daily, weekly, and monthly limits medical or legal recommendations?',
    a: 'No. They are illustrative, configurable demo policy settings managed by the Govt / Excise Admin portal. Citizens may voluntarily choose lower personal limits, never higher.',
  },
  {
    q: 'Can healthcare workers see who bought alcohol?',
    a: 'No. At the backend API and database levels, healthcare accounts only receive anonymised group aggregates and anonymous referral counts with small-cohort suppression.',
  },
];

export default function LandingPage() {
  const [activePortal, setActivePortal] = useState('citizen');
  const [openFaq, setOpenFaq] = useState(0);

  const currentPortal = PORTALS.find((p) => p.id === activePortal) || PORTALS[0];

  return (
    <div className="min-h-screen bg-cream-100 text-charcoal-900 dark:bg-charcoal-950 dark:text-cream-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-sage-200/70 bg-cream-100/85 backdrop-blur-md dark:border-charcoal-800 dark:bg-charcoal-950/85">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3.5 sm:px-8">
          <Link to="/" className="focus:outline-none">
            <BrandMark size="header" />
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-charcoal-600 dark:text-sage-200/85 md:flex">
            <a href="#portals" className="transition hover:text-forest-900 dark:hover:text-cream-50">
              Portals
            </a>
            <a href="#ai" className="transition hover:text-forest-900 dark:hover:text-cream-50">
              AI &amp; Analytics
            </a>
            <a href="#trust" className="transition hover:text-forest-900 dark:hover:text-cream-50">
              Privacy &amp; Trust
            </a>
            <a href="#faq" className="transition hover:text-forest-900 dark:hover:text-cream-50">
              FAQs
            </a>
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <LanguageToggle />
            <ThemeToggle />
            <Link to="/login" className="btn-primary px-5 py-2.5 text-xs sm:text-sm">
              Launch Demo
              <ArrowRight className="h-3.5 w-3.5" />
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
              Simulated Hackathon Prototype · Bengaluru &amp; Karnataka
            </div>

            <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight text-forest-900 dark:text-cream-50 sm:text-5xl lg:text-[3.4rem]">
              Responsible regulation, built for{' '}
              <span className="text-forest-600 dark:text-marigold-400">transparency</span> and
              public trust.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-charcoal-600 dark:text-sage-200/85 sm:text-lg">
              CiviTrack unifies simulated identity verification, configurable common limits,
              explainable AI/ML anomaly monitoring, demand forecasting, and voluntary support —
              across four distinct role portals.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link to="/login" className="btn-primary">
                Explore the 4 Portals
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a href="#ai" className="btn-secondary">
                How Our AI Works
              </a>
            </div>

            <p className="mt-6 text-xs text-charcoal-600/80 dark:text-sage-300/70">
              Disclaimer: Uses fictional demo data only. No real Aadhaar numbers, biometrics, or
              government integrations.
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
                <span>Weekly Allowance</span>
                <span className="rounded bg-sage-100 px-1.5 py-0.5 text-[10px] dark:bg-charcoal-700">
                  Demo
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-2xl font-extrabold text-forest-900 dark:text-cream-50">
                  296
                </span>
                <span className="text-xs text-charcoal-600 dark:text-sage-300">/ 540 ml left</span>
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
                <span>Rule-Based Advisory · Review</span>
              </div>
              <p className="mt-1.5 text-xs font-medium text-charcoal-900 dark:text-cream-100">
                Indiranagar → Whitefield (~11.9 km in 22 min)
              </p>
              <p className="mt-1 text-[11px] text-charcoal-600 dark:text-sage-300/80">
                Sale allowed · queued for human review
              </p>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Subtle Trust Strip */}
      <div className="border-y border-sage-200/80 bg-cream-50 py-4 dark:border-charcoal-800 dark:bg-charcoal-900">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-8 gap-y-2 px-5 text-xs font-semibold uppercase tracking-[0.14em] text-forest-700/85 dark:text-sage-300/80">
          <span>Zero Real Aadhaar</span>
          <span className="h-1 w-1 rounded-full bg-marigold-500" />
          <span>Human-in-the-Loop AI</span>
          <span className="h-1 w-1 rounded-full bg-marigold-500" />
          <span>Common Policy Caps</span>
          <span className="h-1 w-1 rounded-full bg-marigold-500" />
          <span>Anonymised Healthcare</span>
          <span className="h-1 w-1 rounded-full bg-marigold-500" />
          <span>Simulated Karnataka Data</span>
        </div>
      </div>

      {/* Four Distinct Portals Section */}
      <section id="portals" className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
        <div className="max-w-2xl">
          <span className="text-xs font-bold uppercase tracking-[0.16em] text-marigold-600 dark:text-marigold-400">
            Role-Based Architecture
          </span>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-forest-900 dark:text-cream-50 sm:text-4xl">
            Four focused portals, one verifiable backend.
          </h2>
          <p className="mt-3 text-base text-charcoal-600 dark:text-sage-200/80">
            Every permission is enforced server-side with Express and JWT role verification — never
            just hidden buttons in the interface.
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
                className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-forest-900 text-cream-50 shadow-soft dark:bg-marigold-400 dark:text-charcoal-950'
                    : 'border border-sage-200 bg-cream-50 text-charcoal-600 hover:bg-sage-100 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200 dark:hover:bg-charcoal-700'
                }`}
              >
                <Icon className="h-4 w-4" />
                {portal.label}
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
              <div className="civic-pill mb-4">{currentPortal.label} Portal</div>
              <h3 className="text-2xl font-extrabold tracking-tight text-forest-900 dark:text-cream-50 sm:text-3xl">
                {currentPortal.headline}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-charcoal-600 dark:text-sage-200/85 sm:text-base">
                {currentPortal.summary}
              </p>
              <ul className="mt-6 space-y-2.5">
                {currentPortal.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5 text-sm font-medium text-charcoal-900 dark:text-cream-100">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-marigold-500" />
                    {pt}
                  </li>
                ))}
              </ul>
              <div className="mt-7">
                <Link to="/login" className="btn-primary text-sm">
                  Open {currentPortal.label} Demo
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className={`rounded-2xl p-6 shadow-elevated ${currentPortal.accent}`}>
                <div className="flex items-center justify-between text-xs opacity-80">
                  <span>CiviTrack Preview</span>
                  <span className="rounded-full border border-white/20 px-2 py-0.5 text-[10px]">
                    Simulated
                  </span>
                </div>
                <div className="mt-6 grid grid-cols-2 gap-3 tabular-nums">
                  <div className="rounded-xl bg-white/10 p-3.5">
                    <div className="text-[11px] opacity-75">Role Scope</div>
                    <div className="mt-1 text-base font-bold">{currentPortal.label}</div>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3.5">
                    <div className="text-[11px] opacity-75">Access Check</div>
                    <div className="mt-1 text-base font-bold text-marigold-300">JWT + RBAC</div>
                  </div>
                </div>
                <div className="mt-4 rounded-xl bg-white/10 p-4 text-xs leading-relaxed opacity-90">
                  Connected live to Node.js/Express, an in-memory JavaScript store, and explainable
                  JavaScript analytics modules for hackathon demonstrations.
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
                Honest, Explainable Intelligence
              </span>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
                Clear separation between trained ML, rules &amp; statistics.
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-sage-200/85">
              We never slap an “AI” badge on black-box guesses. Every alert stores its exact
              method type, contributing factors, and simulated-data caveat.
            </p>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {AI_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <div
                  key={mod.title}
                  className="flex flex-col rounded-2xl border border-sage-200/15 bg-forest-800/60 p-6 backdrop-blur-sm dark:border-charcoal-700 dark:bg-charcoal-800/80"
                >
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-marigold-400/15 text-marigold-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-sage-200/80">
                    {mod.tag}
                  </div>
                  <h3 className="mt-1.5 text-lg font-bold text-cream-50">{mod.title}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-sage-100/80">
                    {mod.description}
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
            Non-Negotiable Safeguards
          </span>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-forest-900 dark:text-cream-50 sm:text-4xl">
            Privacy, fairness &amp; ethics enforced in code.
          </h2>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {TRUST_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.title} className="civic-card p-6">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-sage-100 text-forest-800 dark:bg-charcoal-700 dark:text-marigold-300">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-forest-900 dark:text-cream-50">
                  {card.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-charcoal-600 dark:text-sage-200/80">
                  {card.body}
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
              Frequently Asked Questions
            </span>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-forest-900 dark:text-cream-50">
              How CiviTrack works safely
            </h2>
          </div>

          <div className="mt-10 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="overflow-hidden rounded-2xl border border-sage-200 bg-cream-100/70 dark:border-charcoal-700 dark:bg-charcoal-800"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-forest-900 dark:text-cream-50 sm:text-base"
                  >
                    <span>{item.q}</span>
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
                          {item.a}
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
            <BrandMark light />
            <p className="mt-3 max-w-md text-xs leading-relaxed text-sage-200/70">
              Hackathon prototype using fictional simulated Karnataka / Bengaluru data. Never stores
              real Aadhaar numbers or biometrics, and makes no claim of government or UIDAI
              integration.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-semibold">
            <a href="#portals" className="hover:text-cream-50">
              Portals
            </a>
            <a href="#ai" className="hover:text-cream-50">
              AI &amp; ML
            </a>
            <a href="#trust" className="hover:text-cream-50">
              Privacy
            </a>
            <Link to="/login" className="text-marigold-300 hover:text-marigold-200">
              Launch Demo →
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
