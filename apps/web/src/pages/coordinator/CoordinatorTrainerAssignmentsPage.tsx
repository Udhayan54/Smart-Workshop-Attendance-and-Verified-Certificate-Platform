import { useCallback, useEffect, useState } from 'react';
import { Lock, UserCheck } from 'lucide-react';
import { getErrorMessage } from '@/services/apiClient';
import { staffSessionsService, staffWorkshopsService } from '@/services/endpoints';
import { Session, StaffUserRef, StaffWorkshop } from '@/types/api';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';

interface AssignmentRow {
  key: string;
  trainerName: string;
  trainerEmail: string;
  workshopTitle: string;
  assignedSessionsCount: number;
  status: 'Assigned';
}

export function CoordinatorTrainerAssignmentsPage() {
  const [rows, setRows] = useState<AssignmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [workshops, sessions]: [StaffWorkshop[], Session[]] = await Promise.all([
        staffWorkshopsService.list(),
        staffSessionsService.list(),
      ]);

      const built: AssignmentRow[] = [];
      for (const ws of workshops) {
        const wsSessions = sessions.filter((s) => String(s.workshopId) === ws.id);
        const trainers = ws.trainerIds.filter(
          (t): t is StaffUserRef => typeof t === 'object' && t !== null && 'name' in t
        );

        for (const trainer of trainers) {
          const tid = trainer.id || trainer._id || '';
          const assignedCount = wsSessions.filter(
            (s) => !s.trainerId || String(s.trainerId) === tid
          ).length;
          built.push({
            key: `${ws.id}-${tid}`,
            trainerName: trainer.name,
            trainerEmail: trainer.email,
            workshopTitle: ws.title,
            assignedSessionsCount: assignedCount,
            status: 'Assigned',
          });
        }
      }
      setRows(built);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load trainer assignments.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trainer Assignments"
        description="Read-only view of Administrator-controlled trainer assignments for your workshops."
      />

      <div className="flex items-center gap-3 rounded-2xl border border-teal-deep/15 bg-teal-tint p-4 text-xs text-teal-deep">
        <Lock className="h-4 w-4 shrink-0 text-accent" />
        <span>
          Trainer assignments are managed exclusively by Administrators. Coordinators can monitor
          assignments here but cannot assign, reassign, or remove trainers.
        </span>
      </div>

      {loading ? (
        <PageLoader label="Loading trainer assignments..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<UserCheck className="h-6 w-6" />}
          title="No trainer assignments found"
          description="No trainers are currently assigned to your workshops."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-surface-gray bg-cream-light text-xs uppercase tracking-wider text-teal-muted">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Trainer Name</th>
                  <th className="px-5 py-3.5 font-semibold">Trainer Email</th>
                  <th className="px-5 py-3.5 font-semibold">Workshop</th>
                  <th className="px-5 py-3.5 font-semibold">Assigned Sessions</th>
                  <th className="px-5 py-3.5 font-semibold">Assignment Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-gray">
                {rows.map((row) => (
                  <tr key={row.key} className="hover:bg-cream-light/50">
                    <td className="px-5 py-3.5 font-semibold text-teal-deep">
                      {row.trainerName}
                    </td>
                    <td className="px-5 py-3.5 text-teal-dark">{row.trainerEmail}</td>
                    <td className="px-5 py-3.5 text-teal-dark">{row.workshopTitle}</td>
                    <td className="px-5 py-3.5 font-semibold tabular-nums text-teal-deep">
                      {row.assignedSessionsCount}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={row.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
