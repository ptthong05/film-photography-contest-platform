import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Calendar,
  CalendarDays,
  Eye,
  FileImage,
  Gift,
  Info,
  Search,
  Trophy,
  UserCheck,
  UserRoundCheck,
  Users,
} from 'lucide-react';
import { contestService } from '../../../services/contestService';
import { judgeService } from '../../../services/judgeService';
import { roundService, type RoundItem } from '../../../services/roundService';
import { toParticipantContest, type ParticipantContest } from '../../../services/unifiedContestService';
import { formatDate } from '../../../utils/formatDate';
import { AsyncState } from './AsyncState';
import { DEFAULT_PAGE_SIZE, Pagination, paginateItems } from '../../../components/Pagination';

interface DiscoverContestsViewProps {
  onOpenContest: (contestId: string) => void;
}

type DetailTab = 'overview' | 'timeline' | 'prizes' | 'judges';

const STATUS_BADGE: Record<ParticipantContest['status'], string> = {
  'Đang diễn ra': 'bg-emerald-500 text-white',
  'Sắp diễn ra': 'bg-blue-500 text-white',
  'Đã kết thúc': 'bg-slate-500 text-white',
};

const numberFormatter = new Intl.NumberFormat('vi-VN');

function JudgeContestDetail({
  contest,
  isAssigned,
  onBack,
  onOpenContest,
}: {
  contest: ParticipantContest;
  isAssigned: boolean;
  onBack: () => void;
  onOpenContest: (contestId: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [rounds, setRounds] = useState<RoundItem[]>([]);

  useEffect(() => {
    const numericId = Number(contest.id);
    if (Number.isNaN(numericId)) return;
    let active = true;
    roundService
      .getRoundsByContestId(numericId)
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        setRounds([...list].sort((a, b) => a.roundOrder - b.roundOrder));
      })
      .catch(() => {
        // Bỏ qua nếu cuộc thi chưa có vòng chấm
      });
    return () => {
      active = false;
    };
  }, [contest.id]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại Khám phá cuộc thi
        </button>
        {isAssigned && (
          <button
            type="button"
            onClick={() => onOpenContest(contest.id)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Vào chấm bài được giao
          </button>
        )}
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="relative h-56 w-full bg-slate-100 sm:h-64">
          <img src={contest.bannerUrl} alt={contest.title} className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-900/35 to-transparent" />
          <div className="absolute bottom-4 left-5 right-5 text-white">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_BADGE[contest.status]}`}>
                ● {contest.status}
              </span>
              {isAssigned && (
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2.5 py-0.5 text-xs font-bold text-white">
                  <UserCheck className="h-3.5 w-3.5" /> Được phân công chấm
                </span>
              )}
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold backdrop-blur-xs">
                {contest.category}
              </span>
            </div>
            <h2 className="text-xl font-bold sm:text-2xl">{contest.title}</h2>
            <p className="mt-1 text-xs text-slate-200">Tổ chức bởi: {contest.organizer}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3 text-xs text-slate-600 sm:grid-cols-4">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-blue-600" />
            <span>{formatDate(contest.startDate)} — {formatDate(contest.endDate)}</span>
          </div>
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-blue-600" />
            <span>{numberFormatter.format(contest.participantsCount)} thí sinh</span>
          </div>
          <div className="flex items-center gap-2">
            <FileImage className="h-4 w-4 text-blue-600" />
            <span>{numberFormatter.format(contest.submissionsCount)} tác phẩm</span>
          </div>
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-500" />
            <span className="truncate">{contest.prizes.first}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-slate-200 px-5 pt-2">
          {([
            ['overview', 'Tổng quan & Thể lệ', Info],
            ['timeline', 'Lộ trình & Mốc thời gian', CalendarDays],
            ['prizes', 'Cơ cấu giải thưởng', Gift],
            ['judges', 'Hội đồng giám khảo', UserRoundCheck],
          ] as const).map(([tabId, label, Icon]) => (
            <button
              key={tabId}
              type="button"
              onClick={() => setActiveTab(tabId)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold sm:text-sm ${
                activeTab === tabId
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-500 hover:text-blue-600'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>

        <div className="p-5 text-sm text-slate-700">
          {activeTab === 'overview' && (
            <div className="space-y-4">
              <div>
                <h3 className="mb-1.5 font-bold text-slate-900">Mô tả cuộc thi</h3>
                <p className="whitespace-pre-line leading-relaxed text-slate-600">{contest.description}</p>
              </div>
              {contest.rules && contest.rules.length > 0 && (
                <div>
                  <h3 className="mb-2 font-bold text-slate-900">Thể lệ tham dự</h3>
                  <ul className="list-disc space-y-1.5 pl-5 text-slate-600">
                    {contest.rules.map((rule, idx) => (
                      <li key={idx}>{rule}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {activeTab === 'timeline' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <div>
                  <p className="font-semibold text-slate-900">Thời gian nhận bài &amp; tổ chức cuộc thi</p>
                  {rounds[0]?.description && <p className="text-xs text-slate-500">{rounds[0].description}</p>}
                </div>
                <span className="text-xs font-medium text-slate-600">
                  {formatDate(rounds[0]?.startDate ?? contest.startDate)} — {formatDate(rounds[0]?.endDate ?? contest.endDate)}
                </span>
              </div>
            </div>
          )}

          {activeTab === 'prizes' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {contest.prizesList.length > 0 ? (
                contest.prizesList.map((prize, idx) => (
                  <div key={idx} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <Award className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
                    <div>
                      <p className="font-semibold text-slate-900">{prize.name}</p>
                      <p className="text-xs text-slate-600">{prize.reward}</p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-slate-500">Chưa có thông tin chi tiết giải thưởng.</p>
              )}
            </div>
          )}

          {activeTab === 'judges' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {contest.judgeNames.length > 0 ? (
                contest.judgeNames.map((judgeName, idx) => (
                  <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="font-semibold text-slate-900">{judgeName}</p>
                    <p className="text-xs text-blue-700">Thành viên Hội đồng Giám khảo</p>
                  </div>
                ))
              ) : (
                <p className="text-slate-500">Ban tổ chức đang cập nhật danh sách hội đồng giám khảo.</p>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

type StatusTab = 'ALL' | ParticipantContest['status'];

const STATUS_TABS: { value: StatusTab; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'Đang diễn ra', label: 'Đang diễn ra' },
  { value: 'Sắp diễn ra', label: 'Sắp diễn ra' },
  { value: 'Đã kết thúc', label: 'Đã kết thúc' },
];

/** Màn hình Khám phá cuộc thi dành cho Giám khảo: hiển thị toàn bộ cuộc thi thật từ CSDL. */
export function DiscoverContestsView({ onOpenContest }: DiscoverContestsViewProps) {
  const [contests, setContests] = useState<ParticipantContest[]>([]);
  const [assignedIds, setAssignedIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusTab, setStatusTab] = useState<StatusTab>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedContest, setSelectedContest] = useState<ParticipantContest | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [allContests, myContests] = await Promise.all([
        contestService.getContests(),
        judgeService.getContests().catch(() => []),
      ]);
      setContests(Array.isArray(allContests) ? allContests.map(toParticipantContest) : []);
      setAssignedIds(new Set(myContests.map((c) => String(c.id))));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách cuộc thi.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    const handleRefresh = () => {
      void loadData();
    };
    window.addEventListener('filmcontest:contests-updated', handleRefresh);
    window.addEventListener('assignmentChanged', handleRefresh);
    window.addEventListener('storage', handleRefresh);
    return () => {
      window.removeEventListener('filmcontest:contests-updated', handleRefresh);
      window.removeEventListener('assignmentChanged', handleRefresh);
      window.removeEventListener('storage', handleRefresh);
    };
  }, []);

  const filteredContests = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase('vi');
    return contests.filter((item) => {
      if (statusTab !== 'ALL' && item.status !== statusTab) {
        return false;
      }
      if (!keyword) return true;
      return `${item.title} ${item.organizer} ${item.category}`.toLocaleLowerCase('vi').includes(keyword);
    });
  }, [contests, statusTab, search]);

  useEffect(() => {
    setPage(1);
  }, [statusTab, search, contests.length]);

  const {
    currentPage,
    pageCount,
    pageItems: pagedContests,
  } = paginateItems(filteredContests, page, DEFAULT_PAGE_SIZE);

  if (selectedContest) {
    return (
      <JudgeContestDetail
        contest={selectedContest}
        isAssigned={assignedIds.has(selectedContest.id)}
        onBack={() => setSelectedContest(null)}
        onOpenContest={onOpenContest}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div role="tablist" aria-label="Lọc cuộc thi theo trạng thái" className="flex flex-wrap items-center gap-1.5">
          {STATUS_TABS.map(({ value, label }) => {
            const count = value === 'ALL'
              ? contests.length
              : contests.filter((item) => item.status === value).length;
            const active = statusTab === value;
            return (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusTab(value)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>{label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tìm theo tên cuộc thi, ban tổ chức..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
          />
        </div>
      </div>

      <AsyncState isLoading={isLoading} error={error} onRetry={() => { void loadData(); }} />

      {!isLoading && !error && filteredContests.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center text-slate-500">
          <Trophy className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-base font-medium text-slate-700">Chưa có cuộc thi nào phù hợp</p>
          <p className="mt-1 text-sm text-slate-500">Thử đổi từ khóa tìm kiếm hoặc quay lại sau.</p>
        </div>
      )}

      {filteredContests.length > 0 && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {pagedContests.map((contest) => {
            const isAssigned = assignedIds.has(contest.id);
            return (
              <article
                key={contest.id}
                className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all hover:border-blue-300 hover:shadow-md"
              >
                <div className="space-y-3 p-4">
                  <div className="relative h-44 overflow-hidden rounded-xl border border-slate-100 bg-slate-100">
                    <img
                      src={contest.bannerUrl}
                      alt={contest.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider shadow-xs ${STATUS_BADGE[contest.status]}`}>
                        ● {contest.status}
                      </span>
                    </div>
                    {isAssigned && (
                      <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-blue-600 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
                        <UserCheck className="h-3 w-3" /> Đã phân công
                      </span>
                    )}
                    <div className="absolute bottom-2 left-2 right-2 truncate rounded-lg bg-slate-900/65 px-2.5 py-1 text-[11px] text-white backdrop-blur-xs">
                      Tổ chức bởi: <strong>{contest.organizer}</strong>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <p className="truncate text-[10px] font-bold uppercase tracking-wider text-blue-600">
                      {contest.category}
                    </p>
                    <h3 className="truncate text-base font-bold text-slate-900" title={contest.title}>
                      {contest.title}
                    </h3>
                    <p className="line-clamp-2 text-xs text-slate-500">{contest.description}</p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-blue-500" />
                      {formatDate(contest.startDate)} - {formatDate(contest.endDate)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      {numberFormatter.format(contest.submissionsCount)} bài
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setSelectedContest(contest)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Xem chi tiết
                  </button>
                  {isAssigned && (
                    <button
                      type="button"
                      onClick={() => onOpenContest(contest.id)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Vào chấm bài
                    </button>
                  )}
                </div>
              </article>
            );
          })}
          </div>
          <Pagination
            page={currentPage}
            totalPages={pageCount}
            totalItems={filteredContests.length}
            pageSize={DEFAULT_PAGE_SIZE}
            itemLabel="cuộc thi"
            onChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
