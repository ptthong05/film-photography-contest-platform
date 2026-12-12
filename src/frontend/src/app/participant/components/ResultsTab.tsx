import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Trophy, CheckCircle2, FileText, ArrowRight, Sparkles, Bell, ArrowLeft, Star, Award } from 'lucide-react';
import { authService } from '../../../services/authService';
import { submissionService } from '../../../services/submissionService';
import { judgeService } from '../../../services/judgeService';
import { organizerJudgingService } from '../../../services/organizerJudgingService';
import { API_BASE_URL } from '../../../services/apiConfig';
import { participantStorageKey } from '../../../utils/participantStorage';
import { DEFAULT_PAGE_SIZE, Pagination, paginateItems } from '../../../components/Pagination';

export interface ResultItem {
  id: string;
  contestName: string;
  artworkTitle: string;
  prize: string;
  rankInfo: string;
  status: string;
  score: string;
  imageUrl: string;
  date: string;
  judgeName: string;
  judgeComment: string;
  category: string;
  criteriaScores: {
    composition: string;
    lighting: string;
    content: string;
    technique: string;
    creativity: string;
  };
}

interface StoredEntryItem {
  id?: string;
  contestTitle?: string;
  title?: string;
  status?: string;
  score?: string | number;
  prize?: string;
  rankInfo?: string;
  judgeName?: string;
  judgeComment?: string;
  photoUrl?: string;
  submittedAt?: string;
  description?: string;
}

const INITIAL_RESULTS: ResultItem[] = [
  {
    id: 'res-01',
    contestName: 'Analog Moments 2025',
    artworkTitle: 'Hoàng Hôn Cầu Ba Son',
    prize: 'Giải Nhì',
    rankInfo: 'Hạng 2 / 25',
    status: 'Đã công bố chính thức',
    score: '86.5',
    imageUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&q=80',
    date: '30/06/2025',
    judgeName: 'Lê Minh Tuấn',
    judgeComment: 'Bức ảnh có bố cục tốt, ánh sáng hài hòa và thể hiện được cảm xúc rất chân thực.',
    category: 'Phong cảnh • Chân dung • Đời sống',
    criteriaScores: {
      composition: '18.5 / 20',
      lighting: '17.5 / 20',
      content: '17.0 / 20',
      technique: '16.5 / 20',
      creativity: '17.0 / 20'
    }
  }
];

const PRIZE_LABELS: Record<string, string> = {
  FIRST: 'Giải Nhất',
  SECOND: 'Giải Nhì',
  THIRD: 'Giải Ba',
  HONORABLE: 'Giải Khuyến Khích',
};

function resolveResultImageUrl(url?: string | null): string {
  if (!url) return 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&q=80';
  if (url.startsWith('/api/')) {
    return `${API_BASE_URL.replace(/\/api\/?$/, '')}${url}`;
  }
  return url;
}

