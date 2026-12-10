import JSZip from 'jszip';
import {
  loadBrowserPdfAssets,
  type PdfAssetBytes,
} from '@/features/documents/arabicPdfRenderer';
import {
  MEDCALL_FORM_TEMPLATE_VERSION,
  buildSafePdfFilename,
  buildStoragePdfPath,
  generateBatchPrintPdf,
  generateSingleBookingPdf,
} from '@/features/documents/medicalFormPdfGenerator';
import {
  buildSafeWordFilename,
  generateSingleBookingWordDoc,
} from '@/features/documents/medicalFormWordGenerator';
import { supabase } from '@/lib/supabase';
import type {
  BookingWithDetails,
  GeneratedDocumentWithDetails,
} from '@/types/domain';

export const PRIVATE_DOCUMENTS_BUCKET = 'medcall-documents';

export interface BulkPdfProgress {
  total: number;
  processed: number;
  succeeded: number;
  failed: number;
  currentPlayerName: string;
}

export interface BulkPdfFailure {
  booking: BookingWithDetails;
  error: string;
}

export interface BulkZipResult {
  batchId: string;
  zipFileName: string;
  zipBlob: Blob;
  pdfEntriesCount: number;
  succeededBookings: BookingWithDetails[];
  failedItems: BulkPdfFailure[];
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function openPdfPrintPreview(pdfBlob: Blob): void {
  const url = URL.createObjectURL(pdfBlob);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.src = url;

  const cleanup = () => {
    window.setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
      URL.revokeObjectURL(url);
    }, 60000);
  };

  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      cleanup();
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
      cleanup();
    }
  };

  document.body.appendChild(iframe);
}

export async function fetchGeneratedDocuments(limit = 200): Promise<GeneratedDocumentWithDetails[]> {
  const { data, error } = await supabase
    .from('generated_documents')
    .select(
      `
      *,
      booking:bookings (booking_reference),
      player:players (full_name, player_code),
      campaign:campaigns (campaign_name, campaign_code),
      club:clubs (club_name),
      admin:admin_profiles (id, full_name, email)
    `,
    )
    .order('generated_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data ?? []) as unknown as GeneratedDocumentWithDetails[];
}

async function logPdfDownloadAudit(
  generatedDocumentId: string | null,
  bookingId: string | null,
  fileName: string,
): Promise<void> {
  await supabase.rpc('log_document_download', {
    p_generated_document_id: generatedDocumentId ?? undefined,
    p_booking_id: bookingId ?? undefined,
    p_file_name: fileName,
  });
}

export async function generateIndividualBookingPdfDocument(
  booking: BookingWithDetails,
  options?: {
    triggerDownload?: boolean;
    printAfterGenerate?: boolean;
    customAssets?: PdfAssetBytes;
  },
): Promise<{ bytes: Uint8Array; fileName: string; documentId: string | null; storagePath: string }> {
  const storagePath = buildStoragePdfPath(booking);
  let fileName = buildSafePdfFilename(booking.player.full_name, booking.booking_reference);

  try {
    const generated = await generateSingleBookingPdf(booking, options?.customAssets);
    fileName = generated.fileName;
    const pdfBlob = new Blob([new Uint8Array(generated.bytes)], { type: 'application/pdf' });

    if (options?.triggerDownload) {
      triggerBlobDownload(pdfBlob, fileName);
    }

    if (options?.printAfterGenerate) {
      openPdfPrintPreview(pdfBlob);
    }

    let documentId: string | null = null;
    try {
      const { error: uploadErr } = await supabase.storage
        .from(PRIVATE_DOCUMENTS_BUCKET)
        .upload(storagePath, pdfBlob, {
          contentType: 'application/pdf',
          upsert: true,
        });

      const { data: insertedDoc } = await supabase
        .from('generated_documents')
        .insert({
          booking_id: booking.id,
          player_id: booking.player_id,
          campaign_id: booking.campaign_id,
          club_id: booking.club_id,
          document_type: 'INDIVIDUAL_PDF',
          template_version: MEDCALL_FORM_TEMPLATE_VERSION,
          file_name: fileName,
          storage_path: uploadErr ? null : storagePath,
          record_count: 1,
          generation_status: 'GENERATED',
        })
        .select('id')
        .single();

      documentId = insertedDoc?.id ?? null;

      if (options?.triggerDownload && documentId) {
        await logPdfDownloadAudit(documentId, booking.id, fileName);
      }
    } catch {
      // Storage/audit logging is best-effort and never blocks admin PDF download/print
    }

    return {
      bytes: generated.bytes,
      fileName,
      documentId,
      storagePath,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'PDF generation failed';
    await supabase.from('generated_documents').insert({
      booking_id: booking.id,
      player_id: booking.player_id,
      campaign_id: booking.campaign_id,
      club_id: booking.club_id,
      document_type: 'INDIVIDUAL_PDF',
      template_version: MEDCALL_FORM_TEMPLATE_VERSION,
      file_name: fileName,
      storage_path: null,
      record_count: 1,
      generation_status: 'FAILED',
      error_message: message.slice(0, 500),
    });
    throw err;
  }
}

export async function downloadPrivateDocument(
  doc: GeneratedDocumentWithDetails,
  fallbackBooking?: BookingWithDetails,
): Promise<void> {
  if (doc.storage_path) {
    const { data, error } = await supabase.storage
      .from(PRIVATE_DOCUMENTS_BUCKET)
      .download(doc.storage_path);

    if (!error && data) {
      triggerBlobDownload(data, doc.file_name);
      await logPdfDownloadAudit(doc.id, doc.booking_id, doc.file_name);
      return;
    }
  }

  if (fallbackBooking) {
    await generateIndividualBookingPdfDocument(fallbackBooking, { triggerDownload: true });
    return;
  }

  throw new Error('Stored private document file could not be downloaded.');
}

function deduplicateZipEntryName(baseFileName: string, usedNames: Set<string>): string {
  if (!usedNames.has(baseFileName)) {
    usedNames.add(baseFileName);
    return baseFileName;
  }
  const stem = baseFileName.replace(/\.pdf$/i, '');
  let counter = 2;
  let candidate = `${stem}_${counter}.pdf`;
  while (usedNames.has(candidate)) {
    counter += 1;
    candidate = `${stem}_${counter}.pdf`;
  }
  usedNames.add(candidate);
  return candidate;
}

export async function generateBulkZipPackage(
  bookings: BookingWithDetails[],
  zipBaseLabel: string,
  onProgress?: (progress: BulkPdfProgress) => void,
  options?: {
    customAssets?: PdfAssetBytes;
    simulatedFailBookingIds?: Set<string>;
  },
): Promise<BulkZipResult> {
  const batchId = crypto.randomUUID();
  const assets = options?.customAssets ?? (await loadBrowserPdfAssets());
  const zip = new JSZip();
  const usedEntryNames = new Set<string>();

  const succeededBookings: BookingWithDetails[] = [];
  const failedItems: BulkPdfFailure[] = [];
  const docLogs: Array<{
    batch_id: string;
    booking_id: string;
    player_id: string;
    campaign_id: string;
    club_id: string;
    document_type: string;
    template_version: string;
    file_name: string;
    storage_path: string | null;
    record_count: number;
    generation_status: string;
    error_message: string | null;
  }> = [];

  for (let i = 0; i < bookings.length; i++) {
    const booking = bookings[i];
    const rawName = buildSafePdfFilename(booking.player.full_name, booking.booking_reference);
    const uniqueName = deduplicateZipEntryName(rawName, usedEntryNames);

    try {
      if (options?.simulatedFailBookingIds?.has(booking.id)) {
        throw new Error(`Simulated batch PDF failure for ${booking.booking_reference}`);
      }
      const { bytes } = await generateSingleBookingPdf(booking, assets);
      zip.file(uniqueName, bytes);
      succeededBookings.push(booking);

      docLogs.push({
        batch_id: batchId,
        booking_id: booking.id,
        player_id: booking.player_id,
        campaign_id: booking.campaign_id,
        club_id: booking.club_id,
        document_type: 'INDIVIDUAL_PDF',
        template_version: MEDCALL_FORM_TEMPLATE_VERSION,
        file_name: uniqueName,
        storage_path: null,
        record_count: 1,
        generation_status: 'GENERATED',
        error_message: null,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF generation error';
      failedItems.push({ booking, error: msg });
      docLogs.push({
        batch_id: batchId,
        booking_id: booking.id,
        player_id: booking.player_id,
        campaign_id: booking.campaign_id,
        club_id: booking.club_id,
        document_type: 'INDIVIDUAL_PDF',
        template_version: MEDCALL_FORM_TEMPLATE_VERSION,
        file_name: uniqueName,
        storage_path: null,
        record_count: 1,
        generation_status: 'FAILED',
        error_message: msg.slice(0, 500),
      });
    }

    onProgress?.({
      total: bookings.length,
      processed: i + 1,
      succeeded: succeededBookings.length,
      failed: failedItems.length,
      currentPlayerName: booking.player.full_name,
    });

    // Yield periodically to keep browser UI completely responsive during large batches
    await new Promise((resolve) => globalThis.setTimeout(resolve, 0));
  }

  if (docLogs.length > 0) {
    try {
      await supabase.from('generated_documents').insert(docLogs);
    } catch {
      // Non-blocking audit log
    }
  }

  if (succeededBookings.length === 0) {
    throw new Error('All selected booking PDFs failed to generate.');
  }

  const cleanZipBase = zipBaseLabel
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 60);
  const zipFileName = `${cleanZipBase || 'MEDCALL_Forms'}.zip`;
  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });

  const firstBooking = succeededBookings[0];
  try {
    await supabase.from('generated_documents').insert({
      batch_id: batchId,
      booking_id: null,
      player_id: null,
      campaign_id: firstBooking.campaign_id,
      club_id: firstBooking.club_id,
      document_type: 'BULK_ZIP',
      template_version: MEDCALL_FORM_TEMPLATE_VERSION,
      file_name: zipFileName,
      storage_path: null,
      record_count: succeededBookings.length,
      generation_status: 'GENERATED',
    });
  } catch {
    // Non-blocking
  }

  return {
    batchId,
    zipFileName,
    zipBlob,
    pdfEntriesCount: succeededBookings.length,
    succeededBookings,
    failedItems,
  };
}

export async function generateAndPrintBatchForms(
  bookings: BookingWithDetails[],
  batchLabel: string,
  customAssets?: PdfAssetBytes,
): Promise<{ pdfBlob: Blob; pageCount: number }> {
  if (bookings.length === 0) {
    throw new Error('No bookings selected for batch printing.');
  }

  const bytes = await generateBatchPrintPdf(bookings, customAssets);
  const pdfBlob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  const firstBooking = bookings[0];

  await supabase.from('generated_documents').insert({
    batch_id: crypto.randomUUID(),
    booking_id: null,
    player_id: null,
    campaign_id: firstBooking.campaign_id,
    club_id: firstBooking.club_id,
    document_type: 'PRINT_BATCH',
    template_version: MEDCALL_FORM_TEMPLATE_VERSION,
    file_name: `${batchLabel || 'Print_Batch'}.pdf`,
    storage_path: null,
    record_count: bookings.length,
    generation_status: 'GENERATED',
  });

  openPdfPrintPreview(pdfBlob);

  return {
    pdfBlob,
    pageCount: bookings.length * 2,
  };
}

export async function generateAndDownloadBookingWordDoc(
  booking: BookingWithDetails,
): Promise<{ fileName: string; bytes: Uint8Array }> {
  const { bytes, fileName } = await generateSingleBookingWordDoc(booking);
  const wordBlob = new Blob([new Uint8Array(bytes)], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  triggerBlobDownload(wordBlob, fileName);

  // Best-effort audit log (graceful if DB constraint hasn't been migrated yet)
  try {
    await supabase.from('generated_documents').insert({
      booking_id: booking.id,
      player_id: booking.player_id,
      campaign_id: booking.campaign_id,
      club_id: booking.club_id,
      document_type: 'INDIVIDUAL_DOCX',
      template_version: MEDCALL_FORM_TEMPLATE_VERSION,
      file_name: fileName || buildSafeWordFilename(booking.player.full_name, booking.booking_reference),
      storage_path: null,
      record_count: 1,
      generation_status: 'GENERATED',
    });
  } catch {
    // Non-blocking for user download
  }

  return { fileName, bytes };
}

export async function generateBulkWordZipPackage(
  bookings: BookingWithDetails[],
  zipBaseLabel: string,
): Promise<{ zipFileName: string; zipBlob: Blob; entriesCount: number }> {
  if (bookings.length === 0) {
    throw new Error('No bookings selected.');
  }

  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const booking of bookings) {
    const { bytes, fileName } = await generateSingleBookingWordDoc(booking);
    let uniqueName = fileName;
    if (usedNames.has(uniqueName)) {
      const stem = uniqueName.replace(/\.docx$/i, '');
      let n = 2;
      while (usedNames.has(`${stem}_${n}.docx`)) n += 1;
      uniqueName = `${stem}_${n}.docx`;
    }
    usedNames.add(uniqueName);
    zip.file(uniqueName, bytes);
    await new Promise((resolve) => globalThis.setTimeout(resolve, 0));
  }

  const cleanZipBase = zipBaseLabel
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 60);
  const zipFileName = `${cleanZipBase || 'MEDCALL_Word_Forms'}.zip`;
  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  triggerBlobDownload(zipBlob, zipFileName);

  return {
    zipFileName,
    zipBlob,
    entriesCount: usedNames.size,
  };
}
