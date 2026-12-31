import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

interface StaffScheduleRow {
  rrule: string;
  work_start_time: string;
  work_end_time: string;
  dtstart: string;
  until_date: string | null;
}

function toMin(hhmm: string): number {
  const [hh, mm] = hhmm.slice(0, 5).split(':').map(Number);
  return hh * 60 + mm;
}

function formatMin(totalMin: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, totalMin));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function shiftDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function isValidDateStr(dateStr: string): boolean {
  if (!DATE_RE.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const staffId = searchParams.get('staffId') ?? '';
  const dateStr = searchParams.get('date') ?? '';
  const tierId = searchParams.get('tierId') ?? '';
  const locationType = searchParams.get('locationType') === 'ON_SITE' ? 'ON_SITE' : 'IN_SHOP';

  if (!staffId || !dateStr || !tierId) {
    return NextResponse.json({ error: 'กรุณาระบุช่าง วันที่ และบริการให้ครบ' }, { status: 400 });
  }
  if (!UUID_RE.test(staffId) || !UUID_RE.test(tierId) || !isValidDateStr(dateStr)) {
    return NextResponse.json({ error: 'รูปแบบข้อมูลที่ส่งมาไม่ถูกต้อง' }, { status: 400 });
  }

  const supabase = await createClient();

  const [settingsRes, tierRes, scheduleRes, exRes] = await Promise.all([
    supabase.from('shop_settings').select('*').eq('id', 1).single(),
    supabase
      .from('service_tiers')
      .select(
        'id, duration_min, is_active, services(buffer_after_min, travel_before_min, travel_after_min, allow_onsite, is_active)'
      )
      .eq('id', tierId)
      .eq('is_active', true)
      .single(),
    supabase
      .from('staff_schedules')
      .select('rrule, work_start_time, work_end_time, dtstart, until_date')
      .eq('staff_id', staffId)
      .eq('is_active', true)
      .order('dtstart', { ascending: false }),
    supabase
      .from('schedule_exceptions')
      .select('exception_type, start_time, end_time, reason')
      .eq('exception_date', dateStr)
      .in('exception_type', ['DAY_OFF', 'LEAVE', 'SHOP_HOLIDAY'])
      .or(`staff_id.is.null,staff_id.eq.${staffId}`),
  ]);

  if (tierRes.error || !tierRes.data) {
    return NextResponse.json({ error: 'ไม่พบข้อมูลบริการ' }, { status: 404 });
  }

  const settings = settingsRes.data;
  const shopOpenTime = (settings?.open_time as string)?.slice(0, 5) ?? '10:00';
  const shopCloseTime = (settings?.close_time as string)?.slice(0, 5) ?? '22:00';

  type ServiceJoin = {
    buffer_after_min: number;
    travel_before_min: number;
    travel_after_min: number;
    allow_onsite: boolean;
    is_active: boolean;
  };
  const svcRaw = tierRes.data.services as ServiceJoin | ServiceJoin[] | null;
  const svc = Array.isArray(svcRaw) ? svcRaw[0] : svcRaw;

  if (!svc || !svc.is_active) {
    return NextResponse.json({ error: 'บริการนี้ปิดให้บริการชั่วคราว' }, { status: 400 });
  }
  if (locationType === 'ON_SITE' && !svc.allow_onsite) {
    return NextResponse.json({ slots: [], reason: 'บริการนี้ไม่รองรับการออกนอกสถานที่' });
  }

  const durationMin = tierRes.data.duration_min as number;
  const bufferMin = svc.buffer_after_min ?? settings?.default_buffer_min ?? 10;
  const travelBefore = locationType === 'ON_SITE' ? (svc.travel_before_min ?? 30) : 0;
  const travelAfter = locationType === 'ON_SITE' ? (svc.travel_after_min ?? 30) : 0;

  // 1) ตรวจตารางทำงานประจำสัปดาห์ (RRULE BYDAY) และชั่วโมงทำงานของช่าง
  const schedules = (scheduleRes.data ?? []) as StaffScheduleRow[];
  const activeSchedule =
    schedules.find(
      (s) => (!s.dtstart || dateStr >= s.dtstart) && (!s.until_date || dateStr <= s.until_date)
    ) ??
    schedules[0] ??
    null;

  const [y, m, d] = dateStr.split('-').map(Number);
  const localDayCode = DAY_CODES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];

  if (activeSchedule?.rrule) {
    const match = activeSchedule.rrule.match(/BYDAY=([A-Z,]+)/);
    const allowedDays = match ? match[1].split(',').filter(Boolean) : [...DAY_CODES];
    if (!allowedDays.includes(localDayCode)) {
      return NextResponse.json({ slots: [], reason: 'ช่างไม่ได้เข้างานในวันนี้ (RRULE)' });
    }
  }

  const shopOpenMin = toMin(shopOpenTime);
  const shopCloseMin = toMin(shopCloseTime);
  const staffOpenMin = activeSchedule ? toMin(activeSchedule.work_start_time) : shopOpenMin;
  const staffCloseMin = activeSchedule ? toMin(activeSchedule.work_end_time) : shopCloseMin;

  const effectiveOpenMin =
    locationType === 'IN_SHOP' ? Math.max(shopOpenMin, staffOpenMin) : staffOpenMin;
  const effectiveCloseMin =
    locationType === 'IN_SHOP' ? Math.min(shopCloseMin, staffCloseMin) : staffCloseMin;

  if (effectiveOpenMin >= effectiveCloseMin) {
    return NextResponse.json({ slots: [], reason: 'เวลาทำงานของช่างอยู่นอกเวลาเปิดร้าน' });
  }

  // 2) ตรวจวันหยุด / วันลาทั้งวันและครึ่งวัน (EXDATE)
  const exceptions = exRes.data ?? [];
  const fullDayOff = exceptions.find((ex) => !ex.start_time || !ex.end_time);
  if (fullDayOff) {
    return NextResponse.json({
      slots: [],
      reason: fullDayOff.reason
        ? `หยุดให้บริการ: ${fullDayOff.reason}`
        : 'ช่างหรือร้านหยุดให้บริการในวันนี้ (EXDATE)',
    });
  }

  const partialOffRanges = exceptions
    .filter((ex): ex is typeof ex & { start_time: string; end_time: string } =>
      Boolean(ex.start_time && ex.end_time)
    )
    .map((ex) => ({
      start: new Date(`${dateStr}T${ex.start_time.slice(0, 5)}:00+07:00`).getTime(),
      end: new Date(`${dateStr}T${ex.end_time.slice(0, 5)}:00+07:00`).getTime(),
      reason: ex.reason
        ? `หยุดช่วงเวลานี้: ${ex.reason}`
        : `งดรับคิวช่วง ${ex.start_time.slice(0, 5)}–${ex.end_time.slice(0, 5)} น.`,
    }));

  // 3) ดึงช่วงเวลาไม่ว่าง (VFREEBUSY) เผื่อรอยต่อเวลาเดินทางข้ามวัน
  const prevDateStr = shiftDateStr(dateStr, -1);
  const nextDateStr = shiftDateStr(dateStr, 1);
  const rangeStart = `${prevDateStr}T22:00:00+07:00`;
  const rangeEnd = `${nextDateStr}T02:00:00+07:00`;

  const { data: busyData, error: busyErr } = await supabase.rpc('get_busy_slots', {
    p_staff_id: staffId,
    p_range_start: rangeStart,
    p_range_end: rangeEnd,
  });

  if (busyErr) {
    return NextResponse.json({ error: busyErr.message }, { status: 500 });
  }

  const busyRanges = (busyData ?? []).map((b: { reserved_from: string; reserved_until: string }) => ({
    start: new Date(b.reserved_from).getTime(),
    end: new Date(b.reserved_until).getTime(),
  }));

  const nowMs = Date.now();
  const stepMin = 30;

  const slots: {
    startIso: string;
    label: string;
    endLabel: string;
    available: boolean;
    reason?: string;
  }[] = [];

  for (let startM = effectiveOpenMin; startM + durationMin <= effectiveCloseMin; startM += stepMin) {
    const label = formatMin(startM);
    const endLabel = formatMin(startM + durationMin);
    const startIso = `${dateStr}T${label}:00+07:00`;
    const startMs = new Date(startIso).getTime();
    const reservedFromMs = startMs - travelBefore * 60_000;
    const reservedUntilMs =
      startMs + (durationMin + (locationType === 'ON_SITE' ? travelAfter : bufferMin)) * 60_000;

    const hitPartialOff = partialOffRanges.find(
      (ex) => reservedFromMs < ex.end && reservedUntilMs > ex.start
    );

    let available = true;
    let reason: string | undefined;

    if (startMs < nowMs) {
      available = false;
      reason = 'เลยเวลาแล้ว';
    } else if (hitPartialOff) {
      available = false;
      reason = hitPartialOff.reason;
    } else if (busyRanges.some((r: { start: number; end: number }) => reservedFromMs < r.end && reservedUntilMs > r.start)) {
      available = false;
      reason = 'มีคิวแล้ว';
    }

    slots.push({
      startIso,
      label,
      endLabel,
      available,
      reason,
    });
  }

  return NextResponse.json({
    slots,
    durationMin,
    bufferMin,
    workWindow: {
      open: formatMin(effectiveOpenMin),
      close: formatMin(effectiveCloseMin),
    },
  });
}