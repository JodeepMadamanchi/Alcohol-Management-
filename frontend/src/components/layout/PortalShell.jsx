import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { translateRole, useLanguage } from '../../i18n';
import { BrandMark } from '../ui/BrandMark';
import { LanguageToggle } from '../ui/LanguageToggle';
import { ThemeToggle } from '../ui/ThemeToggle';

/**
 * Shared portal shell ready for Phase 5 dashboards.
 */
export function PortalShell({
  title,
  subtitle,
  navItems = [],
  activeTab,
  onTabChange,
  bannerText,
  sidebarLabel,
  operatorName,
  operatorEmail,
  footerExtra,
  shopkeeperTheme = false,
  children,
}) {
  const { user, logout } = useAuth();
  const { lang, t } = useLanguage();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const resolvedBanner = bannerText || t('app.demoBanner');
  const resolvedSidebarLabel =
    sidebarLabel || (user ? translateRole(user.role, lang) : t('app.portal'));
  const resolvedOperatorName = operatorName || user?.full_name;
  const resolvedOperatorEmail = operatorEmail || user?.email;

  return (
    <div
      className={`min-h-screen text-charcoal-900 dark:bg-charcoal-950 dark:text-cream-100 ${
        shopkeeperTheme ? 'bg-[#FAF9F5]' : 'bg-cream-100'
      }`}
    >
      {/* Simulated Data Disclaimer Bar */}
      <div
        className={`px-4 py-1.5 text-center text-[11px] font-medium dark:bg-charcoal-900 dark:text-sage-200 ${
          shopkeeperTheme ? 'bg-[#0B3423] text-[#E6EFEA]' : 'bg-forest-900 text-sage-100'
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-marigold-300" />
          <span className="whitespace-normal break-words">{resolvedBanner}</span>
        </span>
      </div>

      <div className="flex min-h-[calc(100vh-30px)]">
        {/* Sidebar */}
        <aside
          className={`hidden w-64 shrink-0 flex-col border-r p-4 dark:border-charcoal-800 dark:bg-charcoal-900 lg:sticky lg:top-0 lg:flex lg:h-[calc(100vh-30px)] lg:overflow-hidden ${
            shopkeeperTheme ? 'border-[#E5E3DA] bg-white' : 'border-sage-200/80 bg-cream-50'
          }`}
        >
          <Link to="/" className="mb-5 shrink-0 focus:outline-none">
            <BrandMark subtitle={t('landing.brandSubtitle')} />
          </Link>

          <div className="mb-2 shrink-0 px-2 text-[10px] font-bold uppercase tracking-[0.14em] leading-snug break-words text-charcoal-600/70 dark:text-sage-300/60">
            {resolvedSidebarLabel}
          </div>

          <nav className="flex-1 space-y-0.5 overflow-y-auto pr-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange && onTabChange(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-semibold transition ${
                    isActive
                      ? shopkeeperTheme
                        ? 'bg-[#0B3423] text-white dark:bg-marigold-400 dark:text-charcoal-950'
                        : 'bg-forest-900 text-cream-50 dark:bg-marigold-400 dark:text-charcoal-950'
                      : shopkeeperTheme
                        ? 'text-charcoal-600 hover:bg-[#F3F2EC] dark:text-sage-200 dark:hover:bg-charcoal-800'
                        : 'text-charcoal-600 hover:bg-sage-100 dark:text-sage-200 dark:hover:bg-charcoal-800'
                  }`}
                >
                  {Icon && <Icon className="h-4 w-4 shrink-0" />}
                  <span className="whitespace-normal break-words leading-snug">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div
            className={`mt-4 shrink-0 border-t pt-3 dark:border-charcoal-800 ${
              shopkeeperTheme ? 'border-[#E5E3DA]' : 'border-sage-200/80'
            }`}
          >
            <div className="break-words text-xs font-bold leading-snug text-[#0B3423] dark:text-cream-50">
              {resolvedOperatorName}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-charcoal-600 dark:text-sage-300">
              {resolvedOperatorEmail}
            </div>
            {footerExtra}
            <button
              type="button"
              onClick={handleLogout}
              className={`mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold text-charcoal-600 whitespace-normal break-words transition dark:border-charcoal-700 dark:text-sage-200 dark:hover:bg-charcoal-800 ${
                shopkeeperTheme
                  ? 'border-[#E5E3DA] hover:bg-[#F3F2EC]'
                  : 'border-sage-200 hover:bg-sage-100'
              }`}
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              {t('nav.signOut')}
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header
            className={`flex flex-wrap items-center justify-between gap-4 border-b px-5 py-4 backdrop-blur-sm dark:border-charcoal-800 dark:bg-charcoal-900/80 sm:px-8 ${
              shopkeeperTheme
                ? 'border-[#E5E3DA] bg-white/95'
                : 'border-sage-200/80 bg-cream-50/80'
            }`}
          >
            <div className="min-w-0 flex-1">
              <h1 className="text-xl font-extrabold tracking-tight leading-snug break-words text-forest-900 dark:text-cream-50 sm:text-2xl">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-0.5 text-xs leading-relaxed break-words text-charcoal-600 dark:text-sage-300 sm:text-sm">
                  {subtitle}
                </p>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
              <LanguageToggle />
              <ThemeToggle />
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-full border border-sage-200 bg-cream-50 px-3 py-1.5 text-xs font-semibold whitespace-normal text-charcoal-600 hover:bg-sage-100 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200 lg:hidden"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                {t('nav.exit')}
              </button>
            </div>
          </header>

          {navItems.length > 0 && (
            <div
              className={`flex flex-wrap gap-2 border-b px-4 py-2.5 dark:border-charcoal-800 dark:bg-charcoal-900 lg:hidden ${
                shopkeeperTheme ? 'border-[#E5E3DA] bg-white' : 'border-sage-200/80 bg-cream-50'
              }`}
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange && onTabChange(item.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold leading-snug whitespace-normal break-words transition ${
                      isActive
                        ? shopkeeperTheme
                          ? 'bg-[#0B3423] text-white dark:bg-marigold-400 dark:text-charcoal-950'
                          : 'bg-forest-900 text-cream-50 dark:bg-marigold-400 dark:text-charcoal-950'
                        : 'border border-sage-200 bg-cream-100 text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200'
                    }`}
                  >
                    {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}

          <main className="flex-1 px-5 py-6 sm:px-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
