import { adminOperationsService } from '../../../services/adminOperationsService';
import { useFetch } from '../../../hooks/useFetch';

interface AiInsightsPanelProps {
  /** Map contestId -> tên cuộc thi để hiển thị; thiếu thì hiện ID. */
  contestNames?: Record<string, string>;
}

const loadAiStats = () => adminOperationsService.getAiStats();
const loadAiAnalytics = () => adminOperationsService.getAiAnalytics();

function percent(part: number, total: number): string {
  if (total <= 0) return '0%';
  return `${Math.round((part / total) * 100)}%`;
}

function Metric({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums text-[#0B356B]">{value}</p>
      {detail && <p className="mt-0.5 text-xs text-slate-500">{detail}</p>}
    </div>
  );
}

/** Số liệu phân tích AI thật từ /api/admin/ai-stats và /api/admin/ai-analytics. */
export function AiInsightsPanel({ contestNames = {} }: AiInsightsPanelProps) {
  const stats = useFetch(loadAiStats);
  const analytics = useFetch(loadAiAnalytics);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[#0B356B]">Phân tích AI bài dự thi</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Cờ trùng lặp và điểm AI cao chỉ để Ban tổ chức điều tra, không tự động loại bài.
          </p>
        </div>
        <button type="button" onClick={() => { void stats.refetch(); void analytics.refetch(); }}
          className="text-xs font-semibold text-blue-600 hover:underline">Tải lại</button>
      </div>

      {stats.isLoading && !stats.data && (
        <p className="py-6 text-center text-sm text-slate-500" role="status">Đang tải số liệu AI...</p>
      )}
      {stats.error && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          Số liệu AI: {stats.error}
        </p>
      )}
      {stats.data && stats.data.analyses === 0 && (
        <p className="py-6 text-center text-sm text-slate-500" role="status">Chưa có bài dự thi nào được AI phân tích.</p>
      )}
      {stats.data && stats.data.analyses > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Số lượt phân tích" value={stats.data.analyses.toLocaleString('vi-VN')}
            detail={`${stats.data.completed} hoàn tất · ${stats.data.queued + stats.data.processing} đang chờ/xử lý`} />
          <Metric label="Gắn cờ trùng lặp" value={percent(stats.data.possibleDuplicates, stats.data.analyses)}
            detail={`${stats.data.possibleDuplicates} bài`} />
          <Metric label="Điểm AI cao" value={percent(stats.data.aiGeneratedFlags, stats.data.analyses)}
            detail={`${stats.data.aiGeneratedFlags} bài`} />
          <Metric label="Lỗi / thiếu điểm AI" value={`${stats.data.errors} / ${stats.data.missingAiScores}`}
            detail="Có thể yêu cầu phân tích lại" />
        </div>
      )}

      <h3 className="mb-2 mt-5 text-sm font-semibold text-slate-700">Theo cuộc thi</h3>
      {analytics.isLoading && !analytics.data && (
        <p className="py-4 text-center text-sm text-slate-500" role="status">Đang tải thống kê theo cuộc thi...</p>
      )}
      {analytics.error && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          Thống kê theo cuộc thi: {analytics.error}
        </p>
      )}
      {analytics.data && analytics.data.length === 0 && (
        <p className="py-4 text-center text-sm text-slate-500" role="status">Chưa có thống kê AI theo cuộc thi.</p>
      )}
      {analytics.data && analytics.data.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="py-2 pr-3 font-semibold">Cuộc thi</th>
                <th className="py-2 pr-3 font-semibold">Phân tích</th>
                <th className="py-2 pr-3 font-semibold">Trùng lặp</th>
                <th className="py-2 pr-3 font-semibold">Điểm AI cao</th>
                <th className="py-2 pr-3 font-semibold">Lỗi</th>
                <th className="py-2 font-semibold">Điểm AI TB</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analytics.data.map((row) => (
                <tr key={row.contestId}>
                  <td className="py-2 pr-3 font-medium text-slate-800">{contestNames[row.contestId] ?? row.contestId}</td>
                  <td className="py-2 pr-3 tabular-nums">{row.analyses}</td>
                  <td className="py-2 pr-3 tabular-nums">{row.possibleDuplicates}</td>
                  <td className="py-2 pr-3 tabular-nums">{row.aiGeneratedFlags}</td>
                  <td className="py-2 pr-3 tabular-nums">{row.errors}</td>
                  <td className="py-2 tabular-nums">{row.averageAiScore === null ? '—' : row.averageAiScore.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
