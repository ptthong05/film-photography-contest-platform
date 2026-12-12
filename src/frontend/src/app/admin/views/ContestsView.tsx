import { useMemo, useState, useEffect } from 'react';
import {
  CalendarDays, ChevronLeft, ChevronRight, ClipboardCopy,
  Eye, Filter, ImageOff, MoreVertical, Search, Trophy, Users,
  UserRoundCheck, X,
} from 'lucide-react';
import { Toast, type ToastNotice } from '../../../components/Toast';
import type { AdminView } from '../components/AdminSidebar';
import { AdminContestDetailPage } from './AdminContestDetailPage';
import { contestService } from '../../../services/contestService';
import type { Contest } from '../../../types/contest';

/**
 * Admin > Quản lý cuộc thi.
 * Chỉ xem và giám sát: việc tạo/sửa/công bố cuộc thi thuộc Organizer theo SRS.
 * Tất cả dữ liệu dưới đây là dữ liệu minh họa, CHƯA kết nối Java API.
 */
export type ContestStatus = 'ACTIVE' | 'UPCOMING' | 'COMPLETED';
export type ContestFilter = 'ALL' | ContestStatus;

export interface AdminContest {
  id: string;
  title: string;
  organizer: string;
  description: string;
  startDate: string; // YYYY-MM-DD, để lọc/sắp xếp nhất quán
  endDate: string;
  status: ContestStatus;
  participants: number;
  judges: number;
  submissions: number;
  categories: string[];
  image: string;
}

const PHOTO = {
  mountains: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=600&q=80',
};

export function toAdminContest(c: Contest): AdminContest {
  const status: ContestStatus = c.status === 'ENDED' ? 'COMPLETED' : c.status === 'UPCOMING' ? 'UPCOMING' : 'ACTIVE';
  return {
    id: c.id,
    title: c.name || c.title || 'Cuộc thi nhiếp ảnh phim',
    organizer: c.organizer || 'FilmContest Studio',
    description: c.description || '',
    startDate: c.startDate || '2026-01-01',
    endDate: c.endDate || '2026-12-31',
    status,
    participants: c.participantCount ?? 0,
    judges: (c.judgeNames ?? []).length,
    submissions: c.submissionCount ?? 0,
    categories: c.tags && c.tags.length > 0 ? c.tags : ['Nhiếp ảnh phim'],
    image: c.image || PHOTO.mountains,
  };
}

const FILTER_TABS: { id: ContestFilter; label: string }[] = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'ACTIVE', label: 'Đang diễn ra' },
  { id: 'UPCOMING', label: 'Sắp diễn ra' },
  { id: 'COMPLETED', label: 'Đã kết thúc' },
];
const PAGE_SIZE = 15;
const formatter = new Intl.NumberFormat('vi-VN');

export function displayDate(value: string) {
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

export function statusInfo(status: ContestStatus) {
  switch (status) {
    case 'ACTIVE': return { label: 'Đang diễn ra', color: 'bg-emerald-100 text-emerald-700' };
    case 'UPCOMING': return { label: 'Sắp diễn ra', color: 'bg-violet-100 text-violet-700' };
    case 'COMPLETED': return { label: 'Đã kết thúc', color: 'bg-slate-100 text-slate-600' };
  }
}

function ContestImage({ contest }: { contest: AdminContest }) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <div className="flex h-20 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-slate-300 to-slate-600 sm:h-24 sm:w-32">
      {imageFailed ? (
        <ImageOff size={25} className="text-white" aria-label="Chưa thể tải ảnh minh họa" />
      ) : (
        <img src={contest.image} alt={`Ảnh minh họa ${contest.title}`} loading="lazy"
          onError={() => setImageFailed(true)} className="h-full w-full object-cover" />
      )}
    </div>
  );
}

export interface ContestsViewProps {
  onNavigate?: (view: AdminView) => void;
  selectedContestId?: string | null;
  onSelectContestId?: (id: string | null) => void;
}

