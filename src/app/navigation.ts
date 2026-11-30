import {
  Activity,
  Building2,
  CalendarClock,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Translations } from '@/i18n/en';
import type { AppSectionId } from '@/types/domain';

export interface NavItemDefinition {
  id: AppSectionId;
  labelKey: keyof Translations['nav'];
  icon: LucideIcon;
  group: 'core' | 'upcoming' | 'system';
  enabled: boolean;
}

export const SIDEBAR_NAVIGATION: NavItemDefinition[] = [
  {
    id: 'dashboard',
    labelKey: 'dashboard',
    icon: LayoutDashboard,
    group: 'core',
    enabled: true,
  },
  {
    id: 'clubs',
    labelKey: 'clubs',
    icon: Building2,
    group: 'core',
    enabled: true,
  },
  {
    id: 'sports',
    labelKey: 'sports',
    icon: Activity,
    group: 'core',
    enabled: true,
  },
  {
    id: 'campaigns',
    labelKey: 'campaigns',
    icon: CalendarClock,
    group: 'core',
    enabled: true,
  },
  {
    id: 'bookings',
    labelKey: 'bookings',
    icon: ClipboardList,
    group: 'core',
    enabled: true,
  },
  {
    id: 'players',
    labelKey: 'players',
    icon: Users,
    group: 'core',
    enabled: true,
  },
  {
    id: 'forms',
    labelKey: 'forms',
    icon: FileText,
    group: 'core',
    enabled: true,
  },
  {
    id: 'reports',
    labelKey: 'reports',
    icon: FileSpreadsheet,
    group: 'core',
    enabled: true,
  },
  {
    id: 'settings',
    labelKey: 'settings',
    icon: Settings,
    group: 'system',
    enabled: true,
  },
];
