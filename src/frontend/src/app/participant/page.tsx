import React, { useState, useEffect, useRef } from 'react';
import { Camera, Menu, X } from 'lucide-react';
import { PortalHeader } from '../../components/PortalHeader';
import { Sidebar } from './components/Sidebar';
import { DashboardTab } from './components/DashboardTab';
import { ContestsTab } from './components/ContestsTab';
import { ProfileTab } from './components/ProfileTab';
import { PortfolioTab } from './components/PortfolioTab';
import { FilmRollTab } from './components/FilmRollTab';
import { SubmitEntryForm } from './components/SubmitEntryForm';
import { MyEntriesList } from './components/MyEntriesList';
import { ResultsTab } from './components/ResultsTab';
import { authService } from '../../services/authService';
// === [TV2 - BẮT ĐẦU PHẦN THÊM MỚI] Nhập dịch vụ đăng ký cuộc thi thật ===
import { registrationService } from '../../services/registrationService';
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
  portfolio: { title: 'Portfolio', subtitle: 'Quản lý bộ sưu tập ảnh phim' },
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
      const valid = ['dashboard', 'contests', 'my-registrations', 'profile', 'film-roll', 'portfolio', 'submit', 'my-entries', 'results'];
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

  const [registeredContestIds, setRegisteredContestIds] = useState<string[]>([]);
  const [registrationError, setRegistrationError] = useState('');
  const registrationPending = useRef(new Set<string>());

  useEffect(() => {
    const user = authService.getCurrentUser();
    if (!user?.id) return;
    let active = true;
    registrationService.getRegistrationsByUser(user.id)
      .then(items => {
        if (active) setRegisteredContestIds(items.filter(item => item.status !== 'REJECTED').map(item => String(item.contestId)));
      })
      .catch(err => { if (active) setRegistrationError(err.message); });
    return () => { active = false; };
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
    const user = authService.getCurrentUser();
    const id = Number(contestId);
    if (!user?.id || !Number.isSafeInteger(id) || id < 1) {
      setRegistrationError('Hãy chọn cuộc thi đang có trên máy chủ.');
      return;
    }
    if (registeredContestIds.includes(contestId)) {
      setRegistrationError('Đăng ký đã lưu. Hiện chưa có chức năng hủy đăng ký.');
      return;
    }
    if (registrationPending.current.has(contestId)) return;
    registrationPending.current.add(contestId);
    setRegistrationError('');
    try {
      await registrationService.registerForContest({contestId:id,userId:user.id});
      setRegisteredContestIds(ids=>Array.from(new Set([...ids,contestId])));
      window.dispatchEvent(new Event('contestRegistrationChanged'));
    } catch (err) {
      setRegistrationError(err instanceof Error ? err.message : 'Đăng ký chưa được lưu.');
    } finally {
      registrationPending.current.delete(contestId);
    }
  };

  const handleNavigateTab = (tab: string) => {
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
          unreadCount={2}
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
              registeredCount={registeredContestIds.length}
              onNavigate={handleNavigateTab}
            />
          )}

          {activeTab === 'contests' && (
            <ContestsTab
              registeredIds={registeredContestIds}
              onToggleRegister={handleToggleRegister}
              onNavigateSubmit={() => handleNavigateTab('submit')}
            />
          )}

          {activeTab === 'my-registrations' && (
            <ContestsTab
              registeredIds={registeredContestIds}
              onToggleRegister={handleToggleRegister}
              onNavigateSubmit={() => handleNavigateTab('submit')}
              filterRegisteredOnly={true}
            />
          )}

          {activeTab === 'profile' && <ProfileTab />}

          {registrationError && (activeTab === 'contests' || activeTab === 'my-registrations') && <p role="alert" className="rounded bg-red-50 p-3 text-red-700">{registrationError}</p>}
          {activeTab === 'film-roll' && <FilmRollTab />}
          {activeTab === 'portfolio' && <PortfolioTab />}

          {activeTab === 'submit' && (
            <SubmitEntryForm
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