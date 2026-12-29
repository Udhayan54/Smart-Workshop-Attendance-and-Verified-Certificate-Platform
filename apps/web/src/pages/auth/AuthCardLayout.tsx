import React from 'react';
import { Link } from 'react-router-dom';
import { Award } from 'lucide-react';
import { cn } from '@/utils/format';
import { FluidAuthBackdrop } from '@/components/common/FluidBackdrop';

interface AuthCardLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
}

export function AuthCardLayout({
  title,
  subtitle,
  children,
  footer,
  maxWidthClass = 'max-w-md',
}: AuthCardLayoutProps) {
  return (
    <div className="relative flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <FluidAuthBackdrop />
      <div className={cn('w-full', maxWidthClass)}>
        <div className="mb-6 text-center">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-deep text-white shadow-sm">
              <Award className="h-5 w-5 text-accent" />
            </div>
            <span className="text-lg font-bold tracking-tight text-teal-deep">Smart Workshop</span>
          </Link>
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-teal-deep">{title}</h1>
          <p className="mt-1.5 text-sm text-teal-muted">{subtitle}</p>
        </div>
        <div className="card p-6 sm:p-8">{children}</div>
        {footer && <div className="mt-5 text-center text-sm text-teal-muted">{footer}</div>}
      </div>
    </div>
  );
}
