import { ArrowLeft, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { ROLE_INFO, STATUS_INFO, type AdminUser } from '../types/adminUser';

interface AdminUserDetailPageProps {
  user: AdminUser;
  onBack: () => void;
  onEdit: () => void;
  onChangeStatus: (id: string, status: 'ACTIVE' | 'LOCKED') => void;
}

function formatDate(date?: string): string {
  if (!date || date === '—') return 'Chưa có dữ liệu';
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

function getInitials(fullName: string): string {
  return fullName.trim().split(/\s+/).slice(-2).map((word) => word[0]).join('').toUpperCase();
}

export function AdminUserDetailPage({ user, onBack, onEdit, onChangeStatus }: AdminUserDetailPageProps) {
  const roleInfo = ROLE_INFO[user.role];
  const statusInfo = STATUS_INFO[user.status];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBack}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50"
            aria-label="Quay lại danh sách người dùng">
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-700">Chi tiết người dùng</span>
              <span className="text-xs text-slate-400">•</span>
              <span className="text-xs text-slate-500">Mã: {user.id}</span>
            </div>
            <h1 className="text-2xl font-bold text-[#0B356B]">{user.fullName}</h1>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={onEdit}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
            Chỉnh sửa thông tin
          </button>
          <button type="button" onClick={onBack}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Quay lại danh sách
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-blue-100 text-2xl font-bold text-blue-700">
              {getInitials(user.fullName) || <UserRound size={32} />}
            </div>
            <h2 className="mt-4 text-xl font-bold text-[#0B356B]">{user.fullName}</h2>
            <p className="mt-1 flex items-center justify-center gap-1.5 text-sm text-slate-600">
              <Mail size={15} className="text-slate-400" /> {user.email}
            </p>
            {user.phone && <p className="mt-1 text-xs text-slate-500">{user.phone}</p>}
            <div className="mt-3 flex items-center justify-center gap-2">
              <span className={`inline-block rounded-md px-2.5 py-1 text-xs font-semibold ${roleInfo.classes}`}>{roleInfo.label}</span>
              <span className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${statusInfo.classes}`}>
                <span className="h-1.5 w-1.5 rounded-full bg-current" /> {statusInfo.label}
              </span>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-100 pt-5 text-center">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Số cuộc thi liên quan</p>
                <p className="mt-1 text-sm font-bold text-[#0B356B]">{user.contestCount ?? 'Chưa có dữ liệu'}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Ngày tham gia</p>
                <p className="mt-1 text-sm font-bold text-slate-800">{formatDate(user.joinedAt)}</p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-bold text-[#0B356B]">Thao tác trạng thái nhanh</h3>
            <button type="button"
              onClick={() => onChangeStatus(user.id, user.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <LockKeyhole size={14} />
              {user.status === 'ACTIVE' ? 'Khóa tài khoản' : 'Kích hoạt tài khoản'}
            </button>
          </div>
        </div>

        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-base font-bold text-[#0B356B]">Hồ sơ tài khoản & Quyền hạn</h2>
            <dl className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                <dt className="text-xs font-medium text-slate-500">Mã tài khoản</dt>
                <dd className="mt-1 break-all text-sm font-bold text-slate-800">{user.id}</dd>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                <dt className="text-xs font-medium text-slate-500">Email đăng nhập</dt>
                <dd className="mt-1 break-all text-sm font-bold text-slate-800">{user.email}</dd>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                <dt className="text-xs font-medium text-slate-500">Vai trò hệ thống</dt>
                <dd className="mt-1 text-sm font-bold text-slate-800">{roleInfo.label}</dd>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                <dt className="text-xs font-medium text-slate-500">Trạng thái tài khoản</dt>
                <dd className="mt-1 text-sm font-bold text-slate-800">{statusInfo.label}</dd>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                <dt className="text-xs font-medium text-slate-500">Ngày đăng ký</dt>
                <dd className="mt-1 text-sm font-bold text-slate-800">{formatDate(user.joinedAt)}</dd>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                <dt className="text-xs font-medium text-slate-500">Xác thực 2 bước (2FA)</dt>
                <dd className="mt-1 text-sm font-bold text-slate-700">API chưa cung cấp dữ liệu</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-3 text-base font-bold text-[#0B356B]">Lịch sử cuộc thi</h2>
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-sm text-slate-500">
              API người dùng hiện chưa trả về lịch sử cuộc thi; không hiển thị dữ liệu minh họa.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
