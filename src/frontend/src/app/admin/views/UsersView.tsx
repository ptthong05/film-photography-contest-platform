import { useMemo, useCallback, useState, useEffect } from 'react';
import { ArrowUpDown, CheckCircle2, Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import { Toast, type ToastNotice } from '../../../components/Toast';
import { UserManagementTable } from '../components/UserManagementTable';
import { ROLE_INFO, STATUS_INFO, type AdminUser, type UserDraft, type UserRole, type UserStatus } from '../types/adminUser';
import { AdminUserDetailPage } from './AdminUserDetailPage';
import { AdminUserEditPage } from './AdminUserEditPage';
import { adminOperationsService } from '../../../services/adminOperationsService';

// Dữ liệu quản lý người dùng toàn hệ thống, đồng bộ giữa Admin & Organizer
type RoleFilter = UserRole | 'ALL';
type StatusFilter = UserStatus | 'ALL';
type SortOrder = 'newest' | 'oldest' | 'name';

const PAGE_SIZE = 15;

const ROLE_TABS: { value: RoleFilter; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'PARTICIPANT', label: 'Người tham gia' },
  { value: 'JUDGE', label: 'Giám khảo' },
  { value: 'ORGANIZER', label: 'Ban tổ chức' },
  { value: 'ADMIN', label: 'Quản trị viên' },
];

const EMPTY_DRAFT: UserDraft = {
  fullName: '',
  email: '',
  role: 'ORGANIZER',
  status: 'ACTIVE',
};

function isUserStatus(status: string): status is UserStatus {
  return status === 'ACTIVE' || status === 'SUSPENDED' || status === 'LOCKED';
}

