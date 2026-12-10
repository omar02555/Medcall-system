import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Globe, Power, ShieldCheck, UserPlus } from 'lucide-react';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { InputField } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { MedcallHeroBanner } from '@/components/visual/MedcallVisuals';
import { useAuth } from '@/features/auth/AuthContext';
import { useI18n } from '@/i18n/I18nContext';
import { mapSupabaseError } from '@/lib/errors';
import type { AdminProfile } from '@/types/domain';
import {
  fetchAdminProfiles,
  provisionAdministrator,
  setAdminActiveStatus,
  updateAdminFullName,
} from './settingsService';

export function SettingsPage() {
  const { t, lang, setLanguage, formatDate } = useI18n();
  const { adminProfile, refreshProfile } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(adminProfile?.full_name ?? '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [admins, setAdmins] = useState<AdminProfile[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(true);
  const [adminsError, setAdminsError] = useState<string | null>(null);

  const [provisionOpen, setProvisionOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [provisionError, setProvisionError] = useState<string | null>(null);
  const [provisioning, setProvisioning] = useState(false);

  const [statusTarget, setStatusTarget] = useState<AdminProfile | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  useEffect(() => {
    if (adminProfile) {
      setFullName(adminProfile.full_name);
    }
  }, [adminProfile]);

  const loadAdmins = useCallback(async () => {
    setLoadingAdmins(true);
    setAdminsError(null);
    try {
      const list = await fetchAdminProfiles();
      setAdmins(list);
    } catch (err) {
      setAdminsError(mapSupabaseError(err, lang));
    } finally {
      setLoadingAdmins(false);
    }
  }, [lang]);

  useEffect(() => {
    void loadAdmins();
  }, [loadAdmins]);

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (!adminProfile) return;
    if (fullName.trim().length < 2) return;

    setSavingProfile(true);
    try {
      await updateAdminFullName(adminProfile.id, fullName);
      await refreshProfile();
      await loadAdmins();
      showToast('success', t.settings.profileUpdateSuccess);
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleProvisionSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setProvisionError(null);

    if (newName.trim().length < 2) {
      setProvisionError(t.settings.profileFullNameLabel);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())) {
      setProvisionError(t.auth.validationEmailRequired);
      return;
    }
    if (newPassword.length < 8) {
      setProvisionError(t.settings.provisionPasswordHint);
      return;
    }

    setProvisioning(true);
    try {
      await provisionAdministrator({
        full_name: newName,
        email: newEmail,
        password: newPassword,
      });
      showToast('success', t.settings.provisionSuccess);
      setProvisionOpen(false);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      await loadAdmins();
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message.toLowerCase() : '';
      const msg =
        rawMessage.includes('failed to send a request') ||
        rawMessage.includes('404') ||
        rawMessage.includes('not found')
          ? t.settings.provisionEdgeUnavailable
          : mapSupabaseError(err, lang);
      setProvisionError(msg);
      showToast('error', msg);
    } finally {
      setProvisioning(false);
    }
  };

  const handleConfirmAdminToggle = async () => {
    if (!statusTarget) return;
    setStatusLoading(true);
    try {
      await setAdminActiveStatus(statusTarget.id, !statusTarget.is_active);
      showToast('success', t.settings.adminStatusUpdated);
      setStatusTarget(null);
      await loadAdmins();
    } catch (err) {
      showToast('error', mapSupabaseError(err, lang));
    } finally {
      setStatusLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <MedcallHeroBanner
        eyebrow="MEDCALL SYSTEM ADMINISTRATION"
        title={t.settings.title}
        subtitle={t.settings.subtitle}
        showCubes={false}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t.settings.profileCardTitle} />
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <InputField
                id="settings-full-name"
                label={t.settings.profileFullNameLabel}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                disabled={savingProfile}
              />

              <InputField
                id="settings-email"
                dir="ltr"
                label={t.settings.profileEmailLabel}
                value={adminProfile?.email ?? ''}
                disabled
              />

              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5">
                <span className="text-xs font-semibold text-slate-600">
                  {t.settings.profileRoleLabel}
                </span>
                <Badge variant="medical">{t.auth.adminRoleBadge}</Badge>
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  loading={savingProfile}
                  disabled={fullName.trim().length < 2}
                >
                  {t.common.save}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader
            title={t.settings.languageCardTitle}
            subtitle={t.settings.languageCardSubtitle}
          />
          <CardContent className="space-y-3">
            <button
              type="button"
              onClick={() => setLanguage('ar')}
              className={`flex w-full items-center justify-between rounded-xl border p-4 text-start transition-colors ${
                lang === 'ar'
                  ? 'border-medical-400 bg-medical-50/70 text-medical-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-3">
                <Globe className="h-5 w-5 text-medical-600" />
                <span className="text-sm font-bold">{t.settings.arabicOption}</span>
              </div>
              {lang === 'ar' && <Badge variant="medical">RTL</Badge>}
            </button>

            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`flex w-full items-center justify-between rounded-xl border p-4 text-start transition-colors ${
                lang === 'en'
                  ? 'border-medical-400 bg-medical-50/70 text-medical-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-3">
                <Globe className="h-5 w-5 text-medical-600" />
                <span className="text-sm font-bold">{t.settings.englishOption}</span>
              </div>
              {lang === 'en' && <Badge variant="medical">LTR</Badge>}
            </button>
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          title={t.settings.adminsCardTitle}
          subtitle={t.settings.adminsCardSubtitle}
          action={
            <Button
              variant="primary"
              size="sm"
              icon={<UserPlus className="h-4 w-4" />}
              onClick={() => {
                setProvisionError(null);
                setProvisionOpen(true);
              }}
            >
              {t.settings.provisionAdminButton}
            </Button>
          }
        />

        {adminsError && (
          <div className="m-5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700">
            {adminsError}
          </div>
        )}

        {loadingAdmins ? (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-start text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-bold text-slate-500">
                  <th className="px-5 py-3.5 text-start">{t.settings.profileFullNameLabel}</th>
                  <th className="px-5 py-3.5 text-start">{t.settings.profileEmailLabel}</th>
                  <th className="px-5 py-3.5 text-start">{t.settings.profileRoleLabel}</th>
                  <th className="px-5 py-3.5 text-start">{t.common.status}</th>
                  <th className="px-5 py-3.5 text-start">{t.common.createdAt}</th>
                  <th className="px-5 py-3.5 text-end">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {admins.map((admin) => {
                  const isSelf = admin.id === adminProfile?.id;
                  return (
                    <tr key={admin.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-bold text-slate-900">
                        <div className="flex flex-wrap items-center gap-2">
                          <span>{admin.full_name}</span>
                          {isSelf && (
                            <Badge variant="medical">{t.settings.selfAccountBadge}</Badge>
                          )}
                        </div>
                      </td>
                      <td dir="ltr" className="px-5 py-3.5 text-start text-xs text-slate-600">
                        {admin.email}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                          <ShieldCheck className="h-3.5 w-3.5 text-medical-600" />
                          {t.auth.adminRoleBadge}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge
                          status={admin.is_active ? 'ACTIVE' : 'INACTIVE'}
                          activeLabel={t.common.active}
                          inactiveLabel={t.common.inactive}
                        />
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">
                        {formatDate(admin.created_at)}
                      </td>
                      <td className="px-5 py-3.5 text-end">
                        {!isSelf && (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<Power className="h-3.5 w-3.5" />}
                            className={
                              admin.is_active
                                ? 'text-red-600 hover:bg-red-50 hover:text-red-700'
                                : 'text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700'
                            }
                            onClick={() => setStatusTarget(admin)}
                          >
                            {admin.is_active ? t.common.deactivate : t.common.activate}
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={provisionOpen}
        onClose={provisioning ? () => undefined : () => setProvisionOpen(false)}
        title={t.settings.provisionModalTitle}
        subtitle={t.settings.provisionModalSubtitle}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setProvisionOpen(false)}
              disabled={provisioning}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" form="provision-admin-form" loading={provisioning}>
              {t.settings.provisionSubmit}
            </Button>
          </>
        }
      >
        <form id="provision-admin-form" onSubmit={handleProvisionSubmit} className="space-y-4">
          {provisionError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-relaxed font-medium text-red-700"
            >
              {provisionError}
            </div>
          )}

          <InputField
            id="provision-full-name"
            label={t.settings.profileFullNameLabel}
            requiredLabel={t.common.requiredField}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            disabled={provisioning}
          />

          <InputField
            id="provision-email"
            type="email"
            dir="ltr"
            label={t.settings.profileEmailLabel}
            requiredLabel={t.common.requiredField}
            placeholder="admin@medcall.eg"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            disabled={provisioning}
          />

          <InputField
            id="provision-password"
            type="password"
            dir="ltr"
            label={t.settings.provisionPasswordLabel}
            requiredLabel={t.common.requiredField}
            hint={t.settings.provisionPasswordHint}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            disabled={provisioning}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleConfirmAdminToggle}
        title={
          statusTarget?.is_active
            ? t.settings.confirmDeactivateAdminTitle
            : t.settings.confirmActivateAdminTitle
        }
        message={(statusTarget?.is_active
          ? t.settings.confirmDeactivateAdminMessage
          : t.settings.confirmActivateAdminMessage
        ).replace('{name}', statusTarget?.full_name ?? '')}
        confirmLabel={
          statusTarget?.is_active ? t.common.deactivate : t.common.activate
        }
        cancelLabel={t.common.cancel}
        variant={statusTarget?.is_active ? 'danger' : 'primary'}
        loading={statusLoading}
      />
    </div>
  );
}
