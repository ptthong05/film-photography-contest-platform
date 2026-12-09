import { MasterDataPanel } from './MasterDataPanel';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle, Bell, CheckCircle2, Download, Info, KeyRound,
  PlugZap, RotateCcw, Save, ShieldCheck, Upload, Users,
} from 'lucide-react';
import {
  DEFAULT_SYSTEM_SETTINGS,
  parseSystemSettings,
  SettingsToggle,
  SystemSettings,
  type SystemSettingsData,
} from '../components/SystemSettings';
import type { AdminView } from '../components/AdminSidebar';
import { Toast, type ToastNotice } from '../../../components/Toast';
import { adminOperationsService, type AdminSystemSettings, type AdminSystemStatus, type SystemServiceStatus } from '../../../services/adminOperationsService';

const STORAGE_KEY = 'filmcontest-admin-system-settings-demo-v1';
const TAB_ITEMS = [
  { id: 'general', label: 'Thông tin chung' },
  { id: 'permissions', label: 'Quản lý phân quyền' },
  { id: 'notifications', label: 'Thông báo hệ thống' },
  { id: 'integrations', label: 'Tích hợp' },
  { id: 'backup', label: 'Sao lưu & khôi phục' },
] as const;
type SettingsTab = (typeof TAB_ITEMS)[number]['id'];

function readDemoSettings(): SystemSettingsData {
  try {
    if (typeof window === 'undefined') return { ...DEFAULT_SYSTEM_SETTINGS };
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SYSTEM_SETTINGS };
    return parseSystemSettings(JSON.parse(raw) as unknown) ?? { ...DEFAULT_SYSTEM_SETTINGS };
  } catch {
    return { ...DEFAULT_SYSTEM_SETTINGS };
  }
}

function validate(values: SystemSettingsData) {
  const errors: Partial<Record<'platformName' | 'supportEmail', string>> = {};
  if (!values.platformName.trim()) errors.platformName = 'Tên hệ thống không được để trống.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.supportEmail.trim())) {
    errors.supportEmail = 'Vui lòng nhập địa chỉ email hợp lệ.';
  }
  return errors;
}

interface SettingsViewProps {
  onNavigate?: (view: AdminView) => void;
}

const ROLE_PERMISSIONS = [
  { role: 'Administrator', users: 'Quản lý tài khoản và quyền', contests: 'Giám sát', submissions: 'Giám sát' },
  { role: 'Contest Organizer', users: 'Không', contests: 'Tổ chức, cấu hình', submissions: 'Xác minh và duyệt' },
  { role: 'Judge', users: 'Không', contests: 'Xem bài được giao', submissions: 'Chấm và nhận xét' },
  { role: 'Participant', users: 'Hồ sơ cá nhân', contests: 'Đăng ký tham gia', submissions: 'Nộp và theo dõi' },
];

const STATUS_VIEW: Record<SystemServiceStatus['status'], { label: string; tone: string }> = {
  UP: { label: 'Hoạt động', tone: 'text-emerald-700' },
  DOWN: { label: 'Không khả dụng', tone: 'text-rose-700' },
  CONFIGURED: { label: 'Đã cấu hình', tone: 'text-emerald-700' },
  NOT_CONFIGURED: { label: 'Chưa cấu hình', tone: 'text-amber-700' },
};

/** Trang Admin số 8. Mục "Giới hạn toàn hệ thống" lưu cấu hình thật vào backend qua API;
 * các tab tùy chọn giao diện còn lại chỉ là bản demo lưu trong trình duyệt (đã ghi rõ trên UI). */
