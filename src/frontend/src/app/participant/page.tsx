import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Camera, Menu, X } from 'lucide-react';
import { PortalHeader } from '../../components/PortalHeader';
import { PortalMessagesView } from '../../components/PortalMessagesView';
import { Sidebar } from './components/Sidebar';
import { DashboardTab } from './components/DashboardTab';
import { ContestsTab } from './components/ContestsTab';
import { ProfileTab } from './components/ProfileTab';
import { FilmRollTab } from './components/FilmRollTab';
import { SubmitEntryForm } from './components/SubmitEntryForm';
import { MyEntriesList } from './components/MyEntriesList';
import { ResultsTab } from './components/ResultsTab';
import {
  PublishedResultCelebrationModal,
  type PublishedCelebrationItem,
} from './components/PublishedResultCelebrationModal';
import { authService } from '../../services/authService';
import { organizerJudgingService } from '../../services/organizerJudgingService';
import {
  notificationService,
  resolveParticipantNotificationTab,
  toBellNotificationItem,
  type UserNotification,
} from '../../services/notificationService';
// === [TV2 - BẮT ĐẦU PHẦN THÊM MỚI] Nhập dịch vụ đăng ký cuộc thi thật ===
import { registrationService, type RegistrationStatus } from '../../services/registrationService';
import { submissionService } from '../../services/submissionService';
import { participantStorageKey } from '../../utils/participantStorage';
// === [TV2 - KẾT THÚC PHẦN THÊM MỚI] ===

interface ParticipantPageProps {
  onGoHome?: () => void;
}

const PARTICIPANT_PAGE_INFO: Record<string, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Tổng quan',
    subtitle: 'Theo dõi hoạt động, đăng ký và tiến độ tham gia cuộc thi nhiếp ảnh phim',
  },
  contests: {
    title: 'Khám phá cuộc thi',
    subtitle: 'Danh sách và thông tin các cuộc thi nhiếp ảnh phim đang mở',
  },
  'my-registrations': {
    title: 'Đăng ký của tôi',
    subtitle: 'Quản lý các cuộc thi bạn đã đăng ký tham gia',
  },
  submit: {
    title: 'Nộp ảnh dự thi',
    subtitle: 'Tải lên tác phẩm ảnh chụp phim và điền thông số kỹ thuật',
  },
  'film-roll': {
    title: 'Quản lý cuộn phim',
    subtitle: 'Quản lý Film Roll & Frame cho tác phẩm dự thi',
  },
  'my-entries': {
    title: 'Bài dự thi của tôi',
    subtitle: 'Theo dõi tình trạng phê duyệt và điểm số của các tác phẩm',
  },
  results: {
    title: 'Kết quả & Giải thưởng',
    subtitle: 'Bảng xếp hạng chung cuộc và các giải thưởng đạt được',
  },
  messages: {
    title: 'Tin nhắn & Thông báo',
    subtitle: 'Thông báo từ Quản trị viên, Ban tổ chức và nhắc hạn cuộc thi',
  },
  profile: {
    title: 'Hồ sơ cá nhân',
    subtitle: 'Quản lý thông tin tài khoản thí sinh và sở thích',
  },
};

const PARTICIPANT_TAB_KEY = 'participant_active_tab';
const VALID_PARTICIPANT_TABS = ['dashboard', 'contests', 'my-registrations', 'profile', 'film-roll', 'submit', 'my-entries', 'results', 'messages'];

function buildParticipantHash(tab: string, contestId?: string): string {
  if (tab === 'dashboard' && !contestId) return '#/participant';
  const params = new URLSearchParams();
  if (tab !== 'dashboard') params.set('tab', tab);
  if (contestId) params.set('contestId', contestId);
  const qs = params.toString();
  return qs ? `#/participant?${qs}` : '#/participant';
}

function parseParticipantFromHash(): { tab: string; contestId?: string } | null {
  if (typeof window === 'undefined') return null;
  const raw = window.location.hash;
  if (!raw.toLowerCase().startsWith('#/participant')) return null;
  const qIdx = raw.indexOf('?');
  if (qIdx === -1) return { tab: 'dashboard' };
  const params = new URLSearchParams(raw.slice(qIdx + 1));
  const rawTab = params.get('tab') || 'dashboard';
  const tab = VALID_PARTICIPANT_TABS.includes(rawTab) ? rawTab : 'dashboard';
  const contestId = params.get('contestId') || undefined;
  return { tab, contestId };
}

