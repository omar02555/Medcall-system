import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { InputField, SelectField } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { useI18n } from '@/i18n/I18nContext';
import { formatTimeDisplay, MAX_SLOT_CAPACITY } from '@/lib/cairoDateTime';
import { mapSupabaseError } from '@/lib/errors';
import type { AppointmentSlot, SlotStatus } from '@/types/domain';
import { updateAppointmentSlot } from './campaignsService';

interface SlotEditModalProps {
  slot: AppointmentSlot | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function SlotEditModal({ slot, onClose, onSaved }: SlotEditModalProps) {
  const { t, lang } = useI18n();
  const { showToast } = useToast();

  const [capacity, setCapacity] = useState('40');
  const [status, setStatus] = useState<SlotStatus>('AVAILABLE');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!slot) return;
    setCapacity(String(slot.capacity));
    setStatus(slot.status === 'CLOSED' ? 'CLOSED' : 'AVAILABLE');
    setError(null);
  }, [slot]);

  if (!slot) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const parsedCapacity = Number(capacity);
    if (
      !Number.isInteger(parsedCapacity) ||
      parsedCapacity < Math.max(1, slot.booked_count) ||
      parsedCapacity > MAX_SLOT_CAPACITY
    ) {
      setError(t.campaigns.sessions.validation.capacityInvalid);
      return;
    }

    setSaving(true);
    try {
      await updateAppointmentSlot(slot.id, {
        capacity: parsedCapacity,
        status: parsedCapacity <= slot.booked_count && status !== 'CLOSED' ? 'FULL' : status,
      });
      showToast('success', t.campaigns.slots.slotUpdatedSuccess);
      await onSaved();
      onClose();
    } catch (err) {
      const msg = mapSupabaseError(err, lang);
      setError(msg);
      showToast('error', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(slot)}
      onClose={saving ? () => undefined : onClose}
      title={t.campaigns.slots.editSlotTitle}
      subtitle={`${formatTimeDisplay(slot.start_time, lang)} – ${formatTimeDisplay(slot.end_time, lang)}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t.common.cancel}
          </Button>
          <Button type="submit" form="slot-edit-form" loading={saving}>
            {t.common.save}
          </Button>
        </>
      }
    >
      <form id="slot-edit-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        )}

        <InputField
          id="edit-slot-capacity"
          type="number"
          dir="ltr"
          min={Math.max(1, slot.booked_count)}
          max={MAX_SLOT_CAPACITY}
          label={t.campaigns.sessions.maxCapacityLabel}
          hint={t.campaigns.sessions.maxCapacityHint}
          value={capacity}
          onChange={(e) => setCapacity(e.target.value)}
          disabled={saving}
        />

        <SelectField
          id="edit-slot-status"
          label={t.campaigns.slots.statusCol}
          value={status}
          onChange={(e) => setStatus(e.target.value as SlotStatus)}
          disabled={saving}
        >
          <option value="AVAILABLE">{t.campaigns.slots.statuses.AVAILABLE}</option>
          <option value="CLOSED">{t.campaigns.slots.statuses.CLOSED}</option>
        </SelectField>
      </form>
    </Modal>
  );
}
