import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export const Pagination = ({ page, totalPages, totalItems, pageSize, onPageChange }) => {
  if (totalItems <= pageSize) return null;

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, totalItems);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3 border-t border-[#E8EAE7] bg-[#F9F5EE] text-xs text-[#4A6866]">
      <span>
        Showing <span className="font-semibold text-[#092F2D]">{start}</span>–
        <span className="font-semibold text-[#092F2D]">{end}</span> of{' '}
        <span className="font-semibold text-[#092F2D]">{totalItems}</span>
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#E8EAE7] bg-white px-2.5 py-1 font-medium text-[#092F2D] hover:bg-[#EDF4F3] disabled:opacity-40"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Prev
        </button>
        <span className="px-2 font-medium text-[#092F2D]">
          Page {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#E8EAE7] bg-white px-2.5 py-1 font-medium text-[#092F2D] hover:bg-[#EDF4F3] disabled:opacity-40"
        >
          Next
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
