import {
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  LayoutDashboard,
  User,
  UserCheck,
  Users,
} from 'lucide-react';
import { PortalLayout, PortalNavItem } from './PortalLayout';

const COORDINATOR_NAV_ITEMS: PortalNavItem[] = [
  { to: '/coordinator/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/coordinator/workshops', label: 'My Workshops', icon: BookOpen },
  { to: '/coordinator/sessions', label: 'Sessions', icon: Calendar },
  { to: '/coordinator/trainer-assignments', label: 'Trainer Assignments', icon: UserCheck },
  { to: '/coordinator/students', label: 'Students', icon: Users },
  { to: '/coordinator/attendance-review', label: 'Attendance Review', icon: ClipboardCheck },
  {
    to: '/coordinator/attendance-verification',
    label: 'Attendance Verification',
    icon: CheckCircle2,
  },
  { to: '/coordinator/attendance-corrections', label: 'Attendance Corrections', icon: Edit3 },
  { to: '/coordinator/reports', label: 'Reports', icon: BarChart3 },
  {
    to: '/coordinator/notifications',
    label: 'Notifications',
    icon: Bell,
    badgeKey: 'notifications',
  },
  { to: '/coordinator/profile', label: 'My Profile', icon: User },
];

export function CoordinatorLayout() {
  return (
    <PortalLayout
      portalTitle="Coordinator Portal"
      portalSubtitle="Coordinator Workspace"
      notificationsPath="/coordinator/notifications"
      profilePath="/coordinator/profile"
      navItems={COORDINATOR_NAV_ITEMS}
    />
  );
}