export function SettingsView({ onNavigate }: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [saved, setSaved] = useState<SystemSettingsData>(readDemoSettings);
  const [draft, setDraft] = useState<SystemSettingsData>(saved);
  const [serverSettings, setServerSettings] = useState<AdminSystemSettings | null>(null);
  const [serverDraft, setServerDraft] = useState<AdminSystemSettings | null>(null);
  const [serverLoading, setServerLoading] = useState(true);
  const [serverSaving, setServerSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverFieldErrors, setServerFieldErrors] = useState<Partial<Record<keyof AdminSystemSettings, string>>>({});
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [systemStatus, setSystemStatus] = useState<AdminSystemStatus | null>(null);
  const [systemStatusError, setSystemStatusError] = useState<string | null>(null);
  const [systemStatusLoading, setSystemStatusLoading] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<'platformName' | 'supportEmail', string>>>({});
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoError, setLogoError] = useState('');
  const previewUrlRef = useRef<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  useEffect(() => {
    let cancelled = false;
    adminOperationsService.getSettings().then((settings) => {
      if (cancelled) return;
      setServerSettings(settings);
      setServerDraft(settings);
    }).catch((error: unknown) => {
      if (!cancelled) {
        setServerError(error instanceof Error ? error.message : 'Không thể tải cấu hình backend.');
      }
    }).finally(() => {
      if (!cancelled) setServerLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ id: Date.now(), message, type });
  };

  const loadSystemStatus = () => {
    setSystemStatusLoading(true);
    setSystemStatusError(null);
    adminOperationsService.getSystemStatus().then((status) => {
      setSystemStatus(status);
    }).catch((error: unknown) => {
      setSystemStatusError(error instanceof Error ? error.message : 'Không kiểm tra được trạng thái dịch vụ.');
    }).finally(() => {
      setSystemStatusLoading(false);
    });
  };

  useEffect(() => {
    if (activeTab === 'integrations' && !systemStatus && !systemStatusLoading) {
      loadSystemStatus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const hasChanges = JSON.stringify(saved) !== JSON.stringify(draft);
  const hasServerChanges = serverSettings !== null && serverDraft !== null
    && JSON.stringify(serverSettings) !== JSON.stringify(serverDraft);
  const updateDraft = (next: SystemSettingsData) => {
    setDraft(next);
    setErrors({});
  };
  const updateFlag = (key: 'notifyUserRegistration' | 'notifyContestPublished' | 'notifySecurityEvents', checked: boolean) => {
    updateDraft({ ...draft, [key]: checked });
  };

  const chooseLogo = (file: File | null) => {
    if (!file) return;
    setLogoError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setLogoError('Chỉ chấp nhận ảnh PNG, JPG hoặc WebP.');
      showToast('Chỉ chấp nhận ảnh PNG, JPG hoặc WebP.', 'error');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setLogoError('Kích thước logo không được vượt quá 2 MB.');
      showToast('Kích thước logo không được vượt quá 2 MB.', 'error');
      return;
    }
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    setLogoPreview(url);
    showToast('Đã chọn logo xem trước. Tùy chọn logo này chỉ thuộc bản demo.', 'info');
  };

  const saveDraft = () => {
    const issues = validate(draft);
    setErrors(issues);
    if (Object.keys(issues).length) {
      setActiveTab('general');
      showToast('Vui lòng kiểm tra các trường được đánh dấu trước khi lưu.', 'error');
      return;
    }
    try {
      const normalized: SystemSettingsData = {
        ...draft,
        platformName: draft.platformName.trim(),
        supportEmail: draft.supportEmail.trim(),
        description: draft.description.trim(),
      };

      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      setSaved(normalized);
      setDraft(normalized);
      showToast('Đã lưu tùy chọn giao diện demo trong trình duyệt.', 'success');
    } catch {
      showToast('Không thể lưu thiết lập vào trình duyệt. Hãy kiểm tra quyền lưu trữ.', 'error');
    }
  };

  const saveServerSettings = async () => {
    if (!serverDraft) return;
    const fields: Array<[keyof AdminSystemSettings, number, number]> = [
      ['maxUploadMegabytes', 1, 100],
      ['maxImageMegapixels', 1, 100],
      ['maxSubmissionsPerParticipant', 1, 50],
    ];
    const fieldErrors: Partial<Record<keyof AdminSystemSettings, string>> = {};
    for (const [field, min, max] of fields) {
      const value = serverDraft[field];
      if (!Number.isInteger(value) || value < min || value > max) {
        fieldErrors[field] = `Giá trị phải là số nguyên từ ${min} đến ${max}.`;
      }
    }
    setServerFieldErrors(fieldErrors);
    if (Object.keys(fieldErrors).length) return;

    setServerSaving(true);
    setServerError(null);
    try {
      const updated = await adminOperationsService.updateSettings(serverDraft);
      setServerSettings(updated);
      setServerDraft(updated);
      showToast('Đã cập nhật giới hạn trên backend.', 'success');
    } catch (error: unknown) {
      setServerError(error instanceof Error ? error.message : 'Không thể cập nhật cấu hình backend.');
    } finally {
      setServerSaving(false);
    }
  };

  const cancelDraft = () => {
    setDraft({ ...saved });
    setErrors({});
    showToast('Đã hủy thay đổi tùy chọn demo chưa lưu.', 'info');
  };

  const restoreDefaults = () => {
    setDraft({ ...DEFAULT_SYSTEM_SETTINGS });
    setErrors({});
    showToast('Đã đưa tùy chọn demo về mặc định. Bấm Lưu bản demo nếu muốn giữ lại.', 'info');
  };

  const exportSettings = () => {
    const content = JSON.stringify({ kind: 'filmcontest-admin-demo-settings', version: 1, settings: saved }, null, 2);
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'filmcontest-admin-settings-demo.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Đã xuất file JSON cấu hình thành công.', 'success');
  };

  const importSettings = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 20 * 1024) {
      showToast('File cấu hình phải nhỏ hơn hoặc bằng 20 KB.', 'error');
      return;
    }
    try {
      const raw: unknown = JSON.parse(await file.text());
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('format');
      const payload = raw as Record<string, unknown>;
      if (payload.kind !== 'filmcontest-admin-demo-settings' || payload.version !== 1) throw new Error('format');
      const parsed = parseSystemSettings(payload.settings);
      if (!parsed || Object.keys(validate(parsed)).length) throw new Error('format');
      setDraft(parsed);
      setErrors({});
      setActiveTab('general');
      showToast('Đã nạp file cấu hình vào bản nháp demo. Nhấn Lưu bản demo để áp dụng.', 'info');
    } catch {
      showToast('Không đọc được file JSON cấu hình hợp lệ.', 'error');
    }
  };

  return (
    <section className="relative space-y-5" aria-label="Cài đặt hệ thống của quản trị viên">
      <MasterDataPanel />
      <Toast toast={toast} onClose={() => setToast(null)} />

      <section className="rounded-xl border border-blue-200 bg-white p-4 shadow-sm sm:p-6" aria-labelledby="backend-settings-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="backend-settings-title" className="text-base font-bold text-[#0B356B]">Giới hạn toàn hệ thống (backend)</h2>
            <p className="mt-1 text-sm text-slate-600">Các giá trị này được đọc và lưu qua API; thay đổi áp dụng cho dịch vụ backend.</p>
          </div>
          {serverLoading && <span role="status" className="text-sm text-slate-500">Đang tải...</span>}
        </div>
        {serverError && <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{serverError}</p>}
        {serverDraft && (
          <>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <label className="block text-sm font-medium text-slate-700" htmlFor="admin-max-upload">Dung lượng tải lên tối đa (MB)
                <input id="admin-max-upload" type="number" min={1} max={100} step={1}
                  value={serverDraft.maxUploadMegabytes}
                  onChange={(event) => {
                    setServerDraft({ ...serverDraft, maxUploadMegabytes: Number(event.target.value) });
                    setServerFieldErrors((previous) => ({ ...previous, maxUploadMegabytes: undefined }));
                  }}
                  disabled={serverLoading || serverSaving}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50" />
                {serverFieldErrors.maxUploadMegabytes && <span className="mt-1 block text-xs text-rose-700">{serverFieldErrors.maxUploadMegabytes}</span>}
              </label>
              <label className="block text-sm font-medium text-slate-700" htmlFor="admin-max-image-megapixels">Số megapixel tối đa
                <input id="admin-max-image-megapixels" type="number" min={1} max={100} step={1}
                  value={serverDraft.maxImageMegapixels}
                  onChange={(event) => {
                    setServerDraft({ ...serverDraft, maxImageMegapixels: Number(event.target.value) });
                    setServerFieldErrors((previous) => ({ ...previous, maxImageMegapixels: undefined }));
                  }}
                  disabled={serverLoading || serverSaving}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50" />
                {serverFieldErrors.maxImageMegapixels && <span className="mt-1 block text-xs text-rose-700">{serverFieldErrors.maxImageMegapixels}</span>}
              </label>
              <label className="block text-sm font-medium text-slate-700" htmlFor="admin-max-submissions">Số bài dự thi tối đa mỗi thí sinh
                <input id="admin-max-submissions" type="number" min={1} max={50} step={1}
                  value={serverDraft.maxSubmissionsPerParticipant}
                  onChange={(event) => {
                    setServerDraft({ ...serverDraft, maxSubmissionsPerParticipant: Number(event.target.value) });
                    setServerFieldErrors((previous) => ({ ...previous, maxSubmissionsPerParticipant: undefined }));
                  }}
                  disabled={serverLoading || serverSaving}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50" />
                {serverFieldErrors.maxSubmissionsPerParticipant && <span className="mt-1 block text-xs text-rose-700">{serverFieldErrors.maxSubmissionsPerParticipant}</span>}
              </label>
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => serverSettings && setServerDraft({ ...serverSettings })}
                disabled={!hasServerChanges || serverSaving}
                className="rounded-lg border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40">
                Hủy thay đổi
              </button>
              <button type="button" onClick={() => void saveServerSettings()}
                disabled={!hasServerChanges || serverLoading || serverSaving}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40">
                {serverSaving ? 'Đang lưu...' : 'Lưu cấu hình backend'}
              </button>
            </div>
          </>
        )}
      </section>

      <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
        Các tab bên dưới là tùy chọn giao diện demo, chỉ lưu trong trình duyệt; chúng không thay đổi cấu hình backend.
      </p>

      <div className="rounded-xl border border-slate-200 bg-white px-4 pt-1 shadow-sm sm:px-6">
        <div role="tablist" aria-label="Nhóm cài đặt hệ thống" className="flex flex-wrap gap-x-5 gap-y-1 border-b border-slate-200">
          {TAB_ITEMS.map(({ id, label }) => (
            <button key={id} type="button" role="tab" id={`settings-tab-${id}`} aria-selected={activeTab === id} aria-controls="settings-tab-panel"
              onClick={() => setActiveTab(id)}
              className={`border-b-2 px-1 py-3 text-sm font-semibold transition-colors ${activeTab === id ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-blue-600'}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="pb-2 pt-3 text-xs text-slate-500">Đang xem: {TAB_ITEMS.find((item) => item.id === activeTab)?.label}</div>
      </div>

      <div id="settings-tab-panel" role="tabpanel" aria-labelledby={`settings-tab-${activeTab}`}>
        {activeTab === 'general' && (
          <SystemSettings value={draft} onChange={updateDraft} logoPreview={logoPreview} onChooseLogo={chooseLogo} logoError={logoError} errors={errors} />
        )}

        {activeTab === 'permissions' && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900"><Users size={19} className="text-blue-600" /> Bảng quyền tham khảo theo SRS</h3>
            <p className="mt-2 text-sm text-slate-600">SRS xác định 4 actor. Bảng này mô tả quyền nghiệp vụ dự kiến, <strong>không phải</strong> trạng thái RBAC đã kích hoạt.</p>
            <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-[690px] w-full border-collapse text-left text-sm">
                <thead className="bg-slate-50 text-slate-700"><tr>{['Vai trò', 'Tài khoản', 'Cuộc thi', 'Bài dự thi'].map((column) => <th key={column} className="border-b border-slate-200 px-4 py-3 font-semibold">{column}</th>)}</tr></thead>
                <tbody>{ROLE_PERMISSIONS.map((item) => <tr key={item.role} className="border-b border-slate-100 last:border-0"><th className="px-4 py-3 font-semibold text-slate-800">{item.role}</th><td className="px-4 py-3 text-slate-600">{item.users}</td><td className="px-4 py-3 text-slate-600">{item.contests}</td><td className="px-4 py-3 text-slate-600">{item.submissions}</td></tr>)}</tbody>
              </table>
            </div>
            {onNavigate && <button type="button" onClick={() => onNavigate('users')} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">Đi đến Quản lý người dùng</button>}
            <p className="mt-3 text-xs text-slate-500">Phân quyền thật cần Spring Security + JWT/RBAC và kiểm soát tại backend.</p>
          </div>
        )}

        {activeTab === 'notifications' && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900"><Bell size={19} className="text-blue-600" /> Tùy chọn thông báo mẫu</h3>
            <p className="mt-2 text-sm text-slate-500">Chỉ lưu tùy chọn hiển thị. Không gửi email hoặc thông báo đến người dùng thật.</p>
            <div className="mt-3">
              <SettingsToggle label="Thông báo có người dùng đăng ký" checked={draft.notifyUserRegistration} onChange={(value) => updateFlag('notifyUserRegistration', value)} />
              <SettingsToggle label="Thông báo cuộc thi được công bố" checked={draft.notifyContestPublished} onChange={(value) => updateFlag('notifyContestPublished', value)} />
              <SettingsToggle label="Thông báo hoạt động bảo mật" checked={draft.notifySecurityEvents} onChange={(value) => updateFlag('notifySecurityEvents', value)} />
            </div>
          </div>
        )}

        {activeTab === 'integrations' && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900"><PlugZap size={19} className="text-blue-600" /> Tích hợp dịch vụ</h3>
            <p className="mt-2 text-sm text-slate-600">Trạng thái được backend kiểm tra thật qua <code>/api/admin/system-status</code>. Cloudinary chỉ báo đã cấu hình hay chưa, không gọi mạng ngoài.</p>
            <div className="mt-2 flex items-center justify-between gap-2">
              {systemStatus && <span className="text-xs text-slate-500">Kiểm tra lúc {new Date(systemStatus.checkedAt).toLocaleString('vi-VN')}</span>}
              <button type="button" onClick={loadSystemStatus} disabled={systemStatusLoading}
                className="text-xs font-semibold text-blue-600 hover:underline disabled:opacity-50">
                {systemStatusLoading ? 'Đang kiểm tra...' : 'Kiểm tra lại'}
              </button>
            </div>
            {systemStatusError && <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{systemStatusError}</p>}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {([
                ['Java Spring Boot API', systemStatus ? { status: 'UP' as const, detail: 'Phản hồi endpoint này nghĩa là API đang chạy' } : null],
                ['Cơ sở dữ liệu MySQL', systemStatus?.database ?? null],
                ['Cloudinary (lưu ảnh)', systemStatus?.storage ?? null],
                ['AI Verification Service', systemStatus?.ai ?? null],
              ] as const).map(([name, value]) => {
                const view = value ? STATUS_VIEW[value.status] : null;
                return (
                  <div key={name} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                    <p className="font-semibold text-slate-800">{name}</p>
                    {systemStatusLoading && !systemStatus
                      ? <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600"><AlertTriangle size={14} className="text-amber-600" /> Đang kiểm tra...</p>
                      : value && view
                        ? <p className={`mt-1 text-xs font-semibold ${view.tone}`}>{view.label}<span className="ml-1 font-normal text-slate-600">— {value.detail}</span></p>
                        : <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600"><AlertTriangle size={14} className="text-amber-600" /> Chưa kiểm tra được</p>}
                  </div>
                );
              })}
            </div>
            <p className="mt-4 text-xs text-slate-500">Không nhập API key, mật khẩu hoặc thông tin bí mật vào bản demo này.</p>
          </div>
        )}

        {activeTab === 'backup' && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900"><ShieldCheck size={19} className="text-blue-600" /> Sao lưu & khôi phục (chỉ cấu hình demo)</h3>
            <p className="mt-2 text-sm text-slate-600">Bạn có thể xuất file JSON chứa các thiết lập đang lưu trên trình duyệt hoặc nhập file đã xuất. <strong>Không sao lưu MySQL, ảnh, tài khoản hoặc dữ liệu hệ thống thật.</strong></p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" onClick={exportSettings} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"><Download size={17} /> Xuất cấu hình JSON</button>
              <button type="button" onClick={() => importRef.current?.click()} className="inline-flex items-center gap-2 rounded-lg border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50"><Upload size={17} /> Nhập cấu hình JSON</button>
              <input ref={importRef} type="file" accept=".json,application/json" className="hidden" onChange={(event) => { void importSettings(event); }} aria-label="Chọn file cấu hình JSON" />
            </div>
            <p className="mt-3 text-xs text-slate-500">Giới hạn file 20 KB. Sau khi nhập, hãy xem lại và bấm Lưu thay đổi.</p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <span className="mr-auto flex items-center gap-1.5 text-xs text-slate-500">
          {hasChanges ? <><KeyRound size={14} className="text-amber-500" /> Có thay đổi tùy chọn demo chưa lưu</> : <><CheckCircle2 size={14} className="text-emerald-600" /> Tùy chọn demo lưu trong trình duyệt</>}
        </span>
        <button type="button" onClick={restoreDefaults} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><RotateCcw size={16} /> Mặc định demo</button>
        <button type="button" onClick={cancelDraft} disabled={!hasChanges} className="rounded-lg border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40">Hủy bản demo</button>
        <button type="button" onClick={saveDraft} disabled={!hasChanges} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"><Save size={16} /> Lưu bản demo</button>
      </div>
    </section>
  );
}
