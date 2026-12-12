import React, { useState, useEffect } from 'react';
import type { Portal } from '../../../../types/portal';
import { Navbar } from '../Navbar';
import { Footer } from '../Footer';
import {
  DEFAULT_TERMS_PAGE_CONFIG,
  useSystemConfig,
} from '../../../../services/systemConfigService';
import {
  FileText,
  ChevronRight,
  AlertCircle,
  Clock,
  Printer,
  BookOpen,
} from 'lucide-react';

interface TermsPageProps {
  onGoHome: () => void;
  onSelectPortal?: (portal: Portal) => void;
  onOpenAuth: (mode: 'LOGIN' | 'REGISTER') => void;
}

export const TERMS_PAGE_CONTENT = DEFAULT_TERMS_PAGE_CONFIG;

export function TermsPage({ onGoHome, onSelectPortal, onOpenAuth }: TermsPageProps) {
  const systemConfig = useSystemConfig();
  const content = systemConfig.termsPage;
  const [activeSection, setActiveSection] = useState<string>(content.sections[0]?.id ?? '');

  // Scroll spy: tự động cập nhật activeSection khi cuộn trang
  useEffect(() => {
    const handleScroll = () => {
      const sectionElements = content.sections.map((sec) => ({
        id: sec.id,
        el: document.getElementById(sec.id),
      }));

      for (let i = sectionElements.length - 1; i >= 0; i--) {
        const item = sectionElements[i];
        if (item.el) {
          const rect = item.el.getBoundingClientRect();
          if (rect.top <= 180) {
            setActiveSection(item.id);
            break;
          }
        }
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [content.sections]);

  const scrollToSection = (id: string) => {
    setActiveSection(id);
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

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
        {/* Header Banner */}
        <section className="bg-gradient-to-b from-blue-950 via-slate-900 to-slate-900 text-white py-12 sm:py-16 relative overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
            {/* Breadcrumb */}
            <div className="flex items-center gap-2 text-xs sm:text-sm text-blue-200/80 mb-4 font-medium">
              <button onClick={onGoHome} className="hover:text-white transition-colors cursor-pointer">
                Trang chủ
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-blue-400/60" />
              <span className="text-white font-semibold">Điều khoản sử dụng</span>
            </div>

            <div className="max-w-3xl space-y-3">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-300 text-xs font-semibold backdrop-blur-xs">
                <FileText className="w-4 h-4 text-blue-400" />
                <span>Quy chế nền tảng</span>
              </div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white">
                {content.title}
              </h1>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
                {content.description}
              </p>
              <div className="flex flex-wrap items-center gap-4 text-xs text-blue-300/80 pt-2 font-medium">
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Cập nhật lần cuối: {content.lastUpdated}
                </span>
                <span>•</span>
                <span>Phiên bản: {content.version}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Content Body with Sticky Sidebar */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Nav Table of Contents (4 cols) */}
            <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
                <div className="flex items-center gap-2 pb-3 mb-3 border-b border-slate-100 text-slate-900 font-bold text-sm">
                  <BookOpen className="w-4 h-4 text-blue-600" />
                  <span>Mục lục điều khoản</span>
                </div>
                <nav className="space-y-1">
                  {content.sections.map((sec) => (
                    <button
                      key={sec.id}
                      onClick={() => scrollToSection(sec.id)}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors cursor-pointer flex items-center justify-between ${
                        activeSection === sec.id
                          ? 'bg-blue-50 text-blue-700 font-bold'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <span className="truncate">{sec.title}</span>
                      {activeSection === sec.id && (
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0 ml-2" />
                      )}
                    </button>
                  ))}
                </nav>
              </div>

              {/* Support Notice Card */}
              <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-5 space-y-2 text-xs text-blue-900">
                <div className="flex items-center gap-2 font-bold text-blue-950">
                  <AlertCircle className="w-4 h-4 text-blue-600" />
                  <span>Cần giải đáp về quy chế?</span>
                </div>
                <p className="text-blue-800 leading-relaxed">
                  Nếu bạn có bất kỳ câu hỏi nào về bản quyền hoặc quy chế dự thi, đừng ngần ngại liên hệ với ban tổ chức.
                </p>
                <button
                  onClick={() => onSelectPortal?.('CONTACT')}
                  className="mt-2 text-xs font-bold text-blue-700 hover:text-blue-900 underline inline-flex items-center gap-1 cursor-pointer"
                >
                  Liên hệ ban tổ chức &rarr;
                </button>
              </div>
            </div>

            {/* Right Main Text Content (8 cols) */}
            <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-10 space-y-8">
              {content.sections.map((sec) => (
                <article
                  key={sec.id}
                  id={sec.id}
                  className="scroll-mt-28 space-y-3 pb-6 border-b border-slate-100 last:border-b-0 last:pb-0"
                >
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                    {sec.title}
                  </h2>
                  <p className="text-slate-600 text-sm sm:text-base leading-relaxed whitespace-pre-line text-justify">
                    {sec.content}
                  </p>
                </article>
              ))}

              <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
                <span>© 2026 {systemConfig.platformName}. Mọi quyền được bảo lưu.</span>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>In văn bản điều khoản</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer onSelectPortal={onSelectPortal} onGoHome={onGoHome} />
    </div>
  );
}
