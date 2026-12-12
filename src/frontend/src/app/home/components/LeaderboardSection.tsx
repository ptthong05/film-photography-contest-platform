import React, { useEffect, useMemo, useState } from 'react';
import { Trophy, ArrowRight, User } from 'lucide-react';
import { StateMessage } from '../../../components/StateMessage';
import { fetchHomeAwardArchive, type HomeAwardPhoto } from '../../../services/awardArchiveClient';

function RankMedalBadge({ rank }: { rank: 1 | 2 | 3 }) {
  if (rank === 1) {
    return (
      <div className="flex flex-col items-center justify-center select-none" title="Hạng 1 - Quán quân">
        <svg width="24" height="30" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M7 16L3 34L10 30L14 34L12 16" fill="#3B82F6" />
          <path d="M16 16L14 34L18 30L25 34L21 16" fill="#2563EB" />
          <circle cx="14" cy="13" r="12" fill="url(#goldGrad)" stroke="#F59E0B" strokeWidth="1.5" />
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
        <svg width="24" height="30" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M7 16L3 34L10 30L14 34L12 16" fill="#FB7185" />
          <path d="M16 16L14 34L18 30L25 34L21 16" fill="#E11D48" />
          <circle cx="14" cy="13" r="12" fill="url(#silverGrad)" stroke="#94A3B8" strokeWidth="1.5" />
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
      <svg width="24" height="30" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M7 16L3 34L10 30L14 34L12 16" fill="#64748B" />
        <path d="M16 16L14 34L18 30L25 34L21 16" fill="#475569" />
        <circle cx="14" cy="13" r="12" fill="url(#bronzeGrad)" stroke="#B45309" strokeWidth="1.5" />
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

export function LeaderboardSection({
  onViewAll,
}: {
  onViewAll?: () => void;
}) {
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

  const topEntries = useMemo(
    () =>
      [...awards].sort(
        (a, b) => b.averageScore - a.averageScore || a.ranking - b.ranking || a.title.localeCompare(b.title, 'vi'),
      ),
    [awards],
  );

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10" id="home-leaderboard">
      {/* Tiêu đề mục Bảng xếp hạng */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shadow-xs">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
              Bảng xếp hạng tác giả đạt giải (Top 1–4)
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700">
                {topEntries.length} tác phẩm trong kho
              </span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Vinh danh tên tác giả và điểm số chính thức của Top 1, 2, 3, 4 trong Kho lưu trữ cuộc thi
            </p>
          </div>
        </div>

        {onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700 hover:underline transition-all cursor-pointer"
          >
            <span>Xem toàn bộ bảng xếp hạng</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Danh sách tác giả Top 1-4 từ Kho lưu trữ */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          {/* Header */}
          <div className="bg-[#f0f5fc] border-b border-slate-200/80 flex items-center px-4 sm:px-6 py-3.5 text-xs font-bold text-blue-950 uppercase tracking-wider min-w-[640px]">
            <div className="w-14 text-center">Hạng</div>
            <div className="flex-1 pl-3">Tác giả &amp; Tác phẩm</div>
            <div className="w-48 pl-2">Cuộc thi</div>
            <div className="w-36 text-center">Giải thưởng</div>
            <div className="w-28 text-right pr-2">Điểm số</div>
          </div>

          {/* Body */}
          <div className="divide-y divide-slate-100 min-w-[640px]">
            {isLoading ? (
              <StateMessage message="Đang tải bảng xếp hạng..." />
            ) : error ? (
              <StateMessage message={error} isError />
            ) : topEntries.length === 0 ? (
              <StateMessage message="Chưa có tác giả đạt giải được công bố vào kho lưu trữ." />
            ) : topEntries.map((entry, idx) => {
              const rank = idx + 1;
              return (
                <div
                  key={`${entry.contestId ?? 'c'}-${entry.id}-${entry.ranking}`}
                  className={`flex items-center px-4 sm:px-6 py-3.5 transition-colors group ${
                    rank <= 3 ? 'bg-amber-50/20 hover:bg-amber-50/50' : 'hover:bg-slate-50'
                  }`}
                >
                  {/* Rank */}
                  <div className="w-14 flex items-center justify-center shrink-0">
                    {rank <= 3 ? (
                      <RankMedalBadge rank={rank as 1 | 2 | 3} />
                    ) : (
                      <span className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-600 text-xs">
                        {rank}
                      </span>
                    )}
                  </div>

                  {/* Author & Work */}
                  <div className="flex-1 pl-3 flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                      <span aria-hidden="true" className="flex w-10 h-10 sm:w-11 sm:h-11 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-800 ring-2 ring-slate-100 group-hover:ring-blue-400">
                        {entry.author.split(/\s+/).slice(-2).map((part) => part[0]).join('').toLocaleUpperCase('vi-VN')}
                      </span>
                      {entry.ranking === 1 && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 bg-amber-400 rounded-full flex items-center justify-center text-[10px] shadow-xs text-white">
                          👑
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-slate-900 text-sm group-hover:text-blue-600 transition-colors truncate">
                        {entry.author}
                      </h4>
                      <span className="text-xs text-slate-500 flex items-center gap-1 mt-0.5 truncate">
                        <User className="w-3 h-3 shrink-0" />
                        <span className="truncate">{entry.title}</span>
                      </span>
                    </div>
                  </div>

                  {/* Cuộc thi */}
                  <div className="w-48 pl-2 text-xs font-medium text-slate-600 truncate">
                    {entry.contestName ?? '—'}
                  </div>

                  {/* Giải thưởng */}
                  <div className="w-36 text-center">
                    <span className="inline-block rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                      {entry.award ?? `Top ${entry.ranking}`}
                    </span>
                  </div>

                  {/* Điểm */}
                  <div className="w-28 text-right pr-2">
                    <span className="font-extrabold text-blue-900 text-sm sm:text-base group-hover:text-blue-600 transition-colors tabular-nums">
                      {entry.averageScore.toFixed(1)}
                    </span>
                    <span className="text-[10px] text-slate-400 block font-normal">/ 10 điểm</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
