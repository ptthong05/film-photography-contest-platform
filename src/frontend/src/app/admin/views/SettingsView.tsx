import { MasterDataPanel } from './MasterDataPanel';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle, Bell, CheckCircle2, Download, KeyRound,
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
import { adminOperationsService, type AdminSystemStatus, type SystemServiceStatus } from '../../../services/adminOperationsService';
import {
  fetchSystemConfig,
  getCachedSystemConfig,
  saveSystemConfig,
} from '../../../services/systemConfigService';

const TAB_ITEMS = [
  { id: 'general', label: 'Thông tin chung' },
  { id: 'permissions', label: 'Quản lý phân quyền' },
  { id: 'notifications', label: 'Thông báo hệ thống' },
  { id: 'integrations', label: 'Tích hợp' },
  { id: 'backup', label: 'Sao lưu & khôi phục' },
] as const;
type SettingsTab = (typeof TAB_ITEMS)[number]['id'];

function validate(values: SystemSettingsData) {
  const errors: Partial<Record<'platformName' | 'supportEmail', string>> = {};
  if (!values.platformName.trim()) errors.platformName = 'Tên hệ thống không được để trống.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.supportEmail.trim())) {
    errors.supportEmail = 'Vui lòng nhập địa chỉ email hợp lệ.';
  }
  return errors;
}

/** Nén ảnh logo về tối đa 256px để lưu gọn trong CSDL và hiển thị sắc nét trên các thanh điều hướng. */
async function compressLogoFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Không thể đọc file ảnh đã chọn.'));
      element.src = objectUrl;
    });

    const maxEdge = 256;
    const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ xử lý ảnh logo.');
    }
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/png', 0.92);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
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

