import { useEffect, useState } from 'react';
import {
  CalendarDays, Clock3, Images, Trophy, UserRoundCheck, Users, type LucideIcon,
} from 'lucide-react';
import type { AdminView } from '../components/AdminSidebar';
import { adminOperationsService, type AdminActivityLog, type AdminStats } from '../../../services/adminOperationsService';
import { contestService } from '../../../services/contestService';
import type { Contest } from '../../../types/contest';
import { CATEGORY_LABELS, ROLE_LABELS, formatLogDate } from '../components/ActivityLogs';
import { AiInsightsPanel } from '../components/AiInsightsPanel';

interface DashboardViewProps {
  onNavigate: (view: AdminView) => void;
}

interface StatCardProps {
  label: string;
  value: number | null;
  detail: string;
  icon: LucideIcon;
  color: string;
}

const EMPTY_VALUE = '—';

function StatCard({ label, value, detail, icon: Icon, color }: StatCardProps) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${color}`}>
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className="text-2xl font-bold leading-tight text-[#0B356B]">
          {value === null ? EMPTY_VALUE : value.toLocaleString('vi-VN')}
        </p>
        <p className="truncate text-xs text-slate-500">{detail}</p>
      </div>
    </div>
  );
}

function SubmissionStatusChart({ stats }: { stats: AdminStats }) {
  const statuses = [
    { label: 'Chờ duyệt', count: stats.pendingSubmissions, color: 'bg-blue-500' },
    { label: 'Đã xác minh', count: stats.verifiedSubmissions, color: 'bg-emerald-500' },
    { label: 'Bị từ chối', count: stats.rejectedSubmissions, color: 'bg-rose-400' },
    {
      label: 'Trạng thái khác',
      count: Math.max(0, stats.totalSubmissions - stats.pendingSubmissions - stats.verifiedSubmissions - stats.rejectedSubmissions),
      color: 'bg-amber-400',
    },
  ];

  if (stats.totalSubmissions === 0) {
    return <p className="py-12 text-center text-sm text-slate-500" role="status">Chưa có bài dự thi được ghi nhận.</p>;
  }

  return (
    <div className="space-y-5 py-2">
      {statuses.map((status) => {
        const percentage = stats.totalSubmissions ? (status.count / stats.totalSubmissions) * 100 : 0;
        return (
          <div key={status.label}>
            <div className="mb-1.5 flex justify-between gap-3 text-sm">
              <span className="text-slate-600">{status.label}</span>
              <span className="font-semibold tabular-nums text-[#0B356B]">
                {status.count.toLocaleString('vi-VN')} ({Math.round(percentage)}%)
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div className={`h-full rounded-full ${status.color}`} style={{ width: `${percentage}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function UserRoleChart({ stats }: { stats: AdminStats }) {
  const roles = [
    { label: 'Người tham gia', count: stats.participants, color: 'bg-blue-500' },
    { label: 'Giám khảo', count: stats.judges, color: 'bg-amber-500' },
    { label: 'Ban tổ chức', count: stats.organizers, color: 'bg-violet-500' },
    { label: 'Quản trị viên', count: stats.admins, color: 'bg-emerald-500' },
  ];

  if (stats.totalUsers === 0) {
    return <p className="py-12 text-center text-sm text-slate-500" role="status">Chưa có tài khoản người dùng.</p>;
  }

  return (
    <div className="space-y-5 py-2">
      {roles.map((role) => {
        const percentage = (role.count / stats.totalUsers) * 100;
        return (
          <div key={role.label}>
            <div className="mb-1.5 flex justify-between gap-3 text-sm">
              <span className="text-slate-600">{role.label}</span>
              <span className="font-semibold tabular-nums text-[#0B356B]">
                {role.count.toLocaleString('vi-VN')} ({Math.round(percentage)}%)
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div className={`h-full rounded-full ${role.color}`} style={{ width: `${percentage}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

const CONTEST_STATUS_LABELS: Record<Contest['status'], string> = {
  ONGOING: 'Đang diễn ra',
  UPCOMING: 'Sắp diễn ra',
  ENDED: 'Đã kết thúc',
};

export function DashboardView({ onNavigate }: DashboardViewProps) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [contests, setContests] = useState<Contest[]>([]);
  const [recentLogs, setRecentLogs] = useState<AdminActivityLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      adminOperationsService.getStats(),
      contestService.getContests(),
      adminOperationsService.getLogs(0, 5),
    ]).then(([statsResult, contestsResult, logsResult]) => {
      if (cancelled) return;
      const failures: string[] = [];
      if (statsResult.status === 'fulfilled') setStats(statsResult.value);
      else failures.push(`Thống kê: ${statsResult.reason instanceof Error ? statsResult.reason.message : 'không tải được dữ liệu.'}`);
      if (contestsResult.status === 'fulfilled') setContests(contestsResult.value);
      else failures.push(`Cuộc thi: ${contestsResult.reason instanceof Error ? contestsResult.reason.message : 'không tải được dữ liệu.'}`);
      if (logsResult.status === 'fulfilled') setRecentLogs(logsResult.value);
      else failures.push(`Nhật ký: ${logsResult.reason instanceof Error ? logsResult.reason.message : 'không tải được dữ liệu.'}`);
      setErrors(failures);
      setIsLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  const metrics: StatCardProps[] = [
    {
      label: 'Người dùng',
      value: stats?.totalUsers ?? null,
      detail: stats ? `${stats.lockedUsers} tài khoản bị khóa` : 'Đang tải từ API',
      icon: Users,
      color: 'bg-blue-100 text-blue-600',
    },
    {
      label: 'Cuộc thi',
      value: stats?.totalContests ?? null,
      detail: stats ? `${stats.activeContests} đang diễn ra` : 'Đang tải từ API',
      icon: CalendarDays,
      color: 'bg-violet-100 text-violet-600',
    },
    {
      label: 'Bài dự thi',
      value: stats?.totalSubmissions ?? null,
      detail: stats ? `${stats.pendingSubmissions} đang chờ duyệt` : 'Đang tải từ API',
      icon: Images,
      color: 'bg-emerald-100 text-emerald-600',
    },
    {
      label: 'Giám khảo',
      value: stats?.judges ?? null,
      detail: 'Tổng tài khoản có vai trò giám khảo',
      icon: UserRoundCheck,
      color: 'bg-amber-100 text-amber-600',
    },
  ];

  return (
    <section aria-label="Tổng quan quản trị" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
          Thống kê trực tiếp từ backend
        </span>
      </div>

      {errors.map((error) => (
        <p key={error} role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </p>
      ))}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => <StatCard key={metric.label} {...metric} />)}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-bold text-[#0B356B]">Bài dự thi theo trạng thái</h2>
          {stats
            ? <SubmissionStatusChart stats={stats} />
            : <p className="py-12 text-center text-sm text-slate-500" role="status">{isLoading ? 'Đang tải thống kê...' : 'Không có dữ liệu thống kê.'}</p>}
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-bold text-[#0B356B]">Người dùng theo vai trò</h2>
          {stats
            ? <UserRoleChart stats={stats} />
            : <p className="py-12 text-center text-sm text-slate-500" role="status">{isLoading ? 'Đang tải thống kê...' : 'Không có dữ liệu thống kê.'}</p>}
        </div>
      </div>

      <AiInsightsPanel contestNames={Object.fromEntries(contests.map((contest) => [String(contest.id), contest.name]))} />

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#0B356B]">Cuộc thi trong hệ thống</h2>
              {stats && <p className="mt-0.5 text-xs text-slate-500">{stats.activeContests} đang diễn ra · {stats.endedContests} đã kết thúc</p>}
            </div>
            <button type="button" onClick={() => onNavigate('contests')}
              className="text-xs font-semibold text-blue-600 hover:underline">Xem tất cả</button>
          </div>
          {isLoading && contests.length === 0
            ? <p className="py-8 text-center text-sm text-slate-500" role="status">Đang tải cuộc thi...</p>
            : contests.length === 0
              ? <p className="py-8 text-center text-sm text-slate-500">Chưa có cuộc thi được ghi nhận.</p>
              : <div className="divide-y divide-slate-100">
                {contests.slice(0, 4).map((contest) => (
                  <div key={contest.id} className="flex items-center gap-3 py-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                      <Trophy size={20} aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-800">{contest.name}</p>
                      <span className="text-xs text-slate-500">{CONTEST_STATUS_LABELS[contest.status]}</span>
                    </div>
                  </div>
                ))}
              </div>}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#0B356B]">Hoạt động gần đây</h2>
              <p className="mt-0.5 text-xs text-slate-500">Nhật ký mới nhất từ backend</p>
            </div>
            <button type="button" onClick={() => onNavigate('logs')}
              className="text-xs font-semibold text-blue-600 hover:underline">Xem tất cả</button>
          </div>
          {isLoading && recentLogs.length === 0
            ? <p className="py-8 text-center text-sm text-slate-500" role="status">Đang tải nhật ký...</p>
            : recentLogs.length === 0
              ? <p className="py-8 text-center text-sm text-slate-500">Chưa có hoạt động được ghi nhận.</p>
              : <div className="space-y-3">
                {recentLogs.map((log) => (
                  <div key={log.id} className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                      <Clock3 size={16} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-700">{log.action}</p>
                      <p className="line-clamp-1 text-xs text-slate-500">{log.description}</p>
                      <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                        <span>{formatLogDate(log.occurredAt)}</span>
                        <span>{ROLE_LABELS[log.actorRole] ?? log.actorRole}</span>
                        <span>{CATEGORY_LABELS[log.category]}</span>
                      </p>
                    </div>
                  </div>
                ))}
              </div>}
        </div>
      </div>
    </section>
  );
}
