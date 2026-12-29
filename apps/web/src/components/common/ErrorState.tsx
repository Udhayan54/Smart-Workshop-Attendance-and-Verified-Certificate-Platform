import { AlertTriangle, RotateCw } from 'lucide-react';

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Unable to load content',
  message,
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="card flex flex-col items-center justify-center border-red-200 bg-red-50/40 px-6 py-10 text-center"
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-red-100 text-red-600">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <h3 className="text-base font-semibold text-teal-deep">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-teal-dark">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-secondary mt-5">
          <RotateCw className="h-4 w-4" />
          Try Again
        </button>
      )}
    </div>
  );
}
