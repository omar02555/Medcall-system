import { useMemo, useState } from 'react';
import {
  Activity,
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
import type { AppointmentSlot, SessionStatus, SessionWithDetails } from '@/types/domain';
import { SessionStatusBadge, SlotStatusBadge } from './campaignBadges';
import { groupSessions, type SessionGroup } from './sessionGroups';

interface SessionCardListProps {
  sessions: SessionWithDetails[];
  campaignLocked: boolean;
  onAddSession?: () => void;
  onAddSportsToGroup: (group: SessionGroup) => void;
  onEditSessionGroup: (group: SessionGroup) => void;
  onGenerateSlotsGroup: (group: SessionGroup) => void;
  onRequestGroupStatusChange: (group: SessionGroup, nextStatus: SessionStatus) => void;
  onEditSlot: (slot: AppointmentSlot) => void;
}

export function SessionCardList({
  sessions,
  campaignLocked,
  onAddSession,
  onAddSportsToGroup,
  onEditSessionGroup,
  onGenerateSlotsGroup,
  onRequestGroupStatusChange,
  onEditSlot,
}: SessionCardListProps) {
  const { t, lang, formatDateOnly } = useI18n();
  const sessionGroups = useMemo(() => groupSessions(sessions), [sessions]);

  const [expandedGroupKey, setExpandedGroupKey] = useState<string | null>(
    sessionGroups[0]?.groupKey ?? null,
  );
  const [selectedSportFilterByGroup, setSelectedSportFilterByGroup] = useState<
    Record<string, string>
  >({});

  if (sessionGroups.length === 0) {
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
      {sessionGroups.map((group) => {
        const isExpanded = expandedGroupKey === group.groupKey;
        const isMultiSport = group.sports.length > 1;
        const isCancelled = group.status === 'CANCELLED';
        const isEditable = !campaignLocked && !isCancelled;

        const activeSportFilter =
          selectedSportFilterByGroup[group.groupKey] ??
          (isMultiSport ? 'ALL' : group.primarySession.sport_id);

        const activeMemberSession =
          activeSportFilter === 'ALL'
            ? null
            : group.memberSessions.find((m) => m.sport_id === activeSportFilter) ??
              group.primarySession;

        return (
          <div
            key={group.groupKey}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
          >
            <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {group.sports.map((sport) => {
                    const sportName =
                      lang === 'ar' ? sport.sport_name_ar : sport.sport_name_en;
                    return (
                      <span
                        key={sport.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#217FB3]/25 bg-[#E8F6FC]/75 px-2.5 py-1 text-xs font-bold text-[#075B87]"
                      >
                        <Activity className="h-3 w-3 text-[#217FB3]" />
                        {sportName}
                      </span>
                    );
                  })}

                  {isMultiSport && (
                    <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-white">
                      {lang === 'ar'
                        ? `${group.sports.length} ألعاب في الجلسة`
                        : `${group.sports.length} sports`}
                    </span>
                  )}

                  {isEditable && (
                    <button
                      type="button"
                      onClick={() => onAddSportsToGroup(group)}
                      className="inline-flex items-center gap-1 rounded-lg border border-dashed border-[#217FB3] bg-white px-2.5 py-1 text-xs font-bold text-[#217FB3] transition hover:bg-[#217FB3] hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {lang === 'ar' ? 'إضافة ألعاب للجلسة' : 'Add Sports'}
                    </button>
                  )}

                  <SessionStatusBadge status={group.status} />
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">
                    {formatDateOnly(group.session_date)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-medical-600" />
                    {formatTimeDisplay(group.start_time, lang)} –{' '}
                    {formatTimeDisplay(group.end_time, lang)}
                  </span>
                  <span>
                    {group.slot_duration_minutes} {t.campaigns.sessions.minutesUnit}
                  </span>
                  <span>
                    {lang === 'ar' ? 'الفترات الزمنية' : 'Time Windows'}:{' '}
                    <strong className="text-slate-900">{group.timeIntervalsCount}</strong>
                  </span>
                  <span>
                    {lang === 'ar' ? 'المحجوز' : 'Booked'}:{' '}
                    <strong className="text-emerald-700">{group.bookedCount}</strong>
                  </span>
                  <span>
                    {t.campaigns.sessions.maxCapacityLabel.split('(')[0].trim()}:{' '}
                    <strong className="text-medical-700">
                      {group.max_capacity}
                      {isMultiSport ? (lang === 'ar' ? ' / لعبة' : ' / sport') : ''}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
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
                    setExpandedGroupKey((prev) =>
                      prev === group.groupKey ? null : group.groupKey,
                    )
                  }
                >
                  {t.campaigns.slots.sectionTitle} ({group.timeIntervalsCount})
                </Button>

                {isEditable && (
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<Plus className="h-3.5 w-3.5" />}
                    onClick={() => onAddSportsToGroup(group)}
                  >
                    {lang === 'ar' ? 'إضافة ألعاب للجلسة' : 'Add Sports'}
                  </Button>
                )}

                {!campaignLocked && group.status === 'OPEN' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Sparkles className="h-3.5 w-3.5" />}
                    onClick={() => onGenerateSlotsGroup(group)}
                  >
                    {group.totalSlotsCount > 0
                      ? t.campaigns.slots.regenerateButton
                      : t.campaigns.slots.generateButton}
                  </Button>
                )}

                {isEditable && (
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Edit3 className="h-3.5 w-3.5" />}
                    onClick={() => onEditSessionGroup(group)}
                  >
                    {t.common.edit}
                  </Button>
                )}

                {isEditable && group.status === 'OPEN' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Lock className="h-3.5 w-3.5" />}
                    onClick={() => onRequestGroupStatusChange(group, 'CLOSED')}
                  >
                    {t.campaigns.sessions.closeSession}
                  </Button>
                )}

                {isEditable && group.status === 'CLOSED' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Power className="h-3.5 w-3.5" />}
                    className="text-emerald-600 hover:bg-emerald-50"
                    onClick={() => onRequestGroupStatusChange(group, 'OPEN')}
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
                    onClick={() => onRequestGroupStatusChange(group, 'CANCELLED')}
                  >
                    {t.campaigns.sessions.cancelSession}
                  </Button>
                )}
              </div>
            </div>

            {isExpanded && (
              <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 p-4">
                {isMultiSport && group.totalSlotsCount > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedSportFilterByGroup((prev) => ({
                          ...prev,
                          [group.groupKey]: 'ALL',
                        }))
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        activeSportFilter === 'ALL'
                          ? 'bg-[#217FB3] text-white shadow-2xs'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {lang === 'ar'
                        ? `ملخص الفترات (${group.timeIntervalsCount})`
                        : `All Windows (${group.timeIntervalsCount})`}
                    </button>

                    {group.memberSessions.map((member) => {
                      const label =
                        lang === 'ar'
                          ? member.sport.sport_name_ar
                          : member.sport.sport_name_en;
                      const active = activeSportFilter === member.sport_id;
                      return (
                        <button
                          key={member.id}
                          type="button"
                          onClick={() =>
                            setSelectedSportFilterByGroup((prev) => ({
                              ...prev,
                              [group.groupKey]: member.sport_id,
                            }))
                          }
                          className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                            active
                              ? 'bg-[#217FB3] text-white shadow-2xs'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {label} ({member.bookedCount}/{member.totalCapacity})
                        </button>
                      );
                    })}
                  </div>
                )}

                {group.totalSlotsCount === 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-slate-200 bg-white px-4 py-4">
                    <p className="text-xs font-medium text-slate-500">
                      {t.campaigns.slots.noSlotsYet}
                    </p>
                    {!campaignLocked && group.status === 'OPEN' && (
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<Sparkles className="h-3.5 w-3.5" />}
                        onClick={() => onGenerateSlotsGroup(group)}
                      >
                        {t.campaigns.slots.generateButton}
                      </Button>
                    )}
                  </div>
                ) : activeSportFilter === 'ALL' && isMultiSport ? (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full border-collapse text-start text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 font-bold text-slate-500">
                          <th className="px-4 py-2.5 text-start">
                            {t.campaigns.slots.appointmentCol}
                          </th>
                          <th className="px-4 py-2.5 text-end">
                            {lang === 'ar' ? 'السعة لكل لعبة' : 'Per Sport'}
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
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {group.aggregatedSlots.map((agg) => (
                          <tr key={agg.timeKey} className="hover:bg-slate-50/70">
                            <td className="px-4 py-2.5 font-semibold text-slate-800">
                              {formatTimeDisplay(agg.start_time, lang)} –{' '}
                              {formatTimeDisplay(agg.end_time, lang)}
                            </td>
                            <td className="px-4 py-2.5 text-end font-semibold text-slate-700">
                              {agg.perSportCapacity}
                            </td>
                            <td className="px-4 py-2.5 text-end text-slate-500">
                              {agg.totalBooked}
                            </td>
                            <td className="px-4 py-2.5 text-end font-bold text-medical-700">
                              {agg.totalRemaining}
                            </td>
                            <td className="px-4 py-2.5">
                              <SlotStatusBadge status={agg.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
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
                        {(activeMemberSession?.slots ?? []).map((slot) => {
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
