import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { InputField, SelectField, TextareaField } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { useI18n } from '@/i18n/I18nContext';
import { mapSupabaseError } from '@/lib/errors';
import type { EntityStatus, Sport } from '@/types/domain';
import { createSport, updateSport } from './sportsService';

interface SportFormModalProps {
  open: boolean;
  sport: Sport | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

const CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]{1,31}$/;

export function SportFormModal({ open, sport, onClose, onSaved }: SportFormModalProps) {
  const { t, lang } = useI18n();
  const { showToast } = useToast();
  const isEditing = Boolean(sport);

  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [sportCode, setSportCode] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<EntityStatus>('ACTIVE');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNameAr(sport?.sport_name_ar ?? '');
    setNameEn(sport?.sport_name_en ?? '');
    setSportCode(sport?.sport_code ?? '');
    setDescription(sport?.description ?? '');
    setStatus((sport?.status as EntityStatus) ?? 'ACTIVE');
    setErrors({});
    setFormError(null);
  }, [open, sport]);

  const validate = (): boolean => {
    const nextErrors: Record<string, string> = {};
    const normalizedCode = sportCode.trim().toUpperCase();

    if (nameAr.trim().length < 2) {
      nextErrors.nameAr = t.sports.validation.nameArRequired;
    }
    if (nameEn.trim().length < 2) {
      nextErrors.nameEn = t.sports.validation.nameEnRequired;
    }
    if (!CODE_REGEX.test(normalizedCode)) {
      nextErrors.sportCode = t.sports.validation.codeRequired;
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
        sport_name_ar: nameAr.trim(),
        sport_name_en: nameEn.trim(),
        sport_code: sportCode.trim().toUpperCase(),
        description: description.trim() || null,
        status,
      };

      if (sport) {
        await updateSport(sport.id, payload);
        showToast('success', t.sports.updateSuccess);
      } else {
        await createSport(payload);
        showToast('success', t.sports.createSuccess);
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
      title={isEditing ? t.sports.editSport : t.sports.addSport}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t.common.cancel}
          </Button>
          <Button type="submit" form="sport-form" loading={saving}>
            {isEditing ? t.common.save : t.common.create}
          </Button>
        </>
      }
    >
      <form id="sport-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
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
            id="sport-name-ar"
            label={t.sports.nameArLabel}
            requiredLabel={t.common.requiredField}
            placeholder={t.sports.nameArPlaceholder}
            value={nameAr}
            onChange={(e) => setNameAr(e.target.value)}
            error={errors.nameAr}
            disabled={saving}
          />

          <InputField
            id="sport-name-en"
            dir="ltr"
            label={t.sports.nameEnLabel}
            requiredLabel={t.common.requiredField}
            placeholder={t.sports.nameEnPlaceholder}
            value={nameEn}
            onChange={(e) => setNameEn(e.target.value)}
            error={errors.nameEn}
            disabled={saving}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InputField
            id="sport-code"
            dir="ltr"
            label={t.sports.codeLabel}
            requiredLabel={t.common.requiredField}
            placeholder={t.sports.codePlaceholder}
            hint={t.sports.codeHint}
            value={sportCode}
            onChange={(e) => setSportCode(e.target.value.toUpperCase())}
            error={errors.sportCode}
            disabled={saving}
          />

          <SelectField
            id="sport-status"
            label={t.sports.statusLabel}
            value={status}
            onChange={(e) => setStatus(e.target.value as EntityStatus)}
            disabled={saving}
          >
            <option value="ACTIVE">{t.common.active}</option>
            <option value="INACTIVE">{t.common.inactive}</option>
          </SelectField>
        </div>

        <TextareaField
          id="sport-description"
          label={t.sports.descriptionLabel}
          requiredLabel={t.common.optionalField}
          placeholder={t.sports.descriptionPlaceholder}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={saving}
        />
      </form>
    </Modal>
  );
}
