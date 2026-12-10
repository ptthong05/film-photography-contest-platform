import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Camera, Menu, X } from 'lucide-react';
import { PortalHeader } from '../../components/PortalHeader';
import { Sidebar } from './components/Sidebar';
import { DashboardTab } from './components/DashboardTab';
import { ContestsTab } from './components/ContestsTab';
import { ProfileTab } from './components/ProfileTab';
import { FilmRollTab } from './components/FilmRollTab';
import { SubmitEntryForm } from './components/SubmitEntryForm';
import { MyEntriesList } from './components/MyEntriesList';
import { ResultsTab } from './components/ResultsTab';
import { authService } from '../../services/authService';
import {
  notificationService,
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
  profile: {
    title: 'Hồ sơ cá nhân',
    subtitle: 'Quản lý thông tin tài khoản thí sinh và sở thích',
  },
};

const PARTICIPANT_TAB_KEY = 'participant_active_tab';

export default function ParticipantPage({ onGoHome }: ParticipantPageProps) {
  const [activeTab, setActiveTabState] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(PARTICIPANT_TAB_KEY);
      const valid = ['dashboard', 'contests', 'my-registrations', 'profile', 'film-roll', 'submit', 'my-entries', 'results'];
      if (saved && valid.includes(saved)) return saved;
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
    const onRefresh = () => {
      void loadNotifications();
    };
    const timer = window.setInterval(onRefresh, 30000);
    window.addEventListener('notificationsChanged', onRefresh);
    window.addEventListener('authChanged', onRefresh);
    window.addEventListener('focus', onRefresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('notificationsChanged', onRefresh);
      window.removeEventListener('authChanged', onRefresh);
      window.removeEventListener('focus', onRefresh);
    };
  }, [loadNotifications]);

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
  const [preferredSubmitContestId, setPreferredSubmitContestId] = useState<string | undefined>(undefined);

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
    setPreferredSubmitContestId(tab === 'submit' ? contestIdToSubmit : undefined);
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
          setActiveTab={setActiveTab}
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
          onOpenProfile={() => setActiveTab('profile')}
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
    </div>
  );
}