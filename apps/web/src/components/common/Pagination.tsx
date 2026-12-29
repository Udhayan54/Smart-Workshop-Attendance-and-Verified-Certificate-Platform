import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/utils/format';

export interface PaginationProps {
  page: number;
  limit: number;
  total: number;
  onPageChange: (nextPage: number) => void;
}

export function Pagination({ page, limit, total, onPageChange }: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  if (totalPages <= 1) return null;

  const start = (page - 1) * limit + 1;
  const end = Math.min(total, page * limit);

  const pages: number[] = [];
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || Math.abs(i - page) <= 1) {
      pages.push(i);
    }
  }

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col items-center justify-between gap-3 pt-4 sm:flex-row"
    >
      <p className="text-sm text-teal-muted">
        Showing <span className="font-medium text-teal-deep">{start}</span>–
        <span className="font-medium text-teal-deep">{end}</span> of{' '}
        <span className="font-medium text-teal-deep">{total}</span>
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
          className="inline-flex h-9 items-center gap-1 rounded-xl border border-surface-gray bg-white px-3 text-sm font-medium text-teal-deep transition-colors hover:bg-cream-light disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ChevronLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Previous</span>
        </button>

        {pages.map((p, idx) => {
          const prev = pages[idx - 1];
          const showEllipsis = prev !== undefined && p - prev > 1;
          return (
            <span key={p} className="inline-flex items-center gap-1.5">
              {showEllipsis && <span className="px-1 text-teal-muted">…</span>}
              <button
                type="button"
                onClick={() => onPageChange(p)}
                aria-current={p === page ? 'page' : undefined}
                className={cn(
                  'h-9 min-w-[36px] rounded-xl px-2.5 text-sm font-medium transition-colors',
                  p === page
                    ? 'bg-accent text-white shadow-sm'
                    : 'border border-surface-gray bg-white text-teal-deep hover:bg-cream-light'
                )}
              >
                {p}
              </button>
            </span>
          );
        })}

        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          aria-label="Next page"
          className="inline-flex h-9 items-center gap-1 rounded-xl border border-surface-gray bg-white px-3 text-sm font-medium text-teal-deep transition-colors hover:bg-cream-light disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </nav>
  );
}
