import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Mail, MessageSquare, Send } from 'lucide-react';
import { getErrorMessage } from '@/services/apiClient';
import { supportService } from '@/services/endpoints';
import { ContactFormValues, contactSchema } from '@/validations/schemas';
import { PageHeader } from '@/components/common/PageHeader';
import { FormField } from '@/components/forms/FormField';

export function ContactPage() {
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: '', email: '', phone: '', subject: '', message: '', website: '' },
  });

  const onSubmit = async (values: ContactFormValues) => {
    if (isSubmitting) return;
    setSubmitError(null);
    try {
      const res = await supportService.submitContact(values);
      if (!res.reference) {
        setSubmitError('Message could not be confirmed by the server. Please try again.');
        return;
      }
      setSubmittedRef(res.reference);
      reset();
    } catch (err) {
      setSubmitError(getErrorMessage(err, 'Could not send your message. Please try again.'));
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeader
        title="Contact Us"
        description="Have a question about workshops, registration, or certificate verification? Send us a message."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Contact Us' }]}
      />

      <div className="grid gap-6 md:grid-cols-3">
        <div className="space-y-4 md:col-span-1">
          <div className="card p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-tint text-teal-deep">
              <Mail className="h-5 w-5 text-accent" />
            </div>
            <h2 className="mt-3 text-sm font-semibold text-teal-deep">General Inquiries</h2>
            <p className="mt-1 text-xs leading-relaxed text-teal-muted">
              Use the form to submit an inquiry. Each message is tracked with a support reference
              number.
            </p>
          </div>
          <div className="card p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-tint text-teal-deep">
              <MessageSquare className="h-5 w-5 text-accent" />
            </div>
            <h2 className="mt-3 text-sm font-semibold text-teal-deep">Already a Student?</h2>
            <p className="mt-1 text-xs leading-relaxed text-teal-muted">
              Sign in to the Student Portal to open a support ticket with full reply history and
              status tracking.
            </p>
          </div>
        </div>

        <div className="card p-6 sm:p-8 md:col-span-2">
          {submittedRef ? (
            <div className="py-8 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900">Message Sent</h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Thank you for reaching out. Our team will respond shortly.
              </p>
              {submittedRef !== 'RECEIVED' && (
                <p className="mt-3 inline-block rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-xs font-semibold text-slate-800">
                  Reference: {submittedRef}
                </p>
              )}
              <div className="mt-6">
              <button
                type="button"
                onClick={() => {
                  setSubmittedRef(null);
                  setSubmitError(null);
                  reset({ name: '', email: '', phone: '', subject: '', message: '', website: '' });
                }}
                className="btn-secondary"
              >
                Send Another Message
              </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {/* Hidden honeypot field expected by backend anti-spam protection */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="contact-website">Website</label>
                <input
                  id="contact-website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  {...register('website')}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="contact-name" label="Full Name" required error={errors.name?.message}>
                  <input
                    id="contact-name"
                    type="text"
                    placeholder="Your name"
                    className="input-field"
                    {...register('name')}
                  />
                </FormField>
                <FormField
                  id="contact-email"
                  label="Email Address"
                  required
                  error={errors.email?.message}
                >
                  <input
                    id="contact-email"
                    type="email"
                    placeholder="you@example.com"
                    className="input-field"
                    {...register('email')}
                  />
                </FormField>
              </div>

                <FormField id="contact-phone" label="Phone Number" error={errors.phone?.message}>
                  <input
                    id="contact-phone"
                    type="tel"
                    placeholder="Optional phone number"
                    className="input-field"
                    {...register('phone')}
                  />
                </FormField>

                <FormField
                  id="contact-subject"
                  label="Subject"
                  required
                  error={errors.subject?.message}
                >
                <input
                  id="contact-subject"
                  type="text"
                  placeholder="How can we help?"
                  className="input-field"
                  {...register('subject')}
                />
              </FormField>

              <FormField
                id="contact-message"
                label="Message"
                required
                error={errors.message?.message}
              >
                <textarea
                  id="contact-message"
                  rows={5}
                  placeholder="Write your question or request..."
                  className="input-field resize-y"
                  {...register('message')}
                />
              </FormField>

              {submitError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                >
                  {submitError}
                </p>
              )}

              <button type="submit" disabled={isSubmitting} className="btn-primary w-full sm:w-auto">
                <Send className="h-4 w-4" />
                {isSubmitting ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
