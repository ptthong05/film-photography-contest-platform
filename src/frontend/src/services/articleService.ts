import { request } from "./apiClient";
import type { ArticleItem as UiArticleItem } from "../app/home/components/articles/data";

export type ArticleStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export interface ArticleItem {
  id: number;
  title: string;
  summary?: string | null;
  content: string;
  coverImage?: string | null;
  authorId: number;
  contestId?: number | null;
  contestTitle?: string | null;
  status: ArticleStatus;
  publishedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ArticlePayload {
  title: string;
  summary?: string;
  content: string;
  coverImage?: string;
  authorId: number;
  contestId?: number | null;
  status?: ArticleStatus;
}

export const articleService = {
  getPublishedArticles: (contestId?: number | string) => {
    const query = contestId ? `?contestId=${encodeURIComponent(String(contestId))}` : "";
    return request<ArticleItem[]>(`/articles${query}`);
  },

  getArticlesByAuthor: (authorId: number | string) =>
    request<ArticleItem[]>(`/articles/author/${authorId}`),

  getArticleById: (id: number | string) => request<ArticleItem>(`/articles/${id}`),

  createArticle: (payload: ArticlePayload) =>
    request<ArticleItem>("/articles", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateArticle: (id: number | string, payload: ArticlePayload) =>
    request<ArticleItem>(`/articles/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  publishArticle: (id: number | string) =>
    request<ArticleItem>(`/articles/${id}/publish`, {
      method: "PATCH",
    }),

  deleteArticle: (id: number | string) =>
    request<void>(`/articles/${id}`, {
      method: "DELETE",
    }),
};

const DEFAULT_ARTICLE_IMAGE =
  "https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=1200&q=80";
const DEFAULT_AUTHOR_AVATAR =
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80";

/** Chuyển UUID / ID người dùng thành số nguyên dương ổn định cho cột author_id (BIGINT). */
export function stableNumericAuthorId(userId?: string | number | null): number {
  if (typeof userId === "number" && Number.isFinite(userId) && userId > 0) {
    return Math.floor(userId);
  }
  const raw = String(userId ?? "").trim();
  if (!raw) return 1;
  const parsed = Number(raw);
  if (Number.isInteger(parsed) && parsed > 0) return parsed;
  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) {
    hash = (hash * 31 + raw.charCodeAt(i)) % 1000000000;
  }
  return Math.max(1, Math.abs(hash));
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function plainTextToHtml(content: string): string {
  if (/<(p|h2|h3|div|ul|li)\b/i.test(content)) {
    return content;
  }
  return content
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      if (p.startsWith("# ")) {
        return `<h2 class="text-xl sm:text-2xl font-bold text-slate-900 mt-6 mb-3 min-w-0 break-words">${escapeHtml(p.replace(/^#\s*/, ""))}</h2>`;
      }
      if (p.startsWith("## ")) {
        return `<h3 class="text-lg font-bold text-slate-800 mt-4 mb-2 min-w-0 break-words">${escapeHtml(p.replace(/^##\s*/, ""))}</h3>`;
      }
      return `<p class="mb-4 text-slate-700 leading-relaxed text-base min-w-0 break-words text-justify whitespace-pre-wrap">${escapeHtml(p)}</p>`;
    })
    .join("\n");
}

export function mapApiArticleToUi(
  dto: ArticleItem,
  authorName?: string,
  authorAvatar?: string,
): UiArticleItem {
  const dateSource = dto.publishedAt || dto.createdAt;
  const formattedDate = dateSource
    ? new Date(dateSource).toLocaleDateString("vi-VN")
    : new Date().toLocaleDateString("vi-VN");
  const wordCount = dto.content.trim().split(/\s+/).filter(Boolean).length;
  const mins = Math.max(2, Math.ceil(wordCount / 180));

  return {
    id: String(dto.id),
    title: dto.title,
    date: formattedDate,
    image: dto.coverImage || DEFAULT_ARTICLE_IMAGE,
    category: dto.contestTitle || "Góc nhìn giám khảo",
    readTime: `${mins} phút đọc`,
    excerpt: dto.summary || dto.content.slice(0, 140),
    views: 120 + (dto.id % 50) * 7,
    likes: 18 + (dto.id % 30),
    author: {
      name: authorName || `Giám khảo #${dto.authorId}`,
      avatar: authorAvatar || DEFAULT_AUTHOR_AVATAR,
      role: "Hội đồng Giám khảo FilmContest",
    },
    tags: dto.contestTitle ? [dto.contestTitle, "Góc nhìn giám khảo"] : ["Góc nhìn giám khảo", "Nhiếp ảnh phim"],
    toc: [
      { id: "noi-dung-bai-viet", title: "Nội dung bài viết", level: 2 },
    ],
    contentHtml: `<div id="noi-dung-bai-viet">${plainTextToHtml(dto.content)}</div>`,
  };
}