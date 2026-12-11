import { useState, useEffect, useCallback, useMemo } from "react";
import { PortalHeader } from "../../../components/PortalHeader";
import type { OrganizerView } from "../../../types/organizer";
import { readOrganizerProfile } from "../../../services/profileService";
import { authService } from "../../../services/authService";
import {
  notificationService,
  resolveOrganizerNotificationView,
  toBellNotificationItem,
  type UserNotification,
} from "../../../services/notificationService";

export const ORGANIZER_PAGE_INFO: Record<OrganizerView, { title: string; description: string }> = {
  OVERVIEW: {
    title: "1. Tổng quan",
    description: "Theo dõi nhanh cuộc thi, thí sinh, bài dự thi và giám khảo",
  },
  CONTESTS: {
    title: "2. Quản lý cuộc thi",
    description: "Tổ chức, thiết lập và giám sát các cuộc thi nhiếp ảnh phim",
  },
  PARTICIPANTS: {
    title: "3. Quản lý thí sinh",
    description: "Danh sách và thông tin chi tiết các thí sinh tham gia",
  },
  SUBMISSIONS: {
    title: "4. Quản lý bài dự thi",
    description: "Rà soát, quản lý và kiểm duyệt các bài dự thi gửi về",
  },
  JUDGES: {
    title: "5. Quản lý giám khảo",
    description: "Danh sách hội đồng ban giám khảo chuyên môn",
  },
  ASSIGNMENTS: {
    title: "6. Phân công giám khảo",
    description: "Phân bổ bài thi cho giám khảo và theo dõi tiến độ chấm",
  },
  ARCHIVE: {
    title: "7. Kho dữ liệu",
    description: "Lưu trữ và tra cứu các bài thi và tác phẩm xuất sắc",
  },
  RESULTS: {
    title: "8. Bảng kết quả",
    description: "Tổng hợp kết quả đánh giá và xếp hạng giải thưởng",
  },
  REPORTS: {
    title: "9. Báo cáo thống kê",
    description: "Báo cáo chi tiết các số liệu và thống kê hoạt động",
  },
  SCORING_PUBLISH: {
    title: "10. Chấm điểm & Công bố",
    description: "Theo dõi điểm số từ Giám khảo và công bố kết quả đến giao diện Thí sinh",
  },
  MESSAGES: {
    title: "11. Tin nhắn & Thông báo",
    description: "Thông báo từ Quản trị viên, đơn đăng ký, bài dự thi và nhắc hạn",
  },
  PROFILE: {
    title: "12. Hồ sơ cá nhân",
    description: "Quản lý thông tin tài khoản ban tổ chức",
  },
  CREATE_CONTEST: {
    title: "Tạo cuộc thi mới",
    description: "Thiết lập thông tin và thể lệ cuộc thi nhiếp ảnh phim",
  },
  CONTEST_DETAIL: {
    title: "Chi tiết cuộc thi",
    description: "Thông tin chi tiết, thể lệ và tiến độ cuộc thi",
  },
  SUBMISSION_DETAIL: {
    title: "Chi tiết bài dự thi",
    description: "Thông tin chi tiết tác phẩm dự thi và kết quả chấm điểm",
  },
};

export interface TopbarProps {
  activeView?: OrganizerView;
  organizerName?: string;
  onNavigate?: (view: OrganizerView) => void;
  onGoHome?: () => void;
  onOpenMenu?: () => void;
}

export function Topbar({
  activeView = "OVERVIEW",
  organizerName = "Nguyễn Văn A",
  onNavigate,
  onGoHome,
  onOpenMenu,
}: TopbarProps) {
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => readOrganizerProfile().avatarDataUrl ?? null);

  useEffect(() => {
    const handleProfileSync = () => {
      setAvatarUrl(readOrganizerProfile().avatarDataUrl ?? null);
    };
    window.addEventListener('organizerProfileUpdated', handleProfileSync);
    window.addEventListener('userNameChanged', handleProfileSync);
    window.addEventListener('storage', handleProfileSync);
    return () => {
      window.removeEventListener('organizerProfileUpdated', handleProfileSync);
      window.removeEventListener('userNameChanged', handleProfileSync);
      window.removeEventListener('storage', handleProfileSync);
    };
  }, []);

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
      // ignore fetch error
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
    window.addEventListener('entrySubmitted', onRefresh);
    window.addEventListener('filmcontest:submissions-updated', onRefresh);
    window.addEventListener('filmcontest:registrations-updated', onRefresh);
    window.addEventListener('contestRegistrationChanged', onRefresh);
    window.addEventListener('filmcontest:contests-updated', onRefresh);
    window.addEventListener('assignmentChanged', onRefresh);
    window.addEventListener('focus', onRefresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('notificationsChanged', onRefresh);
      window.removeEventListener('authChanged', onRefresh);
      window.removeEventListener('entrySubmitted', onRefresh);
      window.removeEventListener('filmcontest:submissions-updated', onRefresh);
      window.removeEventListener('filmcontest:registrations-updated', onRefresh);
      window.removeEventListener('contestRegistrationChanged', onRefresh);
      window.removeEventListener('filmcontest:contests-updated', onRefresh);
      window.removeEventListener('assignmentChanged', onRefresh);
      window.removeEventListener('focus', onRefresh);
    };
  }, [loadNotifications]);

  const bellItems = useMemo(() => notifications.slice(0, 10).map(toBellNotificationItem), [notifications]);
  const unreadCount = useMemo(() => notifications.filter((item) => !item.isRead).length, [notifications]);

  const meta = ORGANIZER_PAGE_INFO[activeView] ?? {
    title: "Ban tổ chức",
    description: "Hệ thống quản lý cuộc thi nhiếp ảnh phim",
  };

  return (
    <PortalHeader
      title={meta.title}
      subtitle={meta.description}
      userName={organizerName}
      userRole="Ban tổ chức"
      avatarUrl={avatarUrl}
      notifications={bellItems}
      unreadCount={unreadCount}
      onMarkAllRead={() => void notificationService.markAllRead().then(loadNotifications).catch(() => {})}
      onMarkItemRead={(id) => void notificationService.markRead(id).then(loadNotifications).catch(() => {})}
      onNotificationClick={(item) => {
        const raw = notifications.find((n) => n.id === item.id);
        const target = resolveOrganizerNotificationView({
          type: raw?.type,
          title: item.title,
          content: item.content,
          message: raw?.message,
        });
        if (target && onNavigate) {
          onNavigate(target);
          return true;
        }
        return false;
      }}
      onOpenProfile={() => onNavigate?.("PROFILE")}
      onViewAllNotifications={() => onNavigate?.("MESSAGES")}
      onGoHome={onGoHome}
      onOpenMenu={onOpenMenu}
    />
  );
}