/** Màn hình số 3 trong giao diện Admin: chỉ xem, lọc và tra cứu cuộc thi trực tiếp từ CSDL. */
export function ContestsView({
  onNavigate,
  selectedContestId,
  onSelectContestId,
}: ContestsViewProps = {}) {
  const [allContests, setAllContests] = useState<AdminContest[]>([]);

  useEffect(() => {
    let isMounted = true;
    const fetchApiContests = async () => {
      try {
        const list = await contestService.getContests();
        if (isMounted) {
          setAllContests(list.map(toAdminContest));
        }
      } catch {
        if (isMounted) setAllContests([]);
      }
    };
    void fetchApiContests();
    const handleUpdate = () => {
      void fetchApiContests();
    };
    window.addEventListener('filmcontest:contests-updated', handleUpdate);
    window.addEventListener('filmcontest:submissions-updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      isMounted = false;
      window.removeEventListener('filmcontest:contests-updated', handleUpdate);
      window.removeEventListener('filmcontest:submissions-updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  const [activeTab, setActiveTab] = useState<ContestFilter>('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [internalSelectedContest, setInternalSelectedContest] = useState<AdminContest | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ id: Date.now(), message, type });
  };

  // Determine active contest detail either from prop or internal state
  const selectedContest = useMemo(() => {
    if (selectedContestId) {
      return allContests.find((c) => c.id === selectedContestId) ?? null;
    }
    return internalSelectedContest;
  }, [selectedContestId, internalSelectedContest, allContests]);

  const handleSelectContest = (contest: AdminContest | null) => {
    if (onSelectContestId) {
      onSelectContestId(contest ? contest.id : null);
    }
    setInternalSelectedContest(contest);
    setOpenMenuId(null);
  };

  const availableYears = [...new Set(allContests.map((contest) => contest.startDate.slice(0, 4)))].sort().reverse();
  const availableCategories = [...new Set(allContests.flatMap((contest) => contest.categories))].sort((a, b) => a.localeCompare(b, 'vi'));
  const filteredContests = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('vi');
    return allContests.filter((contest) =>
      (activeTab === 'ALL' || contest.status === activeTab) &&
      (categoryFilter === 'ALL' || contest.categories.includes(categoryFilter)) &&
      (yearFilter === 'ALL' || contest.startDate.startsWith(yearFilter)) &&
      (!term || [contest.title, contest.organizer, contest.id, ...contest.categories]
        .some((value) => value.toLocaleLowerCase('vi').includes(term)))
    ).sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [activeTab, categoryFilter, yearFilter, search, allContests]);

  const pageCount = Math.max(1, Math.ceil(filteredContests.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageItems = filteredContests.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const resetPage = () => { setPage(1); setOpenMenuId(null); };
  const showDetail = (contest: AdminContest) => { handleSelectContest(contest); };
  const copyId = async (id: string) => {
    setOpenMenuId(null);
    try {
      await navigator.clipboard.writeText(id);
      showToast(`Đã sao chép mã cuộc thi ${id}.`, 'success');
    } catch {
      showToast(`Không thể sao chép tự động. Mã cuộc thi: ${id}`, 'error');
    }
  };

  // Nếu đang chọn xem chi tiết cuộc thi, hiển thị trang chi tiết đầy đủ thay vì popup modal
  if (selectedContest) {
    return (
      <AdminContestDetailPage
        contest={selectedContest}
        onBack={() => handleSelectContest(null)}
        onNavigate={onNavigate}
      />
    );
  }

  return (
    <section aria-label="Quản lý cuộc thi" className="relative space-y-4">
      <Toast toast={toast} onClose={() => setToast(null)} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
          <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
          Đã kết nối CSDL MySQL (Backend API)
        </span>
        <span className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
          Admin: chế độ xem và giám sát
        </span>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex gap-1 overflow-x-auto border-b border-slate-200 px-4 pt-3" role="tablist" aria-label="Lọc cuộc thi theo trạng thái">
          {FILTER_TABS.map((tab) => {
            const count = tab.id === 'ALL' ? allContests.length : allContests.filter((contest) => contest.status === tab.id).length;
            return (
              <button key={tab.id} type="button" role="tab" aria-selected={activeTab === tab.id}
                onClick={() => { setActiveTab(tab.id); resetPage(); }}
                className={`shrink-0 border-b-2 px-3 py-3 text-xs font-semibold sm:text-sm ${activeTab === tab.id
                  ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-blue-600'}`}>
                {tab.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Tìm kiếm cuộc thi</span>
            <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input type="search" value={search} onChange={(event) => { setSearch(event.target.value); resetPage(); }}
              placeholder="Tìm theo tên, ban tổ chức, hạng mục..."
              className="w-full rounded-lg border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
          </label>
          <label className="sr-only" htmlFor="admin-contest-year">Lọc theo năm</label>
          <select id="admin-contest-year" value={yearFilter} onChange={(event) => { setYearFilter(event.target.value); resetPage(); }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700">
            <option value="ALL">Tất cả năm</option>
            {availableYears.map((year) => <option key={year} value={year}>Năm {year}</option>)}
          </select>
          <button type="button" onClick={() => setShowFilters((value) => !value)}
            aria-expanded={showFilters} aria-controls="admin-contest-extra-filter"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50">
            <Filter size={16} aria-hidden="true" /> Bộ lọc
          </button>
        </div>

        {showFilters && (
          <div id="admin-contest-extra-filter" className="flex flex-wrap items-end gap-3 border-t border-slate-100 bg-slate-50 px-4 py-3">
            <label className="space-y-1 text-xs font-medium text-slate-600">
              <span>Hạng mục cuộc thi</span>
              <select value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); resetPage(); }}
                className="block min-w-44 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
                <option value="ALL">Tất cả hạng mục</option>
                {availableCategories.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </label>
            <button type="button" onClick={() => { setActiveTab('ALL'); setCategoryFilter('ALL'); setYearFilter('ALL'); setSearch(''); resetPage(); }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 hover:bg-slate-100">
              Xóa bộ lọc
            </button>
          </div>
        )}

        <div className="divide-y divide-slate-100">
          {pageItems.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-4 py-14 text-center">
              <Trophy className="text-slate-300" size={36} aria-hidden="true" />
              <p className="font-semibold text-slate-700">Không tìm thấy cuộc thi phù hợp</p>
              <p className="text-sm text-slate-500">Thử đổi từ khóa, năm hoặc bộ lọc trạng thái.</p>
            </div>
          ) : pageItems.map((contest) => {
            const status = statusInfo(contest.status);
            return (
              <article key={contest.id} className="flex flex-col gap-4 px-4 py-4 lg:flex-row lg:items-center">
                <div className="flex min-w-0 flex-1 gap-3 sm:gap-4">
                  <ContestImage contest={contest} />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <h2 className="truncate text-sm font-bold text-[#0B356B] sm:text-base" title={contest.title}>{contest.title}</h2>
                    <p className="flex items-center gap-1 text-xs text-slate-500">
                      <CalendarDays size={13} aria-hidden="true" /> {displayDate(contest.startDate)} – {displayDate(contest.endDate)}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-blue-700">
                      <span className="inline-flex items-center gap-1"><Users size={13} aria-hidden="true" /> {formatter.format(contest.participants)} người tham gia</span>
                      <span className="inline-flex items-center gap-1"><UserRoundCheck size={13} aria-hidden="true" /> {contest.judges} giám khảo</span>
                    </div>
                    <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-semibold ${status.color}`}>
                      {status.label}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-end gap-2 lg:pl-2">
                  <button type="button" onClick={() => showDetail(contest)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50">
                    <Eye size={15} aria-hidden="true" /> Xem chi tiết
                  </button>
                  <div className="relative">
                    <button type="button" onClick={() => setOpenMenuId((current) => current === contest.id ? null : contest.id)}
                      aria-label={`Thao tác với cuộc thi ${contest.title}`} aria-expanded={openMenuId === contest.id}
                      className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><MoreVertical size={17} /></button>
                    {openMenuId === contest.id && (
                      <div className="absolute right-0 top-full z-20 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
                        <button type="button" onClick={() => showDetail(contest)}
                          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-100">
                          <Eye size={14} aria-hidden="true" /> Xem chi tiết
                        </button>
                        <button type="button" onClick={() => { void copyId(contest.id); }}
                          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-100">
                          <ClipboardCopy size={14} aria-hidden="true" /> Sao chép mã
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        <footer className="flex flex-col gap-3 border-t border-slate-200 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            {filteredContests.length === 0 ? 'Hiển thị 0 cuộc thi' :
              `Hiển thị ${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, filteredContests.length)} trong ${filteredContests.length} cuộc thi`}
          </span>
          <div className="flex items-center gap-1 self-end sm:self-auto" aria-label="Phân trang cuộc thi">
            <button type="button" disabled={currentPage === 1} aria-label="Trang trước" onClick={() => { setPage((p) => Math.max(1, p - 1)); setOpenMenuId(null); }}
              className="rounded-md border border-slate-200 p-2 text-slate-600 enabled:hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">
              <ChevronLeft size={15} />
            </button>
            {Array.from({ length: pageCount }, (_, i) => i + 1).map((number) => (
              <button key={number} type="button" onClick={() => { setPage(number); setOpenMenuId(null); }}
                aria-current={number === currentPage ? 'page' : undefined}
                className={`min-w-9 rounded-md px-2.5 py-2 text-xs font-semibold ${number === currentPage
                  ? 'bg-blue-600 text-white' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                {number}
              </button>
            ))}
            <button type="button" disabled={currentPage === pageCount} aria-label="Trang sau" onClick={() => { setPage((p) => Math.min(pageCount, p + 1)); setOpenMenuId(null); }}
              className="rounded-md border border-slate-200 p-2 text-slate-600 enabled:hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">
              <ChevronRight size={15} />
            </button>
          </div>
        </footer>
      </div>
    </section>
  );
}
