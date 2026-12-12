import React, { useEffect, useState } from 'react';
import { Newspaper, Calendar, ArrowRight } from 'lucide-react';
import { getAllUnifiedArticles, type ArticleItem } from './articles/data';
import { articleService, mapApiArticleToUi } from '../../../services/articleService';

export type { ArticleItem };

interface FeaturedArticlesSectionProps {
  onSelectArticle?: (article: ArticleItem) => void;
  onViewAll?: () => void;
}

export function FeaturedArticlesSection({
  onSelectArticle,
  onViewAll,
}: FeaturedArticlesSectionProps) {
  const [articles, setArticles] = useState<ArticleItem[]>(() => getAllUnifiedArticles().slice(0, 4));

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const apiItems = await articleService.getPublishedArticles();
        if (mounted && Array.isArray(apiItems) && apiItems.length > 0) {
          const dbArticles = apiItems.map((item) => mapApiArticleToUi(item));
          const titles = new Set(dbArticles.map((a) => a.title.toLowerCase()));
          const editorial = getAllUnifiedArticles().filter((a) => !titles.has(a.title.toLowerCase()));
          setArticles([...dbArticles, ...editorial].slice(0, 4));
          return;
        }
      } catch {
        // Fallback giữ nguyên danh sách tĩnh nếu API chưa sẵn sàng
      }
      if (mounted) {
        setArticles(getAllUnifiedArticles().slice(0, 4));
      }
    };

    void load();
    const handleSync = () => {
      void load();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') void load();
    };
    window.addEventListener('filmcontest:articles-updated', handleSync);
    window.addEventListener('storage', handleSync);
    window.addEventListener('focus', handleSync);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      mounted = false;
      window.removeEventListener('filmcontest:articles-updated', handleSync);
      window.removeEventListener('storage', handleSync);
      window.removeEventListener('focus', handleSync);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Section Header */}
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
            <Newspaper className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Bài viết nổi bật
            </h2>
          </div>
        </div>

        <button
          onClick={onViewAll}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700 hover:underline transition-all cursor-pointer"
        >
          <span>Xem tất cả</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Grid of 4 Article Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {articles.map((article, index) => (
          <article
            key={article.id}
            onClick={() => onSelectArticle?.(article)}
            className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-300 flex flex-col cursor-pointer group"
          >
            {/* Thumbnail */}
            <div className="relative aspect-16/10 overflow-hidden bg-slate-100">
              <img
                src={article.image}
                alt={article.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent" />
              {index === 0 && (
                <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-600 text-white shadow-sm">
                  Tâm điểm mới
                </span>
              )}
            </div>

            {/* Content */}
            <div className="p-4.5 flex-1 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium mb-2">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{article.date}</span>
                </div>

                <h3 className="text-sm sm:text-base font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-blue-600 transition-colors min-w-0 break-words [overflow-wrap:anywhere] [word-break:break-word]">
                  {article.title}
                </h3>
              </div>

              <div className="pt-2 flex items-center justify-between text-xs text-slate-400 border-t border-slate-100">
                <span className="font-medium text-slate-500">{article.category}</span>
                <span className="text-blue-600 font-semibold inline-flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                  Đọc tiếp →
                </span>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
