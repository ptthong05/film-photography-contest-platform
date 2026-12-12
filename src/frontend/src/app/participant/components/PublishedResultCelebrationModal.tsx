import { useEffect, useRef, useState } from 'react';
import { Award, ChevronLeft, ChevronRight, Sparkles, Star, Trophy, X } from 'lucide-react';
import type { PrizeRank } from '../../../types/judgingAdmin';
import { API_BASE_URL } from '../../../services/apiConfig';

export interface PublishedCelebrationItem {
  celebrationKey: string;
  contestId: string;
  contestTitle: string;
  submissionId: string;
  title: string;
  imageUrl?: string | null;
  ranking: number;
  averageScore: number;
  prizeRank: PrizeRank | null;
  publishedAt: string;
}

interface PublishedResultCelebrationModalProps {
  items: PublishedCelebrationItem[];
  onClose: () => void;
  onViewDetails: () => void;
}

const PRIZE_BADGE_LABELS: Record<PrizeRank, string> = {
  FIRST: '🥇 Giải 1 · Giải Nhất',
  SECOND: '🥈 Giải 2 · Giải Nhì',
  THIRD: '🥉 Giải 3 · Giải Ba',
  HONORABLE: '🏅 Giải 4 · Giải Khuyến khích',
};

function resolveImageUrl(url?: string | null): string {
  if (!url) {
    return 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=900&q=80';
  }
  if (url.startsWith('/api/')) {
    return `${API_BASE_URL.replace(/\/api\/?$/, '')}${url}`;
  }
  return url;
}

export function PublishedResultCelebrationModal({
  items,
  onClose,
  onViewDetails,
}: PublishedResultCelebrationModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const safeIndex = items.length > 0 ? Math.min(activeIndex, items.length - 1) : 0;
  const current = items[safeIndex];

  useEffect(() => {
    if (!items.length || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles: Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      color: string;
      radius: number;
      alpha: number;
      decay: number;
    }> = [];

    const colors = ['#facc15', '#fbbf24', '#38bdf8', '#34d399', '#f472b6', '#a78bfa', '#fb7185'];

    const burst = (x: number, y: number, count = 75) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.15;
        const speed = Math.random() * 6.5 + 2.2;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color: colors[Math.floor(Math.random() * colors.length)],
          radius: Math.random() * 3.2 + 1.4,
          alpha: 1,
          decay: Math.random() * 0.014 + 0.008,
        });
      }
    };

    burst(canvas.width * 0.25, canvas.height * 0.28, 85);
    burst(canvas.width * 0.75, canvas.height * 0.28, 85);
    const t1 = window.setTimeout(() => burst(canvas.width * 0.5, canvas.height * 0.2, 95), 250);
    const interval = window.setInterval(() => {
      const rx = canvas.width * (0.18 + Math.random() * 0.64);
      const ry = canvas.height * (0.15 + Math.random() * 0.35);
      burst(rx, ry, 65);
    }, 750);

    let rafId = 0;
    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.055;
        p.alpha -= p.decay;
        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.restore();
      }
      rafId = window.requestAnimationFrame(render);
    };
    render();

    return () => {
      window.clearTimeout(t1);
      window.clearInterval(interval);
      window.removeEventListener('resize', resize);
      window.cancelAnimationFrame(rafId);
    };
  }, [items.length]);

  if (!current) return null;

  const prizeText = current.prizeRank ? PRIZE_BADGE_LABELS[current.prizeRank] : 'Hoàn tất chấm & công bố điểm';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Thông báo chúc mừng công bố điểm"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
    >
      <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 h-full w-full" />

      <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-3xl border-2 border-amber-400/70 bg-gradient-to-b from-[#0f1f4b] via-[#0b356b] to-slate-950 p-6 text-center text-white shadow-2xl sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng thông báo chúc mừng"
          className="absolute top-4 right-4 cursor-pointer rounded-full bg-white/10 p-2 text-slate-200 transition hover:bg-white/20 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-amber-300/40 bg-amber-400/20 px-4 py-1 text-xs font-extrabold tracking-wider text-amber-300 uppercase">
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          <span>Ban tổ chức vừa công bố điểm</span>
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
        </div>

        <div className="mt-4 flex items-center justify-center gap-3">
          <Trophy className="h-9 w-9 animate-bounce text-amber-400" />
          <h2 className="text-2xl font-black tracking-tight text-amber-300 sm:text-3xl">
            CHÚC MỪNG BẠN!
          </h2>
          <Trophy className="h-9 w-9 animate-bounce text-amber-400" />
        </div>

        <p className="mt-1 text-sm font-medium text-blue-100">
          Cuộc thi <strong className="text-white">{current.contestTitle}</strong> đã có kết quả chính thức
        </p>

        <div className="mt-5 overflow-hidden rounded-2xl border border-white/15 bg-white/10 p-3 text-left backdrop-blur-md">
          <div className="flex items-center gap-3.5">
            <img
              src={resolveImageUrl(current.imageUrl)}
              alt={current.title}
              className="h-20 w-24 shrink-0 rounded-xl border border-white/20 object-cover shadow-md"
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="truncate text-base font-bold text-white">{current.title}</p>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/25 px-2.5 py-0.5 text-xs font-bold text-amber-200">
                <Award className="h-3.5 w-3.5" />
                {prizeText}
              </span>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-slate-950/55 px-3 py-2.5 text-center">
              <p className="text-[11px] font-semibold tracking-wider text-blue-200 uppercase">Điểm chính thức</p>
              <p className="mt-0.5 flex items-baseline justify-center gap-1 text-2xl font-black text-amber-300 tabular-nums">
                <Star className="h-4 w-4 fill-amber-300 text-amber-300" />
                {current.averageScore.toFixed(1)}
                <span className="text-xs font-semibold text-slate-300">/ 10</span>
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/55 px-3 py-2.5 text-center">
              <p className="text-[11px] font-semibold tracking-wider text-blue-200 uppercase">Thứ hạng</p>
              <p className="mt-0.5 text-2xl font-black text-emerald-300 tabular-nums">
                Hạng #{current.ranking}
              </p>
            </div>
          </div>
        </div>

        {items.length > 1 && (
          <div className="mt-3 flex items-center justify-center gap-3 text-xs text-blue-100">
            <button
              type="button"
              disabled={safeIndex === 0}
              onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
              className="rounded-lg border border-white/20 p-1.5 hover:bg-white/10 disabled:opacity-40"
              aria-label="Kết quả trước"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-semibold">
              Kết quả {safeIndex + 1} / {items.length}
            </span>
            <button
              type="button"
              disabled={safeIndex >= items.length - 1}
              onClick={() => setActiveIndex((i) => Math.min(items.length - 1, i + 1))}
              className="rounded-lg border border-white/20 p-1.5 hover:bg-white/10 disabled:opacity-40"
              aria-label="Kết quả tiếp theo"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onViewDetails}
            className="flex-1 cursor-pointer rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-3 text-sm font-black text-slate-950 shadow-lg transition hover:from-amber-300 hover:to-orange-400"
          >
            Xem chi tiết bảng điểm
          </button>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
