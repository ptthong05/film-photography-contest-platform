import React, { useCallback, useEffect, useState } from 'react';
import type { Portal } from '../../../../types/portal';
import { Navbar } from '../Navbar';
import { Footer } from '../Footer';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Mail,
  MapPin,
  Mic,
  Sparkles,
  Ticket,
  Users,
} from 'lucide-react';
import { validateVietnamesePhone } from '../../../../utils/phoneValidator';
import {
  ADMIN_SENDER_EMAIL,
  eventService,
  type EventRegistrationRecord,
  type FilmEvent,
} from '../../../../services/eventService';

interface EventDetailPageProps {
  eventId: string;
  onGoHome: () => void;
  onGoEvents: () => void;
  onSelectPortal?: (portal: Portal) => void;
  onOpenAuth: (mode: 'LOGIN' | 'REGISTER') => void;
}

export function EventDetailPage({
  eventId,
  onGoHome,
  onGoEvents,
  onSelectPortal,
  onOpenAuth,
}: EventDetailPageProps) {
  const [event, setEvent] = useState<FilmEvent | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [duplicateNotice, setDuplicateNotice] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [registrationResult, setRegistrationResult] = useState<EventRegistrationRecord | null>(null);
  const [configuredSenderEmail, setConfiguredSenderEmail] = useState(ADMIN_SENDER_EMAIL);

  const loadEvent = useCallback(async () => {
    setLoadError(null);
    setIsLoading(true);
    try {
      const [data, mailConfig] = await Promise.all([
        eventService.getPublicEventById(eventId),
        eventService.getPublicSenderEmail().catch(() => null),
      ]);
      setEvent(data);
      if (mailConfig?.senderEmail) {
        setConfiguredSenderEmail(mailConfig.senderEmail);
      }
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : 'Không tải được thông tin chi tiết sự kiện.');
    } finally {
      setIsLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void loadEvent();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [loadEvent]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event || event.currentSlots >= event.maxSlots) return;

    const phoneCheck = validateVietnamesePhone(phone);
    if (!phoneCheck.isValid) {
      setPhoneError(phoneCheck.error);
      return;
    }

    setPhoneError('');
    setDuplicateNotice(null);
    setSubmitError('');
    setIsSubmitting(true);

    try {
      const res = await eventService.registerForEvent(event.id, {
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
      });
      setEvent(res.event);
      setRegistrationResult(res.registration);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể đăng ký sự kiện.';
      const lower = msg.toLowerCase();
      if (lower.includes('đã đăng ký') || lower.includes('kiểm tra email')) {
        setDuplicateNotice(msg);
      } else {
        setSubmitError(msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const isFull = event ? event.currentSlots >= event.maxSlots || event.status === 'Đã hết chỗ' : false;
  const remainingSlots = event ? Math.max(0, event.maxSlots - event.currentSlots) : 0;
  const percentFilled = event && event.maxSlots > 0
    ? Math.min(100, Math.round((event.currentSlots / event.maxSlots) * 100))
    : 0;
  const schedule = event?.schedule ?? [];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans">
      <Navbar
        activeTab=""
        onGoHome={onGoHome}
        onSelectPortal={onSelectPortal}
        onOpenContests={() => onSelectPortal?.('CONTESTS')}
        onLoginClick={() => onOpenAuth('LOGIN')}
        onRegisterClick={() => onOpenAuth('REGISTER')}
      />

      <main className="flex-1 w-full pb-16">
        <section className="bg-gradient-to-b from-blue-950 via-slate-900 to-slate-900 text-white py-10 sm:py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <nav className="flex items-center gap-2 text-xs sm:text-sm text-blue-200/80 font-medium">
                <button type="button" onClick={onGoHome} className="hover:text-white transition-colors cursor-pointer">
                  Trang chủ
                </button>
                <ChevronRight className="w-3.5 h-3.5 text-blue-400/60" />
                <button type="button" onClick={onGoEvents} className="hover:text-white transition-colors cursor-pointer">
                  Sự kiện &amp; Workshop
                </button>
                <ChevronRight className="w-3.5 h-3.5 text-blue-400/60" />
                <span className="text-white font-semibold truncate max-w-xs sm:max-w-md">
                  {event?.title ?? 'Chi tiết sự kiện'}
                </span>
              </nav>

              <button
                type="button"
                onClick={onGoEvents}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Quay lại danh sách sự kiện</span>
              </button>
            </div>

            {event && (
              <div className="max-w-4xl space-y-3 pt-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-blue-600 text-white text-xs font-bold">
                    {event.category}
                  </span>
                  <span className={`px-3 py-1 rounded-full text-xs font-bold ${isFull ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'}`}>
                    {isFull ? 'Đã hết chỗ' : event.status}
                  </span>
                </div>
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                  {event.title}
                </h1>
                <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-blue-100/90">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-amber-400" />
                    {event.date} • {event.time}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-rose-400" />
                    {event.address} ({event.location})
                  </span>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
          {isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
              Đang tải thông tin chi tiết sự kiện...
            </div>
          ) : loadError || !event ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-rose-700">{loadError || 'Không tìm thấy sự kiện.'}</p>
              <button
                type="button"
                onClick={onGoEvents}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Quay lại danh sách sự kiện
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Cột trái: Ảnh bìa, Thông tin tổng quan & Lịch trình các mốc thời gian */}
              <div className="lg:col-span-7 space-y-6">
                <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
                  <div className="aspect-[16/9] w-full overflow-hidden bg-slate-900">
                    <img
                      src={event.thumbnail}
                      alt={event.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-6 space-y-4">
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                      Thông tin chi tiết sự kiện
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                      {event.description}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs sm:text-sm">
                      <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                        <p className="text-xs text-slate-500 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-blue-600" /> Ngày &amp; giờ diễn ra
                        </p>
                        <p className="mt-1 font-bold text-slate-900">{event.date} · {event.time}</p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                        <p className="text-xs text-slate-500 flex items-center gap-1.5">
                          <Ticket className="w-3.5 h-3.5 text-amber-500" /> Chi phí tham dự
                        </p>
                        <p className="mt-1 font-bold text-slate-900">{event.fee}</p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                        <p className="text-xs text-slate-500 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-rose-500" /> Địa điểm tổ chức
                        </p>
                        <p className="mt-1 font-bold text-slate-900">{event.address} ({event.location})</p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                        <p className="text-xs text-slate-500 flex items-center gap-1.5">
                          <Mic className="w-3.5 h-3.5 text-indigo-600" /> Diễn giả / Điều phối
                        </p>
                        <p className="mt-1 font-bold text-slate-900">{event.speaker || 'Ban Tổ Chức FilmContest'}</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Lịch trình cụ thể & Các mốc thời gian */}
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
                  <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                        <Clock className="w-5 h-5" />
                      </span>
                      <div>
                        <h2 className="text-lg font-bold text-slate-900">
                          Lịch trình cụ thể &amp; Các mốc thời gian
                        </h2>
                        <p className="text-xs text-slate-500">
                          Thời gian biểu dự kiến cho toàn bộ hoạt động trong sự kiện
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                      {schedule.length} mốc
                    </span>
                  </div>

                  {schedule.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                      Khung thời gian chính: <strong>{event.date} ({event.time})</strong>. Ban tổ chức sẽ gửi lịch chi tiết kèm trong email thư mời.
                    </p>
                  ) : (
                    <ol className="relative space-y-5 border-l-2 border-blue-200 pl-6 ml-2">
                      {schedule.map((item, idx) => (
                        <li key={`${item.time}-${idx}`} className="relative">
                          <span className="absolute -left-[31px] top-1 flex h-4 w-4 items-center justify-center rounded-full border-2 border-blue-600 bg-white" />
                          <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4 space-y-1">
                            <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-100 px-2.5 py-0.5 text-xs font-bold text-blue-800">
                              <Clock className="w-3 h-3" /> {item.time}
                            </span>
                            <h3 className="text-sm sm:text-base font-bold text-slate-900 pt-1">
                              {item.title}
                            </h3>
                            {item.description && (
                              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                                {item.description}
                              </p>
                            )}
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>

                {event.invitationMessage && (
                  <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-5 space-y-1.5 text-xs sm:text-sm text-blue-900">
                    <p className="font-bold flex items-center gap-2 text-blue-950">
                      <Sparkles className="w-4 h-4 text-blue-600" />
                      Lưu ý &amp; Hướng dẫn từ Ban tổ chức
                    </p>
                    <p className="leading-relaxed text-blue-800">{event.invitationMessage}</p>
                  </div>
                )}
              </div>

              {/* Cột phải: Tình trạng chỗ & Form đăng ký */}
              <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-md space-y-5">
                  <div className="space-y-2 border-b border-slate-100 pb-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-bold text-slate-900">Đăng ký tham gia</h2>
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${isFull ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                        {isFull ? 'Đã hết chỗ' : `Còn ${remainingSlots} chỗ`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span className="flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-blue-600" />
                        Đã đăng ký: <strong>{event.currentSlots}/{event.maxSlots} {event.unit}</strong>
                      </span>
                      <span>{percentFilled}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full transition-all duration-500 ${isFull ? 'bg-rose-500' : 'bg-blue-600'}`}
                        style={{ width: `${percentFilled}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 flex items-center gap-1.5 pt-1">
                      <Mail className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span>Thư mời &amp; mã vé gửi tự động từ <strong>{configuredSenderEmail}</strong></span>
                    </p>
                  </div>

                  {registrationResult ? (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center space-y-3">
                      <CheckCircle2 className="w-11 h-11 text-emerald-600 mx-auto" />
                      <h3 className="text-base font-bold text-emerald-900">Đăng ký sự kiện thành công!</h3>
                      <p className="text-xs text-emerald-800 leading-relaxed">
                        Mã vé của bạn:{' '}
                        <strong className="font-mono bg-white px-2 py-0.5 rounded border border-emerald-200">
                          {registrationResult.ticketCode}
                        </strong>
                        <br />
                        {registrationResult.emailStatusMessage ||
                          `Thông tin sự kiện & thư mời chi tiết đã được gửi từ ${registrationResult.senderEmail || configuredSenderEmail} tới ${registrationResult.email}.`}
                      </p>
                      <button
                        type="button"
                        onClick={onGoEvents}
                        className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Xem thêm sự kiện khác
                      </button>
                    </div>
                  ) : isFull ? (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 space-y-2.5 text-xs text-amber-900">
                      <p className="font-bold flex items-center gap-2 text-sm">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                        Sự kiện đã nhận đủ số lượng ({event.currentSlots}/{event.maxSlots})
                      </p>
                      <p className="leading-relaxed text-amber-800">
                        Cổng đăng ký hiện đã đóng vì sự kiện đã kín chỗ. Bạn có thể tham khảo các sự kiện khác trên trang Sự kiện &amp; Workshop.
                      </p>
                    </div>
                  ) : (
                    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
                      {duplicateNotice && (
                        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-1.5 text-xs text-amber-900">
                          <p className="font-bold flex items-center gap-1.5 text-amber-950">
                            <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>Bạn đã đăng ký rồi!</span>
                          </p>
                          <p className="leading-relaxed">
                            {duplicateNotice}
                          </p>
                        </div>
                      )}

                      {submitError && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                          {submitError}
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Họ và tên của bạn *</label>
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Nguyễn Văn A"
                          className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-blue-600"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Email nhận vé &amp; thư mời *</label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (duplicateNotice) setDuplicateNotice(null);
                          }}
                          placeholder="email@example.com"
                          className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-blue-600"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-semibold text-slate-700">Số điện thoại *</label>
                          <span className="text-[11px] text-slate-400">10 số (03, 05, 07, 08, 09)</span>
                        </div>
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => {
                            setPhone(e.target.value);
                            if (duplicateNotice) setDuplicateNotice(null);
                            if (phoneError) {
                              const check = validateVietnamesePhone(e.target.value);
                              if (check.isValid) setPhoneError('');
                            }
                          }}
                          onBlur={() => {
                            if (phone.trim()) {
                              const check = validateVietnamesePhone(phone);
                              if (!check.isValid) setPhoneError(check.error);
                            }
                          }}
                          placeholder="Ví dụ: 0912 345 678"
                          className={`w-full px-3.5 py-2.5 border rounded-xl text-sm focus:outline-none ${
                            phoneError ? 'border-rose-500 ring-1 ring-rose-500/20' : 'border-slate-200 focus:border-blue-600'
                          }`}
                        />
                        {phoneError && (
                          <p className="text-[11px] text-rose-600 font-medium flex items-center gap-1 mt-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{phoneError}</span>
                          </p>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl cursor-pointer transition-colors shadow-sm flex items-center justify-center gap-2 disabled:opacity-60"
                      >
                        <span>{isSubmitting ? 'Đang xác nhận & gửi thư mời...' : `Xác nhận đăng ký tham gia (Còn ${remainingSlots} chỗ)`}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      </main>

      <Footer onSelectPortal={onSelectPortal} onGoHome={onGoHome} />
    </div>
  );
}
