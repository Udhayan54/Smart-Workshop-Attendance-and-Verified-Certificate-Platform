import React, { useMemo, useState } from 'react';
import {
  ClipboardList,
  Globe,
  GraduationCap,
  Presentation,
  ShieldCheck,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { DemoRoleConfig, DemoRoleName, getDemoRoles } from '@/config/demoAccounts';
import { cn } from '@/utils/format';

const ROLE_ICONS: Record<DemoRoleName, React.ComponentType<{ className?: string }>> = {
  Student: GraduationCap,
  Trainer: Presentation,
  Coordinator: ClipboardList,
  Administrator: ShieldCheck,
  Visitor: Globe,
};

export interface DemoRoleCredentialsProps {
  onSelectCredentials: (email: string, password: string, roleLabel: string) => void;
  onSelectVisitor: () => void;
}

export function DemoRoleCredentials({
  onSelectCredentials,
  onSelectVisitor,
}: DemoRoleCredentialsProps) {
  const toast = useToast();
  const roles = useMemo(() => getDemoRoles(), []);
  const [selectedRole, setSelectedRole] = useState<DemoRoleName | null>(null);

  const handleRoleClick = (item: DemoRoleConfig) => {
    if (item.role === 'Visitor') {
      setSelectedRole('Visitor');
      onSelectVisitor();
      return;
    }

    const email = item.email?.trim() ?? '';
    const password = item.password?.trim() ?? '';
    if (!email || !password) {
      toast.error(`Demo credentials are unavailable for ${item.label}.`);
      return;
    }

    setSelectedRole(item.role);
    onSelectCredentials(email, password, item.label);
  };

  return (
    <div
      role="group"
      aria-label="Select role"
      className="mt-5 grid grid-cols-2 gap-2 border-t border-slate-200/80 pt-5 sm:grid-cols-3"
    >
      {roles.map((item) => {
        const Icon = ROLE_ICONS[item.role];
        const isSelected = item.role === selectedRole;
        return (
          <button
            key={item.role}
            type="button"
            onClick={() => handleRoleClick(item)}
            aria-pressed={isSelected}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition-colors',
              isSelected
                ? 'border-teal-deep bg-teal-tint font-semibold text-teal-deep ring-1 ring-accent/50'
                : 'border-surface-gray bg-white text-teal-dark hover:border-teal-deep/40 hover:bg-cream-light hover:text-teal-deep'
            )}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
