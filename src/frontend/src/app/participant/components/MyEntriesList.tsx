import React, { useState, useEffect, useCallback } from 'react';
import {
  FileText, ArrowLeft, Cpu, Disc, Sparkles, AlertCircle, Camera, Edit3, Trash2, AlertTriangle, Eye
} from 'lucide-react';
import {
  submissionService,
  type BackendSubmissionResponse,
  type VerificationEventItem,
} from '../../../services/submissionService';
import { authService } from '../../../services/authService';
import { API_BASE_URL } from '../../../services/apiConfig';
import { participantStorageKey } from '../../../utils/participantStorage';

export interface EntryDetail {
  id: string;
  contestId: string;
  contestTitle?: string;
  category?: string;
  frameId?: string | null;
  title: string;
  description: string;
  photoUrl: string;
  submittedAt: string;
  status: 'Đang chờ duyệt' | 'Đã duyệt' | 'Từ chối' | 'Đã chấm' | 'Đã xóa' | string;
  rejectReason?: string;
  isFromApi?: boolean;
  aiAnalysis?: {
    summary: string;
    grainQuality: string;
    lightingIssue: string;
    compositionReview: string;
    recommendation: string;
  };
  filmBrand?: string;
  filmStock?: string;
  iso?: number | string;
  cameraBody?: string;
  lens?: string;
  filmFormat?: string;
  frameNumber?: string;
  shootingDate?: string;
  shutterSpeed?: string;
  aperture?: string;
  focalLength?: string;
  shootingLocation?: string;
  developingLab?: string;
  scanSpec?: string;
}

function resolveAssetUrl(url?: string | null): string {
  if (!url) return 'https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=800&q=80';
  if (url.startsWith('/api/')) {
    const origin = API_BASE_URL.replace(/\/api\/?$/, '');
    return `${origin}${url}`;
  }
  return url;
}

function mapApiSubmissionToEntry(item: BackendSubmissionResponse): EntryDetail {
  const status: EntryDetail['status'] =
    item.status === 'VERIFIED' ? 'Đã duyệt' : item.status === 'REJECTED' ? 'Từ chối' : 'Đang chờ duyệt';
  return {
    id: item.id,
    contestId: item.contestId,
    contestTitle: item.contestTitle || `Cuộc thi #${item.contestId}`,
    category: item.category || 'Đời sống',
    frameId: item.frameId,
    title: item.title,
    description: item.description || '',
    photoUrl: resolveAssetUrl(item.imageUrls?.[0] || item.thumbnailUrls?.[0]),
    submittedAt: item.submittedAt ? item.submittedAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
    status,
    rejectReason: item.rejectionReason || undefined,
    isFromApi: true,
    filmBrand: item.metadata?.filmBrand || '',
    filmStock: item.metadata?.filmStock || '',
    iso: item.metadata?.iso ?? 400,
    cameraBody: item.metadata?.camera || '',
    lens: item.metadata?.lens || '',
    filmFormat: item.metadata?.filmFormat || '35mm',
    frameNumber: item.metadata?.frameNumber || '1',
    shootingDate: item.metadata?.shootingDate || '',
    shootingLocation: item.metadata?.shootingLocation || '',
    developingLab: item.metadata?.developingLab || '',
    scanSpec: item.metadata?.scanSpec || '',
  };
}

const INITIAL_ENTRIES: EntryDetail[] = [
  {
    id: 'sub-004',
    contestId: '2',
    contestTitle: 'CUỘC THI PHIM 2026 • FILM & CITY',
    title: 'Thành phố lúc hoàng hôn',
    description: 'Sài Gòn chuyển mình trong khoảnh khắc giao thòa giữa ngày và đêm.',
    photoUrl: 'https://images.unsplash.com/photo-1514565131-fce0801e5785?q=85&w=1000&auto=format&fit=crop',
    submittedAt: '15/10/2026',
    status: 'Từ chối',
    rejectReason: 'Ảnh scan bị lóa sáng phần rìa trái, thông số Metadata không khớp với định dạng chuẩn của dòng máy cơ.',
    aiAnalysis: {
      summary: 'Hệ thống AI computer vision đã quét và phát hiện bất thường quang học trên bản scan.',
      grainQuality: 'Hạt grain bị bết ở vùng tối (shadows) do quá trình tráng thuốc thiếu nhiệt độ.',
      lightingIssue: 'Xuất hiện hiện tượng lóa sáng (light leak) do nắp lưng máy cơ đóng không khít khi chụp.',
      compositionReview: 'Bố cục đường phố góc rộng tốt, cân bằng đối xứng nhưng vi phạm quy chuẩn kỹ thuật scan âm bản.',
      recommendation: 'Cần mang cuộn film ra lab uy tín để scan lại khung hình hoặc chụp bù sáng ở cuộn tiếp theo.'
    },
    filmBrand: 'Ilford HP5 Plus 400',
    iso: 400,
    cameraBody: 'Leica M6',
    lens: 'Summicron 35mm f/2.0',
    shootingLocation: 'Quận 1, TP. Hồ Chí Minh'
  },
  {
    id: 'sub-001',
    contestId: '1',
    contestTitle: 'CUỘC THI PHIM 2025 • ANALOG MOMENTS',
    title: 'NIỀM VUI KHÔNG LỜI',
    description: 'Giữa thảm cỏ xanh trải dài dưới ánh sáng dịu dàng, một chú chó nhỏ đứng lặng.',
    photoUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=85&w=1000&auto=format&fit=crop',
    submittedAt: '22/10/2026',
    status: 'Đang chờ duyệt',
    filmBrand: 'Kodak Portra 400',
    iso: 400,
    cameraBody: 'Canon AE-1 Program',
    lens: 'Canon FD 50mm f/1.8',
    shootingLocation: 'Đồi chè Cầu Đất, Lâm Đồng'
  }
];

