import {
  Bell,
  BookOpen,
  Calendar,
  CheckSquare,
  History,
  LayoutDashboard,
  User,
  Users,
} from 'lucide-react';
import { PortalLayout, PortalNavItem } from './PortalLayout';

const TRAINER_NAV_ITEMS: PortalNavItem[] = [
  { to: '/trainer/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/trainer/workshops', label: 'My Workshops', icon: BookOpen },
  { to: '/trainer/sessions', label: 'My Sessions', icon: Calendar },
  { to: '/trainer/students', label: 'Students', icon: Users },
  { to: '/trainer/mark-attendance', label: 'Mark Attendance', icon: CheckSquare },
  { to: '/trainer/attendance-history', label: 'Attendance History', icon: History },
  {
    to: '/trainer/notifications',
    label: 'Notifications',
    icon: Bell,
    badgeKey: 'notifications',
  },
  { to: '/trainer/profile', label: 'My Profile', icon: User },
];

export function TrainerLayout() {
  return (
    <PortalLayout
      portalTitle="Trainer Portal"
      portalSubtitle="Trainer Workspace"
      notificationsPath="/trainer/notifications"
      profilePath="/trainer/profile"
      navItems={TRAINER_NAV_ITEMS}
    />
  );
}
