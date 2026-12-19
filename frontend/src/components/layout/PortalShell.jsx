import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, ShieldAlert } from 'lucide-react';
import { ROLE_LABELS } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { BrandMark } from '../ui/BrandMark';
import { ThemeToggle } from '../ui/ThemeToggle';

/**
 * Shared portal shell ready for Phase 5 dashboards.
 */
export function PortalShell({ title, subtitle, navItems = [], activeTab, onTabChange, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-cream-100 text-charcoal-900 dark:bg-charcoal-950 dark:text-cream-100">
      {/* Simulated Data Disclaimer Bar */}
      <div className="bg-forest-900 px-4 py-1.5 text-center text-[11px] font-medium text-sage-100 dark:bg-charcoal-900 dark:text-sage-200">
        <span className="inline-flex items-center gap-1.5">
          <ShieldAlert className="h-3.5 w-3.5 text-marigold-300" />
          Simulated hackathon demo data only · No real Aadhaar or government integration · Limits
          are illustrative demo policy settings
        </span>
      </div>

      <div className="flex min-h-[calc(100vh-30px)]">
        {/* Sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col border-r border-sage-200/80 bg-cream-50 p-5 dark:border-charcoal-800 dark:bg-charcoal-900 lg:flex">
          <Link to="/" className="mb-8 focus:outline-none">
            <BrandMark />
          </Link>

          <div className="mb-3 px-2 text-[10px] font-bold uppercase tracking-[0.16em] text-charcoal-600/70 dark:text-sage-300/60">
            {user ? ROLE_LABELS[user.role] || user.role : 'Portal'}
          </div>

          <nav className="flex-1 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange && onTabChange(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                    isActive
                      ? 'bg-forest-900 text-cream-50 dark:bg-marigold-400 dark:text-charcoal-950'
                      : 'text-charcoal-600 hover:bg-sage-100 dark:text-sage-200 dark:hover:bg-charcoal-800'
                  }`}
                >
                  {Icon && <Icon className="h-4 w-4" />}
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="mt-6 border-t border-sage-200/80 pt-4 dark:border-charcoal-800">
            <div className="truncate text-xs font-bold text-forest-900 dark:text-cream-50">
              {user?.full_name}
            </div>
            <div className="truncate text-[11px] text-charcoal-600 dark:text-sage-300">
              {user?.email}
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-sage-200 px-3 py-2 text-xs font-semibold text-charcoal-600 transition hover:bg-sage-100 dark:border-charcoal-700 dark:text-sage-200 dark:hover:bg-charcoal-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex flex-1 flex-col">
          <header className="flex items-center justify-between gap-4 border-b border-sage-200/80 bg-cream-50/80 px-5 py-4 backdrop-blur-sm dark:border-charcoal-800 dark:bg-charcoal-900/80 sm:px-8">
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-forest-900 dark:text-cream-50 sm:text-2xl">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs text-charcoal-600 dark:text-sage-300 sm:text-sm">{subtitle}</p>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <ThemeToggle />
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-full border border-sage-200 bg-cream-50 px-3 py-1.5 text-xs font-semibold text-charcoal-600 hover:bg-sage-100 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200 lg:hidden"
              >
                <LogOut className="h-3.5 w-3.5" />
                Exit
              </button>
            </div>
          </header>

          {navItems.length > 0 && (
            <div className="flex gap-2 overflow-x-auto border-b border-sage-200/80 bg-cream-50 px-4 py-2.5 dark:border-charcoal-800 dark:bg-charcoal-900 lg:hidden">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange && onTabChange(item.id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      isActive
                        ? 'bg-forest-900 text-cream-50 dark:bg-marigold-400 dark:text-charcoal-950'
                        : 'border border-sage-200 bg-cream-100 text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200'
                    }`}
                  >
                    {Icon && <Icon className="h-3.5 w-3.5" />}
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
