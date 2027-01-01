import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, MapPin, Users, Video } from 'lucide-react';
import { Workshop } from '@/types/api';
import {
  formatDate,
  formatModeLabel,
  getCategoryName,
  getRegistrationWindowState,
  getWorkshopImageUrl,
} from '@/utils/format';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TiltCard } from '@/components/motion/InteractiveMotion';

export function WorkshopCard({ workshop }: { workshop: Workshop }) {
  const [imageError, setImageError] = useState(false);
  const imageUrl = getWorkshopImageUrl(workshop.id, Boolean(workshop.imageFile));
  const regState = getRegistrationWindowState(workshop);
  const categoryName = getCategoryName(workshop.categoryId);

  return (
    <TiltCard maxTilt={6} className="rounded-2xl">
      <article className="card group flex h-full flex-col overflow-hidden transition-all duration-300 hover:border-teal-deep/25 hover:shadow-card-hover">
      <div className="relative h-44 w-full overflow-hidden bg-cream-light">
        {imageUrl && !imageError ? (
          <img
            src={imageUrl}
            alt={workshop.title}
            loading="lazy"
            onError={() => setImageError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-teal-tint px-6 text-center text-teal-deep">
            <Calendar className="mb-2 h-8 w-8 text-accent" />
            <span className="text-xs font-semibold uppercase tracking-wider text-teal-deep/80">
              {categoryName}
            </span>
          </div>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <StatusBadge status={workshop.mode} label={formatModeLabel(workshop.mode)} />
          <StatusBadge status={regState.label} />
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent">
          {categoryName}
        </p>
        <h3 className="mt-1.5 line-clamp-2 text-lg font-semibold leading-snug text-teal-deep group-hover:text-accent">
          <Link to={`/workshops/${workshop.slug || workshop.id}`}>{workshop.title}</Link>
        </h3>
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-teal-dark">
          {workshop.description}
        </p>

        <div className="mb-5 mt-4 space-y-1.5 text-xs text-teal-muted">
          <div className="flex items-center gap-2">
            {workshop.mode === 'online' ? (
              <Video className="h-3.5 w-3.5 shrink-0 text-teal-deep/60" />
            ) : (
              <MapPin className="h-3.5 w-3.5 shrink-0 text-teal-deep/60" />
            )}
            <span className="truncate">
              {workshop.mode === 'online'
                ? 'Online Session'
                : workshop.venue || 'Venue to be announced'}
            </span>
          </div>
          {workshop.registrationCloseAt && (
            <div className="flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-teal-deep/60" />
              <span>Closes {formatDate(workshop.registrationCloseAt, workshop.timezone)}</span>
            </div>
          )}
          <div className="flex items-center gap-2">
            <Users className="h-3.5 w-3.5 shrink-0 text-teal-deep/60" />
            <span className="tabular-nums">
              {workshop.availableSeats} of {workshop.capacity} seats left
            </span>
          </div>
        </div>

        <div className="mt-auto flex items-center justify-between border-t border-surface-gray pt-4">
          <span className="text-xs font-medium text-teal-muted">
            Min. {workshop.eligibilityPercentage}% attendance
          </span>
          <Link
            to={`/workshops/${workshop.slug || workshop.id}`}
            className="inline-flex items-center gap-1 text-sm font-semibold text-accent transition-colors hover:text-accent-hover"
          >
            View Details
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
      </article>
    </TiltCard>
  );
}
