import { useState, useEffect } from 'react';
import {
  BrainCircuit,
  CalendarDays,
  Camera,
  ChevronRight,
  ClipboardList,
  Database,
  FileImage,
  LayoutDashboard,
  Settings,
  Trophy,
  UserCircle,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { readAdminDemoProfile } from '../views/ProfileView';
import { useSystemConfig } from '../../../services/systemConfigService';

// Danh sách màn hình thuộc riêng khu vực Admin.
export type AdminView =
  | 'dashboard'
  | 'users'
  | 'contests'
  | 'submissions'
  | 'events'
  | 'archive'
  | 'ai-settings'
  | 'settings'
  | 'logs'
  | 'profile';

interface AdminSidebarProps {
  activeView: AdminView;
  onNavigate: (view: AdminView) => void;
  adminName?: string;
  className?: string;
}

interface AdminMenuItem {
  id: AdminView;
  label: string;
  icon: LucideIcon;
}

const ADMIN_MENU_ITEMS: AdminMenuItem[] = [
  { id: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'users', label: 'Quản lý người dùng', icon: Users },
  { id: 'contests', label: 'Quản lý cuộc thi', icon: Trophy },
  { id: 'submissions', label: 'Bài dự thi', icon: FileImage },
  { id: 'events', label: 'Quản lý sự kiện', icon: CalendarDays },
  { id: 'archive', label: 'Kho dữ liệu', icon: Database },
  { id: 'ai-settings', label: 'Cấu hình AI', icon: BrainCircuit },
  { id: 'settings', label: 'Cài đặt hệ thống', icon: Settings },
  { id: 'logs', label: 'Nhật ký log', icon: ClipboardList },
  { id: 'profile', label: 'Hồ sơ cá nhân', icon: UserCircle },
];

export function AdminSidebar({
  activeView,
  onNavigate,
  adminName = 'Quản trị viên',
  className = '',
}: AdminSidebarProps) {
  const systemConfig = useSystemConfig();
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => readAdminDemoProfile().avatarDataUrl);

  useEffect(() => {
    const handleProfileSync = () => {
      setAvatarUrl(readAdminDemoProfile().avatarDataUrl);
    };
    window.addEventListener('adminProfileUpdated', handleProfileSync);
    window.addEventListener('userNameChanged', handleProfileSync);
    window.addEventListener('storage', handleProfileSync);
    return () => {
      window.removeEventListener('adminProfileUpdated', handleProfileSync);
      window.removeEventListener('userNameChanged', handleProfileSync);
      window.removeEventListener('storage', handleProfileSync);
    };
  }, []);

  return (
    <aside
      className={`sticky top-0 flex h-screen w-60 shrink-0 flex-col bg-[#0B356B] text-white ${className}`}
    >
      <div className="flex items-center gap-3 border-b border-white/15 px-4 pb-5 pt-6">
        {systemConfig.logoDataUrl ? (
          <img
            src={systemConfig.logoDataUrl}
            alt={systemConfig.platformName}
            className="h-10 w-10 shrink-0 rounded-xl bg-white object-contain p-0.5"
          />
        ) : (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600">
            <Camera size={22} aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-base font-bold leading-5">{systemConfig.platformName}</p>
          <p className="mt-0.5 text-[10px] font-semibold tracking-[0.14em] text-blue-200">
            ADMIN PANEL
          </p>
        </div>
      </div>

      <nav aria-label="Điều hướng quản trị" className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-5">
        {ADMIN_MENU_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeView === id;

          return (
            <button
              key={id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onNavigate(id)}
              className={`flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                isActive
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-blue-100 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span className="flex-1">{label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/15 p-3">
        <button
          type="button"
          onClick={() => onNavigate('profile')}
          className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          aria-label="Mở hồ sơ cá nhân"
        >
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={adminName}
              className="h-9 w-9 shrink-0 rounded-full object-cover border border-white/20 shadow-sm"
            />
          ) : (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-200 text-blue-950 font-bold text-xs">
              {adminName.trim().slice(0, 1).toUpperCase() || 'A'}
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{adminName}</span>
            <span className="block text-xs text-blue-200">Administrator</span>
          </span>
          <ChevronRight size={16} className="text-blue-200" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
