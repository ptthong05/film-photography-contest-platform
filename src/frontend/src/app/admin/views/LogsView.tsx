import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Download, FilterX, Info, Search, ShieldCheck } from 'lucide-react';
import { Toast, type ToastNotice } from '../../../components/Toast';
import { adminOperationsService } from '../../../services/adminOperationsService';
import {
  ActivityLogs, CATEGORY_LABELS, ROLE_LABELS, formatLogDate,
  type AdminActivityLog, type LogCategory,
} from '../components/ActivityLogs';
import { AdminLogDetailPage } from './AdminLogDetailPage';

type CategoryFilter = 'ALL' | LogCategory;
type RoleFilter = 'ALL' | string;

const CATEGORY_TABS: Array<{ value: CategoryFilter; label: string }> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'ACCOUNT', label: 'Tài khoản' },
  { value: 'CONTEST', label: 'Cuộc thi' },
  { value: 'SUBMISSION', label: 'Bài dự thi' },
  { value: 'SECURITY', label: 'Bảo mật' },
  { value: 'SYSTEM', label: 'Hệ thống' },
];
const PAGE_SIZE = 8;

function normalizeSearch(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
}

function csvCell(value: string) {
  const safe = /^[\s]*[=+@\-]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function LogsView() {
  const [logs, setLogs] = useState<AdminActivityLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<CategoryFilter>('ALL');
  const [role, setRole] = useState<RoleFilter>('ALL');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [selectedLog, setSelectedLog] = useState<AdminActivityLog | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  useEffect(() => {
    let cancelled = false;
    adminOperationsService.getLogs().then((items) => {
      if (!cancelled) setLogs(items);
    }).catch((loadError: unknown) => {
      if (!cancelled) {
        setError(loadError instanceof Error ? loadError.message : 'Không thể tải nhật ký hệ thống.');
      }
    }).finally(() => {
      if (!cancelled) setIsLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  const filtered = useMemo(() => {
    const query = normalizeSearch(search);
    return logs.filter((log) => {
      if (category !== 'ALL' && log.category !== category) return false;
      if (role !== 'ALL' && log.actorRole !== role) return false;
      const date = log.occurredAt.slice(0, 10);
      if (startDate && date < startDate) return false;
      if (endDate && date > endDate) return false;
      if (!query) return true;
      return normalizeSearch([
        log.id, log.actorId, ROLE_LABELS[log.actorRole] ?? log.actorRole, log.action,
        log.description, CATEGORY_LABELS[log.category], log.targetId,
      ].join(' ')).includes(query);
    }).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  }, [logs, category, role, search, startDate, endDate]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleLogs = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const stats = [
    { label: 'Bản ghi đã tải', value: logs.length, color: 'text-blue-700' },
    { label: 'Tài khoản', value: logs.filter((log) => log.category === 'ACCOUNT').length, color: 'text-emerald-700' },
    { label: 'Cuộc thi', value: logs.filter((log) => log.category === 'CONTEST').length, color: 'text-violet-700' },
    { label: 'Hệ thống', value: logs.filter((log) => log.category === 'SYSTEM').length, color: 'text-amber-700' },
  ];

  const resetPage = () => setPage(1);
  const clearFilters = () => {
    setCategory('ALL');
    setRole('ALL');
    setSearch('');
    setStartDate('');
    setEndDate('');
    setPage(1);
    setToast({ id: Date.now(), message: 'Đã đặt lại bộ lọc.', type: 'info' });
  };

  const exportCsv = () => {
    if (!filtered.length) {
      setToast({ id: Date.now(), message: 'Không có bản ghi phù hợp để xuất.', type: 'error' });
      return;
    }
    const headers = ['Mã log', 'Thời gian', 'Mã người thực hiện', 'Vai trò', 'Hành động', 'Nhóm sự kiện', 'Mô tả', 'Mã đối tượng'];
    const rows = filtered.map((log) => [
      log.id, formatLogDate(log.occurredAt), log.actorId,
      ROLE_LABELS[log.actorRole] ?? log.actorRole, log.action, CATEGORY_LABELS[log.category],
      log.description, log.targetId,
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map((cells) => cells.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'filmcontest-admin-logs.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setToast({ id: Date.now(), message: `Đã xuất ${filtered.length} nhật ký sang file CSV.`, type: 'success' });
  };

  if (selectedLog) {
    return <AdminLogDetailPage log={selectedLog} onBack={() => setSelectedLog(null)} />;
  }

  return (
    <section className="relative space-y-4" aria-label="Nhật ký hoạt động Admin">
      <Toast toast={toast} onClose={() => setToast(null)} />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
        <span className="flex items-start gap-2">
          <Info className="mt-0.5 shrink-0 text-blue-600" size={18} aria-hidden="true" />
          <span><strong>Nhật ký hệ thống.</strong> Dữ liệu được tải từ API backend; hiện giao diện lấy tối đa 100 bản ghi mới nhất.</span>
        </span>
      </div>

      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map((item) => (
          <div key={item.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">{item.label}</p>
            <p className={`mt-1 text-2xl font-bold ${item.color}`}>{isLoading ? '—' : item.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0B356B]">Danh sách sự kiện</h2>
            <p className="mt-0.5 text-xs text-slate-500">Tìm kiếm và lọc các bản ghi nhật ký do backend lưu.</p>
          </div>
          <button type="button" onClick={exportCsv} disabled={isLoading || Boolean(error)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            <Download size={16} aria-hidden="true" /> Xuất CSV
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-b border-slate-200 pb-3" role="group" aria-label="Nhóm nhật ký">
          {CATEGORY_TABS.map((tab) => (
            <button key={tab.value} type="button" onClick={() => { setCategory(tab.value); resetPage(); }}
              aria-pressed={category === tab.value}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${category === tab.value
                ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-blue-700'}`}>
              {tab.label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <label className="relative block xl:col-span-2">
            <span className="sr-only">Tìm nhật ký</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} aria-hidden="true" />
            <input value={search} onChange={(event) => { setSearch(event.target.value); resetPage(); }}
              placeholder="Tìm theo mã người dùng, hành động, mã log..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
          </label>
          <label className="block">
            <span className="sr-only">Lọc theo vai trò</span>
            <select value={role} onChange={(event) => { setRole(event.target.value); resetPage(); }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500">
              <option value="ALL">Tất cả vai trò</option>
              {Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-500"><CalendarDays size={13} aria-hidden="true" /> Từ ngày</span>
            <input type="date" value={startDate} max={endDate || undefined}
              onChange={(event) => { setStartDate(event.target.value); resetPage(); }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500" />
          </label>
          <label className="block">
            <span className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-500"><CalendarDays size={13} aria-hidden="true" /> Đến ngày</span>
            <input type="date" value={endDate} min={startDate || undefined}
              onChange={(event) => { setEndDate(event.target.value); resetPage(); }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500" />
          </label>
          <label className="block">
            <span className="mb-1 text-xs font-medium text-slate-500">Nhóm sự kiện</span>
            <select value={category} onChange={(event) => { setCategory(event.target.value as CategoryFilter); resetPage(); }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500">
              <option value="ALL">Tất cả nhóm</option>
              {CATEGORY_TABS.filter((tab) => tab.value !== 'ALL').map((tab) => <option key={tab.value} value={tab.value}>{tab.label}</option>)}
            </select>
          </label>
          <div className="flex items-end">
            <button type="button" onClick={clearFilters}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
              <FilterX size={16} aria-hidden="true" /> Xóa bộ lọc
            </button>
          </div>
        </div>
      </div>

      {isLoading
        ? <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500" role="status">Đang tải nhật ký từ hệ thống...</p>
        : <ActivityLogs logs={visibleLogs} filteredCount={filtered.length} page={safePage}
          totalPages={totalPages} onPageChange={setPage} onViewLog={setSelectedLog} />}

      <p className="flex items-center gap-2 text-xs text-slate-500">
        <ShieldCheck size={15} aria-hidden="true" /> Giao diện nhật ký chỉ đọc; địa chỉ IP và kết quả thao tác không được API hiện tại lưu trữ.
      </p>
    </section>
  );
}
