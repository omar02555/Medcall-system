import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, Loader2, UserCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { InputField, SelectField, TextareaField } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import {
  adminCancelBooking,
  adminRescheduleBooking,
  adminUpdateBookingRegistration,
  fetchAvailableSlotsForReschedule,
  type RescheduleSlotOption,
} from '@/features/bookings/bookingsService';
import { useI18n } from '@/i18n/I18nContext';
import {
  calculateAgeAtDate,
  formatCairoDateOnly,
  formatTimeDisplay,
  getCairoTodayIso,
  isValidContactPhone,
  isValidEgyptianNationalId,
  normalizeIdentityDoc,
} from '@/lib/cairoDateTime';
import { mapSupabaseError } from '@/lib/errors';
import type {
  BookingWithDetails,
  IdentityDocumentType,
  PlayerGender,
  SportsLevel,
} from '@/types/domain';

export function BookingEditRegistrationModal({
  open,
  booking,
  onClose,
  onSaved,
}: {
  open: boolean;
  booking: BookingWithDetails;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { lang, t } = useI18n();
  const pb = t.publicBooking;
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(booking.player.full_name);
  const [dateOfBirth, setDateOfBirth] = useState(booking.player.date_of_birth);
  const [gender, setGender] = useState<PlayerGender>(booking.player.gender as PlayerGender);
  const [identityDocumentType, setIdentityDocumentType] = useState<IdentityDocumentType>(
    booking.player.identity_document_type as IdentityDocumentType,
  );
  const [identityDocumentNumber, setIdentityDocumentNumber] = useState(
    booking.player.identity_document_number,
  );
  const [phone, setPhone] = useState(booking.player.phone);
  const [sportsLevel, setSportsLevel] = useState<SportsLevel>(booking.sports_level as SportsLevel);
  const [guardianName, setGuardianName] = useState(booking.player.guardian_name ?? '');
  const [guardianPhone, setGuardianPhone] = useState(booking.player.guardian_phone ?? '');
  const [guardianRelationship, setGuardianRelationship] = useState(
    booking.player.guardian_relationship ?? 'FATHER',
  );
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFullName(booking.player.full_name);
    setDateOfBirth(booking.player.date_of_birth);
    setGender(booking.player.gender as PlayerGender);
    setIdentityDocumentType(booking.player.identity_document_type as IdentityDocumentType);
    setIdentityDocumentNumber(booking.player.identity_document_number);
    setPhone(booking.player.phone);
    setSportsLevel(booking.sports_level as SportsLevel);
    setGuardianName(booking.player.guardian_name ?? '');
    setGuardianPhone(booking.player.guardian_phone ?? '');
    setGuardianRelationship(booking.player.guardian_relationship ?? 'FATHER');
    setNotes('');
    setError(null);
  }, [open, booking]);

  const recalculatedAge = useMemo(
    () => calculateAgeAtDate(dateOfBirth, booking.session.session_date),
    [dateOfBirth, booking.session.session_date],
  );
  const isUnder18 = recalculatedAge !== null && recalculatedAge < 18;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 3) {
      setError(pb.validation.fullNameRequired);
      return;
    }
    if (recalculatedAge === null || recalculatedAge < 3 || recalculatedAge > 100) {
      setError(pb.validation.dobRequired);
      return;
    }
    const cleanDoc = normalizeIdentityDoc(identityDocumentNumber);
    if (cleanDoc.length < 4) {
      setError(pb.validation.docNumberRequired);
      return;
    }
    if (
      identityDocumentType === 'NATIONAL_ID' &&
      !isValidEgyptianNationalId(identityDocumentNumber)
    ) {
      setError(pb.validation.nationalId14Digits);
      return;
    }
    if (!isValidContactPhone(phone)) {
      setError(pb.validation.phoneRequired);
      return;
    }
    if (
      isUnder18 &&
      (guardianName.trim().length < 3 ||
        !isValidContactPhone(guardianPhone) ||
        !guardianRelationship.trim())
    ) {
      setError(pb.validation.guardianRequired);
      return;
    }

    setSaving(true);
    try {
      await adminUpdateBookingRegistration({
        bookingId: booking.id,
        fullName,
        dateOfBirth,
        gender,
        identityDocumentType,
        identityDocumentNumber,
        phone,
        sportsLevel,
        guardianName: isUnder18 || guardianName.trim() ? guardianName : undefined,
        guardianPhone: isUnder18 || guardianPhone.trim() ? guardianPhone : undefined,
        guardianRelationship:
          isUnder18 || guardianName.trim() ? guardianRelationship : undefined,
        notes,
      });
      showToast('success', t.bookings.messages.registrationUpdated);
      await onSaved();
      onClose();
    } catch (err) {
      setError(mapSupabaseError(err, lang));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onClose}
      title={t.bookings.editRegistrationTitle}
      subtitle={t.bookings.editRegistrationHint}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <InputField
              id="admin-reg-name"
              label={pb.fullNameLabel}
              requiredLabel={t.common.requiredField}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>

          <InputField
            id="admin-reg-dob"
            type="date"
            max={getCairoTodayIso()}
            min="1930-01-01"
            label={pb.dateOfBirthLabel}
            requiredLabel={t.common.requiredField}
            value={dateOfBirth}
            onChange={(e) => setDateOfBirth(e.target.value)}
          />

          <SelectField
            id="admin-reg-gender"
            label={pb.genderLabel}
            requiredLabel={t.common.requiredField}
            value={gender}
            onChange={(e) => setGender(e.target.value as PlayerGender)}
          >
            <option value="MALE">{pb.genders.MALE}</option>
            <option value="FEMALE">{pb.genders.FEMALE}</option>
          </SelectField>

          {recalculatedAge !== null && (
            <div className="sm:col-span-2 rounded-xl border border-medical-200 bg-medical-50/70 px-4 py-2.5 text-xs font-semibold text-medical-900">
              {pb.calculatedAgeNotice
                .replace('{date}', formatCairoDateOnly(booking.session.session_date, lang))
                .replace('{age}', String(recalculatedAge))}
            </div>
          )}

          <SelectField
            id="admin-reg-doc-type"
            label={pb.identityDocTypeLabel}
            requiredLabel={t.common.requiredField}
            value={identityDocumentType}
            onChange={(e) => setIdentityDocumentType(e.target.value as IdentityDocumentType)}
          >
            <option value="NATIONAL_ID">{pb.docTypes.NATIONAL_ID}</option>
            <option value="BIRTH_CERTIFICATE">{pb.docTypes.BIRTH_CERTIFICATE}</option>
            <option value="PASSPORT">{pb.docTypes.PASSPORT}</option>
            <option value="OTHER">{pb.docTypes.OTHER}</option>
          </SelectField>

          <InputField
            id="admin-reg-doc-num"
            dir="ltr"
            label={pb.identityDocNumberLabel}
            requiredLabel={t.common.requiredField}
            value={identityDocumentNumber}
            onChange={(e) => setIdentityDocumentNumber(e.target.value)}
          />

          <InputField
            id="admin-reg-phone"
            type="tel"
            dir="ltr"
            label={pb.phoneLabel}
            requiredLabel={t.common.requiredField}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />

          <SelectField
            id="admin-reg-level"
            label={pb.sportsLevelLabel}
            requiredLabel={t.common.requiredField}
            value={sportsLevel}
            onChange={(e) => setSportsLevel(e.target.value as SportsLevel)}
          >
            <option value="RECREATIONAL">{pb.sportsLevels.RECREATIONAL}</option>
            <option value="COMPETITIVE">{pb.sportsLevels.COMPETITIVE}</option>
            <option value="PROFESSIONAL">{pb.sportsLevels.PROFESSIONAL}</option>
          </SelectField>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <h4 className="mb-3 flex items-center gap-2 text-xs font-bold text-slate-900">
            <UserCheck className="h-4 w-4 text-medical-600" />
            <span>{isUnder18 ? pb.guardianSectionTitle : pb.guardianOptionalTitle}</span>
          </h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <InputField
              id="admin-reg-gname"
              label={pb.guardianNameLabel}
              requiredLabel={isUnder18 ? t.common.requiredField : t.common.optionalField}
              value={guardianName}
              onChange={(e) => setGuardianName(e.target.value)}
            />
            <InputField
              id="admin-reg-gphone"
              type="tel"
              dir="ltr"
              label={pb.guardianPhoneLabel}
              requiredLabel={isUnder18 ? t.common.requiredField : t.common.optionalField}
              value={guardianPhone}
              onChange={(e) => setGuardianPhone(e.target.value)}
            />
            <SelectField
              id="admin-reg-grel"
              label={pb.guardianRelationshipLabel}
              requiredLabel={isUnder18 ? t.common.requiredField : t.common.optionalField}
              value={guardianRelationship}
              onChange={(e) => setGuardianRelationship(e.target.value)}
            >
              <option value="FATHER">{pb.relationships.FATHER}</option>
              <option value="MOTHER">{pb.relationships.MOTHER}</option>
              <option value="BROTHER">{pb.relationships.BROTHER}</option>
              <option value="SISTER">{pb.relationships.SISTER}</option>
              <option value="LEGAL_GUARDIAN">{pb.relationships.LEGAL_GUARDIAN}</option>
              <option value="OTHER">{pb.relationships.OTHER}</option>
            </SelectField>
          </div>
        </div>

        <TextareaField
          id="admin-reg-notes"
          label={t.bookings.actionNotesLabel}
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t.common.cancel}
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            {t.common.save}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function BookingRescheduleModal({
  open,
  booking,
  onClose,
  onRescheduled,
}: {
  open: boolean;
  booking: BookingWithDetails;
  onClose: () => void;
  onRescheduled: () => Promise<void>;
}) {
  const { lang, t } = useI18n();
  const { showToast } = useToast();

  const [loadingSlots, setLoadingSlots] = useState(false);
  const [options, setOptions] = useState<RescheduleSlotOption[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedSlotId('');
    setNotes('');
    setError(null);
    setLoadingSlots(true);
    fetchAvailableSlotsForReschedule(booking.campaign_id, booking.slot_id)
      .then((rows) => {
        setOptions(rows);
        if (rows[0]) setSelectedSlotId(rows[0].slotId);
      })
      .catch((err) => setError(mapSupabaseError(err, lang)))
      .finally(() => setLoadingSlots(false));
  }, [open, booking.campaign_id, booking.slot_id, lang]);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlotId) return;
    setSaving(true);
    setError(null);
    try {
      await adminRescheduleBooking(booking.id, selectedSlotId, notes);
      showToast('success', t.bookings.messages.rescheduledSuccess);
      await onRescheduled();
      onClose();
    } catch (err) {
      setError(mapSupabaseError(err, lang));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onClose}
      title={t.bookings.rescheduleTitle}
      subtitle={t.bookings.rescheduleSubtitle}
      size="md"
    >
      <form onSubmit={handleConfirm} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
            {error}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <CalendarClock className="h-4 w-4 text-medical-600" />
            <span>{booking.booking_reference}</span>
          </div>
          <p className="mt-1">
            {formatCairoDateOnly(booking.session.session_date, lang)} —{' '}
            <span dir="ltr">
              {formatTimeDisplay(booking.slot.start_time, lang)} -{' '}
              {formatTimeDisplay(booking.slot.end_time, lang)}
            </span>
          </p>
        </div>

        {loadingSlots ? (
          <div className="flex items-center justify-center py-6 text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : options.length === 0 ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs font-medium text-amber-900">
            {t.bookings.noAlternativeSlots}
          </p>
        ) : (
          <SelectField
            id="admin-reschedule-slot"
            label={t.bookings.newSlotLabel}
            requiredLabel={t.common.requiredField}
            value={selectedSlotId}
            onChange={(e) => setSelectedSlotId(e.target.value)}
          >
            {options.map((opt) => (
              <option key={opt.slotId} value={opt.slotId}>
                {formatCairoDateOnly(opt.sessionDate, lang)} |{' '}
                {lang === 'ar' ? opt.sportNameAr : opt.sportNameEn} |{' '}
                {formatTimeDisplay(opt.startTime, lang)} - {formatTimeDisplay(opt.endTime, lang)} (
                {opt.remaining}/{opt.capacity})
              </option>
            ))}
          </SelectField>
        )}

        <TextareaField
          id="admin-reschedule-notes"
          label={t.bookings.actionNotesLabel}
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t.common.cancel}
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={loadingSlots || options.length === 0 || !selectedSlotId}
            loading={saving}
          >
            {t.bookings.rescheduleBtn}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function BookingCancelModal({
  open,
  booking,
  onClose,
  onCancelled,
}: {
  open: boolean;
  booking: BookingWithDetails;
  onClose: () => void;
  onCancelled: () => Promise<void>;
}) {
  const { lang, t } = useI18n();
  const { showToast } = useToast();
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setReason('');
  }, [open]);

  const handleConfirm = async () => {
    setSaving(true);
    try {
      await adminCancelBooking(booking.id, reason);
      showToast('success', t.bookings.messages.cancelledSuccess);
      await onCancelled();
      onClose();
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onClose}
      title={t.bookings.confirmCancelTitle}
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t.common.cancel}
          </Button>
          <Button variant="danger" onClick={handleConfirm} loading={saving}>
            {t.bookings.cancelBookingBtn}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <p className="text-sm leading-relaxed text-slate-600">
            {t.bookings.confirmCancelMessage
              .replace('{ref}', booking.booking_reference)
              .replace('{name}', booking.player.full_name)}
          </p>
        </div>
        <TextareaField
          id="admin-cancel-reason"
          label={t.bookings.cancelReasonLabel}
          rows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
    </Modal>
  );
}
