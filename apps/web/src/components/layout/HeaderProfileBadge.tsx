import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';

interface HeaderProfileBadgeProps {
  profilePath: string;
}

function getInitials(name?: string): string {
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function HeaderProfileBadge({ profilePath }: HeaderProfileBadgeProps) {
  const { user } = useAuth();

  if (!user || user.role === 'Administrator') {
    return null;
  }

  const initials = getInitials(user.name);

  return (
    <Link
      to={profilePath}
      aria-label={`Open My Profile for ${user.name}`}
      className="flex max-w-[260px] items-center gap-2.5 rounded-full border border-surface-gray bg-white py-1 pl-1.5 pr-2 shadow-sm transition-colors hover:border-teal-deep/30 hover:bg-cream-light/60 sm:pr-3.5"
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-deep text-xs font-bold text-white">
        {initials}
      </div>
      <div className="hidden min-w-0 leading-tight sm:block">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-xs font-semibold text-teal-deep">{user.name}</span>
          <span className="shrink-0 rounded-full bg-teal-tint px-1.5 py-0.5 text-[10px] font-semibold text-teal-deep">
            {user.role}
          </span>
        </div>
        <p className="truncate text-[11px] text-teal-muted">{user.email}</p>
      </div>
    </Link>
  );
}
