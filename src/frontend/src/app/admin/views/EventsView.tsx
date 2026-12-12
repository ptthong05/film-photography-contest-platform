import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft, CalendarDays, CheckCircle2, Edit3, ImageUp, Mail, MapPin,
  Plus, Search, Trash2, Users, X, AlertCircle,
} from 'lucide-react';
import {
  ADMIN_SENDER_EMAIL,
  eventService,
  type EventRegistrationRecord,
  type EventScheduleItem,
  type FilmEvent,
  type SaveEventPayload,
} from '../../../services/eventService';
import { Toast, type ToastNotice } from '../../../components/Toast';
import { Modal } from '../../../components/Modal';
import { DEFAULT_PAGE_SIZE, Pagination, paginateItems } from '../../../components/Pagination';
import { authService } from '../../../services/authService';
import {
  fetchVietnamProvinces,
  fetchVietnamWards,
  normalizeVnLocationName,
  type VnProvince,
  type VnWard,
} from '../../../services/vietnamLocationService';

const CATEGORIES = ['Workshop', 'Photowalk', 'Triển lãm', 'Gala trao giải'] as const;
const STATUSES = ['Đang mở đăng ký', 'Sắp diễn ra', 'Đã hết chỗ'] as const;
const DEFAULT_THUMBNAIL =
  'https://images.unsplash.com/photo-1542038784456-1ea8e935640e?auto=format&fit=crop&w=800&q=80';

function emptyForm(): SaveEventPayload {
  return {
    title: '',
    category: 'Workshop',
    date: '',
    time: '09:00 - 17:00',
    location: 'TP. Hồ Chí Minh',
    address: '',
    thumbnail: DEFAULT_THUMBNAIL,
    fee: 'Miễn phí tham gia',
    maxSlots: 50,
    unit: 'chỗ',
    status: 'Đang mở đăng ký',
    description: '',
    speaker: 'Ban Tổ Chức FilmContest',
    invitationMessage: 'Vui lòng mang theo mã vé khi đến điểm check-in trước giờ khai mạc 15 phút.',
    schedule: [
      { time: '09:00 - 09:30', title: 'Đón khách & Check-in', description: 'Kiểm tra mã vé và phát tài liệu hướng dẫn.' },
      { time: '09:30 - 12:00', title: 'Nội dung chính sự kiện', description: 'Hoạt động chuyên môn cùng diễn giả.' },
    ],
  };
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc file ảnh đã chọn.'));
    reader.readAsDataURL(file);
  });
}

