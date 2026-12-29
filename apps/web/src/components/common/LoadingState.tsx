import { Loader2 } from 'lucide-react';
import { cn } from '@/utils/format';

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('h-5 w-5 animate-spin text-accent', className)} aria-hidden="true" />;
}

export function PageLoader({ label = 'Loading...' }: { label?: string }) {
  return (
    <div
      className="flex min-h-[280px] flex-col items-center justify-center gap-3 py-12"
      role="status"
      aria-live="polite"
    >
      <Spinner className="h-8 w-8" />
      <p className="text-sm font-medium text-teal-muted">{label}</p>
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="card overflow-hidden p-5 animate-pulse" aria-hidden="true">
      <div className="mb-4 h-36 w-full rounded-xl bg-surface-gray" />
      <div className="mb-2 h-4 w-24 rounded bg-surface-gray" />
      <div className="mb-3 h-5 w-3/4 rounded bg-surface-gray" />
      <div className="mb-1.5 h-3.5 w-full rounded bg-cream-light" />
      <div className="mb-4 h-3.5 w-5/6 rounded bg-cream-light" />
      <div className="flex items-center justify-between pt-2">
        <div className="h-4 w-20 rounded bg-surface-gray" />
        <div className="h-9 w-24 rounded-xl bg-surface-gray" />
      </div>
    </div>
  );
}

export function SkeletonRow() {
  return (
    <div className="card p-5 animate-pulse" aria-hidden="true">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-4 w-48 rounded bg-slate-200" />
          <div className="h-3.5 w-64 rounded bg-slate-100" />
        </div>
        <div className="h-8 w-24 rounded-lg bg-slate-200" />
      </div>
    </div>
  );
}
