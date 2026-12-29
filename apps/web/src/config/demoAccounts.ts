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
 * Matches the actual accounts seeded by backend/src/seeders/seedDemo.ts.
 */
export function getDemoRoles(): DemoRoleConfig[] {
  const defaultDemoPass = resolveEnv('VITE_DEMO_PASSWORD', 'DemoPass123!');

  return [
    {
      role: 'Student',
      label: 'Student',
      subtitle: 'Portal, tickets & certs',
      hasCredentials: true,
      email: resolveEnv('VITE_DEMO_STUDENT_EMAIL', 'alice@smartworkshop.local'),
      password: resolveEnv('VITE_DEMO_STUDENT_PASSWORD', defaultDemoPass),
      portalNote: 'Signs into the Student Portal (/dashboard).',
    },
    {
      role: 'Trainer',
      label: 'Trainer',
      subtitle: 'Session check-in & rosters',
      hasCredentials: true,
      email: resolveEnv('VITE_DEMO_TRAINER_EMAIL', 'trainer@smartworkshop.local'),
      password: resolveEnv('VITE_DEMO_TRAINER_PASSWORD', defaultDemoPass),
      portalNote:
        'Staff role — authenticates via backend, but Trainer workflows live in Admin CRM (never routed into Student Portal).',
    },
    {
      role: 'Coordinator',
      label: 'Coordinator',
      subtitle: 'Workshop operations',
      hasCredentials: true,
      email: resolveEnv('VITE_DEMO_COORDINATOR_EMAIL', 'coordinator@smartworkshop.local'),
      password: resolveEnv('VITE_DEMO_COORDINATOR_PASSWORD', defaultDemoPass),
      portalNote:
        'Staff role — authenticates via backend, but Coordinator workflows live in Admin CRM (never routed into Student Portal).',
    },
    {
      role: 'Administrator',
      label: 'Administrator',
      subtitle: 'Platform & cert approvals',
      hasCredentials: true,
      email: resolveEnv('VITE_DEMO_ADMIN_EMAIL', 'admin@smartworkshop.local'),
      password: resolveEnv('VITE_DEMO_ADMIN_PASSWORD', defaultDemoPass),
      portalNote:
        'Staff role — authenticates via backend, but Administrator workflows live in Admin CRM (never routed into Student Portal).',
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
