import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { InputField, SelectField, TextareaField } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { fetchClubsWithSports } from '@/features/clubs/clubsService';
import { useI18n } from '@/i18n/I18nContext';
import { buildDefaultCampaignCode, getCairoTodayIso } from '@/lib/cairoDateTime';
import { mapSupabaseError } from '@/lib/errors';
import type { CampaignMedicalLevel, CampaignWithStats, Club } from '@/types/domain';
import { createCampaign, updateCampaign } from './campaignsService';

interface CampaignFormModalProps {
  open: boolean;
  campaign: CampaignWithStats | null;
  onClose: () => void;
  onSaved: (savedCampaignId: string) => Promise<void> | void;
}

const CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]{1,39}$/;

export function CampaignFormModal({
  open,
  campaign,
  onClose,
  onSaved,
}: CampaignFormModalProps) {
  const { t, lang } = useI18n();
  const { showToast } = useToast();
  const isEditing = Boolean(campaign);

  const [clubs, setClubs] = useState<Club[]>([]);
  const [loadingClubs, setLoadingClubs] = useState(false);

  const [campaignName, setCampaignName] = useState('');
  const [campaignCode, setCampaignCode] = useState('');
  const [codeEditedManually, setCodeEditedManually] = useState(false);
  const [clubId, setClubId] = useState('');
  const [medicalLevel, setMedicalLevel] = useState<CampaignMedicalLevel>('LEVEL_2');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;

    const today = getCairoTodayIso();
    setCampaignName(campaign?.campaign_name ?? '');
    setCampaignCode(campaign?.campaign_code ?? buildDefaultCampaignCode('MEDCALL', today));
    setCodeEditedManually(Boolean(campaign));
    setClubId(campaign?.club_id ?? '');
    setMedicalLevel((campaign?.medical_level as CampaignMedicalLevel) ?? 'LEVEL_2');
    setStartDate(campaign?.start_date ?? today);
    setEndDate(campaign?.end_date ?? today);
    setLocation(campaign?.location ?? '');
    setDescription(campaign?.description ?? '');
    setIsActive(campaign?.is_active ?? true);
    setErrors({});
    setFormError(null);

    setLoadingClubs(true);
    fetchClubsWithSports()
      .then((allClubs) => {
        const selectable = allClubs.filter(
          (club) => club.status === 'ACTIVE' || club.id === campaign?.club_id,
        );
        setClubs(selectable);
        if (!campaign && selectable.length > 0) {
          setClubId((prev) => prev || selectable[0].id);
        }
      })
      .catch((err) => setFormError(mapSupabaseError(err, lang)))
      .finally(() => setLoadingClubs(false));
  }, [campaign, lang, open]);

  useEffect(() => {
    if (!open || isEditing || codeEditedManually) return;
    const selectedClub = clubs.find((item) => item.id === clubId);
    if (!selectedClub) return;
    setCampaignCode(buildDefaultCampaignCode(selectedClub.club_code, startDate));
  }, [clubId, clubs, codeEditedManually, isEditing, open, startDate]);

  const validate = (): boolean => {
    const nextErrors: Record<string, string> = {};
    const normalizedCode = campaignCode.trim().toUpperCase();

    if (campaignName.trim().length < 2) {
      nextErrors.campaignName = t.campaigns.validation.nameRequired;
    }
    if (!CODE_REGEX.test(normalizedCode)) {
      nextErrors.campaignCode = t.campaigns.validation.codeRequired;
    }
    if (!clubId) {
      nextErrors.clubId = t.campaigns.validation.clubRequired;
    }
    if (!startDate || !endDate) {
      nextErrors.endDate = t.campaigns.validation.datesRequired;
    } else if (endDate < startDate) {
      nextErrors.endDate = t.campaigns.validation.endBeforeStart;
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!validate()) return;

    setSaving(true);
    try {
      const payload = {
        club_id: clubId,
        campaign_name: campaignName.trim(),
        campaign_code: campaignCode.trim().toUpperCase(),
        medical_level: medicalLevel,
        location: location.trim() || null,
        description: description.trim() || null,
        start_date: startDate,
        end_date: endDate,
        is_active: isActive,
      };

      let savedId: string;
      if (campaign) {
        const updated = await updateCampaign(campaign.id, payload);
        savedId = updated.id;
        showToast('success', t.campaigns.messages.updateSuccess);
      } else {
        const created = await createCampaign(payload);
        savedId = created.id;
        showToast('success', t.campaigns.messages.createSuccess);
      }

      await onSaved(savedId);
      onClose();
    } catch (err) {
      const msg = mapSupabaseError(err, lang);
      setFormError(msg);
      showToast('error', msg);
    } finally {
      setSaving(false);
    }
  };

  const clubLocked = Boolean(campaign && campaign.sessionsCount > 0);

  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onClose}
      title={isEditing ? t.campaigns.editCampaign : t.campaigns.createCampaign}
      subtitle={t.campaigns.timezoneNotice}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t.common.cancel}
          </Button>
          <Button
            type="submit"
            form="campaign-form"
            loading={saving}
            disabled={loadingClubs || clubs.length === 0}
          >
            {isEditing ? t.common.save : t.common.create}
          </Button>
        </>
      }
    >
      {loadingClubs ? (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      ) : (
        <form id="campaign-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              id="campaign-name"
              label={t.campaigns.nameLabel}
              requiredLabel={t.common.requiredField}
              placeholder={t.campaigns.namePlaceholder}
              value={campaignName}
              onChange={(e) => setCampaignName(e.target.value)}
              error={errors.campaignName}
              disabled={saving}
            />

            <SelectField
              id="campaign-club"
              label={t.campaigns.clubLabel}
              requiredLabel={t.common.requiredField}
              hint={clubLocked ? t.campaigns.clubLockedHint : t.campaigns.activeClubNotice}
              value={clubId}
              onChange={(e) => setClubId(e.target.value)}
              error={errors.clubId}
              disabled={saving || clubLocked}
            >
              <option value="">{t.campaigns.clubPlaceholder}</option>
              {clubs.map((club) => (
                <option key={club.id} value={club.id}>
                  {club.club_name} ({club.club_code})
                </option>
              ))}
            </SelectField>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              id="campaign-start-date"
              type="date"
              dir="ltr"
              label={t.campaigns.startDateLabel}
              requiredLabel={t.common.requiredField}
              value={startDate}
              onChange={(e) => {
                const nextStart = e.target.value;
                setStartDate(nextStart);
                if (!endDate || endDate < nextStart) {
                  setEndDate(nextStart);
                }
              }}
              disabled={saving}
            />

            <InputField
              id="campaign-end-date"
              type="date"
              dir="ltr"
              min={startDate || undefined}
              label={t.campaigns.endDateLabel}
              requiredLabel={t.common.requiredField}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              error={errors.endDate}
              disabled={saving}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              id="campaign-code"
              dir="ltr"
              label={t.campaigns.codeLabel}
              requiredLabel={t.common.requiredField}
              hint={t.campaigns.codeHint}
              value={campaignCode}
              onChange={(e) => {
                setCodeEditedManually(true);
                setCampaignCode(e.target.value.toUpperCase());
              }}
              error={errors.campaignCode}
              disabled={saving}
            />

            <InputField
              id="campaign-location"
              label={t.campaigns.locationLabel}
              requiredLabel={t.common.optionalField}
              placeholder={t.campaigns.locationPlaceholder}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              disabled={saving}
            />
          </div>

          <SelectField
            id="campaign-medical-level"
            label={t.campaigns.medicalLevelLabel}
            requiredLabel={t.common.requiredField}
            hint={t.campaigns.medicalLevelHint}
            value={medicalLevel}
            onChange={(e) => setMedicalLevel(e.target.value as CampaignMedicalLevel)}
            disabled={saving}
          >
            <option value="LEVEL_2">{t.campaigns.medicalLevels.LEVEL_2_FULL}</option>
            <option value="LEVEL_3">{t.campaigns.medicalLevels.LEVEL_3_FULL}</option>
          </SelectField>

          <TextareaField
            id="campaign-description"
            label={t.campaigns.descriptionLabel}
            requiredLabel={t.common.optionalField}
            placeholder={t.campaigns.descriptionPlaceholder}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={saving}
          />

          {campaign?.status !== 'CANCELLED' && campaign?.status !== 'COMPLETED' && (
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
              <span className="text-sm font-semibold text-slate-700">
                {t.campaigns.availabilityLabel}
              </span>
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 accent-medical-600"
                disabled={saving}
              />
            </label>
          )}
        </form>
      )}
    </Modal>
  );
}
