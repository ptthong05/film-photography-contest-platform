import React, { useEffect, useMemo, useState } from 'react';
import type { Portal } from '../../../../types/portal';
import { Navbar } from '../Navbar';
import { Footer } from '../Footer';
import { StateMessage } from '../../../../components/StateMessage';
import { DEFAULT_PAGE_SIZE, Pagination, paginateItems } from '../../../../components/Pagination';
import { fetchHomeAwardArchive, type HomeAwardPhoto } from '../../../../services/awardArchiveClient';
import {
  Trophy,
  Search,
  Camera,
  Film,
  Sparkles,
  ArrowRight,
  User,
} from 'lucide-react';

interface LeaderboardPageProps {
  onGoHome: () => void;
  onSelectPortal?: (portal: Portal) => void;
  onOpenAuth: (mode: 'LOGIN' | 'REGISTER') => void;
  onOpenPhotoDetail?: (photoId: string) => void;
  onOpenContestDetail?: (contestId: string) => void;
}

// Custom Ribbon Medal Component matching the top 1, 2, 3 badges in the screenshot
function RankMedalBadge({ rank }: { rank: 1 | 2 | 3 }) {
  if (rank === 1) {
    return (
      <div className="flex flex-col items-center justify-center select-none" title="Hạng 1 - Quán quân">
        <svg width="26" height="34" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg">
          {/* Blue Ribbon tails */}
          <path d="M7 16L3 34L10 30L14 34L12 16" fill="#3B82F6" />
          <path d="M16 16L14 34L18 30L25 34L21 16" fill="#2563EB" />
          {/* Gold Circle */}
          <circle cx="14" cy="13" r="12" fill="url(#goldGrad)" stroke="#F59E0B" strokeWidth="1.5" />
          {/* Star symbol inside */}
          <path d="M14 6.5L15.8 10.5L20.2 11L16.9 14L17.8 18.5L14 16.2L10.2 18.5L11.1 14L7.8 11L12.2 10.5L14 6.5Z" fill="#FFFBEB" />
          <defs>
            <linearGradient id="goldGrad" x1="4" y1="3" x2="24" y2="23" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FDE047" />
              <stop offset="1" stopColor="#D97706" />
            </linearGradient>
          </defs>
        </svg>
      </div>
    );
  }

  if (rank === 2) {
    return (
      <div className="flex flex-col items-center justify-center select-none" title="Hạng 2 - Á quân">
        <svg width="26" height="34" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg">
          {/* Coral / Red Ribbon tails */}
          <path d="M7 16L3 34L10 30L14 34L12 16" fill="#FB7185" />
          <path d="M16 16L14 34L18 30L25 34L21 16" fill="#E11D48" />
          {/* Silver Circle */}
          <circle cx="14" cy="13" r="12" fill="url(#silverGrad)" stroke="#94A3B8" strokeWidth="1.5" />
          {/* Star symbol inside */}
          <path d="M14 6.5L15.8 10.5L20.2 11L16.9 14L17.8 18.5L14 16.2L10.2 18.5L11.1 14L7.8 11L12.2 10.5L14 6.5Z" fill="#F8FAFC" />
          <defs>
            <linearGradient id="silverGrad" x1="4" y1="3" x2="24" y2="23" gradientUnits="userSpaceOnUse">
              <stop stopColor="#F8FAFC" />
              <stop offset="1" stopColor="#94A3B8" />
            </linearGradient>
          </defs>
        </svg>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center select-none" title="Hạng 3 - Quý quân">
      <svg width="26" height="34" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        {/* Bronze / Slate Ribbon tails */}
        <path d="M7 16L3 34L10 30L14 34L12 16" fill="#64748B" />
        <path d="M16 16L14 34L18 30L25 34L21 16" fill="#475569" />
        {/* Bronze Circle */}
        <circle cx="14" cy="13" r="12" fill="url(#bronzeGrad)" stroke="#B45309" strokeWidth="1.5" />
        {/* Star symbol inside */}
        <path d="M14 6.5L15.8 10.5L20.2 11L16.9 14L17.8 18.5L14 16.2L10.2 18.5L11.1 14L7.8 11L12.2 10.5L14 6.5Z" fill="#FEF3C7" />
        <defs>
          <linearGradient id="bronzeGrad" x1="4" y1="3" x2="24" y2="23" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FCD34D" />
            <stop offset="1" stopColor="#B45309" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}

export function LeaderboardPage({
  onGoHome,
  onSelectPortal,
  onOpenAuth,
  onOpenPhotoDetail,
}: LeaderboardPageProps) {
  const [activeTab, setActiveTab] = useState<'author' | 'work'>('author');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState(1);
  const [awards, setAwards] = useState<HomeAwardPhoto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadAwards = async () => {
      try {
        const list = await fetchHomeAwardArchive();
        if (active) {
          setAwards(list);
          setError(null);
        }
      } catch (err: unknown) {
        if (active) {
          setAwards([]);
          setError(err instanceof Error ? err.message : 'Không tải được bảng xếp hạng từ kho lưu trữ.');
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void loadAwards();
    const onRefresh = () => {
      void loadAwards();
    };
    window.addEventListener('filmcontest:published-results-updated', onRefresh);
    window.addEventListener('filmcontest:submissions-updated', onRefresh);
    window.addEventListener('storage', onRefresh);
    window.addEventListener('focus', onRefresh);
    return () => {
      active = false;
      window.removeEventListener('filmcontest:published-results-updated', onRefresh);
      window.removeEventListener('filmcontest:submissions-updated', onRefresh);
      window.removeEventListener('storage', onRefresh);
      window.removeEventListener('focus', onRefresh);
    };
  }, []);

  // Handle navigation from Navbar
  const handleNavigateTab = (tab: string) => {
    if (tab === 'Trang chủ') {
      onGoHome();
    } else if (tab === 'Cuộc thi') {
      onSelectPortal?.('CONTESTS');
    } else if (tab === 'Bảng xếp hạng') {
      // already here
    } else if (tab === 'Kho ảnh đạt giải') {
      onSelectPortal?.('WINNING_PHOTOS');
    } else if (tab === 'Tin tức') {
      onSelectPortal?.('ARTICLES');
    } else if (tab === 'Hướng dẫn') {
      onSelectPortal?.('GUIDE');
    }
  };

  const rankedEntries = useMemo(
    () =>
      [...awards].sort(
        (a, b) => b.averageScore - a.averageScore || a.ranking - b.ranking || a.title.localeCompare(b.title, 'vi'),
      ),
    [awards],
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rankedEntries;
    return rankedEntries.filter(
      (item) =>
        item.author.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        (item.contestName ?? '').toLowerCase().includes(q),
    );
  }, [rankedEntries, searchQuery]);

  useEffect(() => {
    setPage(1);
  }, [activeTab, searchQuery, rankedEntries.length]);

  const {
    currentPage,
    pageCount,
    pageItems: pagedEntries,
  } = paginateItems(filteredEntries, page, DEFAULT_PAGE_SIZE);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-slate-800">
      {/* 1. Header Navbar */}
      <Navbar
        activeTab="Bảng xếp hạng"
        onGoHome={onGoHome}
        onNavigateTab={handleNavigateTab}
        onSelectPortal={onSelectPortal}
        onOpenContests={() => onSelectPortal?.('CONTESTS')}
        onLoginClick={() => onOpenAuth('LOGIN')}
        onRegisterClick={() => onOpenAuth('REGISTER')}
      />

      {/* 2. Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {/* Title and Subtitle */}
        <div className="space-y-1 mb-6">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-blue-950 tracking-tight">
            Bảng xếp hạng
          </h1>
          <p className="text-slate-500 text-sm sm:text-base">
            Top nhiếp ảnh gia và tác phẩm xuất sắc qua các cuộc thi
          </p>
        </div>

        {/* Tab switchers: Bảng xếp hạng cá nhân vs Bảng xếp hạng tác phẩm */}
        <div className="flex items-center gap-8 border-b border-slate-200">
          <button
            onClick={() => setActiveTab('author')}
            className={`pb-3 text-sm sm:text-base font-semibold transition-all relative cursor-pointer ${
              activeTab === 'author'
                ? 'text-blue-600 border-b-2 border-blue-600 -mb-px'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Bảng xếp hạng tác giả (Top 1–4)
          </button>
          <button
            onClick={() => setActiveTab('work')}
            className={`pb-3 text-sm sm:text-base font-semibold transition-all relative cursor-pointer ${
              activeTab === 'work'
                ? 'text-blue-600 border-b-2 border-blue-600 -mb-px'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Bảng xếp hạng tác phẩm đạt giải
          </button>
        </div>

        {/* Filter Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 mt-6 mb-6">
          <div className="flex flex-wrap items-center gap-3">
          </div>

          {/* Quick Search */}
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={activeTab === 'author' ? 'Tìm nhiếp ảnh gia...' : 'Tìm tác phẩm, tác giả...'}
              className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-4 py-2 text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* 3. Table / Ranking Cards Container */}
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200/80 overflow-hidden">
          {/* TAB 1: BẢNG XẾP HẠNG TÁC GIẢ TỪ KHO LƯU TRỮ (TOP 1-4) */}
          {activeTab === 'author' && (
            <div className="overflow-x-auto">
              {/* Table Header */}
              <div className="bg-[#f2f7fd] border-b border-slate-100 flex items-center px-4 sm:px-6 py-3.5 text-xs font-semibold text-blue-900/80 uppercase tracking-wider min-w-[620px]">
                <div className="w-16 text-center">#</div>
                <div className="flex-1 pl-2">Tác giả</div>
                <div className="w-52 pl-2">Cuộc thi &amp; Tác phẩm</div>
                <div className="w-40 text-center">Giải thưởng</div>
                <div className="w-28 sm:w-32 text-right pr-2">Điểm số</div>
              </div>

              {/* Table Rows */}
              <div className="divide-y divide-slate-100 min-w-[620px]">
                {isLoading ? (
                  <StateMessage message="Đang tải bảng xếp hạng..." />
                ) : error ? (
                  <StateMessage message={error} isError />
                ) : filteredEntries.length > 0 ? (
                  pagedEntries.map((item, idx) => {
                    const rank = (currentPage - 1) * DEFAULT_PAGE_SIZE + idx + 1;
                    return (
                      <div
                        key={`${item.contestId ?? 'c'}-${item.id}-${item.ranking}`}
                        onClick={() => onOpenPhotoDetail?.(item.id)}
                        className="flex items-center px-4 sm:px-6 py-3.5 hover:bg-blue-50/40 transition-colors cursor-pointer group"
                      >
                        <div className="w-16 flex items-center justify-center shrink-0">
                          {rank <= 3 ? (
                            <RankMedalBadge rank={rank as 1 | 2 | 3} />
                          ) : (
                            <span className="font-bold text-slate-600 text-sm">{rank}</span>
                          )}
                        </div>

                        <div className="flex-1 pl-2 flex items-center gap-3 min-w-0">
                          <div className="relative shrink-0">
                            <span aria-hidden="true" className="flex w-10 h-10 sm:w-11 sm:h-11 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-800 ring-2 ring-slate-100 group-hover:ring-blue-400">
                              {item.author.split(/\s+/).slice(-2).map((part) => part[0]).join('').toLocaleUpperCase('vi-VN')}
                            </span>
                            {item.ranking === 1 && (
                              <span className="absolute -top-1 -right-1 w-4 h-4 bg-amber-400 rounded-full flex items-center justify-center text-[10px] shadow-xs text-white">
                                👑
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <h4 className="font-semibold text-slate-900 text-sm group-hover:text-blue-600 transition-colors truncate">
                              {item.author}
                            </h4>
                            <span className="text-xs text-slate-400 flex items-center gap-1">
                              <User className="w-3 h-3" /> Top {item.ranking} trong Kho lưu trữ
                            </span>
                          </div>
                        </div>

                        <div className="w-52 pl-2 min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-800">{item.title}</p>
                          <p className="truncate text-[11px] text-slate-500">{item.contestName}</p>
                        </div>

                        <div className="w-40 text-center">
                          <span className="inline-block rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                            {item.award ?? `Top ${item.ranking}`}
                          </span>
                        </div>

                        <div className="w-28 sm:w-32 text-right pr-2">
                          <span className="font-bold text-slate-900 text-base group-hover:text-blue-600 transition-colors tabular-nums">
                            {item.averageScore.toFixed(1)}
                          </span>
                          <span className="text-[11px] text-slate-400 ml-1">/ 10</span>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-12 text-center text-slate-400 text-sm">
                    Chưa có tác giả đạt giải phù hợp trong kho lưu trữ.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: BẢNG XẾP HẠNG TÁC PHẨM */}
          {activeTab === 'work' && (
            <div className="overflow-x-auto">
              {/* Table Header */}
              <div className="bg-[#f2f7fd] border-b border-slate-100 flex items-center px-4 sm:px-6 py-3.5 text-xs font-semibold text-blue-900/80 uppercase tracking-wider min-w-[720px]">
                <div className="w-16 text-center">#</div>
                <div className="flex-1 pl-2">Tác phẩm đạt giải</div>
                <div className="w-40 pl-2">Tác giả</div>
                <div className="w-44 pl-2">Cuộc thi</div>
                <div className="w-36 text-center">Giải thưởng</div>
                <div className="w-28 text-right pr-2">Điểm số</div>
              </div>

              {/* Table Rows */}
              <div className="divide-y divide-slate-100 min-w-[720px]">
                {filteredEntries.length > 0 ? (
                  pagedEntries.map((photo, idx) => {
                    const rank = (currentPage - 1) * DEFAULT_PAGE_SIZE + idx + 1;
                    return (
                      <div
                        key={`${photo.contestId ?? 'c'}-work-${photo.id}-${photo.ranking}`}
                        onClick={() => onOpenPhotoDetail && onOpenPhotoDetail(photo.id)}
                        className="flex items-center px-4 sm:px-6 py-3.5 hover:bg-blue-50/40 transition-colors cursor-pointer group"
                      >
                        <div className="w-16 flex items-center justify-center shrink-0">
                          {rank <= 3 ? (
                            <RankMedalBadge rank={rank as 1 | 2 | 3} />
                          ) : (
                            <span className="font-bold text-slate-600 text-sm">{rank}</span>
                          )}
                        </div>

                        <div className="flex-1 pl-2 flex items-center gap-3 min-w-0">
                          <img
                            src={photo.image}
                            alt={photo.title}
                            className="w-14 h-12 rounded-lg object-cover ring-1 ring-slate-200 group-hover:scale-105 transition-transform shrink-0"
                          />
                          <div className="min-w-0">
                            <h4 className="font-semibold text-slate-900 text-sm group-hover:text-blue-600 transition-colors truncate">
                              {photo.title}
                            </h4>
                            <p className="text-xs text-slate-400 flex items-center gap-2 mt-0.5 truncate">
                              <span className="flex items-center gap-1 truncate">
                                <Camera className="w-3 h-3 shrink-0" /> {photo.camera}
                              </span>
                              <span>•</span>
                              <span className="flex items-center gap-1 truncate">
                                <Film className="w-3 h-3 shrink-0" /> {photo.filmStock}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="w-40 pl-2 min-w-0">
                          <span className="text-xs font-semibold text-slate-700 truncate block">
                            {photo.author}
                          </span>
                        </div>

                        <div className="w-44 pl-2 text-xs text-slate-600 truncate">
                          {photo.contestName}
                        </div>

                        <div className="w-36 text-center">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                              photo.prizeRank === 'FIRST'
                                ? 'bg-amber-100 text-amber-800'
                                : photo.prizeRank === 'SECOND'
                                ? 'bg-slate-100 text-slate-700 border border-slate-200'
                                : photo.prizeRank === 'THIRD'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200/60'
                                : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            {photo.award ?? `Top ${photo.ranking}`}
                          </span>
                        </div>

                        <div className="w-28 text-right pr-2">
                          <span className="font-bold text-slate-900 text-base group-hover:text-blue-600 transition-colors tabular-nums">
                            {photo.averageScore.toFixed(1)}
                          </span>
                          <span className="text-[11px] text-slate-400 ml-1">/ 10</span>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-12 text-center text-slate-400 text-sm">
                    Không tìm thấy tác phẩm nào phù hợp trong kho lưu trữ.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="mt-4">
          <Pagination
            page={currentPage}
            totalPages={pageCount}
            totalItems={filteredEntries.length}
            pageSize={DEFAULT_PAGE_SIZE}
            itemLabel={activeTab === 'author' ? 'tác giả' : 'tác phẩm'}
            onChange={(nextPage) => {
              setPage(nextPage);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </div>

        {/* 4. Bottom Information Card */}
        <div className="mt-8 bg-gradient-to-r from-blue-50 via-indigo-50/50 to-blue-50/30 rounded-2xl p-6 border border-blue-100/80 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-500/20">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                Quy chế tính điểm bảng xếp hạng
              </h3>
              <p className="text-slate-600 text-xs sm:text-sm mt-0.5">
                Bảng xếp hạng tổng hợp trực tiếp tên tác giả, giải thưởng Top 1–4 và điểm đánh giá từ Kho lưu trữ tác phẩm đạt giải.
              </p>
            </div>
          </div>
          <button
            onClick={() => onSelectPortal?.('CONTESTS')}
            className="shrink-0 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold rounded-xl shadow-xs hover:shadow-md transition-all flex items-center gap-2 cursor-pointer"
          >
            <span>Tham gia ngay</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </main>

      {/* 5. Footer */}
      <Footer onSelectPortal={onSelectPortal} onGoHome={onGoHome} />
    </div>
  );
}
