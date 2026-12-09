import { useState } from 'react';
import { Award, ChevronDown, MessageSquareQuote, Trophy } from 'lucide-react';
import { useFetch } from '../../../hooks/useFetch';
import { participantResultService } from '../../../services/participantResultService';
import { PRIZE_LABELS } from '../../../types/judgingAdmin';
import type { ParticipantResult } from '../../../types/participantResult';
import { formatDate } from '../../../utils/formatDate';

function ResultDetail({ result }: { result: ParticipantResult }) {
  return (
    <div className="grid gap-4 border-t border-slate-100 bg-slate-50/60 p-4 md:grid-cols-2">
      <div>
        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">Điểm trung bình theo tiêu chí</h4>
        {result.criteria.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">Chưa có điểm chi tiết theo tiêu chí.</p>
        ) : (
          <ul className="mt-2 space-y-2.5">
            {result.criteria.map((item) => {
              const percent = item.averageScore !== null && item.maxScore > 0 ? Math.min(100, (item.averageScore / item.maxScore) * 100) : 0;
              return (
                <li key={item.name} className="text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-slate-700">{item.name} <span className="font-normal text-slate-400">· {item.weight}%</span></span>
                    <span className="font-bold tabular-nums text-blue-700">{item.averageScore !== null ? item.averageScore.toFixed(1) : '—'} / {item.maxScore}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-slate-200"><div className="h-1.5 rounded-full bg-blue-600" style={{ width: `${percent}%` }} /></div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div>
        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">Nhận xét của hội đồng giám khảo</h4>
        {result.judgeFeedback.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">Chưa có nhận xét.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {result.judgeFeedback.map((item) => (
              <li key={item.judgeLabel} className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs">
                <p className="flex justify-between gap-2"><b className="text-slate-800">{item.judgeLabel}</b><b className="tabular-nums text-blue-700">{item.totalScore.toFixed(1)} / 10</b></p>
                {item.comment ? <p className="mt-1 italic text-slate-600">&ldquo;{item.comment}&rdquo;</p> : <p className="mt-1 text-slate-400">Không có nhận xét.</p>}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-[11px] text-slate-400">Tên giám khảo được ẩn để đảm bảo khách quan.</p>
      </div>
    </div>
  );
}

/**
 * Kết quả chính thức từ hệ thống chấm: chỉ các cuộc thi đã công bố. Hạng, giải, điểm trung bình theo tiêu chí và
 * nhận xét ẩn danh của giám khảo (task Phản hồi thí sinh).
 */
export function OfficialResultsSection() {
  const query = useFetch(participantResultService.getMyResults);
  const [openId, setOpenId] = useState<string | null>(null);
  const results = query.data ?? [];

  return (
    <section aria-label="Kết quả chính thức" className="space-y-3 rounded-xl border border-blue-200 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-[#0B356B] sm:text-base"><Award className="h-4 w-4 text-blue-600" />Kết quả chính thức đã công bố</h2>
        <span className="text-[11px] text-slate-500">Dữ liệu từ hội đồng chấm, cập nhật khi ban tổ chức công bố</span>
      </div>

      {query.isLoading && <p role="status" className="text-xs text-slate-500">Đang tải kết quả...</p>}
      {query.error && <p role="alert" className="text-xs text-rose-600">{query.error}</p>}
      {!query.isLoading && !query.error && results.length === 0 && (
        <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">Chưa có cuộc thi nào bạn tham gia được công bố kết quả.</p>
      )}

      <div className="space-y-3">
        {results.map((result) => {
          const isOpen = openId === result.submissionId;
          return (
            <article key={result.submissionId} className="overflow-hidden rounded-xl border border-slate-200">
              <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
                {result.imageUrl ? <img src={result.imageUrl} alt={result.title} className="h-20 w-full rounded-lg object-cover sm:w-28" /> : <div className="h-20 w-full rounded-lg bg-slate-100 sm:w-28" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-blue-600">{result.contestTitle}</p>
                  <h3 className="truncate text-sm font-bold text-slate-900">{result.title}</h3>
                  <p className="text-[11px] text-slate-500">{result.code}{result.category ? ` · ${result.category}` : ''}{result.roundName ? ` · ${result.roundName}` : ''} · Công bố {formatDate(result.publishedAt)}</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {result.prizeRank ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-white"><Trophy className="h-3.5 w-3.5" />{PRIZE_LABELS[result.prizeRank]}</span>
                  ) : (
                    <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">Không đạt giải</span>
                  )}
                  <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700">{result.ranking !== null ? `Hạng ${result.ranking}` : 'Chưa xếp hạng'}</span>
                  <span className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold tabular-nums text-blue-700">{result.averageScore !== null ? `${result.averageScore.toFixed(1)} / 10` : '—'}</span>
                </div>
              </div>
              <button type="button" onClick={() => setOpenId(isOpen ? null : result.submissionId)} aria-expanded={isOpen} className="flex w-full items-center justify-center gap-1.5 border-t border-slate-100 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50/50">
                <MessageSquareQuote className="h-3.5 w-3.5" />{isOpen ? 'Ẩn' : 'Xem'} bảng điểm & nhận xét
                <ChevronDown className={`h-3.5 w-3.5 transition ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              {isOpen && <ResultDetail result={result} />}
            </article>
          );
        })}
      </div>
    </section>
  );
}
