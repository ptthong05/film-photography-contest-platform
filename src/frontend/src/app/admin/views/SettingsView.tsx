import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, KeyRound, RotateCcw, Save } from 'lucide-react';
import {
  DEFAULT_SYSTEM_SETTINGS,
  SettingsToggle,
  SystemSettings,
  type SystemSettingsData,
} from '../components/SystemSettings';
import { HomePagesSettings } from '../components/HomePagesSettings';
import { Toast, type ToastNotice } from '../../../components/Toast';
import {
  fetchSystemConfig,
  getCachedSystemConfig,
  saveSystemConfig,
} from '../../../services/systemConfigService';

const TAB_ITEMS = [
  { id: 'general', label: 'Thông tin chung' },
  { id: 'pages', label: 'Trang Điều khoản & Hỗ trợ' },
  { id: 'notifications', label: 'Thông báo hệ thống' },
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

/** Trang Cài đặt hệ thống của Admin: đọc và lưu cấu hình thật vào MySQL, áp dụng đồng loạt lên mọi giao diện. */
export function SettingsView() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [saved, setSaved] = useState<SystemSettingsData>(() => getCachedSystemConfig());
  const [draft, setDraft] = useState<SystemSettingsData>(() => getCachedSystemConfig());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [errors, setErrors] = useState<Partial<Record<'platformName' | 'supportEmail', string>>>({});
  const [logoError, setLogoError] = useState('');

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

  return (
    <section className="relative space-y-5" aria-label="Cài đặt hệ thống của quản trị viên">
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

        {activeTab === 'pages' && (
          <HomePagesSettings value={draft} onChange={updateDraft} />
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
