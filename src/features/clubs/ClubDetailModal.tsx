import { useEffect, useState } from 'react';
import { Building2, MapPin, Phone, User } from 'lucide-react';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useI18n } from '@/i18n/I18nContext';
import type { ClubWithSports } from '@/types/domain';

interface ClubDetailModalProps {
  club: ClubWithSports | null;
  onClose: () => void;
  onEdit: (club: ClubWithSports) => void;
  onManageSports: (club: ClubWithSports) => void;
}

export function ClubDetailModal({
  club,
  onClose,
  onEdit,
  onManageSports,
}: ClubDetailModalProps) {
  const { t, lang, formatDate } = useI18n();
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    setLogoFailed(false);
  }, [club?.id]);

  if (!club) return null;

  return (
    <Modal
      open={Boolean(club)}
      onClose={onClose}
      title={t.clubs.clubDetails}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t.common.close}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              onClose();
              onManageSports(club);
            }}
          >
            {t.clubs.manageSports}
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              onClose();
              onEdit(club);
            }}
          >
            {t.common.edit}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
          {club.logo_url && !logoFailed ? (
            <img
              src={club.logo_url}
              alt={club.club_name}
              onError={() => setLogoFailed(true)}
              className="h-14 w-14 rounded-xl border border-slate-200 bg-white object-contain p-1"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-medical-50 text-medical-600">
              <Building2 className="h-7 w-7" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-base font-bold text-slate-900">{club.club_name}</h4>
              <StatusBadge
                status={club.status}
                activeLabel={t.common.active}
                inactiveLabel={t.common.inactive}
              />
            </div>
            <p dir="ltr" className="mt-1 inline-block font-mono text-xs font-semibold text-slate-500">
              {club.club_code}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="rounded-xl border border-slate-100 p-3.5">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-400">
              <User className="h-3.5 w-3.5" />
              {t.clubs.contactsSectionTitle}
            </div>
            {club.contacts && club.contacts.length > 0 ? (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {club.contacts.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-[#217FB3]/15 bg-[#E8F6FC]/35 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <p className="text-sm font-bold text-[#172B3A]">{c.contact_name}</p>
                      {c.is_primary && (
                        <Badge variant="medical">{t.clubs.primaryContactBadge}</Badge>
                      )}
                    </div>
                    {c.role_title && (
                      <p className="mt-0.5 text-xs text-slate-500">{c.role_title}</p>
                    )}
                    <p
                      dir="ltr"
                      className="mt-1.5 flex items-center gap-1.5 text-start text-xs font-semibold text-[#075B87]"
                    >
                      <Phone className="h-3 w-3 shrink-0" />
                      {c.contact_phone}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm font-medium text-slate-800">
                {club.contact_person || '—'} {club.contact_phone ? `· ${club.contact_phone}` : ''}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-100 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
              <MapPin className="h-3.5 w-3.5" />
              {t.clubs.addressLabel}
            </div>
            <p className="mt-1.5 text-sm font-medium text-slate-800">{club.address || '—'}</p>
          </div>
        </div>

        {club.description && (
          <div className="rounded-xl border border-slate-100 p-3.5">
            <p className="text-xs font-semibold text-slate-400">{t.clubs.descriptionLabel}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{club.description}</p>
          </div>
        )}

        <div className="rounded-xl border border-slate-100 p-4">
          <p className="text-xs font-bold text-slate-700">{t.clubs.linkedSportsCount}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {club.linkedSports.length === 0 ? (
              <span className="text-xs text-slate-400">{t.dashboard.noSportsLinked}</span>
            ) : (
              club.linkedSports.map(({ sport }) => (
                <Badge
                  key={sport.id}
                  variant={sport.status === 'ACTIVE' ? 'medical' : 'neutral'}
                >
                  {lang === 'ar' ? sport.sport_name_ar : sport.sport_name_en} ({sport.sport_code})
                </Badge>
              ))
            )}
          </div>
        </div>

        <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-400">
          <span>
            {t.common.createdAt}: {formatDate(club.created_at)}
          </span>
          <span>
            {t.common.updatedAt}: {formatDate(club.updated_at)}
          </span>
        </div>
      </div>
    </Modal>
  );
}
