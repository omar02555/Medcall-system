import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { useI18n } from '@/i18n/I18nContext';
import type { CampaignStatus, SessionStatus, SlotStatus } from '@/types/domain';

const CAMPAIGN_STATUS_VARIANT: Record<CampaignStatus, BadgeVariant> = {
  DRAFT: 'neutral',
  PUBLISHED: 'success',
  COMPLETED: 'medical',
  CANCELLED: 'danger',
};

const SESSION_STATUS_VARIANT: Record<SessionStatus, BadgeVariant> = {
  OPEN: 'success',
  CLOSED: 'neutral',
  CANCELLED: 'danger',
};

const SLOT_STATUS_VARIANT: Record<SlotStatus, BadgeVariant> = {
  AVAILABLE: 'success',
  FULL: 'medical',
  CLOSED: 'neutral',
};

export function getCampaignCalendarChipClasses(status: string): string {
  switch (status) {
    case 'PUBLISHED':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'COMPLETED':
      return 'border-medical-200 bg-medical-50 text-medical-800';
    case 'CANCELLED':
      return 'border-red-200 bg-red-50 text-red-700 line-through';
    default:
      return 'border-slate-200 bg-slate-100 text-slate-700';
  }
}

export function CampaignStatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  const typed = (status in CAMPAIGN_STATUS_VARIANT ? status : 'DRAFT') as CampaignStatus;

  return (
    <Badge variant={CAMPAIGN_STATUS_VARIANT[typed]}>
      {t.campaigns.statuses[typed]}
    </Badge>
  );
}

export function SessionStatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  const typed = (status in SESSION_STATUS_VARIANT ? status : 'OPEN') as SessionStatus;

  return (
    <Badge variant={SESSION_STATUS_VARIANT[typed]}>
      {t.campaigns.sessions.statuses[typed]}
    </Badge>
  );
}

export function SlotStatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  const typed = (status in SLOT_STATUS_VARIANT ? status : 'AVAILABLE') as SlotStatus;

  return (
    <Badge variant={SLOT_STATUS_VARIANT[typed]}>
      {t.campaigns.slots.statuses[typed]}
    </Badge>
  );
}
