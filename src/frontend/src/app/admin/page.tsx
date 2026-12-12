import { useEffect, useState } from 'react';
import { AdminLayout } from './components/AdminLayout';
import type { AdminView } from './components/AdminSidebar';
import { DashboardView } from './views/DashboardView';
import { UsersView } from './views/UsersView';
import { ContestsView } from './views/ContestsView';
import { SubmissionsView } from './views/SubmissionsView';
import { EventsView } from './views/EventsView';
import { ArchiveView } from './views/ArchiveView';
import { AiSettingsView } from './views/AiSettingsView';
import { SettingsView } from './views/SettingsView';
import { LogsView } from './views/LogsView';
import { ProfileView, readAdminDemoProfile } from './views/ProfileView';
import { contestService } from '../../services/contestService';
import type { Contest } from '../../types/contest';

const ADMIN_VIEW_KEY = 'admin_active_view';
const ADMIN_CONTEST_ID_KEY = 'admin_selected_contest_id';
const VALID_ADMIN_VIEWS: AdminView[] = ['dashboard', 'users', 'contests', 'submissions', 'events', 'archive', 'ai-settings', 'settings', 'logs', 'profile'];

function buildAdminHash(view: AdminView, contestId: string | null): string {
  if (view === 'dashboard' && !contestId) return '#/admin';
  const params = new URLSearchParams();
  if (view !== 'dashboard') params.set('view', view);
  if (contestId) params.set('contestId', contestId);
  const qs = params.toString();
  return qs ? `#/admin?${qs}` : '#/admin';
}

function parseAdminStateFromHash(): { view: AdminView; contestId: string | null } | null {
  if (typeof window === 'undefined') return null;
  const raw = window.location.hash;
  if (!raw.toLowerCase().startsWith('#/admin')) return null;
  const qIdx = raw.indexOf('?');
  if (qIdx === -1) return { view: 'dashboard', contestId: null };
  const params = new URLSearchParams(raw.slice(qIdx + 1));
  const rawView = params.get('view') as AdminView | null;
  const view = rawView && VALID_ADMIN_VIEWS.includes(rawView) ? rawView : 'dashboard';
  const contestId = params.get('contestId') || null;
  return { view, contestId };
}

/** Trang chính dành riêng cho Admin; hỗ trợ lịch sử Back trình duyệt từng màn hình. */
export default function AdminPage() {
  const initialFromHash = parseAdminStateFromHash();
  const [activeView, setActiveView] = useState<AdminView>(() => {
    if (initialFromHash) return initialFromHash.view;
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(ADMIN_VIEW_KEY) as AdminView | null;
      if (saved && VALID_ADMIN_VIEWS.includes(saved)) {
        return saved;
      }
    }
    return 'dashboard';
  });
  const [adminName, setAdminName] = useState(() => readAdminDemoProfile().fullName);
  const [selectedContestId, setSelectedContestId] = useState<string | null>(() => {
    if (initialFromHash) return initialFromHash.contestId;
    if (typeof window !== 'undefined') {
      return localStorage.getItem(ADMIN_CONTEST_ID_KEY) || null;
    }
    return null;
  });

  const [selectedContest, setSelectedContest] = useState<Contest | null>(null);

  useEffect(() => {
    const initialState = { portal: 'ADMIN', view: activeView, contestId: selectedContestId };
    window.history.replaceState(initialState, '', buildAdminHash(activeView, selectedContestId));

    const handlePopState = (event: PopStateEvent) => {
      if (!window.location.hash.toLowerCase().startsWith('#/admin')) return;
      const state = event.state as { portal?: string; view?: AdminView; contestId?: string | null } | null;
      const next = state?.portal === 'ADMIN' && state.view && VALID_ADMIN_VIEWS.includes(state.view)
        ? { view: state.view, contestId: state.contestId ?? null }
        : parseAdminStateFromHash() ?? { view: 'dashboard' as AdminView, contestId: null };
      setActiveView(next.view);
      setSelectedContestId(next.contestId);
      try {
        localStorage.setItem(ADMIN_VIEW_KEY, next.view);
        if (next.contestId) localStorage.setItem(ADMIN_CONTEST_ID_KEY, next.contestId);
        else localStorage.removeItem(ADMIN_CONTEST_ID_KEY);
      } catch {}
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    let active = true;
    if (activeView === 'contests' && selectedContestId) {
      contestService.getContestById(selectedContestId)
        .then((c) => {
          if (active) setSelectedContest(c);
        })
        .catch(() => {
          if (active) setSelectedContest(null);
        });
    } else {
      setSelectedContest(null);
    }
    return () => {
      active = false;
    };
  }, [activeView, selectedContestId]);

  const handleNavigate = (view: AdminView) => {
    const nextContestId = view === 'contests' ? null : selectedContestId;
    if (view !== activeView || (view === 'contests' && selectedContestId !== null)) {
      window.history.pushState(
        { portal: 'ADMIN', view, contestId: nextContestId },
        '',
        buildAdminHash(view, nextContestId),
      );
    }
    setActiveView(view);
    try {
      localStorage.setItem(ADMIN_VIEW_KEY, view);
    } catch {}
    if (view === 'contests') {
      setSelectedContestId(null);
      try {
        localStorage.removeItem(ADMIN_CONTEST_ID_KEY);
      } catch {}
    }
  };

  const handleSelectContestId = (id: string | null) => {
    if (id !== selectedContestId) {
      window.history.pushState(
        { portal: 'ADMIN', view: 'contests', contestId: id },
        '',
        buildAdminHash('contests', id),
      );
    }
    setSelectedContestId(id);
    try {
      if (id) {
        localStorage.setItem(ADMIN_CONTEST_ID_KEY, id);
      } else {
        localStorage.removeItem(ADMIN_CONTEST_ID_KEY);
      }
    } catch {}
  };

  return (
    <AdminLayout
      activeView={activeView}
      onNavigate={handleNavigate}
      adminName={adminName}
      overrideTitle={
        selectedContest
          ? `3. Quản lý cuộc thi · ${selectedContest.title}`
          : undefined
      }
      overrideDescription={
        selectedContest
          ? `Mã: ${selectedContest.id} · Giám sát chi tiết thông tin, mốc thời gian, giải thưởng và hội đồng giám khảo`
          : undefined
      }
    >
      {activeView === 'dashboard' ? (
        <DashboardView onNavigate={handleNavigate} />
      ) : activeView === 'users' ? (
        <UsersView />
      ) : activeView === 'contests' ? (
        <ContestsView
          onNavigate={handleNavigate}
          selectedContestId={selectedContestId}
          onSelectContestId={handleSelectContestId}
        />
      ) : activeView === 'submissions' ? (
        <SubmissionsView />
      ) : activeView === 'events' ? (
        <EventsView />
      ) : activeView === 'archive' ? (
        <ArchiveView />
      ) : activeView === 'ai-settings' ? (
        <AiSettingsView />
      ) : activeView === 'settings' ? (
        <SettingsView />
      ) : activeView === 'logs' ? (
        <LogsView />
      ) : (
        <ProfileView onNameSaved={setAdminName} />
      )}
    </AdminLayout>
  );
}
