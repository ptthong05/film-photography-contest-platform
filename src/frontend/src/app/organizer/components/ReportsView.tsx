import { Award, CheckCircle2, Clock, Images, Trophy } from "lucide-react";
import { StateMessage } from "../../../components/StateMessage";
import { useFetch } from "../../../hooks/useFetch";
import { reportService, type ChartSlice, type TrendPoint } from "../../../services/reportService";
import { OrganizerPageHeader } from "./OrganizerPageHeader";

function TrendChart({ points }: { points: TrendPoint[] }) {
  const width = 560;
  const height = 230;
  const left = 40;
  const right = 20;
  const top = 26;
  const bottom = 36;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;

  const safePoints = points.length > 0 ? points : [{ label: "Hiện tại", count: 0 }];
  const maxVal = Math.max(10, ...safePoints.map((p) => p.count));
  const yTicks = [
    maxVal,
    Math.round((maxVal * 2) / 3),
    Math.round(maxVal / 3),
    0,
  ].map((value) => ({
    value,
    y: top + plotHeight * (1 - value / maxVal),
  }));

  const slotWidth = plotWidth / safePoints.length;
  const barWidth = Math.min(48, Math.max(20, slotWidth * 0.45));

  const bars = safePoints.map((p, idx) => {
    const cx = left + idx * slotWidth + slotWidth / 2;
    const barHeight = p.count > 0 ? Math.max(4, (p.count / maxVal) * plotHeight) : 0;
    const barY = top + plotHeight - barHeight;
    return {
      cx,
      barX: cx - barWidth / 2,
      barY,
      barHeight,
      label: p.label,
      count: p.count,
    };
  });

  return (
    <div className="min-w-0 overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Biểu đồ cột hoạt động theo thời gian"
        className={`h-auto w-full ${safePoints.length > 8 ? "min-w-[520px]" : ""}`}
      >
        <defs>
          <linearGradient id="trend-bar-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#2563eb" />
            <stop offset="100%" stopColor="#60a5fa" />
          </linearGradient>
        </defs>

        {yTicks.map((tick) => (
          <g key={tick.value}>
            <line
              x1={left}
              x2={width - right}
              y1={tick.y}
              y2={tick.y}
              stroke={tick.value === 0 ? "#cbd5e1" : "#e2e8f0"}
              strokeDasharray={tick.value === 0 ? undefined : "4 4"}
              strokeWidth="1"
            />
            <text
              x={left - 10}
              y={tick.y + 3.5}
              textAnchor="end"
              className="fill-slate-400 font-normal"
              fontSize="10"
            >
              {tick.value}
            </text>
          </g>
        ))}

        {bars.map((bar, idx) => (
          <g key={`${bar.label}-${idx}`}>
            {bar.barHeight > 0 && (
              <rect
                x={bar.barX}
                y={bar.barY}
                width={barWidth}
                height={bar.barHeight}
                rx="6"
                fill="url(#trend-bar-fill)"
              />
            )}
            <text
              x={bar.cx}
              y={bar.barY - 8}
              textAnchor="middle"
              className="fill-blue-700 font-bold"
              fontSize="11"
            >
              {bar.count}
            </text>
            <text
              x={bar.cx}
              y={height - 14}
              textAnchor="middle"
              className="fill-slate-500 font-medium"
              fontSize="11"
            >
              {bar.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function DonutChart({
  items,
  label,
  centerValue,
  centerLabel,
}: {
  items: ChartSlice[];
  label: string;
  centerValue: string;
  centerLabel: string;
}) {
  if (items.length === 0) {
    return (
      <div className="flex size-40 shrink-0 items-center justify-center rounded-full border-4 border-dashed border-slate-200 text-xs text-slate-400 text-center p-4">
        Chưa có dữ liệu
      </div>
    );
  }
  let cursor = 0;
  const stops = items
    .map((item) => {
      const start = cursor;
      cursor += item.percent;
      return `${item.color} ${start}% ${cursor}%`;
    })
    .join(", ");

  return (
    <div
      role="img"
      aria-label={label}
      className="relative size-40 shrink-0 rounded-full shadow-xs"
      style={{ background: `conic-gradient(${stops})` }}
    >
      <div className="absolute inset-[24%] flex flex-col items-center justify-center rounded-full bg-white text-center shadow-xs">
        <span className="text-xl font-black text-[#0B356B] leading-none">{centerValue}</span>
        <span className="text-[11px] text-slate-500 font-medium mt-1">{centerLabel}</span>
      </div>
    </div>
  );
}

export function ReportsView() {
  const report = useFetch(reportService.getOrganizerReportData);
  const data = report.data;

  return (
    <section aria-label="Báo cáo thống kê" className="space-y-5">
      <OrganizerPageHeader
        title="Báo cáo & Thống kê"
        description="Số liệu tổng hợp trực tiếp từ API Backend (/api/organizer/stats, /api/contests, /api/submissions)."
      />

      {report.isLoading && <StateMessage message="Đang tải số liệu báo cáo từ máy chủ..." />}
      {report.error && <StateMessage message={report.error} isError />}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <article className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <Trophy size={19} />
              </span>
              <div>
                <p className="text-xl font-extrabold text-[#0B356B]">{data.stats.totalContests}</p>
                <p className="text-xs font-medium text-slate-500">
                  Cuộc thi ({data.stats.activeContests} đang diễn ra)
                </p>
              </div>
            </article>
            <article className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Images size={19} />
              </span>
              <div>
                <p className="text-xl font-extrabold text-[#0B356B]">{data.stats.totalSubmissions}</p>
                <p className="text-xs font-medium text-slate-500">Tổng bài dự thi</p>
              </div>
            </article>
            <article className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 size={19} />
              </span>
              <div>
                <p className="text-xl font-extrabold text-emerald-700">{data.stats.verifiedSubmissions}</p>
                <p className="text-xs font-medium text-slate-500">Bài đã duyệt hợp lệ</p>
              </div>
            </article>
            <article className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Clock size={19} />
              </span>
              <div>
                <p className="text-xl font-extrabold text-amber-700">{data.stats.pendingSubmissions}</p>
                <p className="text-xs font-medium text-slate-500">Bài đang chờ duyệt</p>
              </div>
            </article>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Sơ đồ 1: Số lượng bài dự thi / cuộc thi theo thời gian */}
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-3">
                <h2 className="text-base font-bold text-[#0B356B]">
                  Biểu đồ hoạt động theo thời gian
                </h2>
              </div>
              <TrendChart points={data.trend} />
            </article>

            {/* Sơ đồ 2: Phân bổ theo thể loại */}
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div>
                <h2 className="text-base font-bold text-[#0B356B]">Phân bổ theo thể loại</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Tỷ lệ bài dự thi / cuộc thi theo chủ đề
                </p>
              </div>
              <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row sm:justify-around py-1">
                <DonutChart
                  items={data.categories}
                  label="Phân bổ theo thể loại"
                  centerValue={`${data.categories.length}`}
                  centerLabel="thể loại"
                />
                <div className="w-full sm:max-w-[230px] space-y-3">
                  {data.categories.map((item) => (
                    <div key={item.label} className="flex items-center justify-between text-sm gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                        <span className="text-slate-600 font-medium truncate">{item.label}</span>
                      </div>
                      <span className="font-bold text-slate-800 tabular-nums shrink-0">
                        {item.count} ({item.percent}%)
                      </span>
                    </div>
                  ))}
                  {data.categories.length === 0 && (
                    <p className="text-xs text-slate-400">Chưa có dữ liệu thể loại.</p>
                  )}
                </div>
              </div>
            </article>

            {/* Sơ đồ 3: Phân bổ bài thi theo cuộc thi */}
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
              <div>
                <h2 className="text-base font-bold text-[#0B356B] flex items-center gap-2">
                  <Award size={17} className="text-blue-600" /> Top cuộc thi theo lượng bài nộp
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Thống kê số lượng tác phẩm trên từng giải đấu
                </p>
              </div>
              <div className="mt-5 space-y-3.5">
                {data.contests.map((item) => (
                  <div key={item.label} className="flex items-center gap-3 text-sm">
                    <span className="w-36 shrink-0 text-slate-700 font-medium truncate" title={item.label}>
                      {item.label}
                    </span>
                    <div className="flex-1 h-3 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${item.percent}%`, backgroundColor: item.color }}
                      />
                    </div>
                    <span className="w-16 text-right text-xs font-semibold text-slate-600 tabular-nums">
                      {item.count} ({item.percent}%)
                    </span>
                  </div>
                ))}
                {data.contests.length === 0 && (
                  <p className="text-xs text-slate-400 py-8 text-center">
                    Chưa có bài dự thi nào thuộc quyền quản lý để thống kê theo cuộc thi.
                  </p>
                )}
              </div>
            </article>

            {/* Sơ đồ 4: Trạng thái bài dự thi */}
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div>
                <h2 className="text-base font-bold text-[#0B356B]">Trạng thái kiểm duyệt bài dự thi</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Tỷ lệ xác minh thực tế từ bảng submissions
                </p>
              </div>
              <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row sm:justify-around py-1">
                <DonutChart
                  items={data.statuses}
                  label="Trạng thái bài dự thi"
                  centerValue={String(data.stats.totalSubmissions)}
                  centerLabel="tổng bài"
                />
                <div className="w-full sm:max-w-[230px] space-y-3.5">
                  {data.statuses.map((item) => (
                    <div key={item.label} className="flex items-center justify-between text-sm gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                        <span className="text-slate-600 font-medium truncate">{item.label}</span>
                      </div>
                      <span className="font-bold text-slate-800 tabular-nums shrink-0">
                        {item.count} ({item.percent}%)
                      </span>
                    </div>
                  ))}
                  {data.statuses.length === 0 && (
                    <p className="text-xs text-slate-400">Chưa có bài dự thi nào trong hệ thống.</p>
                  )}
                </div>
              </div>
            </article>
          </div>
        </>
      )}
    </section>
  );
}
