import { normalizeTimeInput } from '@/lib/cairoDateTime';
import type {
  AppointmentSlot,
  CalendarSessionItem,
  SessionStatus,
  SessionWithDetails,
  Sport,
} from '@/types/domain';

export interface AggregatedTimeSlot {
  timeKey: string;
  start_time: string;
  end_time: string;
  totalCapacity: number;
  totalBooked: number;
  totalRemaining: number;
  perSportCapacity: number;
  status: 'AVAILABLE' | 'FULL' | 'CLOSED';
  memberSlots: Array<{
    sport: Sport;
    sessionId: string;
    slot: AppointmentSlot;
  }>;
}

export interface SessionGroup<TSession extends SessionWithDetails = SessionWithDetails> {
  groupKey: string;
  primarySession: TSession;
  memberSessions: TSession[];
  sports: Sport[];
  session_date: string;
  start_time: string;
  end_time: string;
  slot_duration_minutes: number;
  max_capacity: number;
  status: SessionStatus;
  timeIntervalsCount: number;
  totalSlotsCount: number;
  availableSlotsCount: number;
  totalCapacity: number;
  bookedCount: number;
  aggregatedSlots: AggregatedTimeSlot[];
}

export function getSessionWindowKey(session: Pick<SessionWithDetails, 'campaign_id' | 'session_date' | 'start_time' | 'end_time'>): string {
  return [
    session.campaign_id,
    session.session_date,
    normalizeTimeInput(session.start_time),
    normalizeTimeInput(session.end_time),
  ].join('|');
}

export function getSessionGroupKey(session: SessionWithDetails): string {
  return [
    session.campaign_id,
    session.session_date,
    normalizeTimeInput(session.start_time),
    normalizeTimeInput(session.end_time),
    session.slot_duration_minutes,
    session.max_capacity,
    session.status,
  ].join('|');
}

export function groupSessions<TSession extends SessionWithDetails>(
  sessions: TSession[],
): SessionGroup<TSession>[] {
  const activeWindowKeys = new Set<string>();
  for (const s of sessions) {
    if (s.status !== 'CANCELLED') {
      activeWindowKeys.add(getSessionWindowKey(s));
    }
  }

  const map = new Map<string, TSession[]>();
  for (const s of sessions) {
    // Hide zero-booking cancelled sibling rows when an active session exists in the same window
    if (s.status === 'CANCELLED' && s.bookedCount === 0 && activeWindowKeys.has(getSessionWindowKey(s))) {
      continue;
    }
    const key = getSessionGroupKey(s);
    const list = map.get(key);
    if (list) {
      list.push(s);
    } else {
      map.set(key, [s]);
    }
  }

  const groups: SessionGroup<TSession>[] = [];

  for (const [groupKey, list] of map.entries()) {
    // Deduplicate by sport_id if multiple rows exist for the same sport in the same group (prefer the one with slots/bookings)
    const bySport = new Map<string, TSession>();
    for (const item of list) {
      const prev = bySport.get(item.sport_id);
      if (
        !prev ||
        item.bookedCount > prev.bookedCount ||
        (item.bookedCount === prev.bookedCount && item.slotsCount > prev.slotsCount)
      ) {
        bySport.set(item.sport_id, item);
      }
    }

    const memberSessions = Array.from(bySport.values()).sort((a, b) =>
      a.sport.sport_name_ar.localeCompare(b.sport.sport_name_ar, 'ar'),
    );
    const primarySession = memberSessions[0];

    const slotBuckets = new Map<string, AggregatedTimeSlot>();
    for (const sess of memberSessions) {
      for (const sl of sess.slots) {
        const timeKey = `${normalizeTimeInput(sl.start_time)}-${normalizeTimeInput(sl.end_time)}`;
        const remaining = Math.max(0, sl.capacity - sl.booked_count);
        const existing = slotBuckets.get(timeKey);
        if (existing) {
          existing.totalCapacity += sl.capacity;
          existing.totalBooked += sl.booked_count;
          existing.totalRemaining += remaining;
          existing.memberSlots.push({
            sport: sess.sport,
            sessionId: sess.id,
            slot: sl,
          });
          if (sl.status === 'AVAILABLE' && remaining > 0) {
            existing.status = 'AVAILABLE';
          } else if (existing.status !== 'AVAILABLE' && sl.status === 'FULL') {
            existing.status = 'FULL';
          }
        } else {
          slotBuckets.set(timeKey, {
            timeKey,
            start_time: sl.start_time,
            end_time: sl.end_time,
            totalCapacity: sl.capacity,
            totalBooked: sl.booked_count,
            totalRemaining: remaining,
            perSportCapacity: sl.capacity,
            status:
              sl.status === 'AVAILABLE' && remaining > 0
                ? 'AVAILABLE'
                : sl.status === 'CLOSED'
                  ? 'CLOSED'
                  : 'FULL',
            memberSlots: [
              {
                sport: sess.sport,
                sessionId: sess.id,
                slot: sl,
              },
            ],
          });
        }
      }
    }

    const aggregatedSlots = Array.from(slotBuckets.values()).sort((a, b) =>
      a.start_time.localeCompare(b.start_time),
    );

    groups.push({
      groupKey,
      primarySession,
      memberSessions,
      sports: memberSessions.map((m) => m.sport),
      session_date: primarySession.session_date,
      start_time: primarySession.start_time,
      end_time: primarySession.end_time,
      slot_duration_minutes: primarySession.slot_duration_minutes,
      max_capacity: primarySession.max_capacity,
      status: primarySession.status as SessionStatus,
      timeIntervalsCount: aggregatedSlots.length,
      totalSlotsCount: memberSessions.reduce((acc, m) => acc + m.slotsCount, 0),
      availableSlotsCount: memberSessions.reduce((acc, m) => acc + m.availableSlotsCount, 0),
      totalCapacity: memberSessions.reduce((acc, m) => acc + m.totalCapacity, 0),
      bookedCount: memberSessions.reduce((acc, m) => acc + m.bookedCount, 0),
      aggregatedSlots,
    });
  }

  return groups.sort((a, b) => {
    const dateCmp = a.session_date.localeCompare(b.session_date);
    if (dateCmp !== 0) return dateCmp;
    return a.start_time.localeCompare(b.start_time);
  });
}

export type CalendarSessionGroup = SessionGroup<CalendarSessionItem>;
