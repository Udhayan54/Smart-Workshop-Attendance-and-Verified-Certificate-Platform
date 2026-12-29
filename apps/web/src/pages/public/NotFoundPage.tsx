import { Link } from 'react-router-dom';
import { ArrowLeft, FileQuestion } from 'lucide-react';

export function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 py-16 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-tint text-teal-deep">
        <FileQuestion className="h-7 w-7 text-accent" />
      </div>
      <p className="text-sm font-semibold uppercase tracking-wider text-accent">404 Error</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-teal-deep">Page not found</h1>
      <p className="mt-2 text-sm text-teal-muted">
        The page you are looking for doesn’t exist or may have been moved.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link to="/" className="btn-primary">
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </Link>
        <Link to="/workshops" className="btn-secondary">
          Explore Workshops
        </Link>
      </div>
    </div>
  );
}