/** Trang Cài đặt hệ thống của Admin: đọc và lưu cấu hình thật vào MySQL, áp dụng đồng loạt lên mọi giao diện. */
export function SettingsView({ onNavigate }: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [saved, setSaved] = useState<SystemSettingsData>(() => getCachedSystemConfig());
  const [draft, setDraft] = useState<SystemSettingsData>(() => getCachedSystemConfig());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [systemStatus, setSystemStatus] = useState<AdminSystemStatus | null>(null);
  const [systemStatusError, setSystemStatusError] = useState<string | null>(null);
  const [systemStatusLoading, setSystemStatusLoading] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<'platformName' | 'supportEmail', string>>>({});
  const [logoError, setLogoError] = useState('');
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetchSystemConfig(true).then((latest) => {
      if (cancelled) return;
      setSaved(latest);
      setDraft(latest);
    }).finally(() => {
      if (!cancelled) setLoading(false);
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
  const updateDraft = (next: SystemSettingsData) => {
    setDraft(next);
    setErrors({});
  };
  const updateFlag = (key: 'notifyUserRegistration' | 'notifyContestPublished' | 'notifySecurityEvents', checked: boolean) => {
    updateDraft({ ...draft, [key]: checked });
  };

  const chooseLogo = (file: File | null) => {
    setLogoError('');
    if (!file) {
      updateDraft({ ...draft, logoDataUrl: null });
      showToast('Đã khôi phục biểu tượng logo mặc định. Nhấn Lưu cấu hình để áp dụng.', 'info');
      return;
    }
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
    void compressLogoFile(file)
      .then((dataUrl) => {
        updateDraft({ ...draft, logoDataUrl: dataUrl });
        showToast('Đã chọn logo mới. Nhấn Lưu cấu hình để áp dụng trên toàn hệ thống.', 'info');
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : 'Không thể xử lý ảnh logo.';
        setLogoError(message);
        showToast(message, 'error');
      });
  };

  const saveDraft = async () => {
    const issues = validate(draft);
    setErrors(issues);
    if (Object.keys(issues).length) {
      setActiveTab('general');
      showToast('Vui lòng kiểm tra các trường được đánh dấu trước khi lưu.', 'error');
      return;
    }
    setSaving(true);
    try {
      const persisted = await saveSystemConfig({
        ...draft,
        platformName: draft.platformName.trim(),
        supportEmail: draft.supportEmail.trim(),
        description: draft.description.trim(),
      });
      setSaved(persisted);
      setDraft(persisted);
      showToast('Đã lưu cấu hình hệ thống và áp dụng đồng loạt trên tất cả giao diện.', 'success');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Không thể lưu cấu hình hệ thống lên máy chủ.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const cancelDraft = () => {
    setDraft({ ...saved });
    setErrors({});
    setLogoError('');
    showToast('Đã hủy các thay đổi chưa lưu.', 'info');
  };

  const restoreDefaults = () => {
    setDraft({ ...DEFAULT_SYSTEM_SETTINGS });
    setErrors({});
    setLogoError('');
    showToast('Đã đưa cấu hình về giá trị mặc định. Nhấn Lưu cấu hình để áp dụng.', 'info');
  };

  const exportSettings = () => {
    const content = JSON.stringify({ kind: 'filmcontest-system-settings', version: 1, settings: saved }, null, 2);
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'filmcontest-system-settings.json';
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
    if (file.size > 512 * 1024) {
      showToast('File cấu hình phải nhỏ hơn hoặc bằng 512 KB.', 'error');
      return;
    }
    try {
      const raw: unknown = JSON.parse(await file.text());
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('format');
      const payload = raw as Record<string, unknown>;
      const validKind = payload.kind === 'filmcontest-system-settings' || payload.kind === 'filmcontest-admin-demo-settings';
      if (!validKind || payload.version !== 1) throw new Error('format');
      const parsed = parseSystemSettings(payload.settings);
      if (!parsed || Object.keys(validate(parsed)).length) throw new Error('format');
      setDraft(parsed);
      setErrors({});
      setActiveTab('general');
      showToast('Đã nạp file cấu hình. Nhấn Lưu cấu hình để áp dụng.', 'info');
    } catch {
      showToast('Không đọc được file JSON cấu hình hợp lệ.', 'error');
    }
  };

  return (
    <section className="relative space-y-5" aria-label="Cài đặt hệ thống của quản trị viên">
      <MasterDataPanel />
      <Toast toast={toast} onClose={() => setToast(null)} />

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
        <div className="flex items-center justify-between pb-2 pt-3 text-xs text-slate-500">
          <span>Đang xem: {TAB_ITEMS.find((item) => item.id === activeTab)?.label}</span>
          {loading && <span>Đang đồng bộ cấu hình từ máy chủ...</span>}
        </div>
      </div>

      <div id="settings-tab-panel" role="tabpanel" aria-labelledby={`settings-tab-${activeTab}`}>
        {activeTab === 'general' && (
          <SystemSettings value={draft} onChange={updateDraft} logoPreview={draft.logoDataUrl} onChooseLogo={chooseLogo} logoError={logoError} errors={errors} />
        )}

        {activeTab === 'permissions' && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900"><Users size={19} className="text-blue-600" /> Bảng phân quyền hệ thống</h3>
            <p className="mt-2 text-sm text-slate-600">Phạm vi quyền nghiệp vụ của 4 vai trò trong hệ thống được kiểm soát qua Spring Security và JWT.</p>
            <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-[690px] w-full border-collapse text-left text-sm">
                <thead className="bg-slate-50 text-slate-700"><tr>{['Vai trò', 'Tài khoản', 'Cuộc thi', 'Bài dự thi'].map((column) => <th key={column} className="border-b border-slate-200 px-4 py-3 font-semibold">{column}</th>)}</tr></thead>
                <tbody>{ROLE_PERMISSIONS.map((item) => <tr key={item.role} className="border-b border-slate-100 last:border-0"><th className="px-4 py-3 font-semibold text-slate-800">{item.role}</th><td className="px-4 py-3 text-slate-600">{item.users}</td><td className="px-4 py-3 text-slate-600">{item.contests}</td><td className="px-4 py-3 text-slate-600">{item.submissions}</td></tr>)}</tbody>
              </table>
            </div>
            {onNavigate && <button type="button" onClick={() => onNavigate('users')} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">Đi đến Quản lý người dùng</button>}
          </div>
        )}

        {activeTab === 'notifications' && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900"><Bell size={19} className="text-blue-600" /> Tùy chọn thông báo hệ thống</h3>
            <p className="mt-2 text-sm text-slate-500">Các tùy chọn thông báo dưới đây được lưu trực tiếp trong cơ sở dữ liệu hệ thống.</p>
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
            <p className="mt-2 text-sm text-slate-600">Trạng thái kết nối các dịch vụ backend được kiểm tra trực tiếp qua <code>/api/admin/system-status</code>.</p>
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
          </div>
        )}

        {activeTab === 'backup' && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900"><ShieldCheck size={19} className="text-blue-600" /> Sao lưu & khôi phục cấu hình</h3>
            <p className="mt-2 text-sm text-slate-600">Xuất file JSON chứa cấu hình hệ thống đang áp dụng hoặc nhập lại cấu hình từ file đã lưu.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button type="button" onClick={exportSettings} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"><Download size={17} /> Xuất cấu hình JSON</button>
              <button type="button" onClick={() => importRef.current?.click()} className="inline-flex items-center gap-2 rounded-lg border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50"><Upload size={17} /> Nhập cấu hình JSON</button>
              <input ref={importRef} type="file" accept=".json,application/json" className="hidden" onChange={(event) => { void importSettings(event); }} aria-label="Chọn file cấu hình JSON" />
            </div>
            <p className="mt-3 text-xs text-slate-500">Giới hạn file 512 KB. Sau khi nhập, bấm Lưu cấu hình để áp dụng toàn hệ thống.</p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <span className="mr-auto flex items-center gap-1.5 text-xs text-slate-500">
          {hasChanges ? <><KeyRound size={14} className="text-amber-500" /> Có thay đổi cấu hình chưa lưu</> : <><CheckCircle2 size={14} className="text-emerald-600" /> Cấu hình đã lưu trong cơ sở dữ liệu</>}
        </span>
        <button type="button" onClick={restoreDefaults} disabled={saving} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"><RotateCcw size={16} /> Khôi phục mặc định</button>
        <button type="button" onClick={cancelDraft} disabled={!hasChanges || saving} className="rounded-lg border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40">Hủy thay đổi</button>
        <button type="button" onClick={() => { void saveDraft(); }} disabled={!hasChanges || saving} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"><Save size={16} /> {saving ? 'Đang lưu...' : 'Lưu cấu hình'}</button>
      </div>
    </section>
  );
}
