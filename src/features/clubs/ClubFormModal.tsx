import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Star, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { InputField, SelectField, TextareaField } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { useI18n } from '@/i18n/I18nContext';
import {
  EGYPT_GOVERNORATES,
  extractClubGovernorate,
} from '@/lib/campaignMetadata';
import { mapSupabaseError } from '@/lib/errors';
import type { ClubWithSports, EntityStatus } from '@/types/domain';
import { createClub, updateClub, type ClubContactInput } from './clubsService';

interface ClubFormModalProps {
  open: boolean;
  club: ClubWithSports | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

const CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]{1,31}$/;

function createEmptyContact(isPrimary = false): ClubContactInput {
  return {
    contact_name: '',
    contact_phone: '',
    role_title: '',
    is_primary: isPrimary,
  };
}

export function ClubFormModal({ open, club, onClose, onSaved }: ClubFormModalProps) {
  const { t, lang } = useI18n();
  const { showToast } = useToast();
  const isEditing = Boolean(club);

  const [clubName, setClubName] = useState('');
  const [clubCode, setClubCode] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [governorate, setGovernorate] = useState('القاهرة');
  const [address, setAddress] = useState('');
  const [contacts, setContacts] = useState<ClubContactInput[]>([createEmptyContact(true)]);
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
    setGovernorate(club ? extractClubGovernorate(club) : 'القاهرة');
    setAddress(club?.address ?? '');

    if (club?.contacts && club.contacts.length > 0) {
      setContacts(
        club.contacts.map((c) => ({
          contact_name: c.contact_name,
          contact_phone: c.contact_phone,
          role_title: c.role_title ?? '',
          is_primary: c.is_primary,
        })),
      );
    } else if (club?.contact_person || club?.contact_phone) {
      setContacts([
        {
          contact_name: club.contact_person ?? '',
          contact_phone: club.contact_phone ?? '',
          role_title: '',
          is_primary: true,
        },
      ]);
    } else {
      setContacts([createEmptyContact(true)]);
    }

    setDescription(club?.description ?? '');
    setStatus((club?.status as EntityStatus) ?? 'ACTIVE');
    setErrors({});
    setFormError(null);
  }, [club, open]);

  const handleContactChange = (
    index: number,
    field: keyof ClubContactInput,
    value: string | boolean,
  ) => {
    setContacts((prev) =>
      prev.map((item, idx) => {
        if (field === 'is_primary' && value === true) {
          return { ...item, is_primary: idx === index };
        }
        return idx === index ? { ...item, [field]: value } : item;
      }),
    );
  };

  const handleAddContact = () => {
    setContacts((prev) => [...prev, createEmptyContact(prev.length === 0)]);
  };

  const handleRemoveContact = (index: number) => {
    setContacts((prev) => {
      if (prev.length <= 1) return [createEmptyContact(true)];
      const filtered = prev.filter((_, idx) => idx !== index);
      if (!filtered.some((c) => c.is_primary) && filtered.length > 0) {
        filtered[0].is_primary = true;
      }
      return filtered;
    });
  };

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

    contacts.forEach((c, idx) => {
      const hasName = c.contact_name.trim().length > 0;
      const hasPhone = c.contact_phone.trim().length > 0;
      const hasRole = (c.role_title ?? '').trim().length > 0;
      if (hasName || hasPhone || hasRole) {
        if (c.contact_name.trim().length < 2) {
          nextErrors[`contact_name_${idx}`] = t.clubs.validation.contactNameRequired;
        }
        if (c.contact_phone.trim().length < 5) {
          nextErrors[`contact_phone_${idx}`] = t.clubs.validation.contactPhoneRequired;
        }
      }
    });

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!validate()) return;

    setSaving(true);
    try {
      const nonEmptyContacts = contacts
        .map((c) => ({
          contact_name: c.contact_name.trim(),
          contact_phone: c.contact_phone.trim(),
          role_title: c.role_title?.trim() || null,
          is_primary: Boolean(c.is_primary),
        }))
        .filter((c) => c.contact_name.length > 0 || c.contact_phone.length > 0);

      const primary =
        nonEmptyContacts.find((c) => c.is_primary) ?? nonEmptyContacts[0] ?? null;

      const payload = {
        club_name: clubName.trim(),
        club_code: clubCode.trim().toUpperCase(),
        governorate,
        logo_url: logoUrl.trim() || null,
        address: address.trim() || null,
        contact_person: primary?.contact_name || null,
        contact_phone: primary?.contact_phone || null,
        contacts: nonEmptyContacts,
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

        {/* Multiple Club Contacts */}
        <div className="space-y-3 rounded-2xl border border-[#217FB3]/18 bg-[#E8F6FC]/35 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-[#172B3A]">{t.clubs.contactsSectionTitle}</p>
              <p className="text-xs text-slate-500">{t.clubs.contactsSectionSubtitle}</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={handleAddContact}
              disabled={saving}
            >
              {t.clubs.addContactBtn}
            </Button>
          </div>

          <div className="space-y-3">
            {contacts.map((contact, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[#217FB3]/15 bg-white/95 p-3 shadow-2xs"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleContactChange(idx, 'is_primary', true)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                      contact.is_primary
                        ? 'bg-[#217FB3] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-[#E8F6FC]'
                    }`}
                  >
                    <Star className="h-3 w-3" />
                    {contact.is_primary ? t.clubs.primaryContactBadge : t.clubs.setPrimaryContact}
                  </button>

                  {contacts.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveContact(idx)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      aria-label={t.clubs.removeContactBtn}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <InputField
                    id={`club-contact-name-${idx}`}
                    label={t.clubs.contactPersonLabel}
                    placeholder={t.clubs.contactPersonPlaceholder}
                    value={contact.contact_name}
                    onChange={(e) => handleContactChange(idx, 'contact_name', e.target.value)}
                    error={errors[`contact_name_${idx}`]}
                    disabled={saving}
                  />
                  <InputField
                    id={`club-contact-phone-${idx}`}
                    dir="ltr"
                    label={t.clubs.contactPhoneLabel}
                    placeholder={t.clubs.contactPhonePlaceholder}
                    value={contact.contact_phone}
                    onChange={(e) => handleContactChange(idx, 'contact_phone', e.target.value)}
                    error={errors[`contact_phone_${idx}`]}
                    disabled={saving}
                  />
                  <InputField
                    id={`club-contact-role-${idx}`}
                    label={t.clubs.contactRoleLabel}
                    placeholder={t.clubs.contactRolePlaceholder}
                    value={contact.role_title ?? ''}
                    onChange={(e) => handleContactChange(idx, 'role_title', e.target.value)}
                    disabled={saving}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <SelectField
            id="club-governorate"
            label={lang === 'ar' ? 'المحافظة' : 'Governorate'}
            value={governorate}
            onChange={(e) => setGovernorate(e.target.value)}
            disabled={saving}
          >
            {EGYPT_GOVERNORATES.map((gov) => (
              <option key={gov} value={gov}>
                {gov}
              </option>
            ))}
          </SelectField>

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
