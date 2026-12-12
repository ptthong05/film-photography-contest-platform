import React, { useCallback, useEffect, useState } from 'react';
import type { Portal } from '../../../../types/portal';
import { Navbar } from '../Navbar';
import { Footer } from '../Footer';
import {
  Calendar,
  MapPin,
  Users,
  ChevronRight,
  ArrowRight,
  Ticket,
} from 'lucide-react';
import {
  eventService,
  type FilmEvent,
} from '../../../../services/eventService';
import { DEFAULT_PAGE_SIZE, Pagination, paginateItems } from '../../../../components/Pagination';

interface EventsPageProps {
  onGoHome: () => void;
  onSelectEvent?: (eventId: string) => void;
  onSelectPortal?: (portal: Portal) => void;
  onOpenAuth: (mode: 'LOGIN' | 'REGISTER') => void;
}

export type FilmEventItem = FilmEvent;

export const EVENTS_PAGE_CONTENT = {
  title: 'Sự kiện & Hoạt động Analog',
  subtitle:
    'Tham gia chuỗi sự kiện photowalk dạo phố, workshop kỹ thuật phòng tối và các buổi triển lãm nghệ thuật nhiếp ảnh phim quy mô toàn quốc.',
};

export function EventsPage({ onGoHome, onSelectEvent, onSelectPortal, onOpenAuth }: EventsPageProps) {
  const content = EVENTS_PAGE_CONTENT;
  const [activeCategory, setActiveCategory] = useState<string>('Tất cả');
  const [events, setEvents] = useState<FilmEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const loadEvents = useCallback(async () => {
    setLoadError(null);
    try {
      const list = await eventService.getPublicEvents();
      setEvents(list);
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : 'Không tải được danh sách sự kiện.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvents();
    const onRefresh = () => {
      void loadEvents();
    };
    window.addEventListener('filmcontest:events-updated', onRefresh);
    window.addEventListener('focus', onRefresh);
    return () => {
      window.removeEventListener('filmcontest:events-updated', onRefresh);
      window.removeEventListener('focus', onRefresh);
    };
  }, [loadEvents]);

  const categories = ['Tất cả', 'Workshop', 'Photowalk', 'Triển lãm', 'Gala trao giải'];

  const filteredEvents =
    activeCategory === 'Tất cả'
      ? events
      : events.filter((e) => e.category === activeCategory);

  useEffect(() => {
    setPage(1);
  }, [activeCategory, events.length]);

  const {
    currentPage,
    pageCount,
    pageItems: pagedEvents,
  } = paginateItems(filteredEvents, page, DEFAULT_PAGE_SIZE);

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

      <main className="flex-1 w-full">
        {/* Banner */}
        <section className="bg-gradient-to-b from-blue-950 via-slate-900 to-slate-900 text-white py-12 sm:py-16 relative overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
            {/* Breadcrumb */}
            <div className="flex items-center gap-2 text-xs sm:text-sm text-blue-200/80 mb-4 font-medium">
              <button onClick={onGoHome} className="hover:text-white transition-colors cursor-pointer">
                Trang chủ
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-blue-400/60" />
              <span className="text-white font-semibold">Sự kiện & Workshop</span>
            </div>

            <div className="max-w-3xl space-y-3">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-300 text-xs font-semibold backdrop-blur-xs">
                <Calendar className="w-4 h-4 text-blue-400" />
                <span>Không gian kết nối đời thực</span>
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white">
                {content.title}
              </h1>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
                {content.subtitle}
              </p>
            </div>
          </div>
        </section>

        {/* Filter Categories & Reset */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                    activeCategory === cat
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <div className="py-12 text-center text-sm text-slate-500">Đang tải danh sách sự kiện từ hệ thống...</div>
          ) : loadError ? (
            <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">{loadError}</div>
          ) : filteredEvents.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
              Chưa có sự kiện nào trong danh mục này.
            </div>
          ) : (
            <div className="mt-6 space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {pagedEvents.map((item) => {
                const isFull = item.currentSlots >= item.maxSlots;
                const remainingSlots = Math.max(0, item.maxSlots - item.currentSlots);

              return (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-48 sm:h-56 overflow-hidden bg-slate-100">
                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                      />
                      <div className="absolute top-3 left-3 flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold shadow-xs">
                          {item.category}
                        </span>
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shadow-xs ${
                            isFull
                              ? 'bg-rose-600 text-white'
                              : item.status === 'Đang mở đăng ký'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-800/90 text-white'
                          }`}
                        >
                          {isFull ? 'Đã hết chỗ' : item.status}
                        </span>
                      </div>
                    </div>

                    <div className="p-6 space-y-3">
                      <h3 className="font-bold text-lg sm:text-xl text-slate-900 leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-slate-600 text-xs sm:text-sm leading-relaxed line-clamp-2">
                        {item.description}
                      </p>

                      <div className="pt-2 space-y-2 text-xs text-slate-600 border-t border-slate-100">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
                          <span>{item.date} • {item.time}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin className="w-4 h-4 text-rose-500 shrink-0" />
                          <span className="truncate">{item.address} ({item.location})</span>
                        </div>

                        {/* Thông tin phí và số chỗ đăng ký */}
                        <div className="flex items-center justify-between pt-1">
                          <div className="flex items-center gap-2">
                            <Ticket className="w-4 h-4 text-amber-500 shrink-0" />
                            <span className="font-semibold text-slate-800">{item.fee}</span>
                          </div>
                          <div className="flex items-center gap-1.5 font-medium">
                            <Users className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                            <span className="text-slate-800 font-bold">
                              {item.currentSlots}/{item.maxSlots} {item.unit}
                            </span>
                            {isFull ? (
                              <span className="text-rose-600 text-[11px] font-bold ml-1">
                                (Đã đủ số lượng)
                              </span>
                            ) : (
                              <span className="text-emerald-600 text-[11px] font-semibold ml-1">
                                (Còn {remainingSlots} chỗ)
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="p-6 pt-0">
                    <button
                      onClick={() => onSelectEvent?.(item.id)}
                      className={`w-full py-2.5 px-4 font-semibold text-xs sm:text-sm rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-xs ${
                        isFull
                          ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                          : 'bg-slate-900 hover:bg-blue-600 text-white'
                      }`}
                    >
                      <span>
                        {isFull ? 'Xem chi tiết & Lịch trình (Hết chỗ)' : 'Xem chi tiết & Đăng ký'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
              </div>
              <Pagination
                page={currentPage}
                totalPages={pageCount}
                totalItems={filteredEvents.length}
                pageSize={DEFAULT_PAGE_SIZE}
                itemLabel="sự kiện"
                onChange={(nextPage) => {
                  setPage(nextPage);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </div>
          )}
        </section>
      </main>

      <Footer onSelectPortal={onSelectPortal} onGoHome={onGoHome} />
    </div>
  );
}
