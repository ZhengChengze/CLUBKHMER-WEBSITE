import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Info,
  ShoppingBag,
  Users,
} from 'lucide-react';
import type { LanguageCode } from '../hooks/useLanguage';
import { getTranslations } from '../i18n/translations';
import type { NewsArticle, ServerRecord } from '../types';
import { formatArticleDate } from '../utils/storeLogic';
import { ClubKhmerIcon } from './BrandMark';

interface HomePageProps {
  lang: LanguageCode;
  server: ServerRecord | undefined;
  articles: NewsArticle[];
  loading: boolean;
  onOpenConnect: () => void;
  onSelectArticle: (article: NewsArticle) => void;
  onNavigateStore: () => void;
}

type RuleId = 'ck-r1' | 'ck-r2' | 'ck-r3' | 'ck-r4' | 'ck-r5' | 'ck-r6';

export function HomePage({
  lang,
  server,
  articles,
  loading,
  onOpenConnect,
  onSelectArticle,
  onNavigateStore,
}: HomePageProps) {
  const [copied, setCopied] = useState(false);
  const t = getTranslations(lang);
  const ht = t.home;

  const handleCopyIp = async () => {
    if (!server) return;
    try {
      await navigator.clipboard.writeText(server.address);
    } catch {
      // ignore clipboard restrictions
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const onlinePlayers = server?.onlinePlayers ?? 0;
  const maxPlayers = server?.maxPlayers ?? 0;
  const isOnline = server?.status === 'online';
  const statusLabel = loading
    ? t.common.checking
    : server?.status === 'maintenance'
      ? t.common.maintenance
      : isOnline
        ? t.common.online
        : t.common.offline;

  const getLocalizedRule = (ruleId: string, fallback: { category: string; title: string; detail: string; severity: string }) => {
    if (lang === 'km' && ruleId in t.rules) {
      const mapped = t.rules[ruleId as RuleId];
      if (mapped && typeof mapped === 'object') return mapped;
    }
    return fallback;
  };

  const localizedNote = lang === 'km' ? t.rules.note : server?.rulesNote || t.rules.note;
  const localizedWarning = lang === 'km' ? t.rules.warning : server?.rulesWarning || t.rules.warning;

  return (
    <main className="pb-20">
      {/* ── Centered Gaming Portal Hero ── */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-b from-[#e8f8fd] via-white to-white dark:border-slate-800 dark:from-[#082433] dark:via-[#0B1218] dark:to-[#0B1218]">
        <div className="portal-grid-bg pointer-events-none absolute inset-0" aria-hidden="true" />

        <div className="relative mx-auto max-w-5xl px-4 py-14 text-center sm:px-6 sm:py-20 lg:px-8">
          <div className="mx-auto max-w-md overflow-hidden rounded-2xl border-2 border-[#0092b8]/30 bg-[#00b4df] ck-long-shadow">
            <img
              src="/assets/aistudio/image_3b4e05f1.png"
              alt="CLUBKHMER official server logo"
              referrerPolicy="no-referrer"
              className="aspect-[16/7] w-full object-cover"
            />
          </div>

          <h1 className="mt-8 font-display-tight text-[clamp(2.6rem,5.4vw,4.5rem)] font-extrabold leading-[0.98] tracking-tight text-slate-900 dark:text-white">
            CLUBKHMER
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-slate-600 sm:text-[17px] dark:text-slate-300">
            {lang === 'km' ? ht.defaultTagline : server?.tagline ?? ht.defaultTagline}
          </p>

          {/* Actions + Real-Time Online Count */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onNavigateStore}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[#007496] px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#045e7a] dark:bg-[#00b4df] dark:text-slate-950 dark:hover:bg-[#1abce3] whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>{ht.openStore}</span>
            </button>
            <button
              type="button"
              onClick={onOpenConnect}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-6 py-2.5 text-sm font-bold text-slate-900 transition-colors hover:border-[#00b4df] hover:text-[#007496] dark:border-slate-700 dark:bg-[#111A22] dark:text-white dark:hover:border-[#00b4df] dark:hover:text-[#55cceb] whitespace-nowrap shrink-0"
            >
              <Users className="h-4 w-4" />
              <span className="font-mono tabular-nums" data-testid="realtime-player-count">
                {loading
                  ? ht.onlineLoading
                  : isOnline
                    ? `${onlinePlayers} / ${maxPlayers} ${ht.onlineSuffix}`
                    : statusLabel}
              </span>
            </button>
          </div>

          {/* Single Real-Time Copy-IP Card */}
          {server && (
            <button
              type="button"
              onClick={handleCopyIp}
              className="group mx-auto mt-10 flex w-full max-w-xl items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white/95 p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#00b4df] focus-visible:outline-2 focus-visible:outline-[#00b4df] dark:border-slate-800 dark:bg-[#111A22]/95"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <ClubKhmerIcon size={44} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-display-tight text-xl font-extrabold text-slate-900 dark:text-white">
                      {server.name}
                    </span>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      · {statusLabel}
                    </span>
                  </div>
                  <div className="truncate font-mono text-sm font-semibold text-[#007496] dark:text-[#1abce3]">
                    {server.address}
                  </div>
                  <div className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {isOnline
                      ? ht.playersMeta(onlinePlayers, maxPlayers, server.pingMs, server.bedrockPort)
                      : ht.offlineMeta(server.bedrockPort, server.version)}
                  </div>
                </div>
              </div>
              <span className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#e8f8fd] px-3 py-1.5 text-xs font-bold text-[#007496] transition-colors group-hover:bg-[#007496] group-hover:text-white dark:bg-[#082c3a] dark:text-[#55cceb] dark:group-hover:bg-[#00b4df] dark:group-hover:text-slate-950 whitespace-nowrap shrink-0">
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? t.common.copied : t.common.copyIp}</span>
              </span>
            </button>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* ── Custom Game Modes ──────────────────────────────────────────── */}
        <section id="modes" className="scroll-mt-20 py-14">
          <h2 className="font-display-tight text-3xl font-bold text-slate-900 sm:text-4xl dark:text-white">
            {ht.modesTitle}
          </h2>

          {!server || server.gameModes.length === 0 ? (
            <div
              data-testid="empty-modes"
              className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#111A22]/60 dark:text-slate-400"
            >
              {ht.emptyModes}
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {server.gameModes.map((mode) => (
                <article
                  key={mode.id}
                  className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111A22]"
                >
                  <div className="h-1.5 w-full bg-gradient-to-r from-[#00b4df] to-[#007496]" />
                  <div className="p-5">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span className="text-[#007496] dark:text-[#55cceb]">{mode.category}</span>
                      <span className="font-mono">v{mode.version}</span>
                    </div>
                    <h3 className="mt-2 font-display-tight text-2xl font-extrabold text-slate-900 dark:text-white">
                      {mode.name}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {mode.description}
                    </p>
                    <div className="mt-4 border-t border-slate-100 pt-3 font-mono text-xs tabular-nums text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      {ht.capacity(mode.maxPlayers)}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* ── Live Online Players ────────────────────────────────────────── */}
        <section className="border-t border-slate-200 py-14 dark:border-slate-800">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display-tight text-3xl font-bold text-slate-900 sm:text-4xl dark:text-white">
              {ht.onlinePlayersTitle}
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {isOnline ? ht.onlineNow(onlinePlayers) : statusLabel}
            </span>
          </div>

          {!server || server.activePlayers.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#111A22]/60 dark:text-slate-400">
              {isOnline ? ht.emptyPlayersOnline : ht.emptyPlayersOffline}
            </div>
          ) : (
            <div className="mt-6 flex flex-wrap gap-2">
              {server.activePlayers.map((player) => (
                <div
                  key={player.username}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 dark:border-slate-800 dark:bg-[#111A22] dark:text-slate-200"
                >
                  {player.username}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ── Official CLUBKHMER Rules ───────────────────────────────────── */}
        <section id="rules" className="scroll-mt-20 border-t border-slate-200 py-14 dark:border-slate-800">
          <h2 className="font-display-tight text-3xl font-bold text-slate-900 sm:text-4xl dark:text-white">
            {ht.rulesTitle}
          </h2>

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {server?.rules.map((rule, index) => {
              const r = getLocalizedRule(rule.id, rule);
              return (
                <div
                  key={rule.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A22]"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold tabular-nums text-[#007496] dark:text-[#1abce3]">
                        {ht.ruleLabel(String(index + 1).padStart(2, '0'))}
                      </span>
                      <span>{r.category}</span>
                    </div>
                    <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
                      {r.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {r.detail}
                    </p>
                  </div>
                  <div className="mt-4 border-t border-slate-100 pt-3 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:text-slate-400">
                    {ht.penaltyLabel(r.severity)}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex items-start gap-3 rounded-xl border border-[#00b4df]/30 bg-[#e8f8fd] p-5 dark:border-[#00b4df]/25 dark:bg-[#082433]">
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#007496] dark:text-[#1abce3]" />
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">{ht.noteTitle}</div>
                <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {localizedNote}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-amber-300/70 bg-amber-50 p-5 dark:border-amber-700/50 dark:bg-amber-950/30">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">{ht.warningTitle}</div>
                <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {localizedWarning}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ── News & Announcements ───────────────────────────────────────── */}
        <section id="news" className="scroll-mt-20 border-t border-slate-200 py-14 dark:border-slate-800">
          <h2 className="font-display-tight text-3xl font-bold text-slate-900 sm:text-4xl dark:text-white">
            {ht.newsTitle}
          </h2>

          {articles.length === 0 ? (
            <div
              data-testid="empty-news"
              className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#111A22]/60 dark:text-slate-400"
            >
              {ht.emptyNews}
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
              {articles.map((article) => (
                <button
                  key={article.id}
                  type="button"
                  onClick={() => onSelectArticle(article)}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 text-left transition-all hover:-translate-y-0.5 hover:border-[#00b4df] dark:border-slate-800 dark:bg-[#111A22]"
                >
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      <span>{article.category}</span>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span>{formatArticleDate(article.publishedAt)}</span>
                      {article.pinned && (
                        <>
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          <span className="font-semibold text-[#007496] dark:text-[#1abce3]">
                            {ht.pinned}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-2 text-lg font-bold text-slate-900 transition-colors group-hover:text-[#007496] dark:text-white dark:group-hover:text-[#55cceb]">
                      {article.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {article.summary}
                    </p>
                  </div>
                  <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#007496] dark:text-[#1abce3]">
                    <span>{ht.readAnnouncement}</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
