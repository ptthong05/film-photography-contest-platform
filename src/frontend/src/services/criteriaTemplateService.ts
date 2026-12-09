import type { CriteriaTemplate, CriteriaTemplateDraft } from '../types/judgingAdmin';
import { request } from './apiClient';

/** Bộ tiêu chí mẫu: Admin thêm / sửa / xoá; Ban tổ chức chỉ xem và áp vào cuộc thi */
export const criteriaTemplateService = {
  getAll: () => request<CriteriaTemplate[]>('/criteria-templates'),

  create: (draft: CriteriaTemplateDraft) =>
    request<CriteriaTemplate>('/criteria-templates', { method: 'POST', body: JSON.stringify(draft) }),

  update: (id: string, draft: CriteriaTemplateDraft) =>
    request<CriteriaTemplate>(`/criteria-templates/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(draft) }),

  /** Bộ mặc định không xoá được (409) */
  remove: (id: string) => request<void>(`/criteria-templates/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
