import { useState } from 'react';
import {
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  Lock,
  Plus,
  Power,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useI18n } from '@/i18n/I18nContext';
import { formatTimeDisplay } from '@/lib/cairoDateTime';
import type { AppointmentSlot, SessionWithDetails } from '@/types/domain';
import { SessionStatusBadge, SlotStatusBadge } from './campaignBadges';

interface SessionCardListProps {
  sessions: SessionWithDetails[];
  campaignLocked: boolean;
  onAddSession?: () => void;
  onEditSession: (session: SessionWithDetails) => void;
  onGenerateSlots: (session: SessionWithDetails) => void;
  onRequestStatusChange: (session: SessionWithDetails, nextStatus: 'OPEN' | 'CLOSED' | 'CANCELLED') => void;
  onEditSlot: (slot: AppointmentSlot) => void;
}

export function SessionCardList({
  sessions,
  campaignLocked,
  onAddSession,
  onEditSession,
  onGenerateSlots,
  onRequestStatusChange,
  onEditSlot,
}: SessionCardListProps) {
  const { t, lang, formatDateOnly } = useI18n();
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(
    sessions[0]?.id ?? null,
  );

  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={<CalendarClock className="h-6 w-6" />}
        title={t.campaigns.sessions.noSessionsTitle}
        description={t.campaigns.sessions.noSessionsDesc}
        action={
          !campaignLocked && onAddSession ? (
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="h-4 w-4" />}
              onClick={onAddSession}
            >
              {t.campaigns.sessions.addSession}
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="space-y-3.5">
      {sessions.map((session) => {
        const isExpanded = expandedSessionId === session.id;
        const sportName =
          lang === 'ar' ? session.sport.sport_name_ar : session.sport.sport_name_en;
        const isCancelled = session.status === 'CANCELLED';
        const isEditable = !campaignLocked && !isCancelled;

        return (
          <div
            key={session.id}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white"
          >
            <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">{sportName}</span>
                  <span
                    dir="ltr"
                    className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600"
                  >
                    {session.sport.sport_code}
                  </span>
                  <SessionStatusBadge status={session.status} />
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">
                    {formatDateOnly(session.session_date)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-medical-600" />
                    {formatTimeDisplay(session.start_time, lang)} –{' '}
                    {formatTimeDisplay(session.end_time, lang)}
                  </span>
                  <span>
                    {session.slot_duration_minutes} {t.campaigns.sessions.minutesUnit}
                  </span>
                  <span>
                    {t.campaigns.sessions.slotsCountLabel}:{' '}
                    <strong className="text-slate-900">{session.slotsCount}</strong>
                  </span>
                  <span>
                    {t.campaigns.sessions.totalCapacityLabel}:{' '}
                    <strong className="text-medical-700">{session.totalCapacity}</strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  icon={
                    isExpanded ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )
                  }
                  onClick={() =>
                    setExpandedSessionId((prev) => (prev === session.id ? null : session.id))
                  }
                >
                  {t.campaigns.slots.sectionTitle} ({session.slotsCount})
                </Button>

                {!campaignLocked && session.status === 'OPEN' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Sparkles className="h-3.5 w-3.5" />}
                    onClick={() => onGenerateSlots(session)}
                  >
                    {session.slotsCount > 0
                      ? t.campaigns.slots.regenerateButton
                      : t.campaigns.slots.generateButton}
                  </Button>
                )}

                {isEditable && (
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Edit3 className="h-3.5 w-3.5" />}
                    onClick={() => onEditSession(session)}
                  >
                    {t.common.edit}
                  </Button>
                )}

                {isEditable && session.status === 'OPEN' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Lock className="h-3.5 w-3.5" />}
                    onClick={() => onRequestStatusChange(session, 'CLOSED')}
                  >
                    {t.campaigns.sessions.closeSession}
                  </Button>
                )}

                {isEditable && session.status === 'CLOSED' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Power className="h-3.5 w-3.5" />}
                    className="text-emerald-600 hover:bg-emerald-50"
                    onClick={() => onRequestStatusChange(session, 'OPEN')}
                  >
                    {t.campaigns.sessions.reopenSession}
                  </Button>
                )}

                {isEditable && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<XCircle className="h-3.5 w-3.5" />}
                    className="text-red-600 hover:bg-red-50 hover:text-red-700"
                    onClick={() => onRequestStatusChange(session, 'CANCELLED')}
                  >
                    {t.campaigns.sessions.cancelSession}
                  </Button>
                )}
              </div>
            </div>

            {isExpanded && (
              <div className="border-t border-slate-100 bg-slate-50/60 p-4">
                {session.slots.length === 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-slate-200 bg-white px-4 py-4">
                    <p className="text-xs font-medium text-slate-500">
                      {t.campaigns.slots.noSlotsYet}
                    </p>
                    {!campaignLocked && session.status === 'OPEN' && (
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<Sparkles className="h-3.5 w-3.5" />}
                        onClick={() => onGenerateSlots(session)}
                      >
                        {t.campaigns.slots.generateButton}
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full border-collapse text-start text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 font-bold text-slate-500">
                          <th className="px-4 py-2.5 text-start">
                            {t.campaigns.slots.appointmentCol}
                          </th>
                          <th className="px-4 py-2.5 text-end">
                            {t.campaigns.slots.capacityCol}
                          </th>
                          <th className="px-4 py-2.5 text-end">
                            {t.campaigns.slots.bookedCol}
                          </th>
                          <th className="px-4 py-2.5 text-end">
                            {t.campaigns.slots.remainingCol}
                          </th>
                          <th className="px-4 py-2.5 text-start">
                            {t.campaigns.slots.statusCol}
                          </th>
                          {!campaignLocked && !isCancelled && (
                            <th className="px-4 py-2.5 text-end">{t.common.actions}</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {session.slots.map((slot) => {
                          const remaining = Math.max(0, slot.capacity - slot.booked_count);
                          return (
                            <tr key={slot.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-2.5 font-semibold text-slate-800">
                                {formatTimeDisplay(slot.start_time, lang)} –{' '}
                                {formatTimeDisplay(slot.end_time, lang)}
                              </td>
                              <td className="px-4 py-2.5 text-end font-semibold text-slate-700">
                                {slot.capacity}
                              </td>
                              <td className="px-4 py-2.5 text-end text-slate-500">
                                {slot.booked_count}
                              </td>
                              <td className="px-4 py-2.5 text-end font-bold text-medical-700">
                                {remaining}
                              </td>
                              <td className="px-4 py-2.5">
                                <SlotStatusBadge status={slot.status} />
                              </td>
                              {!campaignLocked && !isCancelled && (
                                <td className="px-4 py-2.5 text-end">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    icon={<Edit3 className="h-3 w-3" />}
                                    onClick={() => onEditSlot(slot)}
                                  >
                                    {t.common.edit}
                                  </Button>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
