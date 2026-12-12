import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, ClipboardList, Download, FilterX, Mail, Search, Send, Users } from 'lucide-react';
import { Toast, type ToastNotice } from '../../../components/Toast';
import {
  adminOperationsService,
  type AdminManagedUser,
  type AdminSentMessageItem,
} from '../../../services/adminOperationsService';
import {
  ActivityLogs, CATEGORY_LABELS, ROLE_LABELS, formatLogDate,
  type AdminActivityLog, type LogCategory,
} from '../components/ActivityLogs';
import { AdminLogDetailPage } from './AdminLogDetailPage';

type LogsSubTab = 'LOGS' | 'MESSAGES';
type TargetRole = 'JUDGE' | 'PARTICIPANT' | 'ORGANIZER';

const TARGET_ROLE_OPTIONS: Array<{ value: TargetRole; label: string; desc: string }> = [
  { value: 'JUDGE', label: 'Giám khảo (Judge)', desc: 'Hiện tại chuông thông báo & mục Tin nhắn Giám khảo' },
  { value: 'PARTICIPANT', label: 'Thí sinh (Participant)', desc: 'Hiện tại chuông thông báo cổng Thí sinh' },
  { value: 'ORGANIZER', label: 'Ban tổ chức (BTC)', desc: 'Hiện tại chuông thông báo cổng Ban tổ chức' },
];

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
const PAGE_SIZE = 15;

function normalizeSearch(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
}

