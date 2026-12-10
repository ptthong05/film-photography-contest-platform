import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, PlugZap, RefreshCw, RotateCcw, Save, Unplug, Wifi, WifiOff } from 'lucide-react';
import { Toast, type ToastNotice } from '../../../components/Toast';
import { adminOperationsService, type AdminAiStatus } from '../../../services/adminOperationsService';
import { aiConfigService, type AiRuntimeConfig } from '../../../services/aiConfigService';
import {
  AI_TABS,
  AiSettingsControls,
  DEFAULT_AI_SETTINGS,
  type AiFeatureKey,
  type AiSettings,
  type AiTab,
  type AiThresholdKey,
} from '../components/AiSettingsControls';

function toUiSettings(config: AiRuntimeConfig): AiSettings {
  return {
    features: {
      duplicateDetection: config.duplicateDetection,
      generatedDetection: config.generatedDetection,
      exifDigitalCheck: config.exifDigitalCheck,
      metadataConsistencyCheck: config.metadataConsistencyCheck,
      automaticClassification: config.automaticClassification,
      keywordSuggestion: config.keywordSuggestion,
      autoApproveWhenClean: config.autoApproveWhenClean,
      analytics: config.analytics,
      automaticReports: config.automaticReports,
    },
    thresholds: {
      duplicateSimilarity: config.duplicateSimilarity,
      generatedConfidence: config.generatedConfidence,
      maximumTags: config.maximumTags,
    },
  };
}

function toRuntimeConfig(settings: AiSettings): AiRuntimeConfig {
  return {
    duplicateDetection: settings.features.duplicateDetection,
    duplicateSimilarity: settings.thresholds.duplicateSimilarity,
    generatedDetection: settings.features.generatedDetection,
    generatedConfidence: settings.thresholds.generatedConfidence,
    exifDigitalCheck: settings.features.exifDigitalCheck,
    metadataConsistencyCheck: settings.features.metadataConsistencyCheck,
    automaticClassification: settings.features.automaticClassification,
    keywordSuggestion: settings.features.keywordSuggestion,
    maximumTags: settings.thresholds.maximumTags,
    autoApproveWhenClean: settings.features.autoApproveWhenClean,
    analytics: settings.features.analytics,
    automaticReports: settings.features.automaticReports,
  };
}

/** Cấu hình AI thật lưu trong MySQL: áp dụng ngưỡng trùng lặp, quét EXIF, kiểm tra metadata và module AI. */
export function AiSettingsView() {
  const [tab, setTab] = useState<AiTab>('general');
  const [saved, setSaved] = useState<AiSettings>(DEFAULT_AI_SETTINGS);
  const [draft, setDraft] = useState<AiSettings>(DEFAULT_AI_SETTINGS);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [aiStatus, setAiStatus] = useState<AdminAiStatus | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [togglingConnection, setTogglingConnection] = useState(false);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ id: Date.now(), message, type });
  };

  const checkStatus = useCallback(async () => {
    setCheckingStatus(true);
    try {
      const status = await adminOperationsService.getAiStatus();
      setAiStatus(status);
    } catch {
      setAiStatus(null);
    } finally {
      setCheckingStatus(false);
    }
  }, []);

  const handleDisconnect = async () => {
    setTogglingConnection(true);
    try {
      const status = await adminOperationsService.disconnectAi();
      setAiStatus(status);
      showToast('Đã ngắt kết nối AI Module nâng cao.', 'info');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Không thể ngắt kết nối AI Module.', 'error');
    } finally {
      setTogglingConnection(false);
    }
  };

  const handleReconnect = async () => {
    setTogglingConnection(true);
    try {
      const status = await adminOperationsService.connectAi();
      setAiStatus(status);
      if (status.status === 'UP') {
        showToast('Đã kết nối lại AI Module nâng cao.', 'success');
      } else {
        showToast(status.reason || 'Chưa kết nối được AI Module.', 'info');
      }
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Không thể kết nối lại AI Module.', 'error');
    } finally {
      setTogglingConnection(false);
    }
  };

  useEffect(() => {
    let active = true;
    aiConfigService
      .getConfig()
      .then((cfg) => {
        if (!active) return;
        const mapped = toUiSettings(cfg);
        setSaved(mapped);
        setDraft(mapped);
      })
      .catch(() => {
        // Giữ mặc định nếu chưa tải được từ máy chủ
      })
      .finally(() => {
        if (active) setLoadingConfig(false);
      });
    void checkStatus();
    return () => {
      active = false;
    };
  }, [checkStatus]);

  const hasUnsavedChanges = JSON.stringify(draft) !== JSON.stringify(saved);

  const handleToggle = (key: AiFeatureKey) => {
    setDraft((previous) => ({
      ...previous,
      features: { ...previous.features, [key]: !previous.features[key] },
    }));
  };

  const handleThresholdChange = (key: AiThresholdKey, value: number) => {
    setDraft((previous) => ({
      ...previous,
      thresholds: { ...previous.thresholds, [key]: value },
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await aiConfigService.updateConfig(toRuntimeConfig(draft));
      const mapped = toUiSettings(updated);
      setSaved(mapped);
      setDraft(mapped);
      showToast('Đã lưu cấu hình AI vào cơ sở dữ liệu và áp dụng ngay.', 'success');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Không thể lưu cấu hình AI lên máy chủ.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setDraft(saved);
    showToast('Đã hoàn tác các thay đổi chưa lưu.', 'info');
  };

  const handleReset = () => {
    setDraft({
      features: { ...DEFAULT_AI_SETTINGS.features },
      thresholds: { ...DEFAULT_AI_SETTINGS.thresholds },
    });
    showToast('Đã đưa về giá trị mặc định. Bấm Lưu cấu hình để áp dụng.', 'info');
  };

  const isModuleUp = aiStatus?.status === 'UP';
  const isManuallyDisconnected = aiStatus?.status === 'DOWN' && (aiStatus.reason?.includes('ngắt kết nối') ?? false);

  return (
    <div className="relative space-y-5">
      <Toast toast={toast} onClose={() => setToast(null)} />

      <div className="rounded-xl border border-slate-200 bg-white px-4 pt-3 shadow-sm sm:px-5">
        <nav aria-label="Nhóm thiết lập AI" className="flex flex-wrap gap-x-5 gap-y-1 border-b border-slate-200">
          {AI_TABS.map(({ id, label }) => (
            <button key={id} type="button" onClick={() => setTab(id)}
              aria-pressed={tab === id}
              className={`border-b-2 px-1 py-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                tab === id ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-blue-700'
              }`}>{label}</button>
          ))}
        </nav>

        <div className="py-4 space-y-3">
          <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-center">
            <div className="flex items-start gap-3">
              <span className={`rounded-full p-2 ${isModuleUp ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'}`}>
                {isModuleUp ? <Wifi size={19} aria-hidden="true" /> : <WifiOff size={19} aria-hidden="true" />}
              </span>
              <div>
                <p className="font-semibold text-[#0B356B]">
                  Bộ quét nội bộ (pHash DCT + EXIF + Đối chiếu Metadata): <span className="text-emerald-700">Đang hoạt động</span>
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  AI Module nâng cao (Deepfake ViT & CLIP Tagging):{' '}
                  {isModuleUp ? (
                    <span className="font-semibold text-emerald-700">
                      Đã kết nối ({aiStatus.model ?? 'ViT'}{aiStatus.tagSuggestionModel ? ` · ${aiStatus.tagSuggestionModel}` : ''})
                    </span>
                  ) : (
                    <span className="font-medium text-amber-700">
                      {aiStatus?.reason || 'Chưa kết nối — cần bật container ai-module và cấu hình AI_MODULE_BASE_URL'}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isModuleUp ? (
                <button type="button" onClick={() => void handleDisconnect()} disabled={togglingConnection || checkingStatus}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50">
                  <Unplug size={15} aria-hidden="true" />
                  {togglingConnection ? 'Đang ngắt...' : 'Ngắt kết nối'}
                </button>
              ) : isManuallyDisconnected ? (
                <button type="button" onClick={() => void handleReconnect()} disabled={togglingConnection || checkingStatus}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50">
                  <PlugZap size={15} aria-hidden="true" />
                  {togglingConnection ? 'Đang kết nối...' : 'Kết nối lại'}
                </button>
              ) : null}
              <button type="button" onClick={() => void checkStatus()} disabled={checkingStatus || togglingConnection}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50">
                <RefreshCw size={15} className={checkingStatus ? 'animate-spin' : ''} aria-hidden="true" />
                {checkingStatus ? 'Đang kiểm tra...' : 'Kiểm tra kết nối'}
              </button>
            </div>
          </div>
          {loadingConfig && (
            <p className="text-xs text-slate-500">Đang tải cấu hình AI từ cơ sở dữ liệu...</p>
          )}
        </div>
      </div>

      <AiSettingsControls tab={tab} settings={draft}
        onToggle={handleToggle} onThresholdChange={handleThresholdChange} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 text-xs text-slate-500">
          {hasUnsavedChanges
            ? 'Có thay đổi cấu hình AI chưa lưu'
            : <><CheckCircle2 size={14} className="text-emerald-600" /> Cấu hình AI đã đồng bộ với cơ sở dữ liệu</>}
        </span>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleReset} disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">
            <RotateCcw size={16} aria-hidden="true" /> Mặc định
          </button>
          <button type="button" onClick={handleCancel} disabled={!hasUnsavedChanges || saving}
            className="rounded-lg border border-blue-200 bg-white px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40">
            Hủy
          </button>
          <button type="button" onClick={() => void handleSave()} disabled={!hasUnsavedChanges || saving}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40">
            <Save size={16} aria-hidden="true" /> {saving ? 'Đang lưu...' : 'Lưu cấu hình'}
          </button>
        </div>
      </div>
    </div>
  );
}
