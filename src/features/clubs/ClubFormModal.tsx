import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { InputField, SelectField, TextareaField } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { useI18n } from '@/i18n/I18nContext';
import { mapSupabaseError } from '@/lib/errors';
import type { Club, EntityStatus } from '@/types/domain';
import { createClub, updateClub } from './clubsService';

interface ClubFormModalProps {
  open: boolean;
  club: Club | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

const CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]{1,31}$/;

export function ClubFormModal({ open, club, onClose, onSaved }: ClubFormModalProps) {
  const { t, lang } = useI18n();
  const { showToast } = useToast();
  const isEditing = Boolean(club);

  const [clubName, setClubName] = useState('');
  const [clubCode, setClubCode] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [address, setAddress] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<EntityStatus>('ACTIVE');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setClubName(club?.club_name ?? '');
    setClubCode(club?.club_code ?? '');
    setLogoUrl(club?.logo_url ?? '');
    setAddress(club?.address ?? '');
    setContactPerson(club?.contact_person ?? '');
    setContactPhone(club?.contact_phone ?? '');
    setDescription(club?.description ?? '');
    setStatus((club?.status as EntityStatus) ?? 'ACTIVE');
    setErrors({});
    setFormError(null);
  }, [club, open]);

  const validate = (): boolean => {
    const nextErrors: Record<string, string> = {};
    const normalizedCode = clubCode.trim().toUpperCase();
    const trimmedLogo = logoUrl.trim();

    if (clubName.trim().length < 2) {
      nextErrors.clubName = t.clubs.validation.nameRequired;
    }
    if (!CODE_REGEX.test(normalizedCode)) {
      nextErrors.clubCode = t.clubs.validation.codeRequired;
    }
    if (trimmedLogo && !/^https?:\/\//i.test(trimmedLogo)) {
      nextErrors.logoUrl = t.clubs.validation.logoInvalid;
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
        club_name: clubName.trim(),
        club_code: clubCode.trim().toUpperCase(),
        logo_url: logoUrl.trim() || null,
        address: address.trim() || null,
        contact_person: contactPerson.trim() || null,
        contact_phone: contactPhone.trim() || null,
        description: description.trim() || null,
        status,
      };

      if (club) {
        await updateClub(club.id, payload);
        showToast('success', t.clubs.updateSuccess);
      } else {
        await createClub(payload);
        showToast('success', t.clubs.createSuccess);
      }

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
      title={isEditing ? t.clubs.editClub : t.clubs.addClub}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t.common.cancel}
          </Button>
          <Button type="submit" form="club-form" loading={saving}>
            {isEditing ? t.common.save : t.common.create}
          </Button>
        </>
      }
    >
      <form id="club-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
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
            id="club-name"
            label={t.clubs.nameLabel}
            requiredLabel={t.common.requiredField}
            placeholder={t.clubs.namePlaceholder}
            value={clubName}
            onChange={(e) => setClubName(e.target.value)}
            error={errors.clubName}
            disabled={saving}
          />

          <InputField
            id="club-code"
            dir="ltr"
            label={t.clubs.codeLabel}
            requiredLabel={t.common.requiredField}
            placeholder={t.clubs.codePlaceholder}
            hint={t.clubs.codeHint}
            value={clubCode}
            onChange={(e) => setClubCode(e.target.value.toUpperCase())}
            error={errors.clubCode}
            disabled={saving}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InputField
            id="club-contact-person"
            label={t.clubs.contactPersonLabel}
            requiredLabel={t.common.optionalField}
            placeholder={t.clubs.contactPersonPlaceholder}
            value={contactPerson}
            onChange={(e) => setContactPerson(e.target.value)}
            disabled={saving}
          />

          <InputField
            id="club-contact-phone"
            dir="ltr"
            label={t.clubs.contactPhoneLabel}
            requiredLabel={t.common.optionalField}
            placeholder={t.clubs.contactPhonePlaceholder}
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            disabled={saving}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InputField
            id="club-address"
            label={t.clubs.addressLabel}
            requiredLabel={t.common.optionalField}
            placeholder={t.clubs.addressPlaceholder}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            disabled={saving}
          />

          <SelectField
            id="club-status"
            label={t.clubs.statusLabel}
            value={status}
            onChange={(e) => setStatus(e.target.value as EntityStatus)}
            disabled={saving}
          >
            <option value="ACTIVE">{t.common.active}</option>
            <option value="INACTIVE">{t.common.inactive}</option>
          </SelectField>
        </div>

        <InputField
          id="club-logo-url"
          dir="ltr"
          label={t.clubs.logoLabel}
          requiredLabel={t.common.optionalField}
          placeholder={t.clubs.logoPlaceholder}
          value={logoUrl}
          onChange={(e) => setLogoUrl(e.target.value)}
          error={errors.logoUrl}
          disabled={saving}
        />

        <TextareaField
          id="club-description"
          label={t.clubs.descriptionLabel}
          requiredLabel={t.common.optionalField}
          placeholder={t.clubs.descriptionPlaceholder}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={saving}
        />
      </form>
    </Modal>
  );
}
