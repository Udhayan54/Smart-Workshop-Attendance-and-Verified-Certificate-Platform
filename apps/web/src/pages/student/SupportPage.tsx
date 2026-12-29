import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, LifeBuoy, Plus, RotateCcw, Send } from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { getErrorMessage } from '@/services/apiClient';
import { supportService } from '@/services/endpoints';
import { SupportTicket } from '@/types/api';
import { formatDateTime, formatRelativeTime } from '@/utils/format';
import {
  CreateTicketFormValues,
  TicketReplyFormValues,
  createTicketSchema,
  ticketReplySchema,
} from '@/validations/schemas';
import { PageHeader } from '@/components/common/PageHeader';
import { PageLoader } from '@/components/common/LoadingState';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Modal } from '@/components/common/Modal';
import { FormField } from '@/components/forms/FormField';

export function SupportPage() {
  const toast = useToast();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);

  const createForm = useForm<CreateTicketFormValues>({
    resolver: zodResolver(createTicketSchema),
    defaultValues: { subject: '', message: '' },
  });

  const replyForm = useForm<TicketReplyFormValues>({
    resolver: zodResolver(ticketReplySchema),
    defaultValues: { message: '' },
  });

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await supportService.listTickets();
      setTickets(list);
      setSelectedId((prev) =>
        prev && list.some((t) => t.id === prev) ? prev : list[0]?.id ?? null
      );
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load support tickets.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const selectedTicket = tickets.find((t) => t.id === selectedId) ?? null;

  const handleCreate = async (values: CreateTicketFormValues) => {
    try {
      const created = await supportService.createTicket(values.subject, values.message);
      setTickets((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setCreateOpen(false);
      createForm.reset();
      toast.success(`Support ticket ${created.reference} created.`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not create support ticket.'));
    }
  };

  const handleReply = async (values: TicketReplyFormValues) => {
    if (!selectedTicket) return;
    try {
      const updated = await supportService.replyToTicket(selectedTicket.id, values.message);
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      replyForm.reset();
      toast.success('Reply sent.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not send reply.'));
    }
  };

  const handleStatusChange = async (action: 'resolve' | 'reopen') => {
    if (!selectedTicket) return;
    setStatusBusy(true);
    try {
      const updated =
        action === 'resolve'
          ? await supportService.resolveTicket(selectedTicket.id)
          : await supportService.reopenTicket(selectedTicket.id);
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      toast.success(`Ticket marked as ${updated.status}.`);
    } catch (err) {
      toast.error(getErrorMessage(err, `Could not ${action} ticket.`));
    } finally {
      setStatusBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Support"
        description="Open a support request and track replies from our workshop team."
        actions={
          <button
            type="button"
            onClick={() => {
              createForm.reset();
              setCreateOpen(true);
            }}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" />
            New Ticket
          </button>
        }
      />

      {loading ? (
        <PageLoader label="Loading your support tickets..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadTickets} />
      ) : tickets.length === 0 ? (
        <EmptyState
          icon={<LifeBuoy className="h-6 w-6" />}
          title="No support tickets yet"
          description="Need help with a registration, attendance record, or certificate download? Create a ticket."
          action={
            <button type="button" onClick={() => setCreateOpen(true)} className="btn-primary">
              <Plus className="h-4 w-4" />
              Create Support Ticket
            </button>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Ticket List */}
          <div className="space-y-2.5 lg:col-span-1">
            {tickets.map((ticket) => {
              const isSelected = ticket.id === selectedTicket?.id;
              return (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(ticket.id);
                    replyForm.reset();
                  }}
                  className={`card block w-full p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-teal-deep bg-teal-tint/60 ring-1 ring-accent/50'
                      : 'hover:bg-cream-light'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-500">
                      {ticket.reference}
                    </span>
                    <StatusBadge status={ticket.status} />
                  </div>
                  <p className="mt-1.5 line-clamp-1 text-sm font-semibold text-slate-900">
                    {ticket.subject}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {ticket.replies.length} repl{ticket.replies.length === 1 ? 'y' : 'ies'} ·{' '}
                    {formatRelativeTime(ticket.updatedAt)}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Ticket Detail */}
          <div className="lg:col-span-2">
            {selectedTicket ? (
              <div className="card flex flex-col">
                <div className="border-b border-slate-100 p-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-500">
                          {selectedTicket.reference}
                        </span>
                        <StatusBadge status={selectedTicket.status} />
                      </div>
                      <h2 className="mt-1.5 text-lg font-semibold text-slate-900">
                        {selectedTicket.subject}
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">
                        Opened {formatDateTime(selectedTicket.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      {selectedTicket.status !== 'Resolved' ? (
                        <button
                          type="button"
                          onClick={() => handleStatusChange('resolve')}
                          disabled={statusBusy}
                          className="btn-secondary py-1.5 text-xs"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Mark Resolved
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleStatusChange('reopen')}
                          disabled={statusBusy}
                          className="btn-secondary py-1.5 text-xs"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reopen
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 rounded-lg bg-slate-50 p-4 text-sm leading-relaxed text-slate-700">
                    {selectedTicket.message}
                  </div>
                </div>

                {/* Conversation Thread */}
                <div className="space-y-3 p-6">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Replies ({selectedTicket.replies.length})
                  </h3>

                  {selectedTicket.replies.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No replies yet. You can add more details below.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {selectedTicket.replies.map((reply, idx) => {
                        const isStaff =
                          reply.authorRole === 'Administrator' ||
                          reply.authorRole === 'Coordinator';
                        return (
                          <div
                            key={reply._id || idx}
                            className={`rounded-xl border p-4 text-sm ${
                              isStaff
                                ? 'border-brand-200 bg-brand-50/40'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-slate-900">
                                {reply.authorName}{' '}
                                <span className="font-normal text-slate-500">
                                  ({reply.authorRole})
                                </span>
                              </span>
                              <span className="text-slate-400">
                                {formatDateTime(reply.createdAt)}
                              </span>
                            </div>
                            <p className="mt-2 whitespace-pre-line text-slate-700">
                              {reply.message}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Reply Form */}
                  <form
                    onSubmit={replyForm.handleSubmit(handleReply)}
                    className="mt-4 border-t border-slate-100 pt-4 space-y-3"
                  >
                    <FormField
                      id="ticket-reply"
                      label="Add a Reply"
                      error={replyForm.formState.errors.message?.message}
                    >
                      <textarea
                        id="ticket-reply"
                        rows={3}
                        placeholder="Write your reply..."
                        className="input-field resize-y"
                        {...replyForm.register('message')}
                      />
                    </FormField>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={replyForm.formState.isSubmitting}
                        className="btn-primary py-2"
                      >
                        <Send className="h-4 w-4" />
                        {replyForm.formState.isSubmitting ? 'Sending...' : 'Send Reply'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* New Ticket Modal */}
      <Modal
        open={createOpen}
        onClose={() => !createForm.formState.isSubmitting && setCreateOpen(false)}
        title="Create Support Ticket"
        description="Describe your question or issue and our team will respond."
      >
        <form onSubmit={createForm.handleSubmit(handleCreate)} className="space-y-4">
          <FormField
            id="new-ticket-subject"
            label="Subject"
            required
            error={createForm.formState.errors.subject?.message}
          >
            <input
              id="new-ticket-subject"
              type="text"
              placeholder="e.g. Trouble downloading certificate"
              className="input-field"
              {...createForm.register('subject')}
            />
          </FormField>

          <FormField
            id="new-ticket-message"
            label="Message"
            required
            error={createForm.formState.errors.message?.message}
          >
            <textarea
              id="new-ticket-message"
              rows={5}
              placeholder="Share workshop name, registration reference, or details..."
              className="input-field resize-y"
              {...createForm.register('message')}
            />
          </FormField>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              disabled={createForm.formState.isSubmitting}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createForm.formState.isSubmitting}
              className="btn-primary"
            >
              {createForm.formState.isSubmitting ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
