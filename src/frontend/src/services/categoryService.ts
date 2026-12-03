import { request } from "./apiClient";

export interface CategoryItem {
  id: number;
  name: string;
  description?: string | null;
  createdAt?: string | null;
}

export interface CategoryPayload {
  name: string;
  description?: string;
}

export const categoryService = {
  getAllCategories: () => request<CategoryItem[]>("/categories"),

  getCategoryById: (id: number) => request<CategoryItem>(`/categories/${id}`),

  createCategory: (payload: CategoryPayload) =>
    request<CategoryItem>("/categories", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateCategory: (id: number, payload: CategoryPayload) =>
    request<CategoryItem>(`/categories/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteCategory: (id: number) =>
    request<void>(`/categories/${id}`, {
      method: "DELETE",
    }),
};