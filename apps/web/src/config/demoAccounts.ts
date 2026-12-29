import demoCredentials from '../../../../backend/src/seeders/demoCredentials.json';

export type DemoRoleName =
  | 'Visitor'
  | 'Student'
  | 'Trainer'
  | 'Coordinator'
  | 'Administrator';

export interface DemoRoleConfig {
  role: DemoRoleName;
  label: string;
  subtitle: string;
  hasCredentials: boolean;
  email?: string;
  password?: string;
  portalNote: string;
}

/**
 * Demo credentials are shown ONLY in Vite dev/test mode or when explicitly
 * enabled via VITE_ENABLE_DEMO_CREDENTIALS=true (never in standard prod builds).
 */
export function isDemoModeEnabled(): boolean {
  return (
    import.meta.env.DEV ||
    import.meta.env.VITE_ENABLE_DEMO_CREDENTIALS === 'true'
  );
}

function resolveEnv(key: string, fallback: string): string {
  const raw = import.meta.env[key];
  if (raw === undefined) return fallback;
  return String(raw).trim();
}

/**
 * Single source of truth imported from backend/src/seeders/demoCredentials.json.
 */
export function getDemoRoles(): DemoRoleConfig[] {
  const defaultDemoPass = resolveEnv('VITE_DEMO_PASSWORD', demoCredentials.defaultPassword);

  return [
    {
      role: 'Student',
      label: 'Student',
      subtitle: 'Portal, tickets & certs',
      hasCredentials: true,
      email: resolveEnv('VITE_DEMO_STUDENT_EMAIL', demoCredentials.accounts.Student.email),
      password: resolveEnv('VITE_DEMO_STUDENT_PASSWORD', defaultDemoPass),
      portalNote: 'Signs into the Student Portal (/student/dashboard).',
    },
    {
      role: 'Trainer',
      label: 'Trainer',
      subtitle: 'Session check-in & rosters',
      hasCredentials: true,
      email: resolveEnv('VITE_DEMO_TRAINER_EMAIL', demoCredentials.accounts.Trainer.email),
      password: resolveEnv('VITE_DEMO_TRAINER_PASSWORD', defaultDemoPass),
      portalNote: 'Signs into the Trainer Portal (/trainer/dashboard).',
    },
    {
      role: 'Coordinator',
      label: 'Coordinator',
      subtitle: 'Workshop operations',
      hasCredentials: true,
      email: resolveEnv('VITE_DEMO_COORDINATOR_EMAIL', demoCredentials.accounts.Coordinator.email),
      password: resolveEnv('VITE_DEMO_COORDINATOR_PASSWORD', defaultDemoPass),
      portalNote: 'Signs into the Coordinator Portal (/coordinator/dashboard).',
    },
    {
      role: 'Administrator',
      label: 'Administrator',
      subtitle: 'Platform & cert approvals',
      hasCredentials: true,
      email: resolveEnv('VITE_DEMO_ADMIN_EMAIL', demoCredentials.accounts.Administrator.email),
      password: resolveEnv('VITE_DEMO_ADMIN_PASSWORD', defaultDemoPass),
      portalNote: 'Signs into Admin CRM (/admin/dashboard).',
    },
    {
      role: 'Visitor',
      label: 'Visitor',
      subtitle: 'Public catalog & verify',
      hasCredentials: false,
      portalNote:
        'Visitors can browse published workshops and verify certificates without signing in.',
    },
  ];
}
