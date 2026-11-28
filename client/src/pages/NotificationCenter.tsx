import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { api } from '../lib/api';
import { formatISTDateTime, severityBadgeClass } from '../lib/formatters';

interface NotificationItem {
  id: string;
  type: string;
  priority: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export function NotificationCenter() {
  const queryClient = useQueryClient();
  const { data: list, isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get('/notifications')).data.data as NotificationItem[],
  });

  const markRead = useMutation({
    mutationFn: async (id: string) => (await api.patch(`/notifications/${id}/read`)).data.data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-badge'] });
    },
  });

  const markAll = useMutation({
    mutationFn: async () => (await api.patch('/notifications/read-all')).data.data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications-badge'] });
    },
  });

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-headline text-headline-lg">Notification Center</h1>
          <p className="font-body text-body-md text-light-muted dark:text-dark-muted">
            Persistent system alerts, early-warning notifications, and verification updates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => markAll.mutate()}
          className="inline-flex items-center gap-2 px-3 py-2 rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-label text-label-md"
        >
          <CheckCheck className="w-4 h-4" />
          <span>Mark All Read</span>
        </button>
      </div>

      <div className="rounded bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border divide-y divide-light-border dark:divide-dark-border">
        {isLoading ? (
          <div className="p-6 text-center text-light-muted dark:text-dark-muted">Loading notifications...</div>
        ) : (list ?? []).length === 0 ? (
          <div className="p-8 text-center text-light-muted dark:text-dark-muted">No notifications.</div>
        ) : (
          (list ?? []).map((n) => (
            <div key={n.id} className={`p-gutter-lg flex items-start justify-between gap-4 ${n.isRead ? 'opacity-65' : ''}`}>
              <div className="flex items-start gap-3">
                <Bell className="w-4 h-4 mt-1 text-secondary-accent shrink-0" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-label text-label-lg">{n.title}</span>
                    <span className={`px-1.5 py-0.5 rounded-sm border font-mono text-mono-sm ${severityBadgeClass(n.priority)}`}>
                      {n.priority}
                    </span>
                  </div>
                  <p className="font-body text-body-md text-light-muted dark:text-dark-muted mt-0.5">{n.message}</p>
                  <div className="font-mono text-mono-sm text-light-muted dark:text-dark-muted mt-1">
                    {formatISTDateTime(n.createdAt)}
                  </div>
                </div>
              </div>
              {!n.isRead && (
                <button
                  type="button"
                  onClick={() => markRead.mutate(n.id)}
                  className="px-2.5 py-1 rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-border dark:border-dark-border font-mono text-mono-sm"
                >
                  Mark Read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
