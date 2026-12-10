import {
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileDown,
  FileText,
  MapPin,
  Printer,
  RotateCcw,
  Trophy,
  User,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { MedcallBrandPattern } from '@/components/visual/MedcallVisuals';
import {
  openPdfPrintPreview,
  triggerBlobDownload,
} from '@/features/documents/documentsService';
import { generateSingleBookingPdf } from '@/features/documents/medicalFormPdfGenerator';
import { generateSingleBookingWordDoc } from '@/features/documents/medicalFormWordGenerator';
import { useI18n } from '@/i18n/I18nContext';
import { formatCairoDateOnly, formatTimeDisplay } from '@/lib/cairoDateTime';
import type { BookingWithDetails, PublicBookingConfirmation } from '@/types/domain';

interface PublicBookingConfirmationCardProps {
  confirmation: PublicBookingConfirmation;
  bookingRecord?: BookingWithDetails | null;
  onBookAnother: () => void;
}

export function PublicBookingConfirmationCard({
  confirmation,
  bookingRecord,
  onBookAnother,
}: PublicBookingConfirmationCardProps) {
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingWord, setDownloadingWord] = useState(false);
  const [printingForm, setPrintingForm] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const { lang, t } = useI18n();
  const pb = t.publicBooking;
  const sportName = lang === 'ar' ? confirmation.sport_name_ar : confirmation.sport_name_en;

  const handleDownloadPdf = async () => {
    if (!bookingRecord) return;
    setDownloadingPdf(true);
    setDownloadError(null);
    try {
      const { bytes, fileName } = await generateSingleBookingPdf(bookingRecord);
      const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
      triggerBlobDownload(blob, fileName);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadWord = async () => {
    if (!bookingRecord) return;
    setDownloadingWord(true);
    setDownloadError(null);
    try {
      const { bytes, fileName } = await generateSingleBookingWordDoc(bookingRecord);
      const blob = new Blob([new Uint8Array(bytes)], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
      triggerBlobDownload(blob, fileName);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setDownloadingWord(false);
    }
  };

  const handlePrintMedicalForm = async () => {
    if (!bookingRecord) {
      window.print();
      return;
    }
    setPrintingForm(true);
    setDownloadError(null);
    try {
      const { bytes } = await generateSingleBookingPdf(bookingRecord);
      const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
      openPdfPrintPreview(blob);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Print failed');
    } finally {
      setPrintingForm(false);
    }
  };

  return (
    <Card className="medcall-page-enter overflow-hidden border-emerald-200/90 print:border-slate-300 print:shadow-none">
      <div className="relative overflow-hidden border-b border-emerald-100 bg-gradient-to-b from-[#E8F6FC]/70 via-emerald-50/75 to-white px-6 py-6 text-center print:bg-white">
        <MedcallBrandPattern tone="subtle" className="absolute inset-0 opacity-45 print:hidden" />
        <div className="relative z-10">
          <img
            src="/medcall-logo.png"
            alt="MEDCALL"
            className="mx-auto mb-3 h-10 w-auto object-contain"
          />
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-[0_10px_22px_-6px_rgba(16,185,129,0.5)] print:border print:border-emerald-600 print:bg-white print:text-emerald-700">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-extrabold text-[#172B3A]">{pb.confirmationTitle}</h2>
          <p className="mt-1.5 text-sm text-slate-600">{pb.confirmationSubtitle}</p>

          <div className="mt-5 inline-flex flex-col items-center rounded-2xl border border-[#2DBBC7]/35 bg-white/95 px-7 py-3 shadow-[0_8px_20px_-8px_rgba(33,127,179,0.22)]">
            <span className="text-xs font-semibold text-slate-500">
              {lang === 'ar'
                ? 'رقم الملف الطبي / رقم الحجز المرجعي'
                : 'Medical File / Booking Number'}
            </span>
            <span
              dir="ltr"
              className="mt-1 font-mono text-3xl font-black tracking-wider text-[#217FB3]"
            >
              {confirmation.booking_reference}
            </span>
          </div>
        </div>
      </div>

      <CardContent className="space-y-5 p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <User className="mt-0.5 h-5 w-5 shrink-0 text-medical-600" />
            <div>
              <p className="text-xs text-slate-500">{pb.fullNameLabel}</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">{confirmation.player_name}</p>
              <p className="mt-1 text-xs text-slate-600">
                {t.bookings.columns.ageLevel}: {confirmation.age_at_examination} —{' '}
                {pb.sportsLevels[confirmation.sports_level]}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-medical-600" />
            <div>
              <p className="text-xs text-slate-500">{t.campaigns.columns.club}</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">{confirmation.club_name}</p>
              <p className="mt-1 text-xs text-slate-600">{confirmation.campaign_name}</p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <Trophy className="mt-0.5 h-5 w-5 shrink-0 text-medical-600" />
            <div>
              <p className="text-xs text-slate-500">{t.campaigns.sessions.sportLabel}</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">{sportName}</p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-medical-600" />
            <div>
              <p className="text-xs text-slate-500">{t.campaigns.sessions.dateLabel}</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                {formatCairoDateOnly(confirmation.session_date, lang)}
              </p>
              <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-medical-700">
                <Clock className="h-3.5 w-3.5" />
                <span dir="ltr">
                  {formatTimeDisplay(confirmation.start_time, lang)} -{' '}
                  {formatTimeDisplay(confirmation.end_time, lang)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {confirmation.location && (
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
            <MapPin className="h-4.5 w-4.5 shrink-0 text-medical-600" />
            <span className="font-semibold">{pb.locationLabel}:</span>
            <span>{confirmation.location}</span>
          </div>
        )}

        {bookingRecord && (
          <div className="rounded-xl border border-[#168BC0]/25 bg-[#E8F6FC]/70 p-4 print:hidden">
            <p className="mb-3 text-xs font-medium text-[#075B87]">{pb.downloadFormHint}</p>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="primary"
                icon={<FileDown className="h-4 w-4" />}
                loading={downloadingPdf}
                onClick={() => void handleDownloadPdf()}
              >
                {pb.downloadPdfBtn}
              </Button>
              <Button
                variant="secondary"
                icon={<FileText className="h-4 w-4" />}
                loading={downloadingWord}
                onClick={() => void handleDownloadWord()}
              >
                {pb.downloadWordBtn}
              </Button>
              <Button
                variant="outline"
                icon={<Printer className="h-4 w-4" />}
                loading={printingForm}
                onClick={() => void handlePrintMedicalForm()}
              >
                {lang === 'ar' ? 'طباعة الاستمارة الطبية' : 'Print Medical Form'}
              </Button>
            </div>
            {downloadError && (
              <p className="mt-2 text-xs font-medium text-red-600">{downloadError}</p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4 print:hidden">
          <Button
            variant="primary"
            icon={<RotateCcw className="h-4 w-4" />}
            onClick={onBookAnother}
          >
            {pb.bookAnotherBtn}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