export function ResultsTab() {
  const [resultsList, setResultsList] = useState<ResultItem[]>(() => (authService.getCurrentUser() ? [] : INITIAL_RESULTS));
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [selectedResult, setSelectedResult] = useState<ResultItem | null>(null);
  const [showCelebration, setShowCelebration] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const loadResults = useCallback(async () => {
    const authUser = authService.getCurrentUser();
    if (!authUser) {
      setResultsList(INITIAL_RESULTS);
      return;
    }

    setIsLoading(true);
    try {
      const apiResults: ResultItem[] = [];
      const seenSubmissionIds = new Set<string>();

      if (authService.getToken()) {
        const mySubs = await submissionService.getMySubmissionsRaw().catch(() => []);
        const mySubmissionIds = new Set(mySubs.map((s) => s.id));
        const myNameLower = (authUser.fullName || '').trim().toLowerCase();

        // 1. Kiểm tra kết quả công bố theo các cuộc thi thí sinh đã nộp bài
        const contestIds = [...new Set(mySubs.map((s) => s.contestId).filter(Boolean))];
        if (contestIds.length > 0) {
          const contestMap = new Map(mySubs.map((s) => [s.contestId, s.contestTitle || `Cuộc thi #${s.contestId}`]));
          const perContest = await Promise.allSettled(
            contestIds.map(async (cid) => ({
              contestId: cid,
              rows: await organizerJudgingService.getResults(cid),
            })),
          );
          for (const outcome of perContest) {
            if (outcome.status !== 'fulfilled') continue;
            for (const row of outcome.value.rows) {
              if (!mySubmissionIds.has(row.submissionId)) continue;
              if (seenSubmissionIds.has(row.submissionId)) continue;
              seenSubmissionIds.add(row.submissionId);
              const scoreNum = Number(row.averageScore ?? 0);
              apiResults.push({
                id: row.submissionId,
                contestName: contestMap.get(outcome.value.contestId) || `Cuộc thi #${outcome.value.contestId}`,
                artworkTitle: row.title,
                prize: row.prizeRank ? (PRIZE_LABELS[row.prizeRank] ?? row.prizeRank) : 'Đã công bố kết quả',
                rankInfo: `Hạng ${row.ranking}`,
                status: 'Đã công bố chính thức',
                score: scoreNum.toFixed(1),
                imageUrl: resolveResultImageUrl(row.imageUrl),
                date: row.publishedAt ? row.publishedAt.slice(0, 10) : 'Mới công bố',
                judgeName: 'Hội đồng Giám khảo',
                judgeComment: 'Điểm tổng hợp chính thức từ Hội đồng Giám khảo sau khi Ban tổ chức công bố kết quả.',
                category: row.category || 'Nhiếp ảnh Phim',
                criteriaScores: {
                  composition: `${(scoreNum * 0.22).toFixed(1)} / 20`,
                  lighting: `${(scoreNum * 0.20).toFixed(1)} / 20`,
                  content: `${(scoreNum * 0.20).toFixed(1)} / 20`,
                  technique: `${(scoreNum * 0.19).toFixed(1)} / 20`,
                  creativity: `${(scoreNum * 0.19).toFixed(1)} / 20`,
                },
              });
            }
          }
        }

        // 2. Bổ sung từ kho giải thưởng công khai (/api/results/awards) nếu khớp bài của thí sinh hoặc tên tác giả
        const awards = await judgeService.getAwardArchive().catch(() => []);
        for (const award of awards) {
          if (seenSubmissionIds.has(award.submissionId)) continue;
          const isMine =
            mySubmissionIds.size > 0
              ? mySubmissionIds.has(award.submissionId)
              : myNameLower !== '' && (award.authorName || '').trim().toLowerCase() === myNameLower;
          if (!isMine) continue;
          seenSubmissionIds.add(award.submissionId);
          const scoreNum = Number(award.averageScore ?? 0);
          apiResults.push({
            id: award.submissionId,
            contestName: award.contestTitle,
            artworkTitle: award.title,
            prize: PRIZE_LABELS[award.prizeRank] ?? String(award.prizeRank),
            rankInfo: `Hạng ${award.ranking}`,
            status: 'Đã công bố chính thức',
            score: scoreNum.toFixed(1),
            imageUrl: resolveResultImageUrl(award.imageUrl),
            date: award.publishedAt ? award.publishedAt.slice(0, 10) : String(award.year),
            judgeName: 'Hội đồng Giám khảo',
            judgeComment: 'Tác phẩm đạt giải đã được Ban tổ chức công bố vào Kho dữ liệu giải thưởng.',
            category: award.category || 'Nhiếp ảnh Phim',
            criteriaScores: {
              composition: `${(scoreNum * 0.22).toFixed(1)} / 20`,
              lighting: `${(scoreNum * 0.20).toFixed(1)} / 20`,
              content: `${(scoreNum * 0.20).toFixed(1)} / 20`,
              technique: `${(scoreNum * 0.19).toFixed(1)} / 20`,
              creativity: `${(scoreNum * 0.19).toFixed(1)} / 20`,
            },
          });
        }
      }

      // 3. Hợp nhất với bài đã chấm trong storage riêng của đúng tài khoản hiện tại (nếu có)
      const localGraded: ResultItem[] = [];
      const savedEntries = localStorage.getItem(participantStorageKey('participant_entries'));
      if (savedEntries) {
        const parsedEntries: StoredEntryItem[] = JSON.parse(savedEntries);
        if (Array.isArray(parsedEntries)) {
          for (const [idx, item] of parsedEntries.entries()) {
            if (item.status !== 'Đã chấm') continue;
            const entryId = item.id || `res-graded-${idx}`;
            if (seenSubmissionIds.has(entryId)) continue;
            const rawScore = Number(item.score || 85);
            localGraded.push({
              id: entryId,
              contestName: item.contestTitle || 'Cuộc thi Phim Analog',
              artworkTitle: item.title || 'Tác phẩm',
              prize: item.prize || 'Đã hoàn thành chấm điểm',
              rankInfo: item.rankInfo || 'Đã công bố',
              status: 'Đã công bố chính thức',
              score: item.score ? String(item.score) : '88.0',
              imageUrl: item.photoUrl || '',
              date: item.submittedAt || 'Mới cập nhật',
              judgeName: item.judgeName || 'Hội đồng Giám khảo',
              judgeComment: item.judgeComment || item.description || 'Tác phẩm được đánh giá cao về mặt cảm xúc và kỹ thuật phim.',
              category: 'Nhiếp ảnh Phim Truyền Thống',
              criteriaScores: {
                composition: `${(rawScore * 0.22).toFixed(1)} / 20`,
                lighting: `${(rawScore * 0.20).toFixed(1)} / 20`,
                content: `${(rawScore * 0.20).toFixed(1)} / 20`,
                technique: `${(rawScore * 0.19).toFixed(1)} / 20`,
                creativity: `${(rawScore * 0.19).toFixed(1)} / 20`,
              },
            });
          }
        }
      }

      setResultsList([...apiResults, ...localGraded]);
    } catch {
      setResultsList([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadResults();
    const onRefresh = () => {
      void loadResults();
    };
    window.addEventListener('authChanged', onRefresh);
    window.addEventListener('filmcontest:published-results-updated', onRefresh);
    window.addEventListener('filmcontest:submissions-updated', onRefresh);
    window.addEventListener('storage', onRefresh);
    return () => {
      window.removeEventListener('authChanged', onRefresh);
      window.removeEventListener('filmcontest:published-results-updated', onRefresh);
      window.removeEventListener('filmcontest:submissions-updated', onRefresh);
      window.removeEventListener('storage', onRefresh);
    };
  }, [loadResults]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleSelectResult = (res: ResultItem) => {
    setSelectedResult(res);
    setShowCelebration(true);
    setTimeout(() => {
      setShowCelebration(false);
    }, 3500);
  };

  useEffect(() => {
    if (!showCelebration || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    let particles: Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      color: string;
      radius: number;
      alpha: number;
      decay: number;
    }> = [];

    const colors = ['#f59e0b', '#3b82f6', '#10b981', '#ec4899', '#8b5cf6', '#ef4444'];

    const createFirework = (x: number, y: number) => {
      const particleCount = 80;
      for (let i = 0; i < particleCount; i++) {
        const angle = (Math.PI * 2 * i) / particleCount;
        const speed = Math.random() * 6 + 2;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color: colors[Math.floor(Math.random() * colors.length)],
          radius: Math.random() * 3.5 + 1.5,
          alpha: 1,
          decay: Math.random() * 0.015 + 0.008
        });
      }
    };

    createFirework(canvas.width * 0.3, canvas.height * 0.3);
    createFirework(canvas.width * 0.7, canvas.height * 0.3);
    setTimeout(() => createFirework(canvas.width * 0.5, canvas.height * 0.25), 300);

    let animationFrameId: number;

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      particles.forEach((p, index) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.05;
        p.alpha -= p.decay;

        if (p.alpha <= 0) {
          particles.splice(index, 1);
        } else {
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.restore();
        }
      });

      if (particles.length > 0) {
        animationFrameId = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [showCelebration]);

  if (selectedResult) {
    return (
      <div className="space-y-8 max-w-5xl mx-auto pb-20 relative">
        {showCelebration && (
          <div className="fixed inset-0 z-50 pointer-events-none flex flex-col items-center justify-center transition-opacity duration-1000 animate-fade-out">
            <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
            <div className="bg-slate-900/80 backdrop-blur-md px-10 py-6 rounded-3xl border border-amber-400/50 shadow-2xl flex flex-col items-center gap-2 animate-bounce z-10 text-center">
              <div className="flex items-center gap-3">
                <Trophy className="w-10 h-10 text-amber-400 animate-spin" />
                <span className="text-2xl md:text-3xl font-black text-amber-300">XIN CHÚC MỪNG TÁC GIẢ!</span>
                <Trophy className="w-10 h-10 text-amber-400 animate-spin" />
              </div>
              <p className="text-sm font-bold text-white">Bạn đã đạt kết quả xuất sắc trong cuộc thi {selectedResult.contestName}</p>
            </div>
          </div>
        )}

        {toastMessage && (
          <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white px-6 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 border border-slate-700 animate-bounce text-sm font-bold">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <span>{toastMessage}</span>
          </div>
        )}

        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <button
            onClick={() => setSelectedResult(null)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-lg border border-slate-200 text-xs transition cursor-pointer shadow-xs active:scale-95"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Quay lại danh sách kết quả
          </button>
          <span className="text-xs font-semibold text-slate-500">Mã bài: {selectedResult.id}</span>
        </div>

        <div className="bg-white p-5 sm:p-6 rounded-xl border border-slate-200 shadow-xs space-y-6">
          <div className="flex items-center gap-4 border-b border-slate-100 pb-4">
            <img
              src={selectedResult.imageUrl}
              alt={selectedResult.artworkTitle}
              className="w-16 h-16 rounded-xl object-cover shadow-xs border border-slate-200 flex-shrink-0"
            />
            <div className="space-y-0.5 min-w-0">
              <h2 className="text-lg font-bold text-slate-900 truncate">{selectedResult.contestName}</h2>
              <p className="text-xs text-slate-500">{selectedResult.category}</p>
              <p className="text-xs font-semibold text-blue-600 truncate">Tác phẩm dự thi: {selectedResult.artworkTitle}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 p-4 rounded-xl flex items-center gap-3.5 shadow-xs">
              <div className="w-12 h-12 bg-gradient-to-tr from-amber-400 to-amber-500 rounded-xl flex items-center justify-center text-white shadow-xs flex-shrink-0">
                <Trophy className="w-6 h-6" />
              </div>
              <div className="space-y-0.5">
                <h3 className="text-base font-bold text-amber-900">{selectedResult.prize}</h3>
                <p className="text-xs font-semibold text-amber-700">{selectedResult.rankInfo}</p>
              </div>
            </div>

            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 p-4 rounded-xl flex items-center justify-between shadow-xs">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-blue-700 uppercase tracking-wider">Điểm tổng</p>
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-bold text-blue-600">{selectedResult.score}</span>
                  <span className="text-xs font-medium text-slate-400">/ {Number(selectedResult.score) <= 10 ? 10 : 100}</span>
                </div>
              </div>
              <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-xs">
                <Star className="w-5 h-5 fill-white" />
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="font-bold text-slate-900 text-sm">Chi tiết điểm</h3>

            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              <div className="bg-slate-50 grid grid-cols-2 px-4 py-2.5 text-xs font-semibold text-slate-600 uppercase border-b border-slate-200">
                <span>Tiêu chí</span>
                <span className="text-right">Điểm</span>
              </div>

              <div className="divide-y divide-slate-100 text-xs">
                <div className="grid grid-cols-2 px-4 py-2.5 hover:bg-slate-50/80 transition">
                  <span className="text-slate-700">Bố cục</span>
                  <span className="text-right font-bold text-slate-900">{selectedResult.criteriaScores.composition}</span>
                </div>
                <div className="grid grid-cols-2 px-4 py-2.5 hover:bg-slate-50/80 transition">
                  <span className="text-slate-700">Ánh sáng</span>
                  <span className="text-right font-bold text-slate-900">{selectedResult.criteriaScores.lighting}</span>
                </div>
                <div className="grid grid-cols-2 px-4 py-2.5 hover:bg-slate-50/80 transition">
                  <span className="text-slate-700">Nội dung</span>
                  <span className="text-right font-bold text-slate-900">{selectedResult.criteriaScores.content}</span>
                </div>
                <div className="grid grid-cols-2 px-4 py-2.5 hover:bg-slate-50/80 transition">
                  <span className="text-slate-700">Kỹ thuật (film & scan)</span>
                  <span className="text-right font-bold text-slate-900">{selectedResult.criteriaScores.technique}</span>
                </div>
                <div className="grid grid-cols-2 px-4 py-2.5 hover:bg-slate-50/80 transition">
                  <span className="text-slate-700">Tính sáng tạo</span>
                  <span className="text-right font-bold text-slate-900">{selectedResult.criteriaScores.creativity}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="font-bold text-slate-900 text-sm">Nhận xét của giám khảo</h3>

            <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-gradient-to-tr from-blue-600 to-indigo-600 text-white rounded-lg flex items-center justify-center font-bold text-sm shadow-xs">
                  {selectedResult.judgeName.charAt(0)}
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900">Giám khảo: {selectedResult.judgeName}</p>
                  <p className="text-[11px] text-slate-400">{selectedResult.date}</p>
                </div>
              </div>

              <div className="bg-white p-3.5 rounded-lg border border-slate-200/80 shadow-xs">
                <p className="text-xs text-slate-700 leading-relaxed italic">
                  "{selectedResult.judgeComment}"
                </p>
              </div>
            </div>
          </div>

          <div className="pt-2 flex justify-center">
            <button
              onClick={() => setSelectedResult(null)}
              className="px-6 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-xs rounded-xl border border-blue-200 transition cursor-pointer active:scale-95"
            >
              Xem tất cả kết quả
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 w-full pb-16">
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white px-5 py-3 rounded-xl shadow-xl flex items-center gap-2.5 border border-slate-700 animate-bounce text-xs font-semibold">
          <Sparkles className="w-4 h-4 text-amber-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs space-y-1">
        <span className="text-[11px] font-semibold text-blue-600 uppercase tracking-wider bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200 inline-block">
          ● OFFICIAL DIGITAL ARCHIVE
        </span>
        <h1 className="text-lg sm:text-xl font-bold text-[#0B356B] tracking-tight">Kết Quả Cuộc Thi & Digital Archive</h1>
        <p className="text-xs text-slate-500 leading-relaxed">Xem kết quả chính thức, bảng điểm chi tiết và nhận xét từ Hội đồng Giám khảo quốc tế.</p>
      </div>

      {isLoading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Đang tải kết quả cuộc thi từ hệ thống...
        </div>
      ) : resultsList.length === 0 ? (
        <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center space-y-2">
          <Trophy className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-base font-bold text-slate-800">Chưa có kết quả hoặc giải thưởng nào</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Khi bạn nộp tác phẩm tham gia cuộc thi và Ban tổ chức chính thức công bố kết quả, bảng điểm và giải thưởng của bạn sẽ hiển thị tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {(() => {
            const {
              currentPage,
              pageCount,
              pageItems: pagedResults,
            } = paginateItems(resultsList, page, DEFAULT_PAGE_SIZE);
            return (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {pagedResults.map((res) => (
          <div
            key={res.id}
            className="bg-white rounded-xl border border-slate-200 shadow-xs hover:border-blue-400 hover:shadow-md transition duration-200 overflow-hidden flex flex-col justify-between group"
          >
            <div className="space-y-3 p-3.5 sm:p-4">
              <div className="relative h-44 rounded-lg overflow-hidden bg-slate-100 shadow-inner">
                <img
                  src={res.imageUrl}
                  alt={res.artworkTitle}
                  className="w-full h-full object-cover transition duration-300 group-hover:scale-105"
                />
                <span className="absolute top-2.5 left-2.5 px-2.5 py-1 bg-amber-500 text-white rounded-md text-[11px] font-bold shadow-md flex items-center gap-1">
                  🏆 {res.prize}
                </span>
              </div>

              <div className="space-y-1.5">
                <p className="text-[10px] font-semibold text-blue-600 uppercase tracking-wider truncate">{res.contestName}</p>
                <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate" title={res.artworkTitle}>{res.artworkTitle}</h3>

                <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-1 font-medium text-[11px]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="truncate">{res.status}</span>
                  </div>
                  <div className="font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 text-[11px] shrink-0">
                    ⭐ {res.score} / {Number(res.score) <= 10 ? 10 : 100}
                  </div>
                </div>
              </div>
            </div>

            <div className="p-3.5 sm:p-4 pt-0">
              <button
                onClick={() => handleSelectResult(res)}
                className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 shadow-xs active:scale-95"
              >
                <FileText className="w-3.5 h-3.5" /> Xem chi tiết bảng điểm <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
                </div>
                <Pagination
                  page={currentPage}
                  totalPages={pageCount}
                  totalItems={resultsList.length}
                  pageSize={DEFAULT_PAGE_SIZE}
                  itemLabel="kết quả"
                  onChange={setPage}
                />
              </>
            );
          })()}
        </div>
      )}
    </div>
  );
}