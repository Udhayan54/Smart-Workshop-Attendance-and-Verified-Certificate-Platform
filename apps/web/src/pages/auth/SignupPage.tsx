import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { UserPlus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { getErrorMessage } from '@/services/apiClient';
import { SignupFormValues, signupSchema } from '@/validations/schemas';
import { getSafeRedirectPath } from '@/utils/format';
import { AuthCardLayout } from './AuthCardLayout';
import { FormField, PasswordInput } from '@/components/forms/FormField';

export function SignupPage() {
  const { register: registerAccount, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const nextPath = getSafeRedirectPath(searchParams.get('next'), '/student/dashboard');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
      phone: '',
      institution: '',
      department: '',
    },
  });

  const onSubmit = async (values: SignupFormValues) => {
    setSubmitError(null);
    try {
      // Public signup never sends a role — the backend always assigns Student.
      await registerAccount({
        name: values.name,
        email: values.email,
        password: values.password,
        phone: values.phone || undefined,
        institution: values.institution || undefined,
        department: values.department || undefined,
      });

      // Automatically establish server-side session after signup.
      try {
        await login(values.email, values.password);
        toast.success('Your Student account has been created!');
        navigate(nextPath, { replace: true });
      } catch {
        toast.success('Account created! Please sign in.');
        navigate('/login', { replace: true });
      }
    } catch (err) {
      setSubmitError(getErrorMessage(err, 'Could not create your account.'));
    }
  };

  return (
    <AuthCardLayout
      title="Create Student Account"
      subtitle="Register for workshops, track attendance, and earn verified certificates."
      footer={
        <>
          Already have an account?{' '}
          <Link
            to={
              searchParams.get('next')
                ? `/login?next=${encodeURIComponent(searchParams.get('next')!)}`
                : '/login'
            }
            className="font-semibold text-accent hover:text-accent-hover hover:underline"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <FormField id="signup-name" label="Full Name" required error={errors.name?.message}>
          <input
            id="signup-name"
            type="text"
            autoComplete="name"
            placeholder="Your full name"
            className="input-field"
            {...register('name')}
          />
        </FormField>

        <FormField id="signup-email" label="Email Address" required error={errors.email?.message}>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            placeholder="student@example.com"
            className="input-field"
            {...register('email')}
          />
        </FormField>

        <FormField
          id="signup-password"
          label="Password"
          required
          hint="At least 8 characters including a letter and a number."
          error={errors.password?.message}
        >
          <PasswordInput
            id="signup-password"
            autoComplete="new-password"
            placeholder="Create a password"
            hasError={Boolean(errors.password)}
            {...register('password')}
          />
        </FormField>

        <FormField
          id="signup-confirm-password"
          label="Confirm Password"
          required
          error={errors.confirmPassword?.message}
        >
          <PasswordInput
            id="signup-confirm-password"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            hasError={Boolean(errors.confirmPassword)}
            {...register('confirmPassword')}
          />
        </FormField>

        <div className="border-t border-slate-100 pt-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Optional Details
          </p>
          <div className="space-y-3">
            <FormField id="signup-phone" label="Phone Number" error={errors.phone?.message}>
              <input
                id="signup-phone"
                type="tel"
                autoComplete="tel"
                placeholder="Optional contact number"
                className="input-field"
                {...register('phone')}
              />
            </FormField>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField
                id="signup-institution"
                label="Institution"
                error={errors.institution?.message}
              >
                <input
                  id="signup-institution"
                  type="text"
                  placeholder="College / Organization"
                  className="input-field"
                  {...register('institution')}
                />
              </FormField>
              <FormField
                id="signup-department"
                label="Department"
                error={errors.department?.message}
              >
                <input
                  id="signup-department"
                  type="text"
                  placeholder="Department"
                  className="input-field"
                  {...register('department')}
                />
              </FormField>
            </div>
          </div>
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
          <UserPlus className="h-4 w-4" />
          {isSubmitting ? 'Creating account...' : 'Create Student Account'}
        </button>

        <p className="text-center text-xs text-slate-500">
          Public registration always creates a Student account.
        </p>
      </form>
    </AuthCardLayout>
  );
}
