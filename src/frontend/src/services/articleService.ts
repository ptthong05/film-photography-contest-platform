import { request } from './apiClient';

export type ArticleStatus = 'DRAFT' | 'PUBLISHED';

/** GET /articles, /articles/mine — khớp ArticleResponse của backend */
export interface ApiArticle {
  id: number;
  title: string;
  summary: string | null;
  /** Văn bản thô: đoạn cách nhau 1 dòng trống, "# " = đề mục lớn, "## " = đề mục nhỏ */
  content: string;
  coverImage: string | null;
  authorId: string;
  authorName: string | null;
  /** Rỗng khi tác giả chưa có ảnh đại diện */
  authorAvatar: string;
  authorRole: string | null;
  category: string | null;
  tags: string[];
  readTime: string | null;
  contestId: number | null;
  contestTitle: string | null;
  status: ArticleStatus;
  publishedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

/** POST/PUT /articles — tác giả lấy từ tài khoản đăng nhập */
export interface ArticleDraft {
  title: string;
  summary: string;
  content: string;
  coverImage: string;
  category: string;
  tags: string[];
  readTime: string;
  status: ArticleStatus;
}

export interface ArticleToc {
  id: string;
  title: string;
  level: 2 | 3;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const WRAP = 'min-w-0 break-words [overflow-wrap:anywhere] [word-break:break-word]';

/**
 * Đổi nội dung thô thành HTML hiển thị ở trang chi tiết. Mọi chữ người dùng nhập đều được escape
 * vì trang chi tiết chèn bằng dangerouslySetInnerHTML.
 */
export function renderArticleContent(content: string): { html: string; toc: ArticleToc[] } {
  const toc: ArticleToc[] = [];
  const html = content
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      if (block.startsWith('## ')) {
        const title = block.replace(/^##\s*/, '');
        const id = `muc-${toc.length + 1}`;
        toc.push({ id, title, level: 3 });
        return `<h3 id="${id}" class="scroll-mt-28 text-lg font-bold text-slate-800 mt-4 mb-2 ${WRAP}">${escapeHtml(title)}</h3>`;
      }
      if (block.startsWith('# ')) {
        const title = block.replace(/^#\s*/, '');
        const id = `muc-${toc.length + 1}`;
        toc.push({ id, title, level: 2 });
        return `<h2 id="${id}" class="scroll-mt-28 text-xl sm:text-2xl font-bold text-slate-900 mt-6 mb-3 ${WRAP}">${escapeHtml(title)}</h2>`;
      }
      return `<p class="mb-4 text-slate-700 leading-relaxed text-base ${WRAP} text-justify whitespace-pre-wrap">${escapeHtml(block)}</p>`;
    })
    .join('\n');
  return { html, toc };
}

export const articleService = {
  /** Bài đã xuất bản, mới nhất trước; không cần đăng nhập */
  getPublished: (): Promise<ApiArticle[]> => request<ApiArticle[]>('/articles'),

  /** Bài của người đang đăng nhập, gồm cả nháp */
  getMine: (): Promise<ApiArticle[]> => request<ApiArticle[]>('/articles/mine'),

  create: (draft: ArticleDraft): Promise<ApiArticle> =>
    request<ApiArticle>('/articles', { method: 'POST', body: JSON.stringify(draft) }),

  update: (id: number, draft: ArticleDraft): Promise<ApiArticle> =>
    request<ApiArticle>(`/articles/${id}`, { method: 'PUT', body: JSON.stringify(draft) }),

  remove: (id: number): Promise<void> => request<void>(`/articles/${id}`, { method: 'DELETE' }),
};
