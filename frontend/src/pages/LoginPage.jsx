import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  HeartHandshake,
  Landmark,
  Loader2,
  ShieldCheck,
  Store,
  UserCheck,
} from 'lucide-react';
import { apiRequest, ROLE_ROUTES } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../i18n';
import { BrandMark } from '../components/ui/BrandMark';
import { LanguageToggle } from '../components/ui/LanguageToggle';
import { ThemeToggle } from '../components/ui/ThemeToggle';

const FALLBACK_DEMO_ACCOUNTS = [
  {
    email: 'citizen.demo@civitrack.local',
    full_name: 'Aarav Rao (Demo Citizen)',
    role: 'citizen',
    demo_password: '',
  },
  {
    email: 'shopkeeper.demo@civitrack.local',
    full_name: 'Kiran Shetty (Demo Shopkeeper)',
    role: 'shopkeeper',
    demo_password: '',
  },
  {
    email: 'admin.demo@civitrack.local',
    full_name: 'Excise Officer · Demo Admin',
    role: 'government_admin',
    demo_password: '',
  },
  {
    email: 'healthcare.demo@civitrack.local',
    full_name: 'Dr. Devika Kulkarni · Public Health Demo',
    role: 'healthcare',
    demo_password: '',
  },
];

const ROLE_META = {
  citizen: {
    label: 'Citizen Portal',
    hint: 'Allowance, 30-day history, disputes & voluntary caps',
    icon: UserCheck,
  },
  shopkeeper: {
    label: 'Shopkeeper Portal',
    hint: 'Quick verification, checkout, inventory & daily sales',
    icon: Store,
  },
  government_admin: {
    label: 'Govt / Excise Admin Portal',
    hint: 'Event limit approvals, oversight, alerts, policy & audit logs',
    icon: Landmark,
  },
  healthcare: {
    label: 'Healthcare & Support',
    hint: 'Anonymised area trends & voluntary referrals only',
    icon: HeartHandshake,
  },
};

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const initialTab = location.state?.initialTab || null;
  const { login, user } = useAuth();
  const { t } = useLanguage();

  const [demoAccounts, setDemoAccounts] = useState(FALLBACK_DEMO_ACCOUNTS);
  const [backendOnline, setBackendOnline] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!user || !ROLE_ROUTES[user.role]) return;
    if (initialTab === 'event_approvals' && user.role !== 'government_admin') return;
    navigate(ROLE_ROUTES[user.role], {
      replace: true,
      state: user.role === 'government_admin' && initialTab ? { initialTab } : undefined,
    });
  }, [user, navigate, initialTab]);

  useEffect(() => {
    let active = true;
    async function loadDemoAccounts() {
      try {
        const data = await apiRequest('/api/auth/demo-accounts');
        if (active && Array.isArray(data.accounts)) {
          setDemoAccounts(data.accounts);
          setBackendOnline(true);
        }
      } catch {
        if (active) setBackendOnline(false);
      }
    }
    loadDemoAccounts();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const signedIn = await login(email.trim(), password);
      const target = ROLE_ROUTES[signedIn.role] || '/';
      navigate(target, {
        replace: true,
        state: signedIn.role === 'government_admin' && initialTab ? { initialTab } : undefined,
      });
    } catch (err) {
      setError(err.message || t('login.errorFallback'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemo = async (acct) => {
    setEmail(acct.email);
    setPassword(acct.demo_password || '');
    setError('');
    if (!acct.demo_password) {
      setError(t('login.quickDemoError'));
      return;
    }
    setSubmitting(true);
    try {
      const signedIn = await login(acct.email, acct.demo_password);
      const target = ROLE_ROUTES[signedIn.role] || '/';
      navigate(target, {
        replace: true,
        state: signedIn.role === 'government_admin' && initialTab ? { initialTab } : undefined,
      });
    } catch (err) {
      setError(err.message || t('login.errorFallback'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-cream-100 text-charcoal-900 dark:bg-charcoal-950 dark:text-cream-100">
      <header className="border-b border-sage-200/70 bg-cream-100/90 dark:border-charcoal-800 dark:bg-charcoal-950/90">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-8">
          <Link to="/" className="focus:outline-none">
            <BrandMark subtitle={t('landing.brandSubtitle')} />
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest-700 hover:text-forest-900 dark:text-sage-200 dark:hover:text-cream-50"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              {t('nav.backHome')}
            </Link>
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:px-8 lg:grid-cols-12 lg:items-start lg:py-16">
        {/* Left: Login Form */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="civic-card p-7 sm:p-9 lg:col-span-5"
        >
          <div className="civic-pill mb-4 whitespace-normal">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-forest-600 dark:text-marigold-300" />
            {t('login.badge')}
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight leading-snug text-forest-900 dark:text-cream-50">
            {t('login.title')}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-charcoal-600 dark:text-sage-200/80">
            {t('login.subtitleBefore')}{' '}
            <code className="rounded bg-sage-100 px-1.5 py-0.5 text-xs dark:bg-charcoal-700">/api/auth/login</code>{' '}
            {t('login.subtitleAfter')}
          </p>

          {location.state?.hint && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#0B3423]/20 bg-[#F1F5F2] p-3 text-xs font-medium text-[#0B3423] dark:border-charcoal-600 dark:bg-forest-900/30 dark:text-sage-100">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="break-words">{location.state.hint}</span>
            </div>
          )}

          {!backendOnline && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-marigold-400/50 bg-marigold-300/15 p-3 text-xs text-forest-900 dark:text-marigold-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="break-words">{t('login.backendOffline')}</span>
            </div>
          )}

          {error && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-300/70 bg-red-50 p-3 text-xs font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="break-words">{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-600 dark:text-sage-300"
              >
                {t('login.emailLabel')}
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="citizen.demo@civitrack.local"
                className="w-full rounded-xl border border-sage-200 bg-white px-4 py-2.5 text-sm text-charcoal-900 outline-none transition focus:border-forest-600 focus:ring-2 focus:ring-marigold-400/40 dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-cream-100"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-600 dark:text-sage-300"
              >
                {t('login.passwordLabel')}
              </label>
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('login.passwordPlaceholder')}
                className="w-full rounded-xl border border-sage-200 bg-white px-4 py-2.5 text-sm text-charcoal-900 outline-none transition focus:border-forest-600 focus:ring-2 focus:ring-marigold-400/40 dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-cream-100"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full py-3 whitespace-normal disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  {t('login.signingIn')}
                </>
              ) : (
                <>
                  {t('login.signIn')}
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </>
              )}
            </button>
          </form>

          <p className="mt-5 text-[11px] leading-relaxed text-charcoal-600/80 dark:text-sage-300/70">
            {t('login.disclaimer')}
          </p>
        </motion.div>

        {/* Right: Quick Role Demo Switcher */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08 }}
          className="lg:col-span-7"
        >
          <div className="mb-5">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-marigold-600 dark:text-marigold-400">
              {t('login.quickEyebrow')}
            </span>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight leading-snug text-forest-900 dark:text-cream-50">
              {t('login.quickHeading')}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-charcoal-600 dark:text-sage-200/80">
              {t('login.quickSubtitle')}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {demoAccounts.map((acct) => {
              const meta = ROLE_META[acct.role] || ROLE_META.citizen;
              const Icon = meta.icon;
              return (
                <button
                  key={acct.email}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleQuickDemo(acct)}
                  className="civic-card group flex flex-col items-start p-5 text-left transition hover:-translate-y-0.5 hover:border-forest-600/40 hover:shadow-elevated disabled:opacity-60"
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-sage-100 text-forest-800 transition group-hover:bg-forest-900 group-hover:text-cream-50 dark:bg-charcoal-700 dark:text-marigold-300 dark:group-hover:bg-marigold-400 dark:group-hover:text-charcoal-950">
                      <Icon className="h-5 w-5" />
                    </span>
                    <ArrowRight className="h-4 w-4 text-sage-400 transition group-hover:translate-x-0.5 group-hover:text-forest-900 dark:group-hover:text-marigold-300" />
                  </div>
                  <div className="mt-4 text-base font-bold leading-snug break-words text-forest-900 dark:text-cream-50">
                    {acct.role === 'citizen'
                      ? t('portal.citizen')
                      : acct.role === 'shopkeeper'
                        ? t('portal.shopkeeper')
                        : acct.role === 'government_admin'
                          ? t('portal.adminTitle')
                          : t('portal.healthcare')}
                  </div>
                  <div className="mt-1 text-xs leading-relaxed break-words text-charcoal-600 dark:text-sage-200/80">
                    {t(`login.hint.${acct.role}`, meta.hint)}
                  </div>
                  <div className="mt-3 w-full truncate rounded-lg bg-sage-50 px-2.5 py-1.5 text-[11px] font-medium text-forest-800 dark:bg-charcoal-900 dark:text-sage-200">
                    {acct.email}
                  </div>
                </button>
              );
            })}
          </div>
        </motion.div>
      </main>
    </div>
  );
}
