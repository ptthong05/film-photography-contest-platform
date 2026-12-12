import { ChevronLeft, ChevronRight } from 'lucide-react';

export const DEFAULT_PAGE_SIZE = 15;

export interface PaginatedSlice<T> {
  currentPage: number;
  pageCount: number;
  startIndex: number;
  endIndex: number;
  pageItems: T[];
}

/** Cắt mảng theo trang hiện tại, tự giữ trang nằm trong [1..pageCount]. */
export function paginateItems<T>(
  items: readonly T[],
  page: number,
  pageSize: number = DEFAULT_PAGE_SIZE,
): PaginatedSlice<T> {
  const safeSize = Math.max(1, pageSize);
  const pageCount = Math.max(1, Math.ceil(items.length / safeSize));
  const currentPage = Math.min(Math.max(1, page), pageCount);
  const start = (currentPage - 1) * safeSize;
  const pageItems = items.slice(start, start + safeSize);
  const startIndex = items.length === 0 ? 0 : start + 1;
  const endIndex = Math.min(start + safeSize, items.length);
  return { currentPage, pageCount, startIndex, endIndex, pageItems };
}

function buildPageNumbers(currentPage: number, totalPages: number): Array<number | 'ellipsis-left' | 'ellipsis-right'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  const pages: Array<number | 'ellipsis-left' | 'ellipsis-right'> = [1];
  if (currentPage > 3) {
    pages.push('ellipsis-left');
  }
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);
  for (let i = start; i <= end; i += 1) {
    pages.push(i);
  }
  if (currentPage < totalPages - 2) {
    pages.push('ellipsis-right');
  }
  pages.push(totalPages);
  return pages;
}

interface PaginationProps {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  totalItems?: number;
  pageSize?: number;
  itemLabel?: string;
  showSummary?: boolean;
  className?: string;
}

export function Pagination({
  page,
  totalPages,
  onChange,
  totalItems,
  pageSize = DEFAULT_PAGE_SIZE,
  itemLabel = 'mục',
  showSummary = true,
  className = '',
}: PaginationProps) {
  const safePageCount = Math.max(1, totalPages);
  const currentPage = Math.min(Math.max(1, page), safePageCount);

  if (safePageCount <= 1 && (totalItems === undefined || totalItems <= pageSize)) {
    return null;
  }

  const start = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const end = totalItems !== undefined ? Math.min(currentPage * pageSize, totalItems) : 0;
  const pages = buildPageNumbers(currentPage, safePageCount);
  const buttonClass =
    'flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-lg border text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 pt-2 ${className}`}>
      {showSummary && totalItems !== undefined ? (
        <span className="text-xs text-slate-500">
          {totalItems === 0
            ? `Hiển thị 0 ${itemLabel}`
            : `Hiển thị ${start}–${end} / ${totalItems} ${itemLabel} (Trang ${currentPage}/${safePageCount})`}
        </span>
      ) : (
        <span />
      )}

      <nav className="flex items-center gap-1.5" aria-label="Phân trang">
        <button
          type="button"
          onClick={() => onChange(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
          className={`${buttonClass} border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
          aria-label="Trang trước"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        {pages.map((item) =>
          typeof item === 'number' ? (
            <button
              key={item}
              type="button"
              onClick={() => onChange(item)}
              aria-current={item === currentPage ? 'page' : undefined}
              className={`${buttonClass} px-2.5 ${
                item === currentPage
                  ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {item}
            </button>
          ) : (
            <span key={item} className="px-1 text-xs font-medium text-slate-400">
              ...
            </span>
          ),
        )}

        <button
          type="button"
          onClick={() => onChange(Math.min(safePageCount, currentPage + 1))}
          disabled={currentPage >= safePageCount}
          className={`${buttonClass} border-slate-200 bg-white text-slate-600 hover:bg-slate-50`}
          aria-label="Trang sau"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </nav>
    </div>
  );
}
