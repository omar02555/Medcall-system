import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { StatusBadge } from './Badge';
import { Button } from './Button';
import { Modal } from './Modal';
import { Spinner } from './Spinner';

export interface RelationOptionItem {
  id: string;
  primaryLabel: string;
  secondaryLabel: string;
  code: string;
  status: string;
}

interface RelationAssignModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  saveLabel: string;
  cancelLabel: string;
  emptyCatalogLabel: string;
  activeLabel: string;
  inactiveLabel: string;
  items: RelationOptionItem[];
  initialSelectedIds: string[];
  loading: boolean;
  loadError: string | null;
  onSave: (selectedIds: string[]) => Promise<void>;
}

export function RelationAssignModal({
  open,
  onClose,
  title,
  subtitle,
  saveLabel,
  cancelLabel,
  emptyCatalogLabel,
  activeLabel,
  inactiveLabel,
  items,
  initialSelectedIds,
  loading,
  loadError,
  onSave,
}: RelationAssignModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelectedIds);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedIds(initialSelectedIds);
    setSubmitError(null);
  }, [initialSelectedIds, open]);

  const toggleItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((itemId) => itemId !== id) : [...prev, id],
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setSubmitError(null);
    try {
      await onSave(selectedIds);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const activeError = submitError || loadError;

  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onClose}
      title={title}
      subtitle={subtitle}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {cancelLabel}
          </Button>
          <Button
            variant="primary"
            onClick={handleSave}
            loading={saving}
            disabled={loading || items.length === 0}
          >
            {saveLabel}
          </Button>
        </>
      }
    >
      {activeError && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
        >
          {activeError}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
          {emptyCatalogLabel}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {items.map((item) => {
            const checked = selectedIds.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleItem(item.id)}
                className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-start transition-colors ${
                  checked
                    ? 'border-medical-400 bg-medical-50/70'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-slate-900">{item.primaryLabel}</p>
                    <StatusBadge
                      status={item.status}
                      activeLabel={activeLabel}
                      inactiveLabel={inactiveLabel}
                    />
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {item.secondaryLabel ? `${item.secondaryLabel} · ` : ''}
                    <span dir="ltr" className="font-mono">
                      {item.code}
                    </span>
                  </p>
                </div>

                <div
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                    checked
                      ? 'border-medical-600 bg-medical-600 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {checked && <Check className="h-3.5 w-3.5" />}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
