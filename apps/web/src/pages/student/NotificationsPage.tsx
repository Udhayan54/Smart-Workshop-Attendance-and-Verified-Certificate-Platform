import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Bell, Check } from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { getErrorMessage } from '@/services/apiClient';
import { supportService } from '@/services/endpoints';
import { NotificationItem } from '@/types/api';
import { formatDateTime, formatRelativeTime } from '@/utils/format';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';

interface OutletCtx {
  setUnreadCount?: (count: number) => void;
}

const TYPE_LABEL: Record<string, string> = {
  registration_confirmed: 'Registration',
  schedule_or_venue_change: 'Schedule Update',
  workshop_reminder: 'Reminder',
  workshop_cancelled: 'Cancellation',
  certificate_issued: 'Certificate Issued',
  certificate_revoked: 'Certificate Revoked',
  support_reply: 'Support Reply',
};

export function NotificationsPage() {
  const toast = useToast();
  const outletCtx = useOutletContext<OutletCtx | undefined>();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [markingId, setMarkingId] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await supportService.listNotifications();
      setNotifications(list);
      outletCtx?.setUnreadCount?.(list.filter((n) => !n.isRead).length);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load notifications.'));
    } finally {
      setLoading(false);
    }
  }, [outletCtx]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (item: NotificationItem) => {
    if (item.isRead) return;
    setMarkingId(item.id);
    try {
      const updated = await supportService.markNotificationRead(item.id);
      setNotifications((prev) => {
        const next = prev.map((n) => (n.id === updated.id ? updated : n));
        outletCtx?.setUnreadCount?.(next.filter((n) => !n.isRead).length);
        return next;
      });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not mark notification as read.'));
    } finally {
      setMarkingId(null);
    }
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const visible =
    filter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Updates on your registrations, certificates, and support replies."
      />

      {notifications.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Notification filter">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            onClick={() => setFilter('all')}
            className={`rounded-xl px-3 py-1.5 text-sm font-medium transition-colors ${
              filter === 'all'
                ? 'bg-teal-deep text-white'
                : 'bg-white text-teal-dark ring-1 ring-surface-gray hover:bg-cream-light'
            }`}
          >
            All ({notifications.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'unread'}
            onClick={() => setFilter('unread')}
            className={`rounded-xl px-3 py-1.5 text-sm font-medium transition-colors ${
              filter === 'unread'
                ? 'bg-teal-deep text-white'
                : 'bg-white text-teal-dark ring-1 ring-surface-gray hover:bg-cream-light'
            }`}
          >
            Unread ({unreadCount})
          </button>
        </div>
      )}

      {loading ? (
        <PageLoader label="Loading notifications..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadNotifications} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
          description={
            filter === 'unread'
              ? 'You have read all of your notifications.'
              : 'Important updates about your workshops and certificates will appear here.'
          }
        />
      ) : (
        <div className="space-y-3">
          {visible.map((item) => (
            <article
              key={item.id}
              className={`card flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between ${
                !item.isRead ? 'border-brand-200 bg-brand-50/30' : ''
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  {!item.isRead && (
                    <span
                      className="inline-block h-2 w-2 rounded-full bg-brand-600"
                      aria-label="Unread"
                    />
                  )}
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                    {TYPE_LABEL[item.type] || 'Update'}
                  </span>
                  <span
                    className="text-xs text-slate-400"
                    title={formatDateTime(item.createdAt)}
                  >
                    {formatRelativeTime(item.createdAt)}
                  </span>
                </div>
                <h2 className="mt-2 text-sm font-semibold text-slate-900">{item.title}</h2>
                <p className="mt-1 text-sm text-slate-600">{item.message}</p>
              </div>

              {!item.isRead && (
                <button
                  type="button"
                  onClick={() => handleMarkRead(item)}
                  disabled={markingId === item.id}
                  className="btn-secondary shrink-0 py-1.5 text-xs"
                >
                  <Check className="h-3.5 w-3.5" />
                  {markingId === item.id ? 'Updating...' : 'Mark as Read'}
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