function csvCell(value: string) {
  const safe = /^[\s]*[=+@\-]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function LogsView() {
  const [subTab, setSubTab] = useState<LogsSubTab>('LOGS');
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

  const [sentMessages, setSentMessages] = useState<AdminSentMessageItem[]>([]);
  const [allUsers, setAllUsers] = useState<AdminManagedUser[]>([]);
  const [targetRoles, setTargetRoles] = useState<TargetRole[]>(['JUDGE', 'PARTICIPANT', 'ORGANIZER']);
  const [sendSpecificUsers, setSendSpecificUsers] = useState(false);
  const [selectedRecipientIds, setSelectedRecipientIds] = useState<string[]>([]);
  const [msgTitle, setMsgTitle] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [isSending, setIsSending] = useState(false);

  const loadLogsAndMessages = useCallback(async () => {
    setError(null);
    const [logsRes, messagesRes, usersRes] = await Promise.allSettled([
      adminOperationsService.getLogs(),
      adminOperationsService.getSentMessages(),
      adminOperationsService.getUsers(),
    ]);
    if (logsRes.status === 'fulfilled') {
      setLogs(logsRes.value);
    } else {
      setError(logsRes.reason instanceof Error ? logsRes.reason.message : 'Không thể tải nhật ký hệ thống.');
    }
    if (messagesRes.status === 'fulfilled') {
      setSentMessages(messagesRes.value);
    }
    if (usersRes.status === 'fulfilled') {
      setAllUsers(usersRes.value);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    void loadLogsAndMessages();
  }, [loadLogsAndMessages]);

  const activeUsersInTargetRoles = useMemo(
    () =>
      allUsers.filter(
        (u) =>
          u.status !== 'LOCKED' &&
          (targetRoles as string[]).includes(u.role),
      ),
    [allUsers, targetRoles],
  );

  const toggleTargetRole = (r: TargetRole) => {
    setTargetRoles((prev) => (prev.includes(r) ? prev.filter((item) => item !== r) : [...prev, r]));
    setSelectedRecipientIds([]);
  };

  const toggleRecipientId = (id: string) => {
    setSelectedRecipientIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgBody.trim()) {
      setToast({ id: Date.now(), message: 'Vui lòng nhập nội dung thông báo.', type: 'error' });
      return;
    }
    if (targetRoles.length === 0 && (!sendSpecificUsers || selectedRecipientIds.length === 0)) {
      setToast({ id: Date.now(), message: 'Vui lòng chọn ít nhất một giao diện/nhóm nhận thông báo.', type: 'error' });
      return;
    }
    if (sendSpecificUsers && selectedRecipientIds.length === 0) {
      setToast({ id: Date.now(), message: 'Vui lòng chọn ít nhất một người nhận cụ thể.', type: 'error' });
      return;
    }

    setIsSending(true);
    try {
      const res = await adminOperationsService.sendBroadcastMessage({
        title: msgTitle.trim() || undefined,
        message: msgBody.trim(),
        targetRoles,
        recipientIds: sendSpecificUsers ? selectedRecipientIds : undefined,
      });
      setMsgTitle('');
      setMsgBody('');
      setSelectedRecipientIds([]);
      await loadLogsAndMessages();
      window.dispatchEvent(new Event('notificationsChanged'));
      window.dispatchEvent(new Event('filmcontest:judge-notifications-changed'));
      setToast({
        id: Date.now(),
        message: `Đã gửi thông báo thành công tới ${res.recipientCount} tài khoản!`,
        type: 'success',
      });
    } catch (err) {
      setToast({
        id: Date.now(),
        message: err instanceof Error ? err.message : 'Không gửi được thông báo.',
        type: 'error',
      });
    } finally {
      setIsSending(false);
    }
  };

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
    <section className="relative space-y-4" aria-label="Nhật ký hoạt động và Tin nhắn Admin">
      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* Sub-tabs: Nhật ký log & Tin nhắn */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Chuyển mục nhật ký và tin nhắn">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'LOGS'}
            onClick={() => setSubTab('LOGS')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer sm:text-sm ${
              subTab === 'LOGS'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <ClipboardList size={16} aria-hidden="true" />
            <span>Nhật ký hoạt động</span>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${subTab === 'LOGS' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
              {logs.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'MESSAGES'}
            onClick={() => setSubTab('MESSAGES')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer sm:text-sm ${
              subTab === 'MESSAGES'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Mail size={16} aria-hidden="true" />
            <span>Tin nhắn &amp; Gửi thông báo</span>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${subTab === 'MESSAGES' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
              {sentMessages.length}
            </span>
          </button>
        </div>
      </div>

      {subTab === 'MESSAGES' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form onSubmit={(e) => void handleSendNotification(e)} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-[#0B356B] flex items-center gap-2">
                <Send size={17} className="text-blue-600" aria-hidden="true" />
                Gửi thông báo
              </h2>
              <button
                type="button"
                onClick={() => setTargetRoles(['JUDGE', 'PARTICIPANT', 'ORGANIZER'])}
                className="shrink-0 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
              >
                Chọn tất cả
              </button>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                1. Chọn giao diện / nhóm nhận thông báo *
              </span>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {TARGET_ROLE_OPTIONS.map((opt) => {
                  const selected = targetRoles.includes(opt.value);
                  const roleCount = allUsers.filter((u) => u.status !== 'LOCKED' && u.role === opt.value).length;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => toggleTargetRole(opt.value)}
                      className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                        selected
                          ? 'border-blue-500 bg-blue-50/80 ring-2 ring-blue-100'
                          : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-bold ${selected ? 'text-blue-900' : 'text-slate-700'}`}>
                          {opt.label}
                        </span>
                        {selected && <CheckCircle2 size={15} className="text-blue-600 shrink-0" />}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">{roleCount} tài khoản hoạt động</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendSpecificUsers}
                  onChange={(e) => setSendSpecificUsers(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Chọn tài khoản cụ thể trong các nhóm trên ({activeUsersInTargetRoles.length} tài khoản)</span>
              </label>

              {sendSpecificUsers && (
                <div className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2">
                  {activeUsersInTargetRoles.length === 0 ? (
                    <p className="py-3 text-center text-xs text-slate-500">Không có tài khoản hoạt động trong nhóm đã chọn.</p>
                  ) : (
                    activeUsersInTargetRoles.map((user) => (
                      <label key={user.id} className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-slate-50 cursor-pointer">
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={selectedRecipientIds.includes(user.id)}
                            onChange={() => toggleRecipientId(user.id)}
                            className="rounded border-slate-300 text-blue-600"
                          />
                          <span className="truncate font-medium text-slate-800">{user.name}</span>
                          <span className="truncate text-slate-400">({user.email})</span>
                        </span>
                        <span className="shrink-0 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {ROLE_LABELS[user.role] ?? user.role}
                        </span>
                      </label>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700" htmlFor="admin-msg-title">
                2. Tiêu đề thông báo (Tùy chọn)
              </label>
              <input
                id="admin-msg-title"
                type="text"
                maxLength={120}
                value={msgTitle}
                onChange={(e) => setMsgTitle(e.target.value)}
                placeholder="VD: Thông báo cập nhật lịch chấm thi / Bảo trì hệ thống..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700" htmlFor="admin-msg-body">
                  3. Nội dung tin nhắn / thông báo *
                </label>
                <span className="text-[11px] text-slate-400">{msgBody.length}/450 ký tự</span>
              </div>
              <textarea
                id="admin-msg-body"
                rows={4}
                maxLength={450}
                required
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder="Nhập nội dung thông báo gửi tới Giám khảo, Thí sinh, Ban tổ chức..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <Users size={14} className="text-slate-400" />
                Dự kiến gửi tới{' '}
                <strong className="text-[#0B356B]">
                  {sendSpecificUsers ? selectedRecipientIds.length : activeUsersInTargetRoles.length}
                </strong>{' '}
                tài khoản
              </p>
              <button
                type="submit"
                disabled={isSending}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                <Send size={15} aria-hidden="true" />
                <span>{isSending ? 'Đang gửi...' : 'Gửi thông báo'}</span>
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5 flex flex-col">
            <h2 className="text-base font-bold text-[#0B356B] border-b border-slate-100 pb-3">
              Tin nhắn đã gửi gần đây ({sentMessages.length})
            </h2>
            {sentMessages.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-500">Chưa có tin nhắn nào được Admin gửi đi.</p>
            ) : (
              <ul className="mt-3 max-h-[520px] space-y-3 overflow-y-auto pr-1">
                {sentMessages.map((item) => (
                  <li key={item.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center rounded-md bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-800">
                        {item.targetSummary || 'Hệ thống'}
                      </span>
                      <span className="text-[11px] text-slate-400">{formatLogDate(item.sentAt)}</span>
                    </div>
                    <p className="text-slate-800 font-medium leading-relaxed break-words">{item.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
      <>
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
      </>
      )}
    </section>
  );
}
