import { useState } from 'react';
import { ListChecks, Pencil, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { StateMessage } from '../../../components/StateMessage';
import { Toast, type ToastNotice } from '../../../components/Toast';
import { useFetch } from '../../../hooks/useFetch';
import { criteriaTemplateService } from '../../../services/criteriaTemplateService';
import type { CriteriaTemplate, CriteriaTemplateDraft, CriterionDraft } from '../../../types/judgingAdmin';
import { formatDate } from '../../../utils/formatDate';

/** Giới hạn giống CriteriaTemplateRequest / JudgingCriterionRequest ở backend */
const MAX_NAME = 120;
const MAX_DESCRIPTION = 500;
const MAX_CRITERIA = 10;
const MAX_CRITERION_NAME = 100;
const EMPTY_CRITERION: CriterionDraft = { name: '', description: '', maxScore: 10, weight: 0 };

type Editing = { id: string | null; draft: CriteriaTemplateDraft };

function toDraft(template: CriteriaTemplate): CriteriaTemplateDraft {
  return {
    name: template.name,
    description: template.description ?? '',
    criteria: template.criteria.map((item) => ({ ...item, description: item.description ?? '' })),
  };
}

/** Trả về lỗi đầu tiên hoặc null; backend kiểm tra lại toàn bộ khi lưu */
function validate(draft: CriteriaTemplateDraft): string | null {
  if (!draft.name.trim()) return 'Vui lòng nhập tên bộ tiêu chí';
  if (draft.name.trim().length > MAX_NAME) return `Tên bộ tiêu chí tối đa ${MAX_NAME} ký tự`;
  if (draft.description.length > MAX_DESCRIPTION) return `Mô tả tối đa ${MAX_DESCRIPTION} ký tự`;
  if (!draft.criteria.length) return 'Bộ tiêu chí cần ít nhất 1 tiêu chí';
  if (draft.criteria.length > MAX_CRITERIA) return `Bộ tiêu chí tối đa ${MAX_CRITERIA} tiêu chí`;
  if (draft.criteria.some((item) => !item.name.trim())) return 'Tên tiêu chí không được để trống';
  if (draft.criteria.some((item) => item.name.trim().length > MAX_CRITERION_NAME)) return `Tên tiêu chí tối đa ${MAX_CRITERION_NAME} ký tự`;
  const names = draft.criteria.map((item) => item.name.trim().toLocaleLowerCase('vi-VN'));
  if (new Set(names).size !== names.length) return 'Tên các tiêu chí không được trùng nhau';
  if (draft.criteria.some((item) => !(item.maxScore >= 1 && item.maxScore <= 100))) return 'Điểm tối đa của mỗi tiêu chí phải từ 1 đến 100';
  if (draft.criteria.some((item) => !(item.weight > 0 && item.weight <= 100))) return 'Trọng số mỗi tiêu chí phải lớn hơn 0 và không quá 100';
  const total = draft.criteria.reduce((sum, item) => sum + (Number(item.weight) || 0), 0);
  if (Math.abs(total - 100) > 0.01) return 'Tổng trọng số các tiêu chí phải bằng 100%';
  return null;
}

/** Admin quản lý bộ tiêu chí chấm mẫu; Ban tổ chức nạp bộ mẫu vào cuộc thi ở bước phân công giám khảo */
export function CriteriaTemplatesView() {
  const templatesQuery = useFetch(criteriaTemplateService.getAll);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<CriteriaTemplate | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => setToast({ id: Date.now(), message, type });
  const templates = templatesQuery.data ?? [];

  const updateDraft = (changes: Partial<CriteriaTemplateDraft>) =>
    setEditing((current) => (current ? { ...current, draft: { ...current.draft, ...changes } } : current));
  const updateCriterion = (index: number, changes: Partial<CriterionDraft>) =>
    setEditing((current) => current && {
      ...current,
      draft: { ...current.draft, criteria: current.draft.criteria.map((item, i) => (i === index ? { ...item, ...changes } : item)) },
    });

  const save = async () => {
    if (!editing) return;
    const error = validate(editing.draft);
    if (error) {
      setFormError(error);
      return;
    }
    const draft: CriteriaTemplateDraft = {
      name: editing.draft.name.trim(),
      description: editing.draft.description.trim(),
      criteria: editing.draft.criteria.map((item) => ({ ...item, name: item.name.trim(), description: item.description.trim() })),
    };
    setIsSaving(true);
    setFormError(null);
    try {
      if (editing.id) await criteriaTemplateService.update(editing.id, draft);
      else await criteriaTemplateService.create(draft);
      await templatesQuery.refetch();
      setEditing(null);
      showToast(editing.id ? 'Đã cập nhật bộ tiêu chí' : 'Đã thêm bộ tiêu chí mẫu');
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Không lưu được bộ tiêu chí');
    } finally {
      setIsSaving(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setIsSaving(true);
    try {
      await criteriaTemplateService.remove(deleting.id);
      await templatesQuery.refetch();
      showToast(`Đã xoá bộ tiêu chí "${deleting.name}"`, 'info');
      setDeleting(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Không xoá được bộ tiêu chí', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const totalWeight = editing ? editing.draft.criteria.reduce((sum, item) => sum + (Number(item.weight) || 0), 0) : 0;

  return (
    <section aria-label="Bộ tiêu chí chấm mẫu" className="space-y-5">
      <Toast toast={toast} onClose={() => setToast(null)} />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[#0B356B]"><ListChecks size={18} className="text-blue-600" />Bộ tiêu chí chấm mẫu</h2>
          <p className="mt-1 text-xs text-slate-500">
            Ban tổ chức nạp bộ mẫu vào cuộc thi khi phân công giám khảo. Cuộc thi chưa có tiêu chí được tự áp bộ mặc định ảnh phim. Sửa bộ mẫu không làm đổi tiêu chí của cuộc thi đã áp trước đó.
          </p>
        </div>
        <button type="button" onClick={() => { setEditing({ id: null, draft: { name: '', description: '', criteria: [{ ...EMPTY_CRITERION, weight: 100 }] } }); setFormError(null); }} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700">
          <Plus size={16} /> Thêm bộ tiêu chí
        </button>
      </div>

      {templatesQuery.isLoading && <StateMessage message="Đang tải bộ tiêu chí mẫu..." />}
      {templatesQuery.error && <StateMessage message={templatesQuery.error} isError />}

      <div className="grid gap-4 lg:grid-cols-2">
        {templates.map((template) => (
          <article key={template.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="flex flex-wrap items-center gap-2 font-bold text-slate-800">
                  {template.name}
                  {template.defaultTemplate && <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800"><ShieldCheck size={12} />Mặc định</span>}
                </h3>
                {template.description && <p className="mt-1 text-xs text-slate-500">{template.description}</p>}
              </div>
              <div className="flex shrink-0 gap-1">
                <button type="button" onClick={() => { setEditing({ id: template.id, draft: toDraft(template) }); setFormError(null); }} aria-label={`Sửa ${template.name}`} title="Sửa" className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"><Pencil size={15} /></button>
                <button type="button" disabled={template.defaultTemplate} onClick={() => setDeleting(template)} aria-label={`Xoá ${template.name}`} title={template.defaultTemplate ? 'Bộ mặc định không xoá được' : 'Xoá'} className="rounded-lg border border-rose-200 p-2 text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"><Trash2 size={15} /></button>
              </div>
            </div>
            <ul className="mt-3 flex-1 divide-y divide-slate-100 rounded-xl border border-slate-100">
              {template.criteria.map((item) => (
                <li key={item.name} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                  <span className="min-w-0"><b className="text-slate-800">{item.name}</b>{item.description && <span className="block truncate text-slate-500">{item.description}</span>}</span>
                  <span className="shrink-0 text-slate-600">{item.weight}% · tối đa {item.maxScore}</span>
                </li>
              ))}
            </ul>
            {template.updatedAt && <p className="mt-2 text-[11px] text-slate-400">Cập nhật {formatDate(template.updatedAt)}</p>}
          </article>
        ))}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="template-form-title">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 id="template-form-title" className="text-base font-bold text-[#0B356B]">{editing.id ? 'Sửa bộ tiêu chí' : 'Thêm bộ tiêu chí mẫu'}</h3>
              <button type="button" onClick={() => setEditing(null)} aria-label="Đóng" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X size={18} /></button>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <label className="block text-xs font-semibold text-slate-700">
                Tên bộ tiêu chí <span className="text-rose-500">*</span>
                <input value={editing.draft.name} maxLength={MAX_NAME} onChange={(event) => updateDraft({ name: event.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500" />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Mô tả
                <textarea rows={2} value={editing.draft.description} maxLength={MAX_DESCRIPTION} onChange={(event) => updateDraft({ description: event.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500" />
              </label>
              <div>
                <div className="mb-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_80px_80px_36px] gap-2 text-[11px] font-semibold text-slate-500">
                  <span>Tiêu chí *</span><span>Mô tả</span><span>Điểm tối đa</span><span>Trọng số %</span><span />
                </div>
                <div className="space-y-2">
                  {editing.draft.criteria.map((item, index) => (
                    <div key={index} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_80px_80px_36px] gap-2">
                      <input value={item.name} maxLength={MAX_CRITERION_NAME} onChange={(event) => updateCriterion(index, { name: event.target.value })} aria-label="Tên tiêu chí" className="rounded-lg border border-slate-200 px-2.5 py-2 text-sm outline-none focus:border-blue-500" />
                      <input value={item.description} maxLength={MAX_DESCRIPTION} onChange={(event) => updateCriterion(index, { description: event.target.value })} aria-label="Mô tả tiêu chí" className="rounded-lg border border-slate-200 px-2.5 py-2 text-sm outline-none focus:border-blue-500" />
                      <input type="number" min={1} max={100} value={item.maxScore} onChange={(event) => updateCriterion(index, { maxScore: Number(event.target.value) })} aria-label="Điểm tối đa" className="rounded-lg border border-slate-200 px-2 py-2 text-sm" />
                      <input type="number" min={1} max={100} value={item.weight} onChange={(event) => updateCriterion(index, { weight: Number(event.target.value) })} aria-label="Trọng số" className="rounded-lg border border-slate-200 px-2 py-2 text-sm" />
                      <button type="button" disabled={editing.draft.criteria.length <= 1} onClick={() => updateDraft({ criteria: editing.draft.criteria.filter((_, i) => i !== index) })} aria-label="Xoá tiêu chí" className="rounded-lg border border-rose-200 p-2 text-rose-600 hover:bg-rose-50 disabled:opacity-40"><Trash2 size={14} /></button>
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <button type="button" disabled={editing.draft.criteria.length >= MAX_CRITERIA} onClick={() => updateDraft({ criteria: [...editing.draft.criteria, { ...EMPTY_CRITERION }] })} className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 disabled:opacity-40">
                    <Plus size={14} /> Thêm tiêu chí ({editing.draft.criteria.length}/{MAX_CRITERIA})
                  </button>
                  <span className={`text-xs font-semibold ${Math.abs(totalWeight - 100) > 0.01 ? 'text-rose-600' : 'text-emerald-700'}`}>Tổng trọng số: {totalWeight}%</span>
                </div>
              </div>
              {formError && <p role="alert" className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{formError}</p>}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4">
              <button type="button" disabled={isSaving} onClick={() => setEditing(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">Huỷ</button>
              <button type="button" disabled={isSaving} onClick={() => void save()} className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50">{isSaving ? 'Đang lưu...' : 'Lưu bộ tiêu chí'}</button>
            </div>
          </div>
        </div>
      )}

      {deleting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="template-delete-title">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 id="template-delete-title" className="text-base font-bold text-[#0B356B]">Xoá bộ tiêu chí mẫu</h3>
            <p className="mt-2 text-sm text-slate-600">Xoá bộ &ldquo;{deleting.name}&rdquo;? Tiêu chí của các cuộc thi đã áp bộ này vẫn được giữ nguyên.</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" disabled={isSaving} onClick={() => setDeleting(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">Giữ lại</button>
              <button type="button" disabled={isSaving} onClick={() => void remove()} className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50">{isSaving ? 'Đang xoá...' : 'Xoá'}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
