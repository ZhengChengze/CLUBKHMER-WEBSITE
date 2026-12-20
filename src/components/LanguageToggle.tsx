import type { LanguageCode } from '../hooks/useLanguage';

interface LanguageToggleProps {
  lang: LanguageCode;
  onSetLang: (lang: LanguageCode) => void;
  ariaLabel?: string;
}

export function LanguageToggle({ lang, onSetLang, ariaLabel = 'Language' }: LanguageToggleProps) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900 shrink-0"
    >
      <button
        type="button"
        onClick={() => onSetLang('en')}
        aria-pressed={lang === 'en'}
        aria-label="English language"
        className={`rounded-md px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
          lang === 'en'
            ? 'bg-white text-[#007496] shadow-xs dark:bg-[#00b4df] dark:text-slate-950'
            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => onSetLang('km')}
        aria-pressed={lang === 'km'}
        aria-label="Khmer language"
        className={`rounded-md px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
          lang === 'km'
            ? 'bg-white text-[#007496] shadow-xs dark:bg-[#00b4df] dark:text-slate-950'
            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
        }`}
      >
        ខ្មែរ
      </button>
    </div>
  );
}
