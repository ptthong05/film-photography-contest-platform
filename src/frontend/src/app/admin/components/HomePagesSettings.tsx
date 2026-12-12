import { useState } from 'react';
import { FileText, Headphones, Plus, Shield, Trash2 } from 'lucide-react';
import type {
  ContactPageConfig,
  LegalSectionConfig,
  PrivacyPageConfig,
  SystemConfig,
  TermsPageConfig,
} from '../../../services/systemConfigService';

interface HomePagesSettingsProps {
  value: SystemConfig;
  onChange: (next: SystemConfig) => void;
}

type PageSubTab = 'terms' | 'privacy' | 'contact';

const inputClass =
  'min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';
const labelClass = 'block text-xs font-semibold text-slate-700 mb-1.5';

function SectionListEditor({
  sections,
  onChange,
  itemLabel,
}: {
  sections: LegalSectionConfig[];
  onChange: (next: LegalSectionConfig[]) => void;
  itemLabel: string;
}) {
  const updateSection = (index: number, patch: Partial<LegalSectionConfig>) => {
    onChange(sections.map((sec, idx) => (idx === index ? { ...sec, ...patch } : sec)));
  };

  const addSection = () => {
    const nextNum = sections.length + 1;
    onChange([
      ...sections,
      {
        id: `muc-${Date.now().toString(36)}`,
        title: `${nextNum}. ${itemLabel} mới`,
        content: '',
      },
    ]);
  };

  const removeSection = (index: number) => {
    if (sections.length <= 1) return;
    onChange(sections.filter((_, idx) => idx !== index));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-bold text-slate-900">
          Danh sách các mục nội dung ({sections.length})
        </h4>
        <button
          type="button"
          onClick={addSection}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
        >
          <Plus size={14} /> Thêm mục mới
        </button>
      </div>

      <div className="space-y-3">
        {sections.map((sec, index) => (
          <div key={sec.id || index} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Mục #{index + 1}
              </span>
              {sections.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeSection(index)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 size={13} /> Xoá mục
                </button>
              )}
            </div>
            <div>
              <label className={labelClass}>Tiêu đề mục</label>
              <input
                type="text"
                className={inputClass}
                value={sec.title}
                onChange={(e) => updateSection(index, { title: e.target.value })}
              />
            </div>
            <div>
              <label className={labelClass}>Nội dung chi tiết</label>
              <textarea
                rows={3}
                className={inputClass}
                value={sec.content}
                onChange={(e) => updateSection(index, { content: e.target.value })}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HomePagesSettings({ value, onChange }: HomePagesSettingsProps) {
  const [subTab, setSubTab] = useState<PageSubTab>('terms');

  const updateTerms = (patch: Partial<TermsPageConfig>) => {
    onChange({ ...value, termsPage: { ...value.termsPage, ...patch } });
  };

  const updatePrivacy = (patch: Partial<PrivacyPageConfig>) => {
    onChange({ ...value, privacyPage: { ...value.privacyPage, ...patch } });
  };

  const updateContact = (patch: Partial<ContactPageConfig>) => {
    onChange({ ...value, contactPage: { ...value.contactPage, ...patch } });
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Nội dung các trang thông tin trên Trang chủ (Home)
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Chỉnh sửa nội dung 3 trang Điều khoản sử dụng, Chính sách bảo mật và Liên hệ hỗ trợ; nhấn Lưu cấu hình bên dưới để đồng bộ ngay lên Trang chủ.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'terms', label: 'Điều khoản sử dụng', icon: FileText },
                { id: 'privacy', label: 'Chính sách bảo mật', icon: Shield },
                { id: 'contact', label: 'Liên hệ hỗ trợ', icon: Headphones },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                  subTab === id
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
        </div>

        {subTab === 'terms' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="cms-terms-title">Tiêu đề trang Điều khoản sử dụng</label>
                <input
                  id="cms-terms-title"
                  className={inputClass}
                  value={value.termsPage.title}
                  onChange={(e) => updateTerms({ title: e.target.value })}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="cms-terms-version">Phiên bản</label>
                <input
                  id="cms-terms-version"
                  className={inputClass}
                  value={value.termsPage.version}
                  onChange={(e) => updateTerms({ version: e.target.value })}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="cms-terms-updated">Ngày cập nhật lần cuối</label>
                <input
                  id="cms-terms-updated"
                  className={inputClass}
                  value={value.termsPage.lastUpdated}
                  onChange={(e) => updateTerms({ lastUpdated: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="cms-terms-desc">Mô tả đầu trang</label>
                <textarea
                  id="cms-terms-desc"
                  rows={2}
                  className={inputClass}
                  value={value.termsPage.description}
                  onChange={(e) => updateTerms({ description: e.target.value })}
                />
              </div>
            </div>

            <SectionListEditor
              sections={value.termsPage.sections}
              onChange={(sections) => updateTerms({ sections })}
              itemLabel="Điều khoản"
            />
          </div>
        )}

        {subTab === 'privacy' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="cms-privacy-title">Tiêu đề trang Chính sách bảo mật</label>
                <input
                  id="cms-privacy-title"
                  className={inputClass}
                  value={value.privacyPage.title}
                  onChange={(e) => updatePrivacy({ title: e.target.value })}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="cms-privacy-version">Phiên bản</label>
                <input
                  id="cms-privacy-version"
                  className={inputClass}
                  value={value.privacyPage.version}
                  onChange={(e) => updatePrivacy({ version: e.target.value })}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="cms-privacy-updated">Ngày hiệu lực</label>
                <input
                  id="cms-privacy-updated"
                  className={inputClass}
                  value={value.privacyPage.lastUpdated}
                  onChange={(e) => updatePrivacy({ lastUpdated: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="cms-privacy-dpo">Email Bộ phận Bảo vệ Dữ liệu (DPO)</label>
                <input
                  id="cms-privacy-dpo"
                  type="email"
                  className={inputClass}
                  value={value.privacyPage.dpoEmail}
                  onChange={(e) => updatePrivacy({ dpoEmail: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="cms-privacy-desc">Mô tả đầu trang</label>
                <textarea
                  id="cms-privacy-desc"
                  rows={2}
                  className={inputClass}
                  value={value.privacyPage.description}
                  onChange={(e) => updatePrivacy({ description: e.target.value })}
                />
              </div>
            </div>

            <SectionListEditor
              sections={value.privacyPage.sections}
              onChange={(sections) => updatePrivacy({ sections })}
              itemLabel="Bảo mật"
            />
          </div>
        )}

        {subTab === 'contact' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="cms-contact-title">Tiêu đề trang Liên hệ hỗ trợ</label>
                <input
                  id="cms-contact-title"
                  className={inputClass}
                  value={value.contactPage.title}
                  onChange={(e) => updateContact({ title: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="cms-contact-subtitle">Mô tả đầu trang</label>
                <textarea
                  id="cms-contact-subtitle"
                  rows={2}
                  className={inputClass}
                  value={value.contactPage.subtitle}
                  onChange={(e) => updateContact({ subtitle: e.target.value })}
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-600">Kênh Hotline</p>
                <div>
                  <label className={labelClass}>Tên mục</label>
                  <input className={inputClass} value={value.contactPage.hotlineTitle} onChange={(e) => updateContact({ hotlineTitle: e.target.value })} />
                </div>
                <div>
                  <label className={labelClass}>Số Hotline</label>
                  <input className={inputClass} value={value.contactPage.hotlineValue} onChange={(e) => updateContact({ hotlineValue: e.target.value })} />
                </div>
                <div>
                  <label className={labelClass}>Ghi chú hoạt động</label>
                  <input className={inputClass} value={value.contactPage.hotlineSubtext} onChange={(e) => updateContact({ hotlineSubtext: e.target.value })} />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-600">Kênh Email Hỗ trợ kỹ thuật</p>
                <div>
                  <label className={labelClass}>Tên mục</label>
                  <input className={inputClass} value={value.contactPage.supportTitle} onChange={(e) => updateContact({ supportTitle: e.target.value })} />
                </div>
                <div>
                  <label className={labelClass}>Địa chỉ Email</label>
                  <input type="email" className={inputClass} value={value.contactPage.supportEmail} onChange={(e) => updateContact({ supportEmail: e.target.value })} />
                </div>
                <div>
                  <label className={labelClass}>Ghi chú phản hồi</label>
                  <input className={inputClass} value={value.contactPage.supportSubtext} onChange={(e) => updateContact({ supportSubtext: e.target.value })} />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-600">Kênh Hợp tác &amp; Tài trợ</p>
                <div>
                  <label className={labelClass}>Tên mục</label>
                  <input className={inputClass} value={value.contactPage.partnerTitle} onChange={(e) => updateContact({ partnerTitle: e.target.value })} />
                </div>
                <div>
                  <label className={labelClass}>Email hợp tác</label>
                  <input type="email" className={inputClass} value={value.contactPage.partnerEmail} onChange={(e) => updateContact({ partnerEmail: e.target.value })} />
                </div>
                <div>
                  <label className={labelClass}>Mô tả kênh</label>
                  <input className={inputClass} value={value.contactPage.partnerSubtext} onChange={(e) => updateContact({ partnerSubtext: e.target.value })} />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-600">Văn phòng</p>
                <div>
                  <label className={labelClass}>Tên mục</label>
                  <input className={inputClass} value={value.contactPage.officeTitle} onChange={(e) => updateContact({ officeTitle: e.target.value })} />
                </div>
                <div>
                  <label className={labelClass}>Địa chỉ chính</label>
                  <input className={inputClass} value={value.contactPage.officeAddress} onChange={(e) => updateContact({ officeAddress: e.target.value })} />
                </div>
                <div>
                  <label className={labelClass}>Địa chỉ chi nhánh / Ghi chú</label>
                  <input className={inputClass} value={value.contactPage.officeSubtext} onChange={(e) => updateContact({ officeSubtext: e.target.value })} />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="cms-contact-hours">Thời gian làm việc &amp; Tiếp nhận</label>
                <input
                  id="cms-contact-hours"
                  className={inputClass}
                  value={value.contactPage.workingHours}
                  onChange={(e) => updateContact({ workingHours: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass} htmlFor="cms-contact-notice">Lưu ý hỗ trợ</label>
                <textarea
                  id="cms-contact-notice"
                  rows={2}
                  className={inputClass}
                  value={value.contactPage.hotlineNotice}
                  onChange={(e) => updateContact({ hotlineNotice: e.target.value })}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
