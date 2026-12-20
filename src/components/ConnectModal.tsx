import { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import type { LanguageCode } from '../hooks/useLanguage';
import { getTranslations } from '../i18n/translations';
import type { ServerRecord } from '../types';
import { ClubKhmerIcon } from './BrandMark';

interface ConnectModalProps {
  lang: LanguageCode;
  open: boolean;
  server: ServerRecord | undefined;
  onClose: () => void;
}

export function ConnectModal({ lang, open, server, onClose }: ConnectModalProps) {
  const [copied, setCopied] = useState(false);
  const t = getTranslations(lang);
  const ct = t.connect;

  if (!open || !server) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(server.address);
    } catch {
      // ignore clipboard restrictions
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="connect-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#111A22]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="connect-modal-title" className="text-xl font-bold text-slate-900 dark:text-white">
              {ct.title}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {ct.subtitle}
            </p>
          </div>
          <button
            type="button"
            aria-label={t.common.close}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-[#0B1218]">
          <div className="flex items-center gap-3 min-w-0">
            <ClubKhmerIcon size={40} />
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 dark:text-white">{server.name}</div>
              <div className="font-mono text-sm font-semibold text-[#007496] dark:text-[#55cceb]">
                {server.address}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {ct.bedrockMeta(server.bedrockPort, server.version)}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[#007496] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#045e7a] dark:bg-[#00b4df] dark:text-slate-950 dark:hover:bg-[#1abce3] whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? t.common.copied : t.common.copyIp}</span>
          </button>
        </div>

        <div className="mt-4 space-y-2 rounded-lg border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-[#0B1218] dark:text-slate-300">
          <p>
            <strong className="text-slate-900 dark:text-white">{ct.crackedTitle}</strong>{' '}
            {ct.crackedDescPrefix}{' '}
            <span className="font-mono">/register &lt;password&gt; &lt;password&gt;</span>{' '}
            {ct.crackedDescSuffix}
          </p>
          <p>
            <strong className="text-slate-900 dark:text-white">{ct.premiumTitle}</strong>{' '}
            {ct.premiumDesc}
          </p>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {t.common.done}
          </button>
        </div>
      </div>
    </div>
  );
}