export default function ParticipantPage({ onGoHome }: ParticipantPageProps) {
  const initialFromHash = parseParticipantFromHash();
  const [activeTab, setActiveTabState] = useState<string>(() => {
    if (initialFromHash) return initialFromHash.tab;
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(PARTICIPANT_TAB_KEY);
      if (saved && VALID_PARTICIPANT_TABS.includes(saved)) return saved;
    }
    return 'dashboard';
  });

  const setActiveTab = (tab: string) => {
    setActiveTabState(tab);
    try {
      localStorage.setItem(PARTICIPANT_TAB_KEY, tab);
    } catch {}
  };
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => {
    const authUser = authService.getCurrentUser();
    return authUser?.avatar || authUser?.avatarUrl || null;
  });
  const [userName, setUserName] = useState<string>(() => {
    const authUser = authService.getCurrentUser();
    return authUser?.fullName || 'Thí sinh';
  });
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const mobileCloseButtonRef = useRef<HTMLButtonElement>(null);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [celebrationItems, setCelebrationItems] = useState<PublishedCelebrationItem[]>([]);

  const checkNewlyPublishedResults = useCallback(async () => {
    const authUser = authService.getCurrentUser();
    if (!authService.getToken() || !authUser?.id) {
      setCelebrationItems([]);
      return;
    }
    try {
      const storageKey = participantStorageKey('celebrated_published_results');
      let seenKeys: string[] = [];
      try {
        const raw = localStorage.getItem(storageKey);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) seenKeys = parsed;
      } catch {
        seenKeys = [];
      }
      const seenSet = new Set(seenKeys);

      const mySubs = await submissionService.getMySubmissionsRaw().catch(() => []);
      if (mySubs.length === 0) return;

      const mySubIds = new Set(mySubs.map((s) => s.id));
      const contestMap = new Map(
        mySubs.map((s) => [String(s.contestId), s.contestTitle || `Cuộc thi #${s.contestId}`]),
      );
      const contestIds = [...new Set(mySubs.map((s) => String(s.contestId)).filter(Boolean))];
      const outcomes = await Promise.allSettled(
        contestIds.map(async (cid) => ({
          contestId: cid,
          rows: await organizerJudgingService.getResults(cid),
        })),
      );

      const pending: PublishedCelebrationItem[] = [];
      for (const outcome of outcomes) {
        if (outcome.status !== 'fulfilled') continue;
        const { contestId, rows } = outcome.value;
        for (const row of rows) {
          if (!mySubIds.has(row.submissionId)) continue;
          const celebrationKey = `${contestId}::${row.submissionId}::${row.publishedAt ?? ''}`;
          if (seenSet.has(celebrationKey)) continue;
          pending.push({
            celebrationKey,
            contestId,
            contestTitle: contestMap.get(contestId) || `Cuộc thi #${contestId}`,
            submissionId: row.submissionId,
            title: row.title,
            imageUrl: row.imageUrl,
            ranking: row.ranking,
            averageScore: Number(row.averageScore ?? 0),
            prizeRank: row.prizeRank,
            publishedAt: row.publishedAt ?? '',
          });
        }
      }
      if (pending.length > 0) {
        setCelebrationItems(pending);
      }
    } catch {
      // ignore background celebration sync failure
    }
  }, []);

  const dismissCelebration = (goToResults = false) => {
    try {
      const storageKey = participantStorageKey('celebrated_published_results');
      const raw = localStorage.getItem(storageKey);
      const existing: string[] = raw ? JSON.parse(raw) : [];
      const merged = Array.from(
        new Set([
          ...(Array.isArray(existing) ? existing : []),
          ...celebrationItems.map((item) => item.celebrationKey),
        ]),
      );
      localStorage.setItem(storageKey, JSON.stringify(merged));
    } catch {
      // ignore storage error
    }
    setCelebrationItems([]);
    if (goToResults) {
      handleNavigateTab('results');
    }
  };

  const loadNotifications = useCallback(async () => {
    if (!authService.getToken()) {
      setNotifications([]);
      return;
    }
    try {
      const list = await notificationService.getMyNotifications();
      setNotifications(list);
    } catch {
      // ignore notification fetch failure
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
    void checkNewlyPublishedResults();
    const onRefresh = () => {
      void loadNotifications();
      void checkNewlyPublishedResults();
    };
    const timer = window.setInterval(onRefresh, 30000);
    window.addEventListener('notificationsChanged', onRefresh);
    window.addEventListener('filmcontest:published-results-updated', onRefresh);
    window.addEventListener('authChanged', onRefresh);
    window.addEventListener('entrySubmitted', onRefresh);
    window.addEventListener('filmcontest:submissions-updated', onRefresh);
    window.addEventListener('filmcontest:registrations-updated', onRefresh);
    window.addEventListener('contestRegistrationChanged', onRefresh);
    window.addEventListener('filmcontest:contests-updated', onRefresh);
    window.addEventListener('focus', onRefresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('notificationsChanged', onRefresh);
      window.removeEventListener('filmcontest:published-results-updated', onRefresh);
      window.removeEventListener('authChanged', onRefresh);
      window.removeEventListener('entrySubmitted', onRefresh);
      window.removeEventListener('filmcontest:submissions-updated', onRefresh);
      window.removeEventListener('filmcontest:registrations-updated', onRefresh);
      window.removeEventListener('contestRegistrationChanged', onRefresh);
      window.removeEventListener('filmcontest:contests-updated', onRefresh);
      window.removeEventListener('focus', onRefresh);
    };
  }, [loadNotifications, checkNewlyPublishedResults]);

  const bellItems = useMemo(() => notifications.slice(0, 10).map(toBellNotificationItem), [notifications]);
  const unreadCount = useMemo(() => notifications.filter((item) => !item.isRead).length, [notifications]);

  const [registeredContestIds, setRegisteredContestIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(participantStorageKey('participant_registered_contests'));
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      return [];
    } catch {
      return [];
    }
  });
  const [registrationError, setRegistrationError] = useState('');
  const [registrationStatuses, setRegistrationStatuses] = useState<Record<string, RegistrationStatus>>({});
  const [submittedContestIds, setSubmittedContestIds] = useState<string[]>([]);
  const [preferredSubmitContestId, setPreferredSubmitContestId] = useState<string | undefined>(
    () => initialFromHash?.contestId,
  );

  useEffect(() => {
    window.history.replaceState(
      { portal: 'PARTICIPANT', tab: activeTab, contestId: preferredSubmitContestId },
      '',
      buildParticipantHash(activeTab, preferredSubmitContestId),
    );

    const handlePopState = (event: PopStateEvent) => {
      if (!window.location.hash.toLowerCase().startsWith('#/participant')) return;
      const state = event.state as { portal?: string; tab?: string; contestId?: string } | null;
      const next = state?.portal === 'PARTICIPANT' && state.tab && VALID_PARTICIPANT_TABS.includes(state.tab)
        ? { tab: state.tab, contestId: state.contestId }
        : parseParticipantFromHash() ?? { tab: 'dashboard' };
      setPreferredSubmitContestId(next.tab === 'submit' ? next.contestId : undefined);
      setActiveTab(next.tab);
      setIsMobileMenuOpen(false);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const loadRegistrations = () => {
      const authUser = authService.getCurrentUser() as { id?: number | string } | null;
      if (!authUser?.id) {
        setRegisteredContestIds([]);
        setRegistrationStatuses({});
        return;
      }

      try {
        const scopedSaved = localStorage.getItem(participantStorageKey('participant_registered_contests'));
        setRegisteredContestIds(scopedSaved ? JSON.parse(scopedSaved) : []);
      } catch {
        setRegisteredContestIds([]);
      }

      registrationService
        .getRegistrationsByUser(String(authUser.id))
        .then((items) => {
          if (!Array.isArray(items)) return;
          const statusMap: Record<string, RegistrationStatus> = {};
          for (const item of items) {
            statusMap[String(item.contestId)] = item.status;
          }
          setRegistrationStatuses(statusMap);
          const apiAllIds = items.map((item) => String(item.contestId));
          const apiApprovedIds = items
            .filter((item) => item.status === 'APPROVED')
            .map((item) => String(item.contestId));
          setRegisteredContestIds(apiAllIds);
          localStorage.setItem(participantStorageKey('participant_registered_contests'), JSON.stringify(apiAllIds));
          localStorage.setItem(participantStorageKey('participant_registrations'), JSON.stringify(apiAllIds));
          localStorage.setItem(participantStorageKey('participant_approved_contests'), JSON.stringify(apiApprovedIds));
        })
        .catch(() => {
          // Giữ nguyên danh sách cục bộ theo từng tài khoản nếu máy chủ tạm gián đoạn
        });
    };

    loadRegistrations();
    const timer = window.setInterval(loadRegistrations, 20000);
    window.addEventListener('authChanged', loadRegistrations);
    window.addEventListener('filmcontest:registrations-updated', loadRegistrations);
    window.addEventListener('focus', loadRegistrations);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('authChanged', loadRegistrations);
      window.removeEventListener('filmcontest:registrations-updated', loadRegistrations);
      window.removeEventListener('focus', loadRegistrations);
    };
  }, []);
  // === [TV2 - KẾT THÚC PHẦN THÊM MỚI] ===

  useEffect(() => {
    const loadSubmittedIds = async () => {
      const authUser = authService.getCurrentUser();
      if (!authUser?.id) {
        setSubmittedContestIds([]);
        return;
      }
      if (authService.getToken()) {
        try {
          const apiSubs = await submissionService.getMySubmissionsRaw();
          setSubmittedContestIds(
            Array.from(new Set(apiSubs.map((item) => String(item.contestId)).filter(Boolean))),
          );
          return;
        } catch {
          // Fallback sang localStorage nếu API tạm lỗi
        }
      }
      try {
        const raw = localStorage.getItem(participantStorageKey('participant_entries'));
        const parsed = raw ? (JSON.parse(raw) as Array<{ contestId?: string }>) : [];
        if (Array.isArray(parsed)) {
          setSubmittedContestIds(
            Array.from(new Set(parsed.map((item) => String(item.contestId || '')).filter(Boolean))),
          );
          return;
        }
      } catch {
        // ignore storage error
      }
      setSubmittedContestIds([]);
    };

    void loadSubmittedIds();
    const handleRefreshSubmitted = () => {
      void loadSubmittedIds();
    };
    window.addEventListener('authChanged', handleRefreshSubmitted);
    window.addEventListener('entrySubmitted', handleRefreshSubmitted);
    window.addEventListener('filmcontest:submissions-updated', handleRefreshSubmitted);
    window.addEventListener('focus', handleRefreshSubmitted);
    window.addEventListener('storage', handleRefreshSubmitted);
    return () => {
      window.removeEventListener('authChanged', handleRefreshSubmitted);
      window.removeEventListener('entrySubmitted', handleRefreshSubmitted);
      window.removeEventListener('filmcontest:submissions-updated', handleRefreshSubmitted);
      window.removeEventListener('focus', handleRefreshSubmitted);
      window.removeEventListener('storage', handleRefreshSubmitted);
    };
  }, []);

  useEffect(() => {
    const handleRegistrationChange = () => {
      try {
        const saved = localStorage.getItem(participantStorageKey('participant_registered_contests'));
        setRegisteredContestIds(saved ? JSON.parse(saved) : []);
      } catch (e) {
        console.error(e);
      }
    };
    window.addEventListener('contestRegistrationChanged', handleRegistrationChange);
    return () => window.removeEventListener('contestRegistrationChanged', handleRegistrationChange);
  }, []);

  useEffect(() => {
    const handleSync = () => {
      const authUser = authService.getCurrentUser();
      setUserName(authUser?.fullName || 'Thí sinh');
      setAvatarUrl(authUser?.avatar || authUser?.avatarUrl || null);
    };

    window.addEventListener('authChanged', handleSync);
    window.addEventListener('userNameChanged', handleSync);
    window.addEventListener('avatarChanged', handleSync);
    window.addEventListener('profileChanged', handleSync);
    window.addEventListener('participantDraftChanged', handleSync);
    window.addEventListener('storage', handleSync);

    return () => {
      window.removeEventListener('authChanged', handleSync);
      window.removeEventListener('userNameChanged', handleSync);
      window.removeEventListener('avatarChanged', handleSync);
      window.removeEventListener('profileChanged', handleSync);
      window.removeEventListener('participantDraftChanged', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  // Xử lý phím Escape để đóng mobile drawer
  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMobileMenuOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    mobileCloseButtonRef.current?.focus();
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [isMobileMenuOpen]);

  const handleToggleRegister = async (contestId: string) => {
    setRegistrationError('');
    const isAlreadyRegistered = registeredContestIds.includes(contestId);
    const currentRegStatus = registrationStatuses[contestId];
    if (currentRegStatus === 'REJECTED') {
      setRegistrationError('Đơn đăng ký cuộc thi này đã bị Ban tổ chức từ chối, không thể đăng ký lại.');
      return;
    }
    if (isAlreadyRegistered && currentRegStatus === 'APPROVED') {
      setRegistrationError('Đơn đăng ký đã được Ban tổ chức duyệt, không thể hủy đăng ký.');
      return;
    }

    const authUser = authService.getCurrentUser() as { id?: number | string } | null;
    const numericContestId = Number(contestId);

    if (isAlreadyRegistered) {
      if (authUser?.id && !Number.isNaN(numericContestId)) {
        try {
          await registrationService.cancelRegistration(numericContestId);
        } catch (err) {
          if (err instanceof Error && err.message.includes('đã được Ban tổ chức duyệt')) {
            setRegistrationStatuses((prev) => ({ ...prev, [contestId]: 'APPROVED' }));
            setRegistrationError(err.message);
            return;
          }
        }
      }
      const updated = registeredContestIds.filter((id) => id !== contestId);
      setRegisteredContestIds(updated);
      setRegistrationStatuses((prev) => {
        const next = { ...prev };
        delete next[contestId];
        return next;
      });
      localStorage.setItem(participantStorageKey('participant_registered_contests'), JSON.stringify(updated));
      localStorage.setItem(participantStorageKey('participant_registrations'), JSON.stringify(updated));
      window.dispatchEvent(new Event('contestRegistrationChanged'));
      return;
    }

    const updated = Array.from(new Set([...registeredContestIds, contestId]));
    setRegisteredContestIds(updated);
    setRegistrationStatuses((prev) => ({ ...prev, [contestId]: 'PENDING' }));
    localStorage.setItem(participantStorageKey('participant_registered_contests'), JSON.stringify(updated));
    localStorage.setItem(participantStorageKey('participant_registrations'), JSON.stringify(updated));
    window.dispatchEvent(new Event('contestRegistrationChanged'));

    if (authUser?.id && !Number.isNaN(numericContestId)) {
      try {
        const created = await registrationService.registerForContest({
          contestId: numericContestId,
          userId: String(authUser.id),
        });
        setRegistrationStatuses((prev) => ({ ...prev, [contestId]: created.status }));
        window.dispatchEvent(new Event('contestRegistrationChanged'));
        window.dispatchEvent(new Event('filmcontest:registrations-updated'));
      } catch {
        // Giữ trạng thái cục bộ nếu máy chủ tạm gián đoạn
      }
    }
  };

  const handleNavigateTab = (tab: string, contestIdToSubmit?: string) => {
    const nextContestId = tab === 'submit' ? contestIdToSubmit : undefined;
    if (tab !== activeTab || nextContestId !== preferredSubmitContestId) {
      window.history.pushState(
        { portal: 'PARTICIPANT', tab, contestId: nextContestId },
        '',
        buildParticipantHash(tab, nextContestId),
      );
    }
    setPreferredSubmitContestId(nextContestId);
    setActiveTab(tab);
    setIsMobileMenuOpen(false);
  };

  const currentMeta = PARTICIPANT_PAGE_INFO[activeTab] ?? {
    title: 'Thí sinh',
    subtitle: 'Cổng thông tin thí sinh tham gia cuộc thi',
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 md:flex">
      {/* Sidebar cố định trên máy tính (desktop) - đồng nhất kích thước w-60 và màu nền #0B356B */}
      <div className="sticky top-0 hidden h-screen w-60 shrink-0 md:block">
        <Sidebar
          activeTab={activeTab}
          setActiveTab={handleNavigateTab}
          onGoHome={onGoHome}
          userName={userName}
          avatarUrl={avatarUrl}
        />
      </div>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        {/* Topbar trên thiết bị di động */}
        <div className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 pb-3 pt-4 md:hidden">
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(true)}
            aria-label="Mở menu thí sinh"
            aria-expanded={isMobileMenuOpen}
            className="rounded-lg p-2 text-[#0B356B] transition-colors hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <Menu size={22} aria-hidden="true" />
          </button>
          <span className="flex items-center gap-2 font-semibold text-[#0B356B]">
            <Camera size={22} aria-hidden="true" />
            FilmContest
          </span>
          <span className="ml-auto text-xs font-semibold uppercase tracking-wider text-slate-500">
            Participant
          </span>
        </div>

        {/* Portal Header */}
        <PortalHeader
          title={currentMeta.title}
          subtitle={currentMeta.subtitle}
          userName={userName}
          userRole="Thí sinh"
          avatarUrl={avatarUrl}
          notifications={bellItems}
          unreadCount={unreadCount}
          onMarkAllRead={() => void notificationService.markAllRead().then(loadNotifications).catch(() => {})}
          onMarkItemRead={(id) => void notificationService.markRead(id).then(loadNotifications).catch(() => {})}
          onNotificationClick={(item) => {
            const raw = notifications.find((n) => n.id === item.id);
            const targetTab = resolveParticipantNotificationTab({
              type: raw?.type,
              title: item.title,
              content: item.content,
              message: raw?.message,
            });
            if (targetTab) {
              handleNavigateTab(targetTab);
              return true;
            }
            return false;
          }}
          onOpenProfile={() => handleNavigateTab('profile')}
          onViewAllNotifications={() => handleNavigateTab('messages')}
          onGoHome={onGoHome}
          onOpenMenu={() => setIsMobileMenuOpen(true)}
        />

        {/* Nội dung chính đồng bộ lề và max-width với Admin & Organizer */}
        <main
          id="participant-main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1700px] flex-1 p-4 outline-none sm:p-6 lg:p-8"
        >
          {activeTab === 'dashboard' && (
            <DashboardTab
              registeredCount={registeredContestIds.filter((id) => registrationStatuses[id] !== 'REJECTED').length}
              registeredIds={registeredContestIds}
              registrationStatuses={registrationStatuses}
              onToggleRegister={handleToggleRegister}
              onNavigate={handleNavigateTab}
            />
          )}

          {activeTab === 'contests' && (
            <ContestsTab
              registeredIds={registeredContestIds}
              registrationStatuses={registrationStatuses}
              submittedIds={submittedContestIds}
              onToggleRegister={handleToggleRegister}
              onNavigateSubmit={(contestId) => handleNavigateTab('submit', contestId)}
            />
          )}

          {activeTab === 'my-registrations' && (
            <ContestsTab
              registeredIds={registeredContestIds}
              registrationStatuses={registrationStatuses}
              submittedIds={submittedContestIds}
              onToggleRegister={handleToggleRegister}
              onNavigateSubmit={(contestId) => handleNavigateTab('submit', contestId)}
              filterRegisteredOnly={true}
            />
          )}

          {activeTab === 'profile' && <ProfileTab />}

          {registrationError && (activeTab === 'contests' || activeTab === 'my-registrations') && <p role="alert" className="rounded bg-red-50 p-3 text-red-700">{registrationError}</p>}
          {activeTab === 'film-roll' && <FilmRollTab />}

          {activeTab === 'submit' && (
            <SubmitEntryForm
              registeredIds={registeredContestIds}
              preferredContestId={preferredSubmitContestId}
              onSubmitSuccess={() => handleNavigateTab('my-entries')}
            />
          )}

          {activeTab === 'my-entries' && <MyEntriesList />}

          {activeTab === 'results' && <ResultsTab />}

          {activeTab === 'messages' && (
            <PortalMessagesView
              notifications={notifications}
              onReload={loadNotifications}
              canNavigateNotification={(item) => resolveParticipantNotificationTab(item) !== null}
              onNavigateNotification={(item) => {
                const targetTab = resolveParticipantNotificationTab(item);
                if (targetTab) {
                  handleNavigateTab(targetTab);
                  return true;
                }
                return false;
              }}
            />
          )}
        </main>
      </div>

      {/* Menu Drawer trên màn hình di động */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu thí sinh"
        >
          <button
            type="button"
            className="absolute inset-0 bg-slate-950/60 transition-opacity"
            onClick={() => setIsMobileMenuOpen(false)}
            aria-label="Đóng menu"
          />
          <div className="absolute inset-y-0 left-0 w-60 shadow-xl">
            <Sidebar
              activeTab={activeTab}
              setActiveTab={handleNavigateTab}
              onGoHome={onGoHome}
              userName={userName}
              avatarUrl={avatarUrl}
            />
          </div>
          <button
            ref={mobileCloseButtonRef}
            type="button"
            onClick={() => setIsMobileMenuOpen(false)}
            aria-label="Đóng menu thí sinh"
            className="absolute left-[15.5rem] top-4 rounded-full bg-white p-2 text-slate-800 shadow-md hover:bg-slate-100"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
      )}

      {celebrationItems.length > 0 && (
        <PublishedResultCelebrationModal
          items={celebrationItems}
          onClose={() => dismissCelebration(false)}
          onViewDetails={() => dismissCelebration(true)}
        />
      )}
    </div>
  );
}