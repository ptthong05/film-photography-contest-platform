import React, { useState, useEffect } from 'react';
import {
  Trophy,
  Calendar,
  Users,
  Eye,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Award,
  Disc,
  MapPin,
  Trash2,
  Check,
  Clock,
} from 'lucide-react';
import {
  getUnifiedParticipantContests,
  type ParticipantContest,
} from '../../../services/unifiedContestService';
import { isSubmissionDeadlinePassed } from '../../../services/contestSyncService';
import { ParticipantContestDetailPage } from './ParticipantContestDetailPage';
// === [TV2 - BẮT ĐẦU PHẦN THÊM MỚI] Nhập dịch vụ gọi dữ liệu thật từ máy chủ ===
import { contestService } from '../../../services/contestService';
import { formatDate } from '../../../utils/formatDate';
// === [TV2 - KẾT THÚC PHẦN THÊM MỚI] ===

export type ContestItem = ParticipantContest;

export interface ContestsTabProps {
  registeredIds?: string[];
  onToggleRegister?: (contestId: string) => void;
  onNavigateSubmit?: () => void;
  filterRegisteredOnly?: boolean;
}

export function ContestsTab({
  registeredIds = [],
  onToggleRegister,
  onNavigateSubmit,
  filterRegisteredOnly = false,
}: ContestsTabProps) {
  const [contests, setContests] = useState<ParticipantContest[]>(() =>
    getUnifiedParticipantContests()
  );
  const [selectedContest, setSelectedContest] = useState<ParticipantContest | null>(null);
  const [filterTab, setFilterTab] = useState<'Tất cả' | 'Đang diễn ra' | 'Sắp diễn ra' | 'Đã kết thúc'>('Tất cả');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // === [TV2 - BẮT ĐẦU PHẦN THÊM MỚI] Tải danh sách cuộc thi thật từ cơ sở dữ liệu ===
  useEffect(() => {
    let isMounted = true;

    const loadServerContests = () => {
      contestService
        .getContests()
        .then((serverList) => {
          if (!isMounted || !Array.isArray(serverList) || serverList.length === 0) return;

          const mapped: ParticipantContest[] = serverList.map((c, index) => {
            const statusVi: ParticipantContest['status'] =
              c.status === 'ENDED'
                ? 'Đã kết thúc'
                : c.startDate &&
                  c.endDate &&
                  new Date(c.startDate) <= new Date() &&
                  new Date() <= new Date(c.endDate)
                ? 'Đang diễn ra'
                : c.status === 'UPCOMING'
                ? 'Sắp diễn ra'
                : 'Đang diễn ra';

            const pList =
              c.prizes && c.prizes.length > 0
                ? c.prizes
                : [
                    { name: 'Giải Nhất', reward: '25.000.000 VNĐ' },
                    { name: 'Giải Nhì', reward: '12.000.000 VNĐ' },
                    { name: 'Giải Ba', reward: '6.000.000 VNĐ' },
                    { name: 'Giải Khuyến Khích', reward: '2.000.000 VNĐ' },
                  ];

            return {
              id: c.id,
              title: c.name,
              category: (c.tags && c.tags.length > 0 ? c.tags.join(' • ') : 'NHIẾP ẢNH PHIM').toUpperCase(),
              dateRange: `${formatDate(c.startDate)} - ${formatDate(c.endDate)}`,
              startDate: c.startDate,
              endDate: c.endDate,
              participantsCount: c.participantCount || 250 + index * 37,
              submissionsCount: c.submissionCount || 120 + index * 24,
              bannerUrl:
                c.image ||
                'https://images.unsplash.com/photo-1540555700478-4be289fbecef?q=85&w=1000&auto=format&fit=crop',
              status: statusVi,
              rawStatus: c.status,
              description:
                c.description ||
                'Cuộc thi nhiếp ảnh phim nhựa quy mô toàn quốc, tìm kiếm những khoảnh khắc chân thực qua cuộn phim truyền thống.',
              rules: [
                'Tác phẩm bắt buộc phải được chụp bằng máy ảnh phim truyền thống (35mm, 120mm, khổ lớn).',
                'Không chấp nhận ảnh kỹ thuật số hoặc ảnh giả lập phim qua phần mềm chỉnh sửa.',
              ],
              prizes: {
                first: pList[0]?.reward || '25.000.000 VNĐ',
                second: pList[1]?.reward || '12.000.000 VNĐ',
                third: pList[2]?.reward || '6.000.000 VNĐ',
                consolation: pList[3]?.reward || '2.000.000 VNĐ',
              },
              prizesList: pList,
              judgeNames: c.judgeNames ?? [],
              technicalRequirements:
                'Ảnh quét độ phân giải tối thiểu 300 DPI, giữ nguyên hạt phim và thông số quang học gốc.',
              judgingCriteria: [
                'Bố cục và góc nhìn nghệ thuật (25%)',
                'Xử lý ánh sáng và độ tương phản tự nhiên (25%)',
                'Nội dung thông điệp truyền tải (25%)',
                'Kỹ thuật tráng phim và độ tinh xảo hạt ảnh (25%)',
              ],
              organizer: c.organizer || 'FilmContest Studio',
            };
          });

          setContests(mapped);
        })
        .catch(() => {
          // Giữ danh sách dự phòng cục bộ nếu máy chủ chưa khởi động
        });
    };

    loadServerContests();
    window.addEventListener('filmcontest:contests-updated', loadServerContests);
    return () => {
      isMounted = false;
      window.removeEventListener('filmcontest:contests-updated', loadServerContests);
    };
  }, []);
  // === [TV2 - KẾT THÚC PHẦN THÊM MỚI] ===

  // Lắng nghe sự kiện cài đặt cuộc thi hoặc phân công thay đổi từ Organizer/Admin
  useEffect(() => {
    const refreshContests = () => {
      setContests(getUnifiedParticipantContests());
    };
    window.addEventListener('contestRegistrationChanged', refreshContests);
    window.addEventListener('assignmentChanged', refreshContests);
    window.addEventListener('storage', refreshContests);
    return () => {
      window.removeEventListener('contestRegistrationChanged', refreshContests);
      window.removeEventListener('assignmentChanged', refreshContests);
      window.removeEventListener('storage', refreshContests);
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleRegisterClick = (
    contestId: string,
    contestTitle: string,
    isReg: boolean,
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    const target = contests.find((c) => c.id === contestId);
    if (!isReg && target?.status === 'Sắp diễn ra') {
      showToast(`⚠️ Cuộc thi "${contestTitle}" sắp diễn ra, chưa mở cổng đăng ký!`);
      return;
    }
    if (onToggleRegister) {
      onToggleRegister(contestId);
      showToast(
        isReg
          ? `❌ Đã hủy đăng ký cuộc thi "${contestTitle}".`
          : `✅ Đã đăng ký thành công cuộc thi "${contestTitle}"!`
      );
    }
  };

  const baseContests = filterRegisteredOnly
    ? contests.filter((item) => registeredIds.includes(item.id))
    : contests;

  const filteredContests = baseContests.filter((item) => {
    if (filterTab === 'Tất cả') return true;
    return item.status === filterTab;
  });

  // Khi bấm xem chi tiết cuộc thi: HIỂN THỊ DẠNG TRANG (PAGE) RIÊNG BIỆT, KHÔNG DÙNG MODAL GIỮA MÀN HÌNH
  if (selectedContest) {
    const isReg = registeredIds.includes(selectedContest.id);
    return (
      <ParticipantContestDetailPage
        contest={selectedContest}
        isRegistered={isReg}
        onToggleRegister={() =>
          handleRegisterClick(selectedContest.id, selectedContest.title, isReg)
        }
        onBack={() => setSelectedContest(null)}
        onNavigateSubmit={onNavigateSubmit}
      />
    );
  }

  return (
    <div className="space-y-5 w-full pb-16 relative font-sans text-slate-900">
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-3 border border-slate-700 animate-bounce text-sm font-bold">
          <Sparkles className="w-5 h-5 text-amber-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header giới thiệu tab */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-1.5">
        <span className="text-[11px] font-semibold text-blue-600 uppercase tracking-wider bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200 inline-block">
          ● {filterRegisteredOnly ? 'QUẢN LÝ CÁC CUỘC THI CỦA BẠN' : 'NHIẾP ẢNH PHIM TRUYỀN THỐNG'}
        </span>
        <h1 className="text-xl md:text-2xl font-bold text-[#0B356B] tracking-tight">
          {filterRegisteredOnly ? 'Danh sách cuộc thi đã đăng ký' : 'Danh sách cuộc thi'}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
          {filterRegisteredOnly
            ? 'Quản lý các cuộc thi mà bạn đã tham gia đăng ký, theo dõi thời hạn và tiến hành gửi bài dự thi.'
            : 'Khám phá những cuộc thi nhiếp ảnh phim đang diễn ra, sắp diễn ra và đã kết thúc. Gửi tác phẩm dự thi và khẳng định dấu ấn sáng tạo của bạn.'}
        </p>
      </div>

      {/* Filter Tabs */}
      <div className="bg-white p-2 sm:p-2.5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-1.5 overflow-x-auto">
        {(['Tất cả', 'Đang diễn ra', 'Sắp diễn ra', 'Đã kết thúc'] as const).map((tab) => {
          const count =
            tab === 'Tất cả'
              ? baseContests.length
              : baseContests.filter((c) => c.status === tab).length;
          const isActive = filterTab === tab;

          return (
            <button
              key={tab}
              onClick={() => setFilterTab(tab)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
                isActive
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span>{tab}</span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                  isActive ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Danh sách thẻ cuộc thi */}
      {filteredContests.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-200 shadow-sm space-y-3">
          <Trophy className="w-12 h-12 text-slate-300 mx-auto" />
          <h3 className="font-bold text-slate-700 text-base">Chưa có cuộc thi nào phù hợp</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            {filterRegisteredOnly
              ? 'Bạn chưa đăng ký tham gia cuộc thi nào. Hãy chuyển sang mục "Khám phá cuộc thi" để tìm kiếm các giải đấu hấp dẫn.'
              : 'Hiện chưa có cuộc thi nào trong danh mục này. Vui lòng quay lại sau.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredContests.map((contest) => {
            const isReg = registeredIds.includes(contest.id);
            const isDeadlinePassed = isSubmissionDeadlinePassed(contest);

            return (
              <div
                key={contest.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md hover:border-blue-300 transition-all flex flex-col justify-between overflow-hidden group"
              >
                <div className="p-3.5 sm:p-4 space-y-3">
                  <div className="relative h-44 rounded-xl overflow-hidden bg-slate-100 border border-slate-100">
                    <img
                      src={contest.bannerUrl}
                      alt={contest.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider text-white shadow-xs ${
                          contest.status === 'Đang diễn ra'
                            ? 'bg-emerald-500'
                            : contest.status === 'Sắp diễn ra'
                            ? 'bg-blue-500'
                            : 'bg-slate-500'
                        }`}
                      >
                        ● {contest.status}
                      </span>
                      {isDeadlinePassed && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-600 text-white shadow-xs">
                          ⏰ Hết hạn nộp
                        </span>
                      )}
                    </div>

                    <div className="absolute top-2.5 right-2.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shadow-xs ${
                          isReg
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white/90 text-slate-700 backdrop-blur-xs'
                        }`}
                      >
                        {isReg ? 'Đã đăng ký' : 'Chưa đăng ký'}
                      </span>
                    </div>

                    <div className="absolute bottom-2 left-2 right-2 text-white text-[11px] bg-slate-900/60 backdrop-blur-xs px-2.5 py-1 rounded-lg truncate">
                      Tổ chức bởi: <strong>{contest.organizer}</strong>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider truncate">
                      {contest.category}
                    </p>
                    <h3
                      className="font-bold text-slate-900 text-sm sm:text-base truncate"
                      title={contest.title}
                    >
                      {contest.title}
                    </h3>
                    <p className="text-[11px] text-slate-500 font-medium flex items-center gap-1.5 truncate">
                      <span>📅 {contest.dateRange}</span>
                      <span>•</span>
                      <span>👥 {contest.participantsCount} tham gia</span>
                    </p>
                    <p className="text-xs text-slate-600 line-clamp-2 pt-0.5 leading-relaxed">
                      {contest.description}
                    </p>
                  </div>
                </div>

                <div className="p-3.5 sm:p-4 pt-0 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedContest(contest)}
                    className="w-full py-2 px-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs rounded-lg transition cursor-pointer flex items-center justify-center gap-1 active:scale-95 shadow-xs"
                  >
                    <Eye className="w-3.5 h-3.5" /> Chi tiết
                  </button>

                  {contest.status === 'Đã kết thúc' ? (
                    <button
                      type="button"
                      onClick={() => setSelectedContest(contest)}
                      className="w-full py-2 px-2 bg-slate-100 text-slate-400 font-semibold text-xs rounded-lg cursor-default flex items-center justify-center gap-1"
                    >
                      Đã kết thúc
                    </button>
                  ) : contest.status === 'Sắp diễn ra' ? (
                    <button
                      type="button"
                      disabled
                      title="Cuộc thi sắp diễn ra, chưa đến thời gian mở đăng ký"
                      className="w-full py-2 px-2 bg-slate-100 text-slate-400 border border-slate-200 font-semibold text-xs rounded-lg cursor-not-allowed flex items-center justify-center gap-1 shadow-xs"
                    >
                      <Clock className="w-3.5 h-3.5" /> Chưa mở đăng ký
                    </button>
                  ) : isReg ? (
                    <button
                      type="button"
                      onClick={(e) => handleRegisterClick(contest.id, contest.title, true, e)}
                      className="w-full py-2 px-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold text-xs rounded-lg transition cursor-pointer flex items-center justify-center gap-1 active:scale-95 shadow-xs"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Hủy đăng ký
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => handleRegisterClick(contest.id, contest.title, false, e)}
                      className="w-full py-2 px-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-lg transition cursor-pointer flex items-center justify-center gap-1 active:scale-95 shadow-xs"
                    >
                      <Check className="w-3.5 h-3.5" /> Đăng ký
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}