import { useState } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import type { AppRoute } from '../hooks/useRouter';
import type { ThemeMode } from '../hooks/useTheme';
import { ClubKhmerIcon } from './BrandMark';

interface NavbarProps {
  route: AppRoute;
  cartCount: number;
  theme: ThemeMode;
  onSetTheme: (theme: ThemeMode) => void;
  onNavigate: (route: AppRoute, sectionId?: string) => void;
  onOpenConnect: () => void;
}

export function Navbar({
  route,
  cartCount,
  theme,
  onSetTheme,
  onNavigate,
  onOpenConnect,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLinkClick = (targetRoute: AppRoute, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(targetRoute, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-[#0B1218]/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('home');
          }}
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#00b4df]"
        >
          <ClubKhmerIcon size={30} />
          <span className="font-display-tight text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            CLUBKHMER
          </span>
        </a>

        {/* Zone 2: Concise single-line navigation links */}
        <nav aria-label="Main navigation" className="hidden md:flex items-center gap-7 text-sm font-medium">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('home');
            }}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#007496] dark:hover:text-[#55cceb] ${
              route === 'home'
                ? 'font-semibold text-[#007496] underline decoration-[#00b4df] decoration-2 underline-offset-8 dark:text-[#1abce3]'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Home
          </a>
          <a
            href="#modes"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('home', 'modes');
            }}
            className="whitespace-nowrap shrink-0 text-slate-600 transition-colors hover:text-[#007496] dark:text-slate-300 dark:hover:text-[#55cceb]"
          >
            Game Modes
          </a>
          <a
            href="#rules"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('home', 'rules');
            }}
            className="whitespace-nowrap shrink-0 text-slate-600 transition-colors hover:text-[#007496] dark:text-slate-300 dark:hover:text-[#55cceb]"
          >
            Rules
          </a>
          <a
            href="#news"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('home', 'news');
            }}
            className="whitespace-nowrap shrink-0 text-slate-600 transition-colors hover:text-[#007496] dark:text-slate-300 dark:hover:text-[#55cceb]"
          >
            News
          </a>
          <a
            href="/store"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('store');
            }}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#007496] dark:hover:text-[#55cceb] ${
              route === 'store'
                ? 'font-semibold text-[#007496] underline decoration-[#00b4df] decoration-2 underline-offset-8 dark:text-[#1abce3]'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Store{cartCount > 0 ? ` (${cartCount})` : ''}
          </a>
        </nav>

        {/* Zone 3: White / Dark theme switch in the bar + Play Now */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            role="group"
            aria-label="Color theme"
            className="hidden sm:inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900"
          >
            <button
              type="button"
              onClick={() => onSetTheme('light')}
              aria-pressed={theme === 'light'}
              aria-label="White theme"
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                theme === 'light'
                  ? 'bg-white text-[#007496] shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>White</span>
            </button>
            <button
              type="button"
              onClick={() => onSetTheme('dark')}
              aria-pressed={theme === 'dark'}
              aria-label="Dark theme"
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                theme === 'dark'
                  ? 'bg-[#00b4df] text-slate-950 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              <span>Dark</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenConnect}
            className="hidden md:inline-flex items-center justify-center rounded-lg bg-[#007496] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#045e7a] dark:bg-[#00b4df] dark:text-slate-950 dark:hover:bg-[#1abce3] whitespace-nowrap shrink-0"
          >
            Play Now
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex md:hidden items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden dark:border-slate-800 dark:bg-[#0B1218]">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {[
              { label: 'Home', route: 'home' as AppRoute },
              { label: 'Game Modes', route: 'home' as AppRoute, section: 'modes' },
              { label: 'Rules', route: 'home' as AppRoute, section: 'rules' },
              { label: 'News', route: 'home' as AppRoute, section: 'news' },
              { label: `Store${cartCount > 0 ? ` (${cartCount})` : ''}`, route: 'store' as AppRoute },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handleLinkClick(item.route, item.section)}
                className="flex min-h-[44px] w-full items-center rounded-lg px-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {item.label}
              </button>
            ))}

            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onSetTheme('light')}
                className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold ${
                  theme === 'light'
                    ? 'border-[#00b4df] bg-[#e8f8fd] text-[#007496]'
                    : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span>White</span>
              </button>
              <button
                type="button"
                onClick={() => onSetTheme('dark')}
                className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold ${
                  theme === 'dark'
                    ? 'border-[#00b4df] bg-[#00b4df] text-slate-950'
                    : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                <span>Dark</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenConnect();
              }}
              className="mt-2 flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#007496] px-4 text-sm font-semibold text-white dark:bg-[#00b4df] dark:text-slate-950"
            >
              Play Now
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
