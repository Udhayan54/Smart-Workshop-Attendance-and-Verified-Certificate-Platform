import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, LogIn } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { getErrorMessage } from '@/services/apiClient';
import { LoginFormValues, loginSchema } from '@/validations/schemas';
import { getSafeRedirectPath } from '@/utils/format';
import { getHomePathForRole } from '@/routes/ProtectedRoute';
import { isDemoModeEnabled } from '@/config/demoAccounts';
import { DemoRoleCredentials } from '@/components/auth/DemoRoleCredentials';
import { AuthCardLayout } from './AuthCardLayout';
import { FormField, PasswordInput } from '@/components/forms/FormField';

export function LoginPage() {
  const { login, sessionExpired, clearSessionExpired } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const demoEnabled = isDemoModeEnabled();
  const nextPath = getSafeRedirectPath(searchParams.get('next'), '/dashboard');

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const handleSelectRoleCredentials = (
    email: string,
    password: string,
    roleLabel: string
  ) => {
    setSubmitError(null);
    setValue('email', email, { shouldValidate: true, shouldDirty: true });
    setValue('password', password, { shouldValidate: true, shouldDirty: true });
    toast.info(`Populated ${roleLabel} login credentials.`);
  };

  const onSubmit = async (values: LoginFormValues) => {
    setSubmitError(null);
    clearSessionExpired();
    try {
      const user = await login(values.email, values.password);
      toast.success(`Welcome back, ${user.name}!`);
      if (user.role === 'Student') {
        navigate(nextPath, { replace: true });
      } else if (user.role === 'Trainer' || user.role === 'Coordinator') {
        navigate(getHomePathForRole(user.role), { replace: true });
      } else {
        toast.info(
          `Signed in as ${user.role}. Administrator workflows are managed in the Admin CRM application.`
        );
        navigate('/', { replace: true });
      }
    } catch (err) {
      setSubmitError(getErrorMessage(err, 'Invalid email or password.'));
    }
  };

  return (
    <AuthCardLayout
      title="Welcome Back"
      subtitle="Sign in to access your workshops, QR tickets, attendance, and verified certificates."
      maxWidthClass="max-w-md"
    >
      {sessionExpired && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Your session expired. Please sign in again to continue.</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <FormField id="login-email" label="Email / Login ID" required error={errors.email?.message}>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="student@example.com"
            className="input-field"
            {...register('email')}
          />
        </FormField>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="login-password" className="text-sm font-medium text-teal-deep">
              Password <span className="text-red-500">*</span>
            </label>
            <Link
              to="/forgot-password"
              className="text-xs font-semibold text-accent hover:text-accent-hover hover:underline"
            >
              Forgot Password?
            </Link>
          </div>
          <PasswordInput
            id="login-password"
            autoComplete="current-password"
            placeholder="Enter your password"
            hasError={Boolean(errors.password)}
            {...register('password')}
          />
          {errors.password?.message && (
            <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">
              {errors.password.message}
            </p>
          )}
        </div>

        {submitError && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {submitError}
          </p>
        )}

        <button type="submit" disabled={isSubmitting} className="btn-primary w-full py-2.5">
          <LogIn className="h-4 w-4" />
          {isSubmitting ? 'Signing in...' : 'Sign In'}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-teal-muted">
        Don’t have a student account?{' '}
        <Link
          to={
            searchParams.get('next')
              ? `/signup?next=${encodeURIComponent(searchParams.get('next')!)}`
              : '/signup'
          }
          className="font-semibold text-accent hover:text-accent-hover hover:underline"
        >
          Create a student account
        </Link>
      </p>

      {demoEnabled && (
        <DemoRoleCredentials
          onSelectCredentials={handleSelectRoleCredentials}
          onSelectVisitor={() => navigate('/')}
        />
      )}
    </AuthCardLayout>
  );
}
