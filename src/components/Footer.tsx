import { ShieldCheck } from 'lucide-react';
import type { AppRoute } from '../hooks/useRouter';
import { ClubKhmerIcon } from './BrandMark';

interface FooterProps {
  serverAddress?: string;
  onNavigate: (route: AppRoute, sectionId?: string) => void;
}

export function Footer({ serverAddress = 'play.clubkhmer.net', onNavigate }: FooterProps) {
  return (
    <footer className="border-t border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-[#090F14]">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5">
              <ClubKhmerIcon size={28} />
              <span className="font-display-tight text-xl font-extrabold text-slate-900 dark:text-white">
                CLUBKHMER
              </span>
            </div>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Official CLUBKHMER Minecraft community server supporting Cracked (register in-game), Premium Java, and Bedrock Edition crossplay.
            </p>
            <div className="mt-3 font-mono text-xs text-slate-600 dark:text-slate-400">
              {serverAddress}
            </div>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Navigation</h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home', 'modes')}
                  className="hover:text-[#007496] dark:hover:text-[#55cceb]"
                >
                  Game Modes
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home', 'rules')}
                  className="hover:text-[#007496] dark:hover:text-[#55cceb]"
                >
                  Server Rules
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home', 'news')}
                  className="hover:text-[#007496] dark:hover:text-[#55cceb]"
                >
                  News
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('store')}
                  className="hover:text-[#007496] dark:hover:text-[#55cceb]"
                >
                  Store
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Staff</h2>
            <div className="mt-3">
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="inline-flex items-center gap-2 text-sm font-medium text-[#007496] transition-colors hover:underline dark:text-[#1abce3]"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Admin Control Site</span>
              </button>
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-2 border-t border-slate-200 pt-5 text-xs text-slate-500 sm:flex-row sm:items-center dark:border-slate-800 dark:text-slate-400">
          <p>© 2026 CLUBKHMER. All rights reserved.</p>
          <p>Not affiliated with Mojang Studios or Microsoft.</p>
        </div>
      </div>
    </footer>
  );
}