/** Màn hình Admin > Quản lý người dùng; lấy dữ liệu thật từ CSDL MySQL bảng users */
export function UsersView() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [isLoadingDb, setIsLoadingDb] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchDbUsers = useCallback(async () => {
    setIsLoadingDb(true);
    setLoadError(null);
    try {
      const dbUsers = await adminOperationsService.getUsers();
      const mappedUsers: AdminUser[] = dbUsers.map((user) => {
        if (!isUserStatus(user.status)) {
          throw new Error(`Trạng thái tài khoản không được hỗ trợ: ${user.status}`);
        }
        return {
          id: user.id,
          fullName: user.name,
          email: user.email,
          phone: user.phone ?? undefined,
          role: user.role,
          status: user.status,
          joinedAt: '—',
        };
      });
      setUsers(mappedUsers);
    } catch (error: unknown) {
      setUsers([]);
      setLoadError(error instanceof Error ? error.message : 'Không thể tải người dùng từ backend.');
    } finally {
      setIsLoadingDb(false);
    }
  }, []);

  useEffect(() => {
    fetchDbUsers();
  }, [fetchDbUsers]);
  const [activeTab, setActiveTab] = useState<RoleFilter>('ALL');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [detailUser, setDetailUser] = useState<AdminUser | null>(null);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ id: Date.now(), message, type });
  };

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('vi');
    return users.filter((user) =>
      (activeTab === 'ALL' || user.role === activeTab) &&
      (roleFilter === 'ALL' || user.role === roleFilter) &&
      (statusFilter === 'ALL' || user.status === statusFilter) &&
      (!term || `${user.fullName} ${user.email} ${ROLE_INFO[user.role].label}`.toLocaleLowerCase('vi').includes(term))
    ).sort((a, b) => {
      if (sortOrder === 'name') return a.fullName.localeCompare(b.fullName, 'vi');
      return sortOrder === 'oldest'
        ? (a.joinedAt ?? '').localeCompare(b.joinedAt ?? '')
        : (b.joinedAt ?? '').localeCompare(a.joinedAt ?? '');
    });
  }, [users, activeTab, roleFilter, statusFilter, search, sortOrder]);

  const pageCount = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageUsers = filteredUsers.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const allPageSelected = pageUsers.length > 0 && pageUsers.every((user) => selectedIds.has(user.id));

  const changeFilters = () => { setPage(1); setSelectedIds(new Set()); setOpenMenuId(null); };

  const openCreate = () => {
    setIsCreatingUser(true);
    setEditingUser(null);
  };
  const openEdit = (user: AdminUser) => {
    setEditingUser(user);
    setIsCreatingUser(false);
    setOpenMenuId(null);
  };
  const openDetail = (user: AdminUser) => {
    setDetailUser(user);
    setOpenMenuId(null);
  };

  const handleSaveDraft = async (draft: UserDraft) => {
    const fullName = draft.fullName.trim();
    const email = draft.email.trim().toLowerCase();
    const phone = draft.phone?.trim() || null;
    const password = draft.password?.trim();

    try {
      if (editingUser) {
        await adminOperationsService.updateUser(editingUser.id, {
          name: fullName, email, phone, password: password || undefined, role: draft.role,
        });
      } else {
        if (draft.role === 'PARTICIPANT') {
          throw new Error('Admin không cấp tài khoản cho vai trò Thí sinh.');
        }
        if (!password) throw new Error('Vui lòng nhập mật khẩu ban đầu.');
        const body = { name: fullName, email, phone, password, role: draft.role };
        if (draft.role === 'ORGANIZER' || draft.role === 'JUDGE') {
          await adminOperationsService.provisionStaffAccount({
            name: fullName, email, phone, temporaryPassword: password, role: draft.role,
          });
        } else {
          await adminOperationsService.createUser(body);
        }
      }
      await fetchDbUsers();
      showToast(editingUser
        ? 'Đã cập nhật tài khoản trên hệ thống.'
        : `Đã cấp tài khoản ${draft.role} trên hệ thống.`, 'success');
    } catch (err: unknown) {
      throw err instanceof Error ? err : new Error('Lỗi khi lưu dữ liệu vào CSDL!');
    }
    setEditingUser(null);
    setIsCreatingUser(false);
  };

  const changeStatus = async (id: string, status: 'ACTIVE' | 'LOCKED') => {
    try {
      await adminOperationsService.updateUserStatus(id, status);
      await fetchDbUsers();
      setDetailUser((previous) => previous?.id === id ? { ...previous, status } : previous);
      showToast('Đã thay đổi trạng thái tài khoản trên hệ thống.', 'success');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Không thể cập nhật trạng thái tài khoản.', 'error');
    }
    setOpenMenuId(null);
  };

  const deleteUser = async (user: AdminUser) => {
    if (!window.confirm(`Xóa "${user.fullName}" khỏi CSDL người dùng?`)) return;
    try {
      await adminOperationsService.deleteUser(user.id);
      await fetchDbUsers();
      setSelectedIds((previous) => { const next = new Set(previous); next.delete(user.id); return next; });
      showToast('Đã xóa tài khoản khỏi hệ thống.', 'success');
      setOpenMenuId(null);
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Không thể xóa tài khoản.', 'error');
    }
  };

  const updateSelectedStatus = async (status: 'ACTIVE' | 'LOCKED') => {
    const results = await Promise.allSettled(
      [...selectedIds].map((id) => adminOperationsService.updateUserStatus(id, status)),
    );
    await fetchDbUsers();
    setSelectedIds(new Set());
    const failed = results.filter((result) => result.status === 'rejected').length;
    showToast(failed
      ? `Không thể cập nhật ${failed} tài khoản; danh sách đã được tải lại từ hệ thống.`
      : 'Đã cập nhật trạng thái các tài khoản trên hệ thống.',
    failed ? 'error' : 'success');
  };
  const toggleSelected = (id: string) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const togglePageSelection = () => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      pageUsers.forEach((user) => { if (allPageSelected) next.delete(user.id); else next.add(user.id); });
      return next;
    });
  };

  // NẾU ĐANG CHỈNH SỬA HOẶC TẠO MỚI: Hiển thị trang Form riêng
  if (isCreatingUser || editingUser) {
    return (
      <AdminUserEditPage
        user={editingUser}
        onBack={() => {
          setIsCreatingUser(false);
          setEditingUser(null);
        }}
        onSave={handleSaveDraft}
      />
    );
  }

  // NẾU ĐANG XEM CHI TIẾT NGƯỜI DÙNG: Hiển thị trang chi tiết riêng
  if (detailUser) {
    return (
      <AdminUserDetailPage
        user={detailUser}
        onBack={() => setDetailUser(null)}
        onEdit={() => {
          setEditingUser(detailUser);
        }}
        onChangeStatus={changeStatus}
      />
    );
  }

  return (
    <section aria-label="Quản lý người dùng" className="relative space-y-4">
      <Toast toast={toast} onClose={() => setToast(null)} />
      {loadError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <span>{loadError}</span>
          <button type="button" onClick={() => void fetchDbUsers()} className="font-semibold underline">Thử tải lại</button>
        </div>
      )}
      {isLoadingDb && <p role="status" className="text-sm text-slate-500">Đang tải tài khoản từ backend...</p>}
      <div className="flex justify-end">
        <button type="button" onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          <Plus size={17} aria-hidden="true" /> Thêm người dùng
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex gap-1 overflow-x-auto border-b border-slate-200 px-4 pt-3" role="tablist" aria-label="Lọc theo vai trò">
          {ROLE_TABS.map((tab) => {
            const count = tab.value === 'ALL' ? users.length : users.filter((user) => user.role === tab.value).length;
            return (
              <button key={tab.value} type="button" role="tab" aria-selected={activeTab === tab.value}
                onClick={() => { setActiveTab(tab.value); changeFilters(); }}
                className={`shrink-0 border-b-2 px-3 py-3 text-xs font-semibold transition-colors sm:text-sm ${activeTab === tab.value
                  ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-blue-600'}`}>
                {tab.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
          <label className="relative min-w-0 flex-1">
            <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <span className="sr-only">Tìm người dùng theo tên hoặc email</span>
            <input value={search} onChange={(event) => { setSearch(event.target.value); changeFilters(); }}
              placeholder="Tìm kiếm theo tên, email, vai trò..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="admin-users-role">Lọc theo vai trò</label>
            <select id="admin-users-role" value={roleFilter}
              onChange={(event) => { setRoleFilter(event.target.value as RoleFilter); changeFilters(); }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700">
              <option value="ALL">Tất cả vai trò</option>
              {Object.entries(ROLE_INFO).map(([value, info]) => <option key={value} value={value}>{info.label}</option>)}
            </select>
            <label className="sr-only" htmlFor="admin-users-status">Lọc theo trạng thái</label>
            <select id="admin-users-status" value={statusFilter}
              onChange={(event) => { setStatusFilter(event.target.value as StatusFilter); changeFilters(); }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700">
              <option value="ALL">Tất cả trạng thái</option>
              {Object.entries(STATUS_INFO).map(([value, info]) => <option key={value} value={value}>{info.label}</option>)}
            </select>
            <button type="button" onClick={() => setShowAdvanced((previous) => !previous)}
              aria-expanded={showAdvanced}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium ${showAdvanced
                ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
              <SlidersHorizontal size={16} aria-hidden="true" /> Bộ lọc
            </button>
          </div>
        </div>

        {showAdvanced && (
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 bg-slate-50 px-4 py-3">
            <ArrowUpDown size={16} className="text-slate-500" aria-hidden="true" />
            <label htmlFor="admin-users-sort" className="text-sm text-slate-700">Sắp xếp:</label>
            <select id="admin-users-sort" value={sortOrder} onChange={(event) => { setSortOrder(event.target.value as SortOrder); changeFilters(); }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
              <option value="newest">Ngày đăng ký mới nhất</option>
              <option value="oldest">Ngày đăng ký cũ nhất</option>
              <option value="name">Tên (A–Z)</option>
            </select>
            <button type="button" onClick={() => { setActiveTab('ALL'); setRoleFilter('ALL'); setStatusFilter('ALL'); setSearch(''); setSortOrder('newest'); changeFilters(); }}
              className="text-sm font-medium text-blue-600 hover:underline">Xóa bộ lọc</button>
          </div>
        )}

        {selectedIds.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-blue-50 px-4 py-3 text-xs text-blue-900 sm:text-sm">
            <span className="mr-2 font-semibold">Đã chọn {selectedIds.size} tài khoản</span>
            <button type="button" onClick={() => updateSelectedStatus('LOCKED')} className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 hover:bg-blue-100">Khóa</button>
            <button type="button" onClick={() => updateSelectedStatus('ACTIVE')} className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 hover:bg-blue-100">Kích hoạt</button>
            <button type="button" onClick={() => setSelectedIds(new Set())} className="ml-auto text-blue-700 underline">Bỏ chọn</button>
          </div>
        )}

        <UserManagementTable
          users={pageUsers}
          selectedIds={selectedIds}
          allPageSelected={allPageSelected}
          openMenuId={openMenuId}
          currentPage={currentPage}
          pageCount={pageCount}
          totalCount={filteredUsers.length}
          pageSize={PAGE_SIZE}
          onTogglePageSelection={togglePageSelection}
          onToggleSelected={toggleSelected}
          onToggleMenu={(id) => setOpenMenuId((previous) => previous === id ? null : id)}
          onViewDetail={openDetail}
          onEdit={openEdit}
          onChangeStatus={changeStatus}
          onDelete={deleteUser}
          onPageChange={setPage}
        />
      </div>
    </section>
  );
}
