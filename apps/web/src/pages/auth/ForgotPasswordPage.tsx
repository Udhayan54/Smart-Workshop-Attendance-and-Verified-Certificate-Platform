import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Mail } from 'lucide-react';
import { getErrorMessage } from '@/services/apiClient';
import { authService } from '@/services/endpoints';
import { ForgotPasswordFormValues, forgotPasswordSchema } from '@/validations/schemas';
import { AuthCardLayout } from './AuthCardLayout';
import { FormField } from '@/components/forms/FormField';

export function ForgotPasswordPage() {
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: ForgotPasswordFormValues) => {
    setSubmitError(null);
    setSuccessMessage(null);
    try {
      const msg = await authService.forgotPassword(values.email);
      setSuccessMessage(
        msg ||
          'If an active account exists with that email, a password reset link has been sent.'
      );
    } catch (err) {
      setSubmitError(getErrorMessage(err, 'Unable to process your request right now.'));
    }
  };

  return (
    <AuthCardLayout
      title="Forgot Password"
      subtitle="Enter your registered email address to receive a password reset link."
      footer={
        <Link to="/login" className="font-semibold text-accent hover:text-accent-hover hover:underline">
          ← Back to Sign In
        </Link>
      }
    >
      {successMessage ? (
        <div className="py-4 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">Check Your Email</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{successMessage}</p>
          <p className="mt-3 text-xs text-slate-500">
            Reset links expire after 30 minutes for security.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <FormField id="forgot-email" label="Email Address" required error={errors.email?.message}>
            <input
              id="forgot-email"
              type="email"
              autoComplete="email"
              placeholder="student@example.com"
              className="input-field"
              {...register('email')}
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

          <button type="submit" disabled={isSubmitting} className="btn-primary w-full py-2.5">
            <Mail className="h-4 w-4" />
            {isSubmitting ? 'Sending Link...' : 'Send Reset Link'}
          </button>
        </form>
      )}
    </AuthCardLayout>
  );
}
