import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LogOut, Save } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { getErrorMessage } from '@/services/apiClient';
import { usersService } from '@/services/endpoints';
import { formatDate } from '@/utils/format';
import { ProfileFormValues, profileSchema } from '@/validations/schemas';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ConfirmModal } from '@/components/common/Modal';
import { FormField } from '@/components/forms/FormField';

export function ProfilePage() {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [logoutOpen, setLogoutOpen] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name || '',
      phone: user?.phone || '',
      institution: user?.institution || '',
      department: user?.department || '',
    },
  });

  useEffect(() => {
    usersService
      .getMe()
      .then((fresh) => {
        setUser(fresh);
        reset({
          name: fresh.name,
          phone: fresh.phone,
          institution: fresh.institution,
          department: fresh.department,
        });
      })
      .catch(() => {
        // Keep current context profile if fetch fails silently
      });
  }, [reset, setUser]);

  const onSubmit = async (values: ProfileFormValues) => {
    setSubmitError(null);
    try {
      const updated = await usersService.updateMe(values);
      setUser(updated);
      reset({
        name: updated.name,
        phone: updated.phone,
        institution: updated.institution,
        department: updated.department,
      });
      toast.success('Profile updated successfully.');
    } catch (err) {
      setSubmitError(getErrorMessage(err, 'Could not update your profile.'));
    }
  };

  const handleLogout = async () => {
    await logout();
    toast.success('You have been logged out.');
    navigate('/');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Profile"
        description="View your account details and keep your personal information up to date."
      />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Account Overview */}
        <section className="card p-6 lg:col-span-1">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-teal-deep text-2xl font-bold text-white">
              {user?.name?.charAt(0).toUpperCase() || 'S'}
            </div>
            <h2 className="mt-3 text-lg font-semibold text-teal-deep">{user?.name}</h2>
            <p className="text-sm text-teal-muted">{user?.email}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <StatusBadge status={user?.role || 'Student'} tone="blue" />
              <StatusBadge
                status={user?.status || 'active'}
                label={user?.status === 'active' ? 'Active' : user?.status}
                tone={user?.status === 'active' ? 'green' : 'amber'}
              />
            </div>
          </div>

          <dl className="mt-6 space-y-2.5 border-t border-slate-100 pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Account Role</dt>
              <dd className="font-medium text-slate-900">{user?.role}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Member Since</dt>
              <dd className="font-medium text-slate-900">{formatDate(user?.createdAt)}</dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={() => setLogoutOpen(true)}
            className="btn-secondary mt-6 w-full"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </section>

        {/* Edit Form */}
        <section className="card p-6 sm:p-8 lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900">Edit Profile Information</h2>
          <p className="mt-1 text-xs text-slate-500">
            Email address and account role cannot be modified directly.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
            <FormField id="profile-email" label="Email Address (Read-Only)">
              <input
                id="profile-email"
                type="email"
                value={user?.email || ''}
                disabled
                className="input-field"
              />
            </FormField>

            <FormField id="profile-name" label="Full Name" required error={errors.name?.message}>
              <input
                id="profile-name"
                type="text"
                className="input-field"
                {...register('name')}
              />
            </FormField>

            <FormField id="profile-phone" label="Phone Number" error={errors.phone?.message}>
              <input
                id="profile-phone"
                type="tel"
                placeholder="Your contact number"
                className="input-field"
                {...register('phone')}
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                id="profile-institution"
                label="Institution"
                error={errors.institution?.message}
              >
                <input
                  id="profile-institution"
                  type="text"
                  placeholder="College / Organization"
                  className="input-field"
                  {...register('institution')}
                />
              </FormField>

              <FormField
                id="profile-department"
                label="Department"
                error={errors.department?.message}
              >
                <input
                  id="profile-department"
                  type="text"
                  placeholder="Department"
                  className="input-field"
                  {...register('department')}
                />
              </FormField>
            </div>

            {submitError && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
              >
                {submitError}
              </p>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={isSubmitting || !isDirty}
                className="btn-primary"
              >
                <Save className="h-4 w-4" />
                {isSubmitting ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </section>
      </div>

      <ConfirmModal
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onConfirm={handleLogout}
        title="Sign Out"
        description="Are you sure you want to sign out of your session?"
        confirmLabel="Sign Out"
      />
    </div>
  );
}
