import { request } from "./apiClient";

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