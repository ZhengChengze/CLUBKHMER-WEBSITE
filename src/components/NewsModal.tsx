import { X } from 'lucide-react';
import type { LanguageCode } from '../hooks/useLanguage';
import { getTranslations } from '../i18n/translations';
import type { NewsArticle } from '../types';
import { formatArticleDate } from '../utils/storeLogic';

interface NewsModalProps {
  lang: LanguageCode;
  article: NewsArticle | null;
  onClose: () => void;
}

export function NewsModal({ lang, article, onClose }: NewsModalProps) {
  const t = getTranslations(lang);
  if (!article) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="news-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8 dark:border-slate-800 dark:bg-[#111A22]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{article.server === 'ALL' ? t.newsModal.serverAll : article.server}</span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>{article.category}</span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>{formatArticleDate(article.publishedAt)}</span>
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

        <h2
          id="news-modal-title"
          className="mt-3 text-2xl font-bold leading-tight text-slate-900 text-balance dark:text-white"
        >
          {article.title}
        </h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          {t.newsModal.postedBy(article.author)}
        </p>

        <div className="my-6 border-t border-slate-200 dark:border-slate-800" />

        <div className="space-y-4 text-[15px] leading-relaxed text-slate-700 whitespace-pre-line dark:text-slate-300">
          {article.content}
        </div>

        <div className="mt-8 flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {t.common.close}
          </button>
        </div>
      </div>
    </div>
  );
}
