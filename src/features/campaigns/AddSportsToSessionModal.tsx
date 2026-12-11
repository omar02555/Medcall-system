import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, CheckCircle2, Lock, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { useI18n } from '@/i18n/I18nContext';
import { formatTimeDisplay, normalizeTimeInput } from '@/lib/cairoDateTime';
import { mapSupabaseError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type { CampaignDetails, Sport } from '@/types/domain';
import {
  createCampaignSession,
  generateSessionSlots,
  setCampaignSessionStatus,
} from './campaignsService';
import type { SessionGroup } from './sessionGroups';

interface AddSportsToSessionModalProps {
  open: boolean;
  campaign: CampaignDetails;
  sessionGroup: SessionGroup | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function AddSportsToSessionModal({
  open,
  campaign,
  sessionGroup,
  onClose,
  onSaved,
}: AddSportsToSessionModalProps) {
  const { t, lang, formatDateOnly } = useI18n();
  const { showToast } = useToast();

  const [allActiveSports, setAllActiveSports] = useState<Sport[]>([]);
  const [selectedSportIds, setSelectedSportIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const existingSportIdsSet = useMemo(
    () => new Set((sessionGroup?.memberSessions ?? []).map((m) => m.sport_id)),
    [sessionGroup],
  );

  const lockedSportIdsSet = useMemo(() => {
    const locked = new Set<string>();
    for (const s of sessionGroup?.memberSessions ?? []) {
      if (s.bookedCount > 0) {
        locked.add(s.sport_id);
      }
    }
    return locked;
  }, [sessionGroup]);

  const clubSportIdsSet = useMemo(
    () => new Set(campaign.clubSports.map((s) => s.id)),
    [campaign.clubSports],
  );

  useEffect(() => {
    if (!open || !sessionGroup) return;
    setSelectedSportIds(sessionGroup.memberSessions.map((m) => m.sport_id));
    setSearchQuery('');
    setFormError(null);

    void supabase
      .from('sports')
      .select('*')
      .eq('status', 'ACTIVE')
      .order('sport_name_ar', { ascending: true })
      .then(({ data }) => {
        if (data && data.length > 0) {
          setAllActiveSports(data as Sport[]);
        }
      });
  }, [open, sessionGroup]);

  const availableSports = useMemo(() => {
    const map = new Map<string, Sport>();
    for (const sp of campaign.clubSports) {
      if (sp.status === 'ACTIVE' || existingSportIdsSet.has(sp.id)) {
        map.set(sp.id, sp);
      }
    }
    for (const sp of allActiveSports) {
      if (!map.has(sp.id)) {
        map.set(sp.id, sp);
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.sport_name_ar.localeCompare(b.sport_name_ar, 'ar'),
    );
  }, [allActiveSports, campaign.clubSports, existingSportIdsSet]);

  const filteredSports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return availableSports;
    return availableSports.filter(
      (sp) =>
        sp.sport_name_ar.toLowerCase().includes(q) ||
        sp.sport_name_en.toLowerCase().includes(q) ||
        sp.sport_code.toLowerCase().includes(q),
    );
  }, [availableSports, searchQuery]);

  if (!sessionGroup) return null;

  const newlyAddedCount = selectedSportIds.filter((id) => !existingSportIdsSet.has(id)).length;

  const toggleSport = (id: string) => {
    if (saving || lockedSportIdsSet.has(id)) return;
    setSelectedSportIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSelectAll = () => {
    if (saving) return;
    setSelectedSportIds(availableSports.map((s) => s.id));
  };

  const handleResetToCurrent = () => {
    if (saving) return;
    setSelectedSportIds(Array.from(existingSportIdsSet));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (selectedSportIds.length === 0) {
      setFormError(t.campaigns.sessions.validation.sportRequired);
      return;
    }

    setSaving(true);
    try {
      const targetSet = new Set(selectedSportIds);
      const sportsToAdd = selectedSportIds.filter((id) => !existingSportIdsSet.has(id));

      // Auto-link any sport not yet linked to this club in club_sports
      const unlinkedIds = sportsToAdd.filter((id) => !clubSportIdsSet.has(id));
      if (unlinkedIds.length > 0) {
        const { error: linkErr } = await supabase.from('club_sports').upsert(
          unlinkedIds.map((sport_id) => ({
            club_id: campaign.club_id,
            sport_id,
          })),
          { onConflict: 'club_id,sport_id', ignoreDuplicates: true },
        );
        if (linkErr) throw linkErr;
      }

      const shouldGenerateSlots =
        sessionGroup.status === 'OPEN' && sessionGroup.totalSlotsCount > 0;

      for (const sportId of sportsToAdd) {
        const created = await createCampaignSession({
          campaign_id: campaign.id,
          sport_id: sportId,
          session_date: sessionGroup.session_date,
          start_time: normalizeTimeInput(sessionGroup.start_time),
          end_time: normalizeTimeInput(sessionGroup.end_time),
          slot_duration_minutes: sessionGroup.slot_duration_minutes,
          max_capacity: sessionGroup.max_capacity,
        });

        if (shouldGenerateSlots) {
          await generateSessionSlots(
            created.id,
            sessionGroup.slot_duration_minutes,
            sessionGroup.max_capacity,
          );
        } else if (sessionGroup.status === 'CLOSED') {
          await setCampaignSessionStatus(created.id, 'CLOSED');
        }
      }

      for (const member of sessionGroup.memberSessions) {
        if (!targetSet.has(member.sport_id) && member.bookedCount === 0) {
          await setCampaignSessionStatus(member.id, 'CANCELLED');
        }
      }

      showToast(
        'success',
        lang === 'ar'
          ? `تم تحديث ألعاب الجلسة بنجاح (${selectedSportIds.length} لعبة)`
          : `Session sports updated (${selectedSportIds.length} sports)`,
      );

      await onSaved();
      onClose();
    } catch (err) {
      const msg = mapSupabaseError(err, lang);
      setFormError(msg);
      showToast('error', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onClose}
      title={lang === 'ar' ? 'إضافة ألعاب على الجلسة' : 'Add Sports to Session'}
      subtitle={`${campaign.campaign_name} · ${formatDateOnly(sessionGroup.session_date)} (${formatTimeDisplay(sessionGroup.start_time, lang)} – ${formatTimeDisplay(sessionGroup.end_time, lang)})`}
      size="xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t.common.cancel}
          </Button>
          <Button
            type="submit"
            form="add-sports-session-form"
            loading={saving}
            icon={<Plus className="h-4 w-4" />}
          >
            {lang === 'ar'
              ? newlyAddedCount > 0
                ? `حفظ وإضافة (${newlyAddedCount}) لعبة للجلسة`
                : 'حفظ ألعاب الجلسة'
              : `Save Session Sports (${selectedSportIds.length})`}
          </Button>
        </>
      }
    >
      <form id="add-sports-session-form" onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
          >
            {formError}
          </div>
        )}

        <div className="flex flex-col gap-3 rounded-xl border border-[#217FB3]/25 bg-[#E8F6FC]/55 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold text-[#075B87]">
              {lang === 'ar'
                ? `الألعاب المحددة في هذه الجلسة: ${selectedSportIds.length} من ${availableSports.length}`
                : `Selected sports in session: ${selectedSportIds.length} of ${availableSports.length}`}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-600">
              {lang === 'ar'
                ? 'سيتم توليد مواعيد الفحص تلقائياً لأي لعبة جديدة تضيفها بنفس توقيت الجلسة.'
                : 'Appointment slots will be automatically generated for every newly added sport.'}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="primary"
              size="sm"
              icon={<Plus className="h-3.5 w-3.5" />}
              disabled={saving || selectedSportIds.length === availableSports.length}
              onClick={handleSelectAll}
            >
              {lang === 'ar'
                ? `إضافة كل الألعاب (${availableSports.length})`
                : `Add All Sports (${availableSports.length})`}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={handleResetToCurrent}
            >
              {lang === 'ar' ? 'استعادة الحالي' : 'Reset'}
            </Button>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={lang === 'ar' ? 'ابحث عن لعبة بالاسم العربي أو الإنجليزي...' : 'Search sport...'}
            className="h-9 w-full rounded-xl border border-slate-200 bg-white ps-9 pe-3 text-xs text-slate-800 focus:border-[#217FB3] focus:outline-none"
          />
        </div>

        <div className="grid max-h-80 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 md:grid-cols-3">
          {filteredSports.map((sport) => {
            const checked = selectedSportIds.includes(sport.id);
            const alreadyInSession = existingSportIdsSet.has(sport.id);
            const locked = lockedSportIdsSet.has(sport.id);
            const primary = lang === 'ar' ? sport.sport_name_ar : sport.sport_name_en;
            const secondary = lang === 'ar' ? sport.sport_name_en : sport.sport_name_ar;

            return (
              <button
                key={sport.id}
                type="button"
                onClick={() => toggleSport(sport.id)}
                disabled={saving || locked}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-start text-xs transition ${
                  checked
                    ? 'border-[#217FB3] bg-[#E8F6FC]/90 text-[#075B87] shadow-2xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                } ${locked ? 'cursor-not-allowed opacity-85' : ''}`}
              >
                <div className="min-w-0">
                  <p className="truncate font-bold">{primary}</p>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-[10px] text-slate-500">
                    {alreadyInSession ? (
                      <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        {lang === 'ar' ? 'مضافة حالياً' : 'In session'}
                      </span>
                    ) : checked ? (
                      <span className="font-bold text-[#217FB3]">
                        {lang === 'ar' ? '+ سيتم إضافتها' : '+ Will be added'}
                      </span>
                    ) : (
                      <span>{secondary}</span>
                    )}
                  </p>
                </div>

                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                    checked
                      ? 'border-[#217FB3] bg-[#217FB3] text-white'
                      : 'border-slate-300 bg-white text-transparent'
                  }`}
                >
                  {locked ? <Lock className="h-3 w-3" /> : <Check className="h-3.5 w-3.5" />}
                </span>
              </button>
            );
          })}
        </div>
      </form>
    </Modal>
  );
}
