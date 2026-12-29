import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, KeyRound } from 'lucide-react';
import { getErrorMessage } from '@/services/apiClient';
import { authService } from '@/services/endpoints';
import { ResetPasswordFormValues, resetPasswordSchema } from '@/validations/schemas';
import { AuthCardLayout } from './AuthCardLayout';
import { FormField, PasswordInput } from '@/components/forms/FormField';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') || '').trim();
  const [success, setSuccess] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const isTokenMissing = token.length < 10;

  const onSubmit = async (values: ResetPasswordFormValues) => {
    if (isTokenMissing) return;
    setSubmitError(null);
    try {
      await authService.resetPassword(token, values.newPassword);
      setSuccess(true);
    } catch (err) {
      setSubmitError(
        getErrorMessage(err, 'Password reset token is invalid or has expired.')
      );
    }
  };

  return (
    <AuthCardLayout
      title="Reset Password"
      subtitle="Choose a strong new password for your Student account."
      footer={
        <Link to="/login" className="font-semibold text-accent hover:text-accent-hover hover:underline">
          ← Back to Sign In
        </Link>
      }
    >
      {success ? (
        <div className="py-4 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">Password Updated</h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Your password has been reset and previous sessions were signed out. Please log in with
            your new password.
          </p>
          <Link to="/login" className="btn-primary mt-6 w-full">
            Sign In
          </Link>
        </div>
      ) : isTokenMissing ? (
        <div className="py-4 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">Invalid or Missing Reset Link</h2>
          <p className="mt-1.5 text-sm text-slate-600">
            This password reset link is missing a valid token. Please request a new reset email.
          </p>
          <Link to="/forgot-password" className="btn-primary mt-6 w-full">
            Request New Reset Link
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <FormField
            id="reset-password"
            label="New Password"
            required
            hint="At least 8 characters including a letter and a number."
            error={errors.newPassword?.message}
          >
            <PasswordInput
              id="reset-password"
              autoComplete="new-password"
              placeholder="Enter new password"
              hasError={Boolean(errors.newPassword)}
              {...register('newPassword')}
            />
          </FormField>

          <FormField
            id="reset-confirm-password"
            label="Confirm New Password"
            required
            error={errors.confirmPassword?.message}
          >
            <PasswordInput
              id="reset-confirm-password"
              autoComplete="new-password"
              placeholder="Confirm new password"
              hasError={Boolean(errors.confirmPassword)}
              {...register('confirmPassword')}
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
            <KeyRound className="h-4 w-4" />
            {isSubmitting ? 'Resetting Password...' : 'Reset Password'}
          </button>
        </form>
      )}
    </AuthCardLayout>
  );
}