function toInputDate(value: string): string {
  const clean = (value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  const match = clean.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return '';
  return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
}

function toDisplayDate(inputValue: string): string {
  const clean = (inputValue || '').trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return clean;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function parseTimeRange(value: string): { start: string; end: string } {
  const matches = (value || '').match(/\d{2}:\d{2}/g);
  return {
    start: matches?.[0] || '09:00',
    end: matches?.[1] || '17:00',
  };
}

export function EventsView() {
  const [events, setEvents] = useState<FilmEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const [editingEvent, setEditingEvent] = useState<FilmEvent | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<SaveEventPayload>(emptyForm);
  const [saving, setSaving] = useState(false);

  const [regModalEvent, setRegModalEvent] = useState<FilmEvent | null>(null);
  const [registrations, setRegistrations] = useState<EventRegistrationRecord[]>([]);
  const [regLoading, setRegLoading] = useState(false);

  const [senderEmail, setSenderEmail] = useState<string>(ADMIN_SENDER_EMAIL);
  const [hasAppPassword, setHasAppPassword] = useState<boolean>(false);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [senderEmailDraft, setSenderEmailDraft] = useState<string>(ADMIN_SENDER_EMAIL);
  const [appPasswordDraft, setAppPasswordDraft] = useState<string>('');
  const [savingSenderEmail, setSavingSenderEmail] = useState(false);
  const emailDraftDirtyRef = useRef(false);

  const [provinces, setProvinces] = useState<VnProvince[]>([]);
  const [wards, setWards] = useState<VnWard[]>([]);
  const [selectedProvinceCode, setSelectedProvinceCode] = useState<number | ''>('');
  const [selectedWard, setSelectedWard] = useState<string>('');
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [loadingWards, setLoadingWards] = useState(false);
  const [locationApiError, setLocationApiError] = useState<string | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ id: Date.now(), message, type });
  };

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, emailConfig] = await Promise.all([
        eventService.getAdminEvents(),
        eventService.getSenderEmail().catch(() => ({ senderEmail: ADMIN_SENDER_EMAIL, hasAppPassword: false })),
      ]);
      setEvents(list);
      if (emailConfig?.senderEmail) {
        setSenderEmail(emailConfig.senderEmail);
      }
      setHasAppPassword(Boolean(emailConfig?.hasAppPassword));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không tải được danh sách sự kiện.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    const onRefresh = () => {
      if (isFormOpen || isEmailModalOpen || Boolean(regModalEvent)) {
        return;
      }
      void loadEvents();
    };
    window.addEventListener('filmcontest:events-updated', onRefresh);
    window.addEventListener('focus', onRefresh);
    return () => {
      window.removeEventListener('filmcontest:events-updated', onRefresh);
      window.removeEventListener('focus', onRefresh);
    };
  }, [loadEvents, isFormOpen, isEmailModalOpen, regModalEvent]);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((ev) => {
      if (categoryFilter !== 'ALL' && ev.category !== categoryFilter) return false;
      if (!q) return true;
      return `${ev.title} ${ev.location} ${ev.address} ${ev.speaker ?? ''}`.toLowerCase().includes(q);
    });
  }, [events, search, categoryFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, categoryFilter, events.length]);

  const {
    currentPage,
    pageCount,
    pageItems: pagedEvents,
  } = paginateItems(filteredEvents, page, DEFAULT_PAGE_SIZE);

  const syncLocationSelectors = useCallback(async (locationName: string, addressText: string) => {
    setLoadingLocations(true);
    setLocationApiError(null);
    try {
      const list = await fetchVietnamProvinces();
      setProvinces(list);
      const targetNorm = normalizeVnLocationName(locationName);
      const matchedProvince =
        list.find((p) => normalizeVnLocationName(p.name) === targetNorm) ??
        list.find((p) => targetNorm && normalizeVnLocationName(p.name).includes(targetNorm)) ??
        list[0];

      if (matchedProvince) {
        setSelectedProvinceCode(matchedProvince.code);
        setForm((cur) => ({ ...cur, location: matchedProvince.name }));
        setLoadingWards(true);
        try {
          const wardList = await fetchVietnamWards(matchedProvince.code);
          setWards(wardList);
          const addressLower = (addressText || '').toLowerCase();
          const matchedWard = wardList.find((w) => addressLower.includes(w.name.toLowerCase()));
          setSelectedWard(matchedWard ? matchedWard.name : '');
        } finally {
          setLoadingWards(false);
        }
      } else {
        setSelectedProvinceCode('');
        setWards([]);
        setSelectedWard('');
      }
    } catch (err: unknown) {
      setLocationApiError(err instanceof Error ? err.message : 'Không tải được dữ liệu hành chính Việt Nam.');
    } finally {
      setLoadingLocations(false);
    }
  }, []);

  const handleProvinceChange = async (codeValue: string) => {
    const code = Number(codeValue);
    if (!codeValue || Number.isNaN(code)) {
      setSelectedProvinceCode('');
      setWards([]);
      setSelectedWard('');
      setForm((cur) => ({ ...cur, location: '' }));
      return;
    }
    const province = provinces.find((p) => p.code === code);
    setSelectedProvinceCode(code);
    setSelectedWard('');
    setWards([]);
    if (province) {
      setForm((cur) => ({ ...cur, location: province.name }));
    }
    setLoadingWards(true);
    setLocationApiError(null);
    try {
      const wardList = await fetchVietnamWards(code);
      setWards(wardList);
    } catch (err: unknown) {
      setLocationApiError(err instanceof Error ? err.message : 'Không tải được danh sách Phường / Xã.');
    } finally {
      setLoadingWards(false);
    }
  };

  const openCreateModal = () => {
    setEditingEvent(null);
    const fresh = emptyForm();
    setForm(fresh);
    setIsFormOpen(true);
    void syncLocationSelectors(fresh.location, fresh.address);
  };

  const openEditModal = (ev: FilmEvent) => {
    setEditingEvent(ev);
    setForm({
      title: ev.title,
      category: ev.category,
      date: ev.date,
      time: ev.time,
      location: ev.location,
      address: ev.address,
      thumbnail: ev.thumbnail || DEFAULT_THUMBNAIL,
      fee: ev.fee,
      maxSlots: ev.maxSlots,
      unit: ev.unit,
      status: ev.status,
      description: ev.description,
      speaker: ev.speaker || '',
      invitationMessage: ev.invitationMessage || '',
      schedule: ev.schedule && ev.schedule.length > 0 ? ev.schedule : [],
    });
    setIsFormOpen(true);
    void syncLocationSelectors(ev.location, ev.address);
  };

  const addScheduleRow = () => {
    setForm((cur) => ({
      ...cur,
      schedule: [...(cur.schedule ?? []), { time: '', title: '', description: '' }],
    }));
  };

  const updateScheduleRow = (idx: number, patch: Partial<EventScheduleItem>) => {
    setForm((cur) => ({
      ...cur,
      schedule: (cur.schedule ?? []).map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const removeScheduleRow = (idx: number) => {
    setForm((cur) => ({
      ...cur,
      schedule: (cur.schedule ?? []).filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedAddress = form.address.trim();
    const finalAddress = selectedWard && trimmedAddress && !trimmedAddress.toLowerCase().includes(selectedWard.toLowerCase())
      ? `${trimmedAddress}, ${selectedWard}`
      : trimmedAddress || selectedWard;

    if (!form.title.trim() || !form.date.trim() || !form.time.trim() || !form.location.trim() || !finalAddress) {
      showToast('Vui lòng nhập đầy đủ Tên sự kiện, Ngày, Giờ, Tỉnh/Thành, Phường/Xã và Địa chỉ.', 'error');
      return;
    }

    const payload: SaveEventPayload = {
      ...form,
      address: finalAddress,
    };

    setSaving(true);
    try {
      if (editingEvent) {
        await eventService.updateEvent(editingEvent.id, payload);
        showToast('Đã cập nhật sự kiện và đồng bộ lên Trang chủ.', 'success');
      } else {
        await eventService.createEvent(payload);
        showToast('Đã tạo sự kiện mới và hiển thị lên mục Sự kiện trên Trang chủ.', 'success');
      }
      setIsFormOpen(false);
      await loadEvents();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Không thể lưu sự kiện.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ev: FilmEvent) => {
    if (!window.confirm(`Bạn chắc chắn muốn xoá sự kiện "${ev.title}"? Danh sách đăng ký kèm theo cũng sẽ bị xoá.`)) {
      return;
    }
    try {
      await eventService.deleteEvent(ev.id);
      showToast('Đã xoá sự kiện.', 'info');
      await loadEvents();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Không xoá được sự kiện.', 'error');
    }
  };

  const openRegistrationsModal = async (ev: FilmEvent) => {
    setRegModalEvent(ev);
    setRegLoading(true);
    setRegistrations([]);
    try {
      const list = await eventService.getRegistrations(ev.id);
      setRegistrations(list);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Không tải được danh sách đăng ký.', 'error');
    } finally {
      setRegLoading(false);
    }
  };

  const handleCoverUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Ảnh bìa sự kiện không được vượt quá 2 MB.', 'error');
      return;
    }
    void fileToDataUrl(file)
      .then((dataUrl) => setForm((cur) => ({ ...cur, thumbnail: dataUrl })))
      .catch((err: unknown) => showToast(err instanceof Error ? err.message : 'Lỗi đọc file ảnh.', 'error'));
  };

  const openSenderEmailModal = async () => {
    emailDraftDirtyRef.current = false;
    setSenderEmailDraft(senderEmail);
    setAppPasswordDraft('');
    setIsEmailModalOpen(true);
    try {
      const res = await eventService.getSenderEmail();
      if (res?.senderEmail) {
        setSenderEmail(res.senderEmail);
        if (!emailDraftDirtyRef.current) {
          setSenderEmailDraft(res.senderEmail);
        }
      }
      setHasAppPassword(Boolean(res?.hasAppPassword));
    } catch {
      // Giữ giá trị hiện có nếu máy chủ chưa phản hồi
    }
  };

  const handleSaveSenderEmail = async (event: FormEvent) => {
    event.preventDefault();
    const cleaned = senderEmailDraft.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      showToast('Vui lòng nhập địa chỉ email gửi hợp lệ.', 'error');
      return;
    }
    setSavingSenderEmail(true);
    try {
      const res = await eventService.updateSenderEmail(cleaned, appPasswordDraft.trim() || undefined);
      setSenderEmail(res.senderEmail);
      setHasAppPassword(Boolean(res.hasAppPassword));
      setAppPasswordDraft('');
      setIsEmailModalOpen(false);
      showToast(`Đã lưu cấu hình email gửi (${res.senderEmail}).`, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Không cập nhật được email gửi.', 'error');
    } finally {
      setSavingSenderEmail(false);
    }
  };

  if (isFormOpen) {
    return (
      <section className="space-y-5" aria-label={editingEvent ? 'Chỉnh sửa sự kiện' : 'Tạo sự kiện mới'}>
        <Toast toast={toast} onClose={() => setToast(null)} />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft size={15} /> Quay lại danh sách
            </button>
            <div>
              <h2 className="text-base font-bold text-[#0B356B]">
                {editingEvent ? 'Chỉnh sửa sự kiện' : 'Tạo sự kiện mới'}
              </h2>
              <p className="text-xs text-slate-500">
                Điền thông tin chi tiết và các mốc lịch trình hiển thị tại trang Sự kiện trên Home.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 space-y-5 text-sm">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Tên sự kiện *</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="VD: Workshop Tráng Phim Cơ Bản Hà Nội"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Loại sự kiện *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
              >
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Trạng thái *</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
              >
                {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>

            <div>
              <label htmlFor="event-date-input" className="mb-1 block text-xs font-semibold text-slate-700">Ngày diễn ra *</label>
              <input
                id="event-date-input"
                type="date"
                required
                value={toInputDate(form.date)}
                onChange={(e) => setForm({ ...form, date: toDisplayDate(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Khung giờ (Từ - Đến) *</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="time"
                  required
                  aria-label="Giờ bắt đầu"
                  value={parseTimeRange(form.time).start}
                  onChange={(e) => {
                    const current = parseTimeRange(form.time);
                    setForm({ ...form, time: `${e.target.value} - ${current.end}` });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
                <input
                  type="time"
                  required
                  aria-label="Giờ kết thúc"
                  value={parseTimeRange(form.time).end}
                  onChange={(e) => {
                    const current = parseTimeRange(form.time);
                    setForm({ ...form, time: `${current.start} - ${e.target.value}` });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="event-province-select" className="mb-1 block text-xs font-semibold text-slate-700">Tỉnh / Thành phố *</label>
              {provinces.length > 0 ? (
                <select
                  id="event-province-select"
                  required
                  value={selectedProvinceCode}
                  disabled={loadingLocations}
                  onChange={(e) => void handleProvinceChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
                >
                  <option value="">{loadingLocations ? 'Đang tải Tỉnh / Thành phố...' : '-- Chọn Tỉnh / Thành phố --'}</option>
                  {provinces.map((p) => (
                    <option key={p.code} value={p.code}>{p.name}</option>
                  ))}
                </select>
              ) : (
                <input
                  id="event-province-select"
                  required
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder={loadingLocations ? 'Đang tải Tỉnh / Thành phố từ API...' : 'Nhập Tỉnh / Thành phố'}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              )}
              {locationApiError && (
                <p className="mt-1 text-[11px] text-amber-700">{locationApiError}</p>
              )}
            </div>

            <div>
              <label htmlFor="event-ward-select" className="mb-1 block text-xs font-semibold text-slate-700">Phường / Xã</label>
              <select
                id="event-ward-select"
                value={selectedWard}
                disabled={loadingWards || wards.length === 0}
                onChange={(e) => setSelectedWard(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50 disabled:text-slate-400"
              >
                <option value="">
                  {loadingWards
                    ? 'Đang tải Phường / Xã...'
                    : wards.length === 0
                    ? '-- Chọn Tỉnh / Thành phố trước --'
                    : `-- Chọn Phường / Xã (${wards.length}) --`}
                </option>
                {wards.map((w) => (
                  <option key={w.code} value={w.name}>{w.name}</option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Diễn giả / Điều phối</label>
              <input
                value={form.speaker ?? ''}
                onChange={(e) => setForm({ ...form, speaker: e.target.value })}
                placeholder="VD: NSNA. Nguyễn Văn Minh"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Địa chỉ chi tiết *</label>
              <input
                required
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="VD: Darkroom Studio, 42 Nguyễn Huệ, Quận 1"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Chi phí tham dự</label>
              <input
                value={form.fee}
                onChange={(e) => setForm({ ...form, fee: e.target.value })}
                placeholder="VD: Miễn phí tham gia"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Số chỗ tối đa *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.maxSlots}
                  onChange={(e) => setForm({ ...form, maxSlots: Math.max(1, Number(e.target.value) || 1) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Đơn vị</label>
                <input
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  placeholder="chỗ / vé / người"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="sm:col-span-2 space-y-2">
              <label className="block text-xs font-semibold text-slate-700">Ảnh bìa sự kiện (URL hoặc tải ảnh)</label>
              <div className="flex flex-wrap gap-2">
                <input
                  value={form.thumbnail ?? ''}
                  onChange={(e) => setForm({ ...form, thumbnail: e.target.value })}
                  placeholder="https://..."
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100">
                  <ImageUp size={15} /> Chọn file ảnh
                  <input type="file" accept="image/*" className="sr-only" onChange={handleCoverUpload} />
                </label>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Mô tả sự kiện</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Thông tin chi tiết nội dung hoạt động..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div className="sm:col-span-2 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    Lịch trình cụ thể &amp; Các mốc thời gian ({(form.schedule ?? []).length})
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Hiển thị trên trang Chi tiết sự kiện tại Home.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addScheduleRow}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                >
                  <Plus size={13} /> Thêm mốc thời gian
                </button>
              </div>

              {(form.schedule ?? []).length === 0 ? (
                <p className="text-xs text-slate-400">Chưa có mốc lịch trình nào. Nhấn Thêm mốc thời gian để bổ sung.</p>
              ) : (
                <div className="space-y-2.5">
                  {(form.schedule ?? []).map((item, idx) => (
                    <div key={idx} className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-[140px_1fr_auto]">
                      <input
                        value={item.time}
                        onChange={(e) => updateScheduleRow(idx, { time: e.target.value })}
                        placeholder="09:00 - 10:30"
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
                      />
                      <div className="space-y-1.5">
                        <input
                          value={item.title}
                          onChange={(e) => updateScheduleRow(idx, { title: e.target.value })}
                          placeholder="Tiêu đề hoạt động"
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold outline-none focus:border-blue-500"
                        />
                        <input
                          value={item.description}
                          onChange={(e) => updateScheduleRow(idx, { description: e.target.value })}
                          placeholder="Mô tả chi tiết hoạt động ở mốc giờ này"
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeScheduleRow(idx)}
                        className="self-start rounded-lg px-2 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                        aria-label="Xoá mốc thời gian"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Huỷ
            </button>
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Đang lưu...' : editingEvent ? 'Lưu thay đổi' : 'Tạo sự kiện'}
            </button>
          </div>
        </form>
      </section>
    );
  }

  return (
    <section className="space-y-5" aria-label="Quản lý sự kiện của Quản trị viên">
      <Toast toast={toast} onClose={() => setToast(null)} />

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
        >
          <Plus size={16} /> Tạo sự kiện mới
        </button>
        <button
          type="button"
          onClick={() => void openSenderEmailModal()}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-100"
        >
          <Mail size={16} />
          <span>Thay đổi email gửi ({senderEmail})</span>
          <span
            className={`ml-1 h-2 w-2 rounded-full ${hasAppPassword ? 'bg-emerald-500' : 'bg-amber-500'}`}
            title={hasAppPassword ? 'SMTP Gmail đã sẵn sàng gửi mail thật' : 'Chưa cấu hình Mật khẩu ứng dụng Gmail'}
          />
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {['ALL', ...CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  categoryFilter === cat
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {cat === 'ALL' ? `Tất cả (${events.length})` : cat}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-72">
            <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Tìm tên sự kiện, địa điểm..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-8 pl-9 text-xs text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <p className="py-12 text-center text-sm text-slate-500">Đang tải danh sách sự kiện...</p>
        ) : error ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            <span>{error}</span>
            {(error.includes('hết hạn') || error.includes('không có quyền') || error.includes('đăng nhập')) && (
              <button
                type="button"
                onClick={() => {
                  authService.logout();
                  window.location.hash = '#/auth';
                }}
                className="cursor-pointer rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
              >
                Đăng nhập lại
              </button>
            )}
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center text-sm text-slate-500">
            Chưa có sự kiện nào phù hợp. Bấm <strong>Tạo sự kiện mới</strong> để thêm sự kiện lên Trang chủ.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {pagedEvents.map((ev) => (
              <article key={ev.id} className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:shadow-md">
                <div>
                  <div className="relative h-44 bg-slate-100">
                    <img
                      src={ev.thumbnail || DEFAULT_THUMBNAIL}
                      alt={ev.title}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                      <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs">
                        {ev.category}
                      </span>
                      <span className={`rounded-lg px-2.5 py-1 text-[11px] font-bold text-white shadow-xs ${
                        ev.currentSlots >= ev.maxSlots || ev.status === 'Đã hết chỗ'
                          ? 'bg-rose-600'
                          : 'bg-emerald-600'
                      }`}>
                        {ev.status}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2 p-4">
                    <h3 className="text-base font-bold text-[#0B356B]">{ev.title}</h3>
                    <p className="line-clamp-2 text-xs text-slate-600">{ev.description}</p>
                    <div className="space-y-1 border-t border-slate-100 pt-2 text-xs text-slate-600">
                      <p className="flex items-center gap-1.5">
                        <CalendarDays size={14} className="text-blue-600" />
                        <span>{ev.date} · {ev.time}</span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin size={14} className="text-rose-500" />
                        <span className="truncate">{ev.address} ({ev.location})</span>
                      </p>
                      <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                        <Users size={14} className="text-emerald-600" />
                        <span>Đã đăng ký: {ev.currentSlots} / {ev.maxSlots} {ev.unit}</span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => void openRegistrationsModal(ev)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    <Users size={13} /> Người đăng ký ({ev.currentSlots})
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(ev)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Edit3 size={13} /> Sửa
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(ev)}
                    className="ml-auto inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 size={13} /> Xoá
                  </button>
                </div>
              </article>
            ))}
            </div>
            <Pagination
              page={currentPage}
              totalPages={pageCount}
              totalItems={filteredEvents.length}
              pageSize={DEFAULT_PAGE_SIZE}
              itemLabel="sự kiện"
              onChange={setPage}
            />
          </div>
        )}
      </div>

      {regModalEvent && (
        <Modal
          title={`Danh sách đăng ký: ${regModalEvent.title}`}
          onClose={() => setRegModalEvent(null)}
          isWide
        >
          <div className="space-y-4">
            <p className="text-xs text-slate-500">
              Tổng số người đăng ký: <strong>{registrations.length}</strong> / {regModalEvent.maxSlots} {regModalEvent.unit} · Email gửi thư mời: <strong>{senderEmail}</strong>
            </p>
            {regLoading ? (
              <p className="py-8 text-center text-sm text-slate-500">Đang tải danh sách đăng ký...</p>
            ) : registrations.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
                Chưa có ai đăng ký sự kiện này.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">Mã vé</th>
                      <th className="px-3 py-2.5">Họ và tên</th>
                      <th className="px-3 py-2.5">Email nhận thư mời</th>
                      <th className="px-3 py-2.5">SĐT</th>
                      <th className="px-3 py-2.5">Trạng thái email</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {registrations.map((reg) => (
                      <tr key={reg.id}>
                        <td className="px-3 py-2.5 font-mono font-bold text-blue-700">{reg.ticketCode}</td>
                        <td className="px-3 py-2.5 font-semibold text-slate-800">{reg.fullName}</td>
                        <td className="px-3 py-2.5 text-slate-600">{reg.email}</td>
                        <td className="px-3 py-2.5 text-slate-600">{reg.phone}</td>
                        <td className="px-3 py-2.5">
                          {reg.emailSent ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">
                              <CheckCircle2 size={12} /> Đã gửi từ {reg.senderEmail || senderEmail}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-800" title={reg.emailStatusMessage}>
                              <AlertCircle size={12} /> {reg.emailStatusMessage || 'Chưa gửi SMTP'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Modal>
      )}

      {isEmailModalOpen && (
        <Modal
          title="Cấu hình Gmail SMTP gửi thư mời"
          onClose={() => setIsEmailModalOpen(false)}
        >
          <form onSubmit={(e) => void handleSaveSenderEmail(e)} className="space-y-4 text-sm">
            <div>
              <label htmlFor="event-sender-email" className="mb-1.5 block text-xs font-semibold text-slate-700">
                Địa chỉ email quản trị viên gửi thư mời *
              </label>
              <input
                id="event-sender-email"
                type="email"
                required
                value={senderEmailDraft}
                onChange={(e) => {
                  emailDraftDirtyRef.current = true;
                  setSenderEmailDraft(e.target.value);
                }}
                placeholder="ptthong.www@gmail.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="event-app-password" className="block text-xs font-semibold text-slate-700">
                  Mật khẩu ứng dụng Gmail (App Password 16 ký tự)
                </label>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${hasAppPassword ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
                  {hasAppPassword ? '● Đã lưu App Password' : '○ Chưa cấu hình'}
                </span>
              </div>
              <input
                id="event-app-password"
                type="password"
                value={appPasswordDraft}
                onChange={(e) => setAppPasswordDraft(e.target.value)}
                placeholder={hasAppPassword ? 'Để trống nếu giữ nguyên mật khẩu đang lưu' : 'Nhập 16 ký tự App Password của Gmail'}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                Gmail yêu cầu dùng <strong>Mật khẩu ứng dụng</strong> (bật Xác minh 2 bước trong Google Account &rarr; Tìm &ldquo;Mật khẩu ứng dụng&rdquo; &rarr; Tạo mật khẩu 16 ký tự).
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setIsEmailModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Huỷ
              </button>
              <button
                type="submit"
                disabled={savingSenderEmail}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {savingSenderEmail ? 'Đang lưu...' : 'Lưu cấu hình email'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