export function MyEntriesList() {
  const [entries, setEntries] = useState<EntryDetail[]>([]);
  const [isApiSynced, setIsApiSynced] = useState<boolean>(false);

  const [selectedEntry, setSelectedEntry] = useState<EntryDetail | null>(null);
  const [verificationHistory, setVerificationHistory] = useState<VerificationEventItem[]>([]);
  const [editingEntry, setEditingEntry] = useState<EntryDetail | null>(null);
  const [editFile, setEditFile] = useState<File | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState<boolean>(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [filterTab, setFilterTab] = useState<'Tất cả' | 'Đang chờ duyệt' | 'Đã duyệt / Đã chấm' | 'Từ chối'>('Tất cả');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const syncCountToDashboard = (currentEntries: EntryDetail[]) => {
    localStorage.setItem(participantStorageKey('participant_total_entries_count'), currentEntries.length.toString());
    window.dispatchEvent(new Event('storage'));
  };

  const loadEntries = useCallback(async () => {
    try {
      localStorage.removeItem(participantStorageKey('participant_trash_entries'));

      if (authService.getToken()) {
        try {
          const apiList = await submissionService.getMySubmissionsRaw();
          const mapped = apiList.map(mapApiSubmissionToEntry);
          setIsApiSynced(true);
          setEntries(mapped);
          syncCountToDashboard(mapped);
          return;
        } catch {
          setIsApiSynced(false);
        }
      }

      const entriesKey = participantStorageKey('participant_entries');
      const savedEntries = localStorage.getItem(entriesKey);
      if (savedEntries) {
        const parsed: EntryDetail[] = JSON.parse(savedEntries);
        setEntries(parsed);
        syncCountToDashboard(parsed);
      } else if (authService.getCurrentUser()) {
        // Tài khoản đã đăng nhập chưa nộp bài nào -> hiển thị rỗng (không nạp bài mẫu)
        setEntries([]);
        syncCountToDashboard([]);
      } else {
        setEntries(INITIAL_ENTRIES);
        localStorage.setItem(entriesKey, JSON.stringify(INITIAL_ENTRIES));
        syncCountToDashboard(INITIAL_ENTRIES);
      }
    } catch {
      // ignore storage fallback error
    }
  }, []);

  useEffect(() => {
    void loadEntries();
    const onRefresh = () => {
      void loadEntries();
    };
    window.addEventListener('authChanged', onRefresh);
    window.addEventListener('filmcontest:submissions-updated', onRefresh);
    window.addEventListener('entrySubmitted', onRefresh);
    window.addEventListener('storage', onRefresh);
    return () => {
      window.removeEventListener('authChanged', onRefresh);
      window.removeEventListener('filmcontest:submissions-updated', onRefresh);
      window.removeEventListener('entrySubmitted', onRefresh);
      window.removeEventListener('storage', onRefresh);
    };
  }, [loadEntries]);

  useEffect(() => {
    if (!selectedEntry?.isFromApi) {
      setVerificationHistory([]);
      return;
    }
    void submissionService
      .getVerificationHistory(selectedEntry.id)
      .then(setVerificationHistory)
      .catch(() => setVerificationHistory([]));
  }, [selectedEntry]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleSaveFullEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    setEditError(null);

    if (editingEntry.status !== 'Đang chờ duyệt' && editingEntry.status !== 'Chờ duyệt') {
      setEditError('Bài dự thi đã được Ban tổ chức phê duyệt hoặc từ chối, không thể thay đổi thông tin!');
      return;
    }

    if (editingEntry.isFromApi && authService.getToken()) {
      setIsSavingEdit(true);
      const formData = new FormData();
      formData.append('contestId', editingEntry.contestId);
      formData.append('title', (editingEntry.title || '').trim());
      if (editingEntry.description) formData.append('description', editingEntry.description);
      formData.append('category', editingEntry.category || 'Đời sống');
      if (editingEntry.frameId) formData.append('frameId', editingEntry.frameId);
      formData.append('filmBrand', (editingEntry.filmBrand || 'Kodak').trim());
      formData.append('filmStock', (editingEntry.filmStock || editingEntry.filmBrand || 'Kodak Portra 400').trim());
      formData.append('iso', String(Math.max(1, Number(editingEntry.iso) || 400)));
      formData.append('camera', (editingEntry.cameraBody || 'Nikon FM2').trim());
      formData.append('lens', (editingEntry.lens || '50mm f/1.8').trim());
      formData.append('format', (editingEntry.filmFormat || '35mm').trim());
      formData.append('frameNumber', String(Math.max(1, Number(editingEntry.frameNumber) || 1)));
      if (editingEntry.shootingDate) formData.append('shootingDate', editingEntry.shootingDate);
      formData.append('shootingLocation', (editingEntry.shootingLocation || 'Việt Nam').trim());
      formData.append('developingLab', (editingEntry.developingLab || 'Lab 35').trim());
      formData.append('scanningSpecs', (editingEntry.scanSpec || 'Noritsu HS-1800').trim());
      if (editFile) {
        formData.append('file', editFile);
      }

      try {
        const updatedItem = await submissionService.updateMySubmission(editingEntry.id, formData);
        const mapped = mapApiSubmissionToEntry(updatedItem);
        const updatedList = entries.map((item) => (item.id === editingEntry.id ? mapped : item));
        setEntries(updatedList);
        syncCountToDashboard(updatedList);
        setEditingEntry(null);
        setEditFile(null);
        setIsSavingEdit(false);
        showToast('Đã cập nhật bài dự thi lên CSDL thành công!');
      } catch (err) {
        setEditError(err instanceof Error ? err.message : 'Không thể cập nhật bài dự thi.');
        setIsSavingEdit(false);
      }
      return;
    }

    const updated = entries.map(item => item.id === editingEntry.id ? editingEntry : item);
    setEntries(updated);
    localStorage.setItem(participantStorageKey('participant_entries'), JSON.stringify(updated));
    syncCountToDashboard(updated);
    window.dispatchEvent(new Event('filmcontest:submissions-updated'));
    window.dispatchEvent(new Event('storage'));
    setEditingEntry(null);
    setEditFile(null);
    showToast('Đã lưu và cập nhật toàn bộ thông tin bài dự thi thành công!');
  };

  const handleDeleteEntry = async (id: string) => {
    const itemToDelete = entries.find(item => item.id === id);
    if (!itemToDelete) return;

    if (itemToDelete.isFromApi && authService.getToken()) {
      try {
        await submissionService.deleteMySubmission(id);
        const remaining = entries.filter(item => item.id !== id);
        setEntries(remaining);
        syncCountToDashboard(remaining);
        window.dispatchEvent(new Event('entrySubmitted'));
        window.dispatchEvent(new Event('filmcontest:submissions-updated'));
        setDeleteId(null);
        showToast('Đã xóa bài dự thi thành công! Bạn có thể nộp lại bài mới cho cuộc thi này.');
      } catch (err) {
        setDeleteId(null);
        showToast(err instanceof Error ? err.message : 'Không thể xóa bài dự thi này.');
      }
      return;
    }

    const updatedEntries = entries.filter(item => item.id !== id);
    setEntries(updatedEntries);
    localStorage.setItem(participantStorageKey('participant_entries'), JSON.stringify(updatedEntries));
    syncCountToDashboard(updatedEntries);
    window.dispatchEvent(new Event('entrySubmitted'));
    window.dispatchEvent(new Event('filmcontest:submissions-updated'));

    setDeleteId(null);
    showToast('Đã xóa bài dự thi thành công! Bạn có thể nộp lại bài mới cho cuộc thi này.');
  };

  const countAll = entries.length;
  const countPending = entries.filter(e => e.status === 'Đang chờ duyệt').length;
  const countApproved = entries.filter(e => e.status === 'Đã duyệt' || e.status === 'Đã chấm').length;
  const countRejected = entries.filter(e => e.status === 'Từ chối').length;

  const filteredEntries = entries.filter(item => {
    if (filterTab === 'Tất cả') return true;
    if (filterTab === 'Đang chờ duyệt') return item.status === 'Đang chờ duyệt';
    if (filterTab === 'Đã duyệt / Đã chấm') return item.status === 'Đã duyệt' || item.status === 'Đã chấm';
    if (filterTab === 'Từ chối') return item.status === 'Từ chối';
    return true;
  });

  if (editingEntry) {
    return (
      <form onSubmit={handleSaveFullEdit} className="space-y-8 max-w-7xl mx-auto pb-24 animate-fade-in font-sans text-slate-900">
        {toastMessage && (
          <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white px-6 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 border border-slate-700 animate-bounce text-sm font-bold">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <span>{toastMessage}</span>
          </div>
        )}

        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <button
            type="button"
            onClick={() => { setEditingEntry(null); setEditFile(null); setEditError(null); }}
            className="flex items-center gap-2 px-6 py-3.5 bg-white hover:bg-slate-100 text-slate-800 font-extrabold rounded-2xl border border-slate-200 text-xs transition cursor-pointer shadow-sm active:scale-95"
          >
            <ArrowLeft className="w-4 h-4" /> Hủy bỏ & Quay lại
          </button>
          <button
            type="submit"
            disabled={isSavingEdit}
            className="px-8 py-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-black text-xs rounded-2xl shadow-lg transition cursor-pointer active:scale-95"
          >
            {isSavingEdit ? 'Đang lưu...' : 'Lưu Tất Cả Thay Đổi'}
          </button>
        </div>

        {editError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
            {editError}
          </div>
        )}

        <div className="bg-white p-8 md:p-10 rounded-3xl border border-slate-200/90 shadow-sm space-y-4">
          <span className="text-xs font-black text-indigo-600 uppercase tracking-widest bg-indigo-50 px-3.5 py-1.5 rounded-full inline-block border border-indigo-200">
            ● CHẾ ĐỘ CHỈNH SỬA TÁC PHẨM: {editingEntry.contestTitle || 'CUỘC THI PHIM'}
          </span>
          <div className="space-y-2">
            <label className="text-xs font-black uppercase text-slate-400">Tiêu đề tác phẩm *</label>
            <input
              type="text"
              value={editingEntry.title || ''}
              onChange={(e) => setEditingEntry({ ...editingEntry, title: e.target.value })}
              className="w-full text-xl font-bold text-slate-900 px-4 py-2.5 rounded-xl border border-indigo-200 focus:outline-none focus:border-indigo-600 bg-slate-50"
              required
            />
          </div>
          <p className="text-xs font-bold text-slate-400">📅 Ngày nộp: {editingEntry.submittedAt} • Mã hồ sơ: {editingEntry.id}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-6 space-y-8">
            <div className="bg-slate-900 rounded-3xl p-5 shadow-2xl overflow-hidden border border-slate-800 space-y-4">
              <div className="w-full h-auto max-h-[450px] overflow-hidden rounded-2xl bg-black flex items-center justify-center">
                <img
                  src={editingEntry.photoUrl}
                  alt={editingEntry.title}
                  className="w-full h-full object-contain max-h-[450px]"
                />
              </div>

              <label className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-2xl shadow-lg transition flex items-center justify-center gap-2 cursor-pointer active:scale-95">
                <Camera className="w-4 h-4" /> Tải lên / Thay ảnh dự thi mới
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      const file = e.target.files[0];
                      setEditFile(file);
                      const reader = new FileReader();
                      reader.onload = (uploadEvent) => {
                        if (uploadEvent.target?.result) {
                          setEditingEntry({ ...editingEntry, photoUrl: uploadEvent.target.result as string });
                          showToast('Đã chọn ảnh mới để cập nhật!');
                        }
                      };
                      reader.readAsDataURL(file);
                    }
                  }}
                  className="hidden"
                />
              </label>
            </div>

            <div className="bg-white p-8 md:p-10 rounded-3xl border border-slate-200/90 shadow-sm space-y-4">
              <h3 className="font-black text-slate-900 text-lg flex items-center gap-3 border-b border-slate-100 pb-4">
                <FileText className="w-6 h-6 text-indigo-600" /> Chỉnh sửa mô tả & Thông điệp nghệ thuật
              </h3>
              <textarea
                rows={6}
                value={editingEntry.description || ''}
                onChange={(e) => setEditingEntry({ ...editingEntry, description: e.target.value })}
                className="w-full text-sm md:text-base text-slate-700 leading-relaxed bg-slate-50 p-6 rounded-2xl border border-slate-200 focus:outline-none focus:border-indigo-600 font-serif"
                placeholder="Nhập thông điệp nghệ thuật..."
              />
            </div>
          </div>

          <div className="lg:col-span-6 space-y-8">
            <div className="bg-white p-8 md:p-10 rounded-3xl border border-slate-200/90 shadow-sm space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h3 className="font-black text-slate-900 text-lg flex items-center gap-3">
                  <Disc className="w-6 h-6 text-indigo-600" /> Chỉnh Sửa Hồ Sơ Kỹ Thuật Máy & Phim Chi Tiết
                </h3>
              </div>

              <div className="max-h-[620px] overflow-y-auto pr-2 space-y-4 custom-scrollbar">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-1.5">
                    <label className="text-slate-400 text-xs uppercase font-black tracking-wider">Hãng phim (Film Brand)</label>
                    <input
                      type="text"
                      value={editingEntry.filmBrand || ''}
                      onChange={(e) => setEditingEntry({ ...editingEntry, filmBrand: e.target.value })}
                      className="w-full font-extrabold text-slate-900 text-sm bg-white px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-600"
                    />
                  </div>
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-1.5">
                    <label className="text-slate-400 text-xs uppercase font-black tracking-wider">Loại phim (Film Stock)</label>
                    <input
                      type="text"
                      value={editingEntry.filmStock || ''}
                      onChange={(e) => setEditingEntry({ ...editingEntry, filmStock: e.target.value })}
                      className="w-full font-extrabold text-slate-900 text-sm bg-white px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-1.5">
                    <label className="text-slate-400 text-xs uppercase font-black tracking-wider">ISO</label>
                    <input
                      type="number"
                      min={1}
                      value={editingEntry.iso || 400}
                      onChange={(e) => setEditingEntry({ ...editingEntry, iso: e.target.value })}
                      className="w-full font-extrabold text-slate-800 text-sm bg-white px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-600"
                    />
                  </div>
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-1.5">
                    <label className="text-slate-400 text-xs uppercase font-black tracking-wider">Khổ phim (Format)</label>
                    <input
                      type="text"
                      value={editingEntry.filmFormat || '35mm'}
                      onChange={(e) => setEditingEntry({ ...editingEntry, filmFormat: e.target.value })}
                      className="w-full font-extrabold text-slate-800 text-sm bg-white px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-600"
                    />
                  </div>
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-1.5">
                    <label className="text-slate-400 text-xs uppercase font-black tracking-wider">Số Frame</label>
                    <input
                      type="number"
                      min={1}
                      value={editingEntry.frameNumber || '1'}
                      onChange={(e) => setEditingEntry({ ...editingEntry, frameNumber: e.target.value })}
                      className="w-full font-extrabold text-slate-800 text-sm bg-white px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-slate-50 p-4.5 rounded-2xl border border-slate-200 space-y-1.5">
                    <label className="text-slate-400 text-xs uppercase font-black tracking-wider">Thân Máy (Body)</label>
                    <input
                      type="text"
                      value={editingEntry.cameraBody || ''}
                      onChange={(e) => setEditingEntry({ ...editingEntry, cameraBody: e.target.value })}
                      className="w-full font-extrabold text-slate-800 text-sm bg-white px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-600"
                    />
                  </div>
                  <div className="bg-slate-50 p-4.5 rounded-2xl border border-slate-200 space-y-1.5">
                    <label className="text-slate-400 text-xs uppercase font-black tracking-wider">Ống Kính (Lens)</label>
                    <input
                      type="text"
                      value={editingEntry.lens || ''}
                      onChange={(e) => setEditingEntry({ ...editingEntry, lens: e.target.value })}
                      className="w-full font-extrabold text-slate-800 text-sm bg-white px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-1.5">
                    <label className="text-slate-400 text-xs uppercase font-black tracking-wider">Lab tráng phim</label>
                    <input
                      type="text"
                      value={editingEntry.developingLab || ''}
                      onChange={(e) => setEditingEntry({ ...editingEntry, developingLab: e.target.value })}
                      className="w-full font-extrabold text-slate-800 text-sm bg-white px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-600"
                    />
                  </div>
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-1.5">
                    <label className="text-slate-400 text-xs uppercase font-black tracking-wider">Thông số Scan</label>
                    <input
                      type="text"
                      value={editingEntry.scanSpec || ''}
                      onChange={(e) => setEditingEntry({ ...editingEntry, scanSpec: e.target.value })}
                      className="w-full font-extrabold text-slate-800 text-sm bg-white px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-600"
                    />
                  </div>
                </div>

                <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-1.5">
                  <label className="text-slate-400 text-xs uppercase font-black tracking-wider">Địa điểm bấm máy</label>
                  <input
                    type="text"
                    value={editingEntry.shootingLocation || ''}
                    onChange={(e) => setEditingEntry({ ...editingEntry, shootingLocation: e.target.value })}
                    className="w-full font-black text-slate-900 text-sm bg-white px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-indigo-600"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </form>
    );
  }

  if (selectedEntry) {
    return (
      <div className="space-y-8 max-w-7xl mx-auto pb-24 animate-fade-in font-sans text-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <button
            onClick={() => setSelectedEntry(null)}
            className="flex items-center gap-2 px-6 py-3.5 bg-white hover:bg-slate-100 text-slate-800 font-extrabold rounded-2xl border border-slate-200 text-xs transition cursor-pointer shadow-sm active:scale-95"
          >
            <ArrowLeft className="w-4 h-4" /> Quay lại danh sách bài nộp
          </button>
          <span className={`px-5 py-2.5 rounded-full text-xs font-black ${
            selectedEntry.status === 'Từ chối' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
          }`}>
            ● {selectedEntry.status}
          </span>
        </div>

        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-1.5">
          <span className="text-[11px] font-semibold text-blue-600 uppercase tracking-wider bg-blue-50 px-2.5 py-0.5 rounded-full inline-block border border-blue-200">
            {selectedEntry.contestTitle || 'CUỘC THI PHIM'}
          </span>
          <h1 className="text-xl md:text-2xl font-bold text-[#0B356B] tracking-tight">{selectedEntry.title}</h1>
          <p className="text-xs text-slate-400 font-medium">📅 Ngày nộp chính thức: {selectedEntry.submittedAt} • Mã hồ sơ tác phẩm: <strong className="text-slate-700">{selectedEntry.id}</strong></p>
        </div>

        {/* NẾU LÀ BÀI BỊ TỪ CHỐI -> HIỂN THỊ KHUNG NGUYÊN NHÂN VÀ AI PHÂN TÍCH ẢNH NGAY TRONG TRANG CHI TIẾT */}
        {selectedEntry.status === 'Từ chối' && (
          <div className="space-y-6">
            <div className="bg-rose-50 border-2 border-rose-200 p-8 rounded-3xl shadow-sm space-y-3">
              <div className="flex items-center gap-3 text-rose-700">
                <AlertTriangle className="w-7 h-7 flex-shrink-0" />
                <h3 className="text-xl font-black uppercase tracking-tight">Nguyên nhân từ chối chính thức</h3>
              </div>
              <p className="text-sm md:text-base font-bold text-rose-950 leading-relaxed bg-white p-5 rounded-2xl border border-rose-200 shadow-inner">
                {selectedEntry.rejectReason || 'Không đạt tiêu chuẩn kỹ thuật quét ảnh phim của Ban tổ chức.'}
              </p>
            </div>

            <div className="bg-purple-900 text-white p-8 md:p-10 rounded-3xl shadow-xl space-y-6 border border-purple-700">
              <div className="flex items-center gap-3 border-b border-purple-800 pb-4">
                <Cpu className="w-8 h-8 text-purple-400 animate-pulse" />
                <div>
                  <h3 className="text-2xl font-black">AI Phân Tích Ảnh Bài Thi (Computer Vision Report)</h3>
                  <p className="text-xs text-purple-300">Báo cáo đánh giá chi tiết lỗi hình ảnh và thông số quang học</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
                <div className="bg-purple-950/70 p-6 rounded-2xl border border-purple-800/80 space-y-2">
                  <p className="text-xs font-black text-purple-300 uppercase tracking-wider">🔬 Đánh giá hạt Film (Grain)</p>
                  <p className="font-semibold text-purple-100 leading-relaxed">{selectedEntry.aiAnalysis?.grainQuality || 'Cấu trúc hạt film ổn định nhưng độ bão hòa màu chưa tối ưu.'}</p>
                </div>
                <div className="bg-purple-950/70 p-6 rounded-2xl border border-purple-800/80 space-y-2">
                  <p className="text-xs font-black text-purple-300 uppercase tracking-wider">💡 Phân tích ánh sáng (Lighting)</p>
                  <p className="font-semibold text-purple-100 leading-relaxed">{selectedEntry.aiAnalysis?.lightingIssue || 'Phát hiện vùng chói sáng gắt và hiện tượng lóa quang học cục bộ.'}</p>
                </div>
                <div className="bg-purple-950/70 p-6 rounded-2xl border border-purple-800/80 space-y-2">
                  <p className="text-xs font-black text-purple-300 uppercase tracking-wider">🖼 Đánh giá bố cục (Composition)</p>
                  <p className="font-semibold text-purple-100 leading-relaxed">{selectedEntry.aiAnalysis?.compositionReview || 'Đường dẫn hướng khung hình tốt nhưng điểm rơi chủ thể bị lệch góc.'}</p>
                </div>
                <div className="bg-purple-950/70 p-6 rounded-2xl border border-purple-800/80 space-y-2">
                  <p className="text-xs font-black text-purple-300 uppercase tracking-wider">🛠 Khuyến nghị khắc phục</p>
                  <p className="font-semibold text-purple-100 leading-relaxed">{selectedEntry.aiAnalysis?.recommendation || 'Kiểm tra lại cơ chế buồng tối máy ảnh và thực hiện scan lại frame.'}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-6 space-y-8">
            <div className="bg-slate-900 rounded-3xl p-5 shadow-2xl overflow-hidden border border-slate-800">
              <img
                src={selectedEntry.photoUrl}
                alt={selectedEntry.title}
                className="w-full h-auto max-h-[650px] object-contain rounded-2xl mx-auto shadow-2xl"
              />
            </div>
            <div className="bg-white p-8 md:p-10 rounded-3xl border border-slate-200/90 shadow-sm space-y-5">
              <h3 className="font-black text-slate-900 text-lg flex items-center gap-3 border-b border-slate-100 pb-4">
                <FileText className="w-6 h-6 text-blue-600" /> Mô tả tác phẩm & Thông điệp nghệ thuật
              </h3>
              <div className="text-sm md:text-base text-slate-700 leading-relaxed italic bg-slate-50 p-6 rounded-2xl border border-slate-200/80 shadow-inner font-serif">
                "{selectedEntry.description}"
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-8">
            <div className="bg-white p-8 md:p-10 rounded-3xl border border-slate-200/90 shadow-sm space-y-6">
              <h3 className="font-black text-slate-900 text-lg flex items-center gap-3 border-b border-slate-100 pb-4">
                <Disc className="w-6 h-6 text-blue-600" /> Hồ Sơ Kỹ Thuật Máy & Phim Chi Tiết
              </h3>
              <div className="space-y-4">
                <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-1">
                  <p className="text-slate-400 text-xs uppercase font-black">Hãng & Loại Phim</p>
                  <p className="font-black text-slate-900 text-base">
                    {[selectedEntry.filmBrand, selectedEntry.filmStock].filter(Boolean).join(' · ') || 'Kodak Portra 400'}
                    {selectedEntry.iso ? ` (ISO ${selectedEntry.iso})` : ''}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-slate-50 p-4.5 rounded-2xl border border-slate-200">
                    <p className="text-slate-400 text-xs uppercase font-black">Thân Máy (Body)</p>
                    <p className="font-extrabold text-slate-800 text-sm mt-1">{selectedEntry.cameraBody || '—'}</p>
                  </div>
                  <div className="bg-slate-50 p-4.5 rounded-2xl border border-slate-200">
                    <p className="text-slate-400 text-xs uppercase font-black">Ống Kính (Lens)</p>
                    <p className="font-extrabold text-slate-800 text-sm mt-1">{selectedEntry.lens || '—'}</p>
                  </div>
                  <div className="bg-slate-50 p-4.5 rounded-2xl border border-slate-200">
                    <p className="text-slate-400 text-xs uppercase font-black">Khổ phim & Frame</p>
                    <p className="font-extrabold text-slate-800 text-sm mt-1">{selectedEntry.filmFormat || '35mm'} · Frame #{selectedEntry.frameNumber || '1'}</p>
                  </div>
                  <div className="bg-slate-50 p-4.5 rounded-2xl border border-slate-200">
                    <p className="text-slate-400 text-xs uppercase font-black">Lab & Scan</p>
                    <p className="font-extrabold text-slate-800 text-sm mt-1">{selectedEntry.developingLab || '—'} {selectedEntry.scanSpec ? `(${selectedEntry.scanSpec})` : ''}</p>
                  </div>
                </div>
                {verificationHistory.length > 0 && (
                  <div className="bg-blue-50/60 p-4 rounded-2xl border border-blue-200 space-y-2">
                    <p className="text-xs font-black text-blue-800 uppercase">Lịch sử xác minh & Kiểm duyệt</p>
                    <ul className="space-y-1.5 text-xs text-slate-700">
                      {verificationHistory.map((ev) => (
                        <li key={ev.id} className="flex items-start justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-blue-100">
                          <span><strong>{ev.action}</strong>{ev.reason ? `: ${ev.reason}` : ''}</span>
                          <span className="text-slate-400 shrink-0">{ev.createdAt ? ev.createdAt.slice(0, 10) : ''}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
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

      {/* Hộp xác nhận xóa bài dự thi */}
      {deleteId && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-fade-in shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-rose-900">Bạn có chắc chắn muốn xóa bài dự thi này không?</h4>
              <p className="text-xs text-rose-700">
                Bài dự thi sẽ bị xóa khỏi hệ thống và sau khi xóa bạn mới có thể nộp bài lại cho cuộc thi này.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
            <button
              onClick={() => setDeleteId(null)}
              className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-xl border border-slate-200 transition cursor-pointer"
            >
              Không
            </button>
            <button
              onClick={() => void handleDeleteEntry(deleteId)}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
            >
              Có, xóa bài
            </button>
          </div>
        </div>
      )}

      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-sm space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-blue-600 uppercase tracking-wider bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200 inline-block">
            ● PARTICIPANT PORTAL
          </span>
          <span className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full ${isApiSynced ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>
            {isApiSynced ? '● Đã đồng bộ API & CSDL MySQL' : '○ Lưu cục bộ (chưa bật profile tv3)'}
          </span>
        </div>
        <h1 className="text-xl md:text-2xl font-bold text-[#0B356B] tracking-tight">Bài Dự Thi Của Tôi</h1>
        <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">Quản lý, theo dõi, xem chi tiết nguyên nhân từ chối và lịch sử kiểm duyệt bài thi</p>
      </div>

      <div className="bg-white p-3 sm:p-3.5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-2 overflow-x-auto">
        <button
          onClick={() => setFilterTab('Tất cả')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
            filterTab === 'Tất cả' ? 'bg-blue-600 text-white shadow-sm' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
          }`}
        >
          Tất cả ({countAll})
        </button>
        <button
          onClick={() => setFilterTab('Đang chờ duyệt')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
            filterTab === 'Đang chờ duyệt' ? 'bg-blue-600 text-white shadow-sm' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
          }`}
        >
          Đang chờ duyệt ({countPending})
        </button>
        <button
          onClick={() => setFilterTab('Đã duyệt / Đã chấm')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
            filterTab === 'Đã duyệt / Đã chấm' ? 'bg-blue-600 text-white shadow-sm' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
          }`}
        >
          Đã duyệt / Đã chấm ({countApproved})
        </button>
        <button
          onClick={() => setFilterTab('Từ chối')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
            filterTab === 'Từ chối' ? 'bg-blue-600 text-white shadow-sm' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
          }`}
        >
          Từ chối ({countRejected})
        </button>
      </div>

      <div className="space-y-4">
        {filteredEntries.length === 0 ? (
          <div className="bg-white p-10 rounded-xl border border-slate-200 text-center space-y-2">
            <AlertCircle className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">Không có bài dự thi nào trong mục này</p>
          </div>
        ) : (
          filteredEntries.map((entry) => (
            <div
              key={entry.id}
              className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs hover:border-blue-400 hover:shadow-md transition"
            >
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <img
                    src={entry.photoUrl}
                    alt={entry.title}
                    className="w-20 h-20 sm:w-24 sm:h-24 object-cover rounded-lg shadow-xs border border-slate-200 shrink-0 bg-slate-100"
                  />
                  <div className="space-y-1 min-w-0">
                    <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">{entry.contestTitle || 'CUỘC THI PHIM'}</span>
                    <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate" title={entry.title}>{entry.title}</h3>
                    <p className="text-xs text-slate-500 line-clamp-1 max-w-2xl leading-relaxed">{entry.description}</p>

                    {entry.status === 'Từ chối' && (
                      <div className="p-2 bg-rose-50 rounded-lg border border-rose-200 flex items-start gap-1.5 max-w-2xl">
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                        <p className="text-[11px] font-medium text-rose-900 leading-tight">
                          <strong className="uppercase">Từ chối:</strong> {entry.rejectReason || 'Không đạt tiêu chuẩn kỹ thuật.'}
                        </p>
                      </div>
                    )}

                    <p className="text-[11px] text-slate-400 font-medium">📅 {entry.submittedAt} • Mã: {entry.id}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full md:w-auto justify-between md:justify-end pt-2 md:pt-0 border-t md:border-t-0 border-slate-100 shrink-0 flex-wrap">
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                    entry.status === 'Đã duyệt'
                      ? 'bg-emerald-100 text-emerald-800'
                      : entry.status === 'Đã chấm'
                      ? 'bg-indigo-100 text-indigo-800'
                      : entry.status === 'Từ chối'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}>
                    ● {entry.status}
                  </span>

                  <button
                    onClick={() => setSelectedEntry(entry)}
                    className="flex items-center gap-1 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-xs rounded-lg transition cursor-pointer active:scale-95 shadow-xs"
                  >
                    <Eye className="w-3.5 h-3.5" /> Chi tiết
                  </button>

                  {/* Chỉ cho phép sửa khi bài dự thi chưa duyệt (Đang chờ duyệt) */}
                  {(entry.status === 'Đang chờ duyệt' || entry.status === 'Chờ duyệt') && (
                    <button
                      onClick={() => setEditingEntry(entry)}
                      className="flex items-center gap-1 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-xs rounded-lg transition cursor-pointer active:scale-95 shadow-xs"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Sửa
                    </button>
                  )}

                  <button
                    onClick={() => setDeleteId(entry.id)}
                    className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg transition cursor-pointer active:scale-95 shadow-xs"
                    title="Xóa bài dự thi"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}