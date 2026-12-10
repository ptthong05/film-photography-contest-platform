import React, { useState, useEffect } from 'react';
import {
  Trophy,
  BookOpen,
  Clock,
  Image as ImageIcon,
  Sparkles,
  Bell,
  X,
  FileText,
  ShieldCheck,
  Disc,
  Award,
  Check,
  Trash2
} from 'lucide-react';
import {
  toParticipantContest,
  type ParticipantContest,
} from '../../../services/unifiedContestService';
import { authService } from '../../../services/authService';
import { contestService } from '../../../services/contestService';
import { submissionService } from '../../../services/submissionService';
import { API_BASE_URL } from '../../../services/apiConfig';
import type { AiAnalysisResult } from '../../../types/aiAnalysis';
import { participantStorageKey } from '../../../utils/participantStorage';
import { ParticipantContestDetailPage } from './ParticipantContestDetailPage';

export type ContestItem = ParticipantContest;

interface StoredDashboardEntryItem {
  id?: string;
  title?: string;
  contestTitle?: string;
  photoUrl?: string;
  imageUrl?: string;
  submittedAt?: string;
  status?: string;
}

interface DashboardEntryPreview {
  id: string;
  title: string;
  contestTitle?: string;
  photoUrl: string;
  submittedAt?: string;
  statusLabel: 'Đang chờ duyệt' | 'Đã duyệt' | 'Từ chối' | 'Đã chấm';
  isFromApi: boolean;
}

const FALLBACK_PREVIEW_IMAGE = 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&q=80';

function resolveDashboardImage(url?: string | null): string {
  if (!url) return FALLBACK_PREVIEW_IMAGE;
  if (url.startsWith('/api/')) {
    return `${API_BASE_URL.replace(/\/api\/?$/, '')}${url}`;
  }
  return url;
}

function normalizeDashboardStatus(status?: string): DashboardEntryPreview['statusLabel'] {
  if (status === 'VERIFIED' || status === 'Đã duyệt') return 'Đã duyệt';
  if (status === 'REJECTED' || status === 'Từ chối') return 'Từ chối';
  if (status === 'Đã chấm') return 'Đã chấm';
  return 'Đang chờ duyệt';
}

import type { RegistrationStatus } from '../../../services/registrationService';

export interface DashboardTabProps {
  registeredCount?: number;
  registeredIds?: string[];
  registrationStatuses?: Record<string, RegistrationStatus>;
  onNavigate?: (tab: string, filter?: string) => void;
  onToggleRegister?: (contestId: string) => void;
}

export function DashboardTab({
  registeredCount = 0,
  registeredIds = [],
  registrationStatuses = {},
  onNavigate,
  onToggleRegister,
}: DashboardTabProps) {
  const [userName, setUserName] = useState(() => authService.getCurrentUser()?.fullName || 'Thí sinh');
  const [totalEntriesCount, setTotalEntriesCount] = useState(0);
  const [pendingEntriesCount, setPendingEntriesCount] = useState(0);
  const [recentEntries, setRecentEntries] = useState<DashboardEntryPreview[]>([]);
  const [latestAiAnalysis, setLatestAiAnalysis] = useState<AiAnalysisResult | null>(null);
  const [contests, setContests] = useState<ParticipantContest[]>([]);
  const [selectedContest, setSelectedContest] = useState<ParticipantContest | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleRegisterClick = (contestId: string, contestTitle: string, isReg: boolean, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (registrationStatuses[contestId] === 'REJECTED') {
      showToast('⛔ Đơn đăng ký cuộc thi này đã bị từ chối, không thể đăng ký lại.');
      return;
    }
    if (onToggleRegister && registrationStatuses[contestId] === 'APPROVED') {
      showToast('ℹ️ Đơn đăng ký đã được Ban tổ chức duyệt, không thể hủy.');
      return;
    }
    const target = contests.find((c) => c.id === contestId);
    if (!isReg && (target?.status === 'Sắp diễn ra' || target?.rawStatus === 'UPCOMING')) {
      showToast(`⚠️ Cuộc thi "${contestTitle}" sắp diễn ra, chưa mở đăng ký!`);
      return;
    }
    if (onToggleRegister) {
      onToggleRegister(contestId);
      showToast(isReg ? `❌ Đã hủy đăng ký cuộc thi "${contestTitle}".` : `✅ Đã đăng ký thành công cuộc thi "${contestTitle}"!`);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const readLocalScopedCounts = () => {
      try {
        const savedEntries = localStorage.getItem(participantStorageKey('participant_entries'));
        if (savedEntries) {
          const parsedEntries: StoredDashboardEntryItem[] = JSON.parse(savedEntries);
          if (Array.isArray(parsedEntries)) {
            if (!cancelled) {
              setTotalEntriesCount(parsedEntries.length);
              const mapped: DashboardEntryPreview[] = parsedEntries.map((item, idx) => ({
                id: item.id || `local-${idx}`,
                title: item.title || 'Bài dự thi',
                contestTitle: item.contestTitle,
                photoUrl: resolveDashboardImage(item.photoUrl || item.imageUrl),
                submittedAt: item.submittedAt,
                statusLabel: normalizeDashboardStatus(item.status),
                isFromApi: false,
              }));
              setRecentEntries(mapped);
              setLatestAiAnalysis(null);
              const pendingCount = mapped.filter((item) => item.statusLabel === 'Đang chờ duyệt').length;
              setPendingEntriesCount(pendingCount);
            }
            return;
          }
        }
        const savedCount = localStorage.getItem(participantStorageKey('participant_total_entries_count'));
        if (!cancelled) {
          setTotalEntriesCount(savedCount ? Math.max(0, parseInt(savedCount, 10) || 0) : 0);
          setPendingEntriesCount(0);
          setRecentEntries([]);
          setLatestAiAnalysis(null);
        }
      } catch {
        if (!cancelled) {
          setTotalEntriesCount(0);
          setPendingEntriesCount(0);
          setRecentEntries([]);
          setLatestAiAnalysis(null);
        }
      }
    };

    const updateDashboardData = async () => {
      try {
        const currentUser = authService.getCurrentUser();
        const savedName = localStorage.getItem(participantStorageKey('participant_user_name'));
        const savedProfile = localStorage.getItem(participantStorageKey('participant_profile'));
        const parsedProfile = savedProfile ? (JSON.parse(savedProfile) as { name?: string }) : null;
        if (!cancelled) {
          setUserName(currentUser?.fullName || savedName || parsedProfile?.name || 'Thí sinh');
        }
        try {
          const apiContests = await contestService.getContests();
          if (!cancelled) {
            setContests(apiContests.map(toParticipantContest));
          }
        } catch {
          if (!cancelled) setContests([]);
        }

        if (authService.getToken()) {
          try {
            const apiList = await submissionService.getMySubmissionsRaw();
            const mapped: DashboardEntryPreview[] = apiList.map((item) => ({
              id: item.id,
              title: item.title,
              contestTitle: item.contestTitle || undefined,
              photoUrl: resolveDashboardImage(item.imageUrls?.[0] || item.thumbnailUrls?.[0]),
              submittedAt: item.submittedAt ? item.submittedAt.slice(0, 10) : undefined,
              statusLabel: normalizeDashboardStatus(item.status),
              isFromApi: true,
            }));
            if (!cancelled) {
              setTotalEntriesCount(mapped.length);
              setPendingEntriesCount(mapped.filter((item) => item.statusLabel === 'Đang chờ duyệt').length);
              setRecentEntries(mapped);
            }
            if (mapped.length > 0) {
              const analysis = await submissionService.getAiAnalysis(mapped[0].id).catch(() => null);
              if (!cancelled) setLatestAiAnalysis(analysis);
            } else if (!cancelled) {
              setLatestAiAnalysis(null);
            }
            return;
          } catch {
            // Fallback về storage theo userId nếu backend TV3 chưa bật
          }
        }

        readLocalScopedCounts();
      } catch {
        readLocalScopedCounts();
      }
    };

    void updateDashboardData();
    const onSync = () => {
      void updateDashboardData();
    };
    window.addEventListener('authChanged', onSync);
    window.addEventListener('userNameChanged', onSync);
    window.addEventListener('entrySubmitted', onSync);
    window.addEventListener('filmcontest:submissions-updated', onSync);
    window.addEventListener('storage', onSync);
    window.addEventListener('filmcontest:contests-updated', onSync);

    return () => {
      cancelled = true;
      window.removeEventListener('authChanged', onSync);
      window.removeEventListener('userNameChanged', onSync);
      window.removeEventListener('entrySubmitted', onSync);
      window.removeEventListener('filmcontest:submissions-updated', onSync);
      window.removeEventListener('storage', onSync);
      window.removeEventListener('filmcontest:contests-updated', onSync);
    };
  }, []);

  if (selectedContest) {
    const isReg = registeredIds.includes(selectedContest.id);
    return (
      <ParticipantContestDetailPage
        contest={selectedContest}
        isRegistered={isReg}
        registrationStatus={registrationStatuses[selectedContest.id]}
        onToggleRegister={() =>
          handleRegisterClick(selectedContest.id, selectedContest.title, isReg)
        }
        onBack={() => setSelectedContest(null)}
        onNavigateSubmit={() => onNavigate && onNavigate('submit')}
      />
    );
  }

  return (
    <div className="space-y-5 w-full pb-16 font-sans text-slate-900 relative">
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-3 border border-slate-700 animate-bounce text-sm font-bold">
          <Sparkles className="w-5 h-5 text-amber-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="bg-gradient-to-r from-[#0B356B] via-blue-700 to-indigo-800 rounded-2xl p-5 sm:p-6 text-white shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4 relative overflow-hidden">
        <div className="space-y-1.5 z-10 max-w-3xl">
          <span className="text-[11px] font-semibold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full border border-white/30 backdrop-blur-md inline-block">
            ● PARTICIPANT PORTAL • QUẢN LÝ THI NHIẾP ẢNH PHIM
          </span>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-white">
            Xin chào, {userName}! 👋
          </h1>
          <p className="text-xs sm:text-sm text-blue-100 font-normal leading-relaxed">
            Cùng khám phá các cuộc thi nhiếp ảnh phim độc bản, quản lý cuộn phim và lưu giữ những khoảnh khắc tuyệt vời nhất của bạn.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 z-10">
          <button
            onClick={() => onNavigate && onNavigate('contests', 'Đang diễn ra')}
            className="px-4 py-2 bg-white hover:bg-blue-50 text-[#0B356B] font-semibold text-xs rounded-xl shadow-sm transition cursor-pointer flex items-center gap-1.5 active:scale-95"
          >
            Xem Cuộc Thi →
          </button>
          <button
            onClick={() => onNavigate && onNavigate('film-roll')}
            className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs rounded-xl border border-white/30 backdrop-blur-md transition cursor-pointer active:scale-95"
          >
            Quản Lý Film Roll
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          onClick={() => onNavigate && onNavigate('contests', 'Đang diễn ra')}
          className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs hover:border-emerald-400 hover:shadow-md transition cursor-pointer flex justify-between items-center group"
        >
          <div className="space-y-1">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">CUỘC THI ĐANG MỞ</p>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-[#0B356B]">
                {contests.filter((c) => c.status === 'Đang diễn ra').length}
              </span>
              <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                / {contests.length} cuộc thi
              </span>
            </div>
            <p className="text-[10px] font-semibold text-emerald-600">🔥 +1 Mới cập nhật tuần này</p>
          </div>
          <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-lg flex items-center justify-center border border-emerald-200 flex-shrink-0 group-hover:scale-105 transition">
            <Trophy className="w-5 h-5" />
          </div>
        </div>

        <div
          onClick={() => onNavigate && onNavigate('my-registrations')}
          className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs hover:border-blue-400 hover:shadow-md transition cursor-pointer flex justify-between items-center group"
        >
          <div className="space-y-1">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">ĐÃ ĐĂNG KÝ</p>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-[#0B356B]">{registeredCount}</span>
              <span className="text-[10px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">Hoàn tất</span>
            </div>
            <p className="text-[10px] font-semibold text-blue-600">
              {registeredCount > 0 ? '✔ Đang tham gia tích cực' : 'Chưa đăng ký cuộc thi nào'}
            </p>
          </div>
          <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center border border-blue-200 flex-shrink-0 group-hover:scale-105 transition">
            <BookOpen className="w-5 h-5" />
          </div>
        </div>

        <div
          onClick={() => onNavigate && onNavigate('my-entries', 'pending')}
          className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs hover:border-amber-400 hover:shadow-md transition cursor-pointer flex justify-between items-center group"
        >
          <div className="space-y-1">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">ĐANG CHỜ DUYỆT</p>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-[#0B356B]">{pendingEntriesCount}</span>
              <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">Bài chờ duyệt</span>
            </div>
            <p className="text-[10px] font-semibold text-amber-600">
              {pendingEntriesCount > 0 ? '🕒 Hệ thống AI đang quét' : '✔ Không có bài chờ duyệt'}
            </p>
          </div>
          <div className="w-10 h-10 bg-amber-50 text-amber-600 rounded-lg flex items-center justify-center border border-amber-200 flex-shrink-0 group-hover:scale-105 transition">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div
          onClick={() => onNavigate && onNavigate('my-entries', 'all')}
          className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs hover:border-indigo-400 hover:shadow-md transition cursor-pointer flex justify-between items-center group"
        >
          <div className="space-y-1">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">TỔNG BÀI DỰ THI</p>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-[#0B356B]">{totalEntriesCount}</span>
              <span className="text-[10px] font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200">Tác phẩm</span>
            </div>
            <p className="text-[10px] font-semibold text-indigo-600">🛡 Đồng bộ từ thư viện bài nộp</p>
          </div>
          <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-lg flex items-center justify-center border border-indigo-200 flex-shrink-0 group-hover:scale-105 transition">
            <ImageIcon className="w-5 h-5" />
          </div>
        </div>
      </div>

      <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex justify-between items-center border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">Cuộc thi đang mở</h2>
          </div>
          <button
            onClick={() => onNavigate && onNavigate('contests', 'Đang diễn ra')}
            className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
          >
            Xem tất cả ({contests.length} cuộc thi) →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {contests.slice(0, 3).map((contest) => (
            <div key={contest.id} className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs hover:border-blue-400 transition flex flex-col justify-between">
              <div className="space-y-3 p-3.5 sm:p-4">
                <div className="relative h-36 rounded-lg overflow-hidden bg-slate-100">
                  <img
                    src={contest.bannerUrl}
                    alt={contest.title}
                    className="w-full h-full object-cover"
                  />
                  <span className={`absolute top-2 left-2 px-2.5 py-0.5 text-[10px] font-bold rounded-md shadow-md text-white ${
                    contest.status === 'Đang diễn ra' ? 'bg-emerald-500' : 'bg-blue-500'
                  }`}>
                    ● {contest.status}
                  </span>
                </div>
                <div className="space-y-0.5">
                  <p className="text-[10px] font-bold text-blue-600 uppercase truncate">{contest.category}</p>
                  <h3 className="font-bold text-slate-900 text-sm truncate">{contest.title}</h3>
                  <p className="text-[11px] text-slate-400 font-medium">📅 {contest.dateRange}</p>
                </div>
              </div>
              <div className="p-3.5 sm:p-4 pt-0">
                <button
                  onClick={() => setSelectedContest(contest)}
                  className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-lg transition cursor-pointer shadow-xs active:scale-95"
                >
                  Xem chi tiết
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex justify-between items-center border-b border-slate-100 pb-2.5">
            <h3 className="font-bold text-slate-900 text-xs sm:text-sm">Trạng thái bài dự thi</h3>
            <button onClick={() => onNavigate && onNavigate('my-entries')} className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer">Xem tất cả</button>
          </div>
          {recentEntries.length > 0 ? (
            <div className="space-y-2">
              {recentEntries.slice(0, 2).map((entry) => {
                const badgeClass =
                  entry.statusLabel === 'Đã duyệt' || entry.statusLabel === 'Đã chấm'
                    ? 'bg-emerald-100 text-emerald-800'
                    : entry.statusLabel === 'Từ chối'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-amber-100 text-amber-800';
                return (
                  <div key={entry.id} className="flex items-center gap-3 p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                    <img
                      src={entry.photoUrl}
                      alt={entry.title}
                      className="w-11 h-11 rounded-lg object-cover shrink-0"
                    />
                    <div className="space-y-0.5 min-w-0">
                      <h4 className="font-semibold text-xs text-slate-900 truncate">{entry.title}</h4>
                      <span className={`inline-block px-2 py-0.5 font-semibold text-[10px] rounded-full ${badgeClass}`}>
                        ● {entry.statusLabel}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-3 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-center space-y-1.5">
              <p className="text-xs font-medium text-slate-600">Bạn chưa có bài dự thi nào.</p>
              <button
                onClick={() => onNavigate && onNavigate('submit')}
                className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
              >
                Nộp bài ngay →
              </button>
            </div>
          )}
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <Sparkles className="w-3.5 h-3.5 text-purple-600" />
            <h3 className="font-bold text-slate-900 text-xs sm:text-sm">AI Module Kiểm Tra & Xác Thực</h3>
          </div>
          {recentEntries.length === 0 ? (
            <div className="p-3 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-center">
              <p className="text-xs text-slate-500">Chưa có bài nộp để AI kiểm tra trùng lặp và tính xác thực.</p>
            </div>
          ) : latestAiAnalysis ? (
            <div className="space-y-2 text-xs font-medium">
              <div className="flex justify-between items-center p-2 bg-slate-50 rounded-lg gap-2">
                <span className="text-slate-600 text-xs">Duplicate check</span>
                <span className={`font-bold text-xs ${latestAiAnalysis.possibleDuplicate ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {latestAiAnalysis.status === 'COMPLETED'
                    ? latestAiAnalysis.possibleDuplicate
                      ? `⚠ Nghi trùng (${((latestAiAnalysis.similarityScore ?? 0) * 100).toFixed(1)}%)`
                      : `✔ Hợp lệ (${((latestAiAnalysis.similarityScore ?? 0) * 100).toFixed(1)}%)`
                    : latestAiAnalysis.status === 'ERROR'
                      ? '⚠ Chờ xác minh thủ công'
                      : '⏳ Đang quét...'}
                </span>
              </div>
              <div className="flex justify-between items-center p-2 bg-slate-50 rounded-lg gap-2">
                <span className="text-slate-600 text-xs">AI-generated detection</span>
                <span className={`font-bold text-xs ${latestAiAnalysis.aiGeneratedFlag ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {latestAiAnalysis.status === 'COMPLETED'
                    ? latestAiAnalysis.aiGeneratedFlag
                      ? '⚠ Cần đối chiếu âm bản'
                      : '✔ Hoàn tất'
                    : latestAiAnalysis.status === 'ERROR'
                      ? '⚠ Chờ xác minh thủ công'
                      : '⏳ Đang quét...'}
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-2 text-xs font-medium">
              <div className="flex justify-between items-center p-2 bg-slate-50 rounded-lg">
                <span className="text-slate-600 text-xs">Duplicate check</span>
                <span className="text-slate-500 font-semibold text-xs">⏳ Chưa có dữ liệu AI</span>
              </div>
              <div className="flex justify-between items-center p-2 bg-slate-50 rounded-lg">
                <span className="text-slate-600 text-xs">AI-generated detection</span>
                <span className="text-slate-500 font-semibold text-xs">⏳ Chưa có dữ liệu AI</span>
              </div>
            </div>
          )}
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <Bell className="w-3.5 h-3.5 text-blue-600" />
            <h3 className="font-bold text-slate-900 text-xs sm:text-sm">Thông Báo Hệ Thống</h3>
          </div>
          <div className="space-y-2.5 text-xs">
            {contests.filter((c) => c.status === 'Đang diễn ra').slice(0, 1).map((openContest) => (
              <div key={openContest.id} className="space-y-0.5">
                <p className="font-medium text-slate-800 text-xs">● Cuộc thi {openContest.title} đang mở nhận bài.</p>
                <p className="text-[10px] text-slate-400">{openContest.dateRange}</p>
              </div>
            ))}
            {recentEntries.length > 0 ? (
              <div className="space-y-0.5">
                <p className="font-medium text-slate-800 text-xs">
                  ● Bài "{recentEntries[0].title}" đang ở trạng thái: {recentEntries[0].statusLabel}.
                </p>
                {recentEntries[0].submittedAt && (
                  <p className="text-[10px] text-slate-400">Ngày nộp: {recentEntries[0].submittedAt}</p>
                )}
              </div>
            ) : (
              <div className="space-y-0.5">
                <p className="font-medium text-slate-700 text-xs">
                  ● Chào mừng {userName}! Bạn hiện có {registeredCount} cuộc thi đã đăng ký.
                </p>
                <p className="text-[10px] text-slate-400">Cập nhật theo tài khoản của bạn</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}