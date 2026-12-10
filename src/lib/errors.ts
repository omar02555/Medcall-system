import type { Language } from '@/i18n/I18nContext';

interface SupabaseLikeError {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

export function mapSupabaseError(error: unknown, lang: Language = 'ar'): string {
  const err = (error ?? {}) as SupabaseLikeError;
  const code = err.code ?? '';
  const msg = (err.message ?? '').toLowerCase();

  if (code === '23P01' || msg.includes('overlaps with an existing slot') || msg.includes('overlapping slot')) {
    return lang === 'ar'
      ? 'توجد فترات زمنية متداخلة مع مواعيد حالية داخل نفس الجلسة.'
      : 'Appointment slot overlaps with an existing slot in this session.';
  }

  if (code === '23505' || msg.includes('duplicate key')) {
    if (msg.includes('club_code')) {
      return lang === 'ar'
        ? 'رمز النادي مستخدم بالفعل. يرجى اختيار رمز فريد.'
        : 'Club code already exists. Please choose a unique code.';
    }
    if (msg.includes('club_name')) {
      return lang === 'ar'
        ? 'اسم النادي مسجل بالفعل في النظام.'
        : 'A club with this name already exists.';
    }
    if (msg.includes('sport_code')) {
      return lang === 'ar'
        ? 'رمز الرياضة مستخدم بالفعل. يرجى اختيار رمز فريد.'
        : 'Sport code already exists. Please choose a unique code.';
    }
    if (msg.includes('sports_name_en') || msg.includes('sports_name_ar')) {
      return lang === 'ar'
        ? 'اسم الرياضة مسجل بالفعل بالنظام.'
        : 'A sport with this name already exists.';
    }
    if (msg.includes('club_sports')) {
      return lang === 'ar'
        ? 'هذه الرياضة مرتبطة بالفعل بهذا النادي.'
        : 'This sport is already linked to this club.';
    }
    if (msg.includes('campaigns_code')) {
      return lang === 'ar'
        ? 'رمز القافلة الطبية مستخدم بالفعل. يرجى اختيار رمز فريد.'
        : 'Campaign code already exists. Please choose a unique code.';
    }
    if (msg.includes('appointment_slots_session_time_uq')) {
      return lang === 'ar'
        ? 'هذا الموعد الزمني مسجل بالفعل داخل نفس الجلسة.'
        : 'This appointment slot already exists in this session.';
    }
    return lang === 'ar'
      ? 'توجد بيانات مكررة تتعارض مع السجلات الحالية.'
      : 'Duplicate record conflicts with existing data.';
  }

  if (code === '23503') {
    return lang === 'ar'
      ? 'لا يمكن تنفيذ العملية لوجود سجلات مرتبطة بهذا العنصر.'
      : 'Operation cannot proceed because linked historical records exist.';
  }

  if (code === '23514') {
    if (msg.includes('capacity') || msg.includes('max_capacity')) {
      return lang === 'ar'
        ? 'الحد الأقصى لسعة الموعد الواحد هو 40 لاعباً فقط ولا يمكن تجاوزه.'
        : 'Appointment slot capacity must be between 1 and 40 players.';
    }
    return lang === 'ar'
      ? 'القيم المدخلة لا تطابق قواعد التحقق في قاعدة البيانات.'
      : 'Input values do not satisfy database validation rules.';
  }

  if (code === '42501' || msg.includes('row-level security') || msg.includes('permission denied')) {
    return lang === 'ar'
      ? 'ليس لديك صلاحية تنفيذ هذه العملية. تأكد من تفعيل حساب المسؤول.'
      : 'Permission denied. Ensure you are signed in as an active administrator.';
  }

  if (msg.includes('cannot exceed 40 players')) {
    return lang === 'ar'
      ? 'لا يمكن أن تتجاوز سعة الموعد الطبي 40 لاعباً.'
      : 'Slot capacity cannot exceed 40 players.';
  }

  if (msg.includes('not linked to the campaign club')) {
    return lang === 'ar'
      ? 'الرياضة المختارة غير مرتبطة بالنادي التابع للقافلة. اربطها بالنادي أولاً.'
      : 'Selected sport is not linked to the campaign club.';
  }

  if (msg.includes('within the campaign start and end dates')) {
    return lang === 'ar'
      ? 'تاريخ الجلسة يجب أن يقع ضمن تاريخ بداية ونهاية القافلة.'
      : 'Session date must fall within the campaign start and end dates.';
  }

  if (msg.includes('without at least one open session and generated appointment slots')) {
    return lang === 'ar'
      ? 'لا يمكن نشر القافلة قبل إضافة جلسة مفتوحة واحدة على الأقل وتوليد مواعيد متاحة لها.'
      : 'Campaign cannot be published without at least one open session and generated appointment slots.';
  }

  if (msg.includes('activate campaign availability before publishing')) {
    return lang === 'ar'
      ? 'يجب تفعيل إتاحة القافلة قبل نشرها.'
      : 'Activate campaign availability before publishing.';
  }

  if (msg.includes('only be created for active clubs') || msg.includes('assigned to active clubs')) {
    return lang === 'ar'
      ? 'يمكن إنشاء القوافل للأندية النشطة فقط.'
      : 'Campaigns can only be assigned to active clubs.';
  }

  if (msg.includes('cancelled or completed campaign')) {
    return lang === 'ar'
      ? 'لا يمكن تعديل جلسات أو مواعيد قافلة ملغاة أو مكتملة.'
      : 'Cannot modify sessions or slots for a cancelled or completed campaign.';
  }

  if (msg.includes('cancelled campaign cannot be reopened')) {
    return lang === 'ar'
      ? 'لا يمكن إعادة فتح قافلة تم إلغاؤها حفاظاً على السجل التاريخي.'
      : 'A cancelled campaign cannot be reopened.';
  }

  if (msg.includes('completed campaign cannot change status')) {
    return lang === 'ar'
      ? 'لا يمكن تغيير حالة قافلة مكتملة.'
      : 'A completed campaign cannot change status.';
  }

  if (msg.includes('shrink campaign dates')) {
    return lang === 'ar'
      ? 'لا يمكن تقليص تواريخ القافلة لوجود جلسات نشطة خارج النطاق الجديد.'
      : 'Cannot shrink campaign dates while active sessions exist outside the new range.';
  }

  if (msg.includes('narrow session hours')) {
    return lang === 'ar'
      ? 'لا يمكن تقليص وقت الجلسة لوجود مواعيد مُولّدة خارج النطاق الجديد.'
      : 'Cannot narrow session hours while generated slots exist outside the new range.';
  }

  if (msg.includes('shorter than the selected slot duration')) {
    return lang === 'ar'
      ? 'مدة الجلسة الإجمالية أقصر من مدة الموعد المحددة.'
      : 'Session duration is shorter than the selected slot duration.';
  }

  if (msg.includes('invalid login credentials')) {
    return lang === 'ar'
      ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة.'
      : 'Invalid email or password.';
  }

  if (msg.includes('email not confirmed')) {
    return lang === 'ar'
      ? 'البريد الإلكتروني غير مؤكد. يرجى تأكيد الحساب من لوحة Supabase.'
      : 'Email address is not confirmed.';
  }

  if (msg.includes('cannot deactivate their own active account')) {
    return lang === 'ar'
      ? 'لا يمكنك تعطيل حساب المسؤول الخاص بك أثناء تسجيل الدخول.'
      : 'You cannot deactivate your own active administrator account.';
  }

  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return lang === 'ar'
      ? 'تعذر الاتصال بخادم قاعدة البيانات. تحقق من اتصالك بالإنترنت.'
      : 'Unable to reach the database server. Check your network connection.';
  }

  if (msg.includes('slot_full')) {
    return lang === 'ar'
      ? 'اكتملت سعة هذا الموعد الطبي للتو. يرجى اختيار موعد آخر متاح.'
      : 'This appointment slot has just become full. Please choose another available slot.';
  }

  if (msg.includes('duplicate_campaign_booking')) {
    return lang === 'ar'
      ? 'يوجد حجز مؤكد مسجل بالفعل لهذا اللاعب بنفس وثيقة الهوية في هذه القافلة الطبية.'
      : 'A confirmed booking already exists for this player with the same identity document in this campaign.';
  }

  if (msg.includes('campaign_unavailable')) {
    return lang === 'ar'
      ? 'هذه القافلة غير متاحة حالياً للحجز.'
      : 'This medical campaign is not currently open for booking.';
  }

  if (msg.includes('session_unavailable') || msg.includes('slot_closed') || msg.includes('slot_not_found')) {
    return lang === 'ar'
      ? 'الجلسة أو الموعد المختار لم يعد متاحاً للحجز. يرجى اختيار موعد آخر.'
      : 'The selected session or appointment slot is no longer available. Please choose another slot.';
  }

  if (msg.includes('invalid_national_id_format')) {
    return lang === 'ar'
      ? 'الرقم القومي المصري يجب أن يتكون من 14 رقماً صحيحاً.'
      : 'Egyptian National ID must consist of exactly 14 digits.';
  }

  if (msg.includes('invalid_document_number') || msg.includes('invalid_document_type')) {
    return lang === 'ar'
      ? 'يرجى التحقق من نوع ورقم وثيقة الهوية المدخلة.'
      : 'Please check the selected identity document type and number.';
  }

  if (msg.includes('invalid_player_name')) {
    return lang === 'ar'
      ? 'يرجى إدخال الاسم الكامل للاعب بشكل صحيح.'
      : 'Please enter the player full name correctly.';
  }

  if (msg.includes('invalid_date_of_birth')) {
    return lang === 'ar'
      ? 'تاريخ الميلاد غير صالح أو عمر اللاعب عند الفحص خارج النطاق المسموح (3–100 سنة).'
      : 'Invalid date of birth or player age at examination is outside the allowed range (3–100 years).';
  }

  if (msg.includes('invalid_phone')) {
    return lang === 'ar'
      ? 'يرجى إدخال رقم هاتف صحيح للتواصل.'
      : 'Please enter a valid contact phone number.';
  }

  if (msg.includes('guardian_info_required')) {
    return lang === 'ar'
      ? 'بيانات ولي الأمر (الاسم والهاتف وصلة القرابة) إلزامية للاعبين أقل من 18 عاماً.'
      : 'Parent/guardian details (name, phone, relationship) are required for players under 18.';
  }

  if (msg.includes('guardian_consent_required')) {
    return lang === 'ar'
      ? 'موافقة ولي الأمر إلزامية لإتمام التسجيل للاعبين أقل من 18 عاماً.'
      : 'Parent/guardian consent is required for players under 18.';
  }

  if (msg.includes('consent_required')) {
    return lang === 'ar'
      ? 'يجب الموافقة على إقرار صحة البيانات وموافقة الفحص الطبي قبل الإرسال.'
      : 'Accuracy declaration and medical examination consent are required.';
  }

  if (msg.includes('incomplete_questionnaire')) {
    return lang === 'ar'
      ? 'يرجى استكمال جميع أقسام الاستبيان الطبي قبل إرسال الحجز.'
      : 'Please complete all medical questionnaire sections before submitting.';
  }

  if (msg.includes('rate_limit_exceeded')) {
    return lang === 'ar'
      ? 'تم تسجيل عدد كبير من محاولات الحجز المتكررة. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.'
      : 'Too many booking attempts were detected. Please wait briefly before trying again.';
  }

  if (msg.includes('booking_rejected_spam')) {
    return lang === 'ar'
      ? 'تعذر إرسال النموذج. يرجى تحديث الصفحة والمحاولة مرة أخرى.'
      : 'Unable to submit form. Please refresh the page and try again.';
  }

  if (msg.includes('booking is already cancelled')) {
    return lang === 'ar'
      ? 'هذا الحجز ملغى بالفعل.'
      : 'This booking is already cancelled.';
  }

  if (msg.includes('only confirmed bookings can be rescheduled')) {
    return lang === 'ar'
      ? 'يمكن إعادة جدولة الحجوزات المؤكدة فقط.'
      : 'Only confirmed bookings can be rescheduled.';
  }

  if (msg.includes('new appointment slot must be different')) {
    return lang === 'ar'
      ? 'يجب اختيار موعد زمني مختلف عن الموعد الحالي.'
      : 'Please select a different appointment slot from the current one.';
  }

  if (msg.includes('rescheduled slot must belong to the same campaign')) {
    return lang === 'ar'
      ? 'يجب أن ينتمي الموعد الجديد إلى نفس القافلة الطبية.'
      : 'The new appointment slot must belong to the same campaign.';
  }

  if (msg.includes('target session or appointment slot is closed')) {
    return lang === 'ar'
      ? 'الجلسة أو الموعد المستهدف مغلق ولا يقبل حجوزات.'
      : 'Target session or appointment slot is closed.';
  }

  return (
    err.message ||
    (lang === 'ar' ? 'حدث خطأ غير متوقع أثناء تنفيذ العملية.' : 'An unexpected error occurred.')
  );
}
