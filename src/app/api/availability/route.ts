import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const staffId = searchParams.get('staffId');
  const dateStr = searchParams.get('date'); // YYYY-MM-DD
  const tierId = searchParams.get('tierId');
  const locationType = searchParams.get('locationType') === 'ON_SITE' ? 'ON_SITE' : 'IN_SHOP';

  if (!staffId || !dateStr || !tierId) {
    return NextResponse.json({ error: 'กรุณาระบุช่าง วันที่ และบริการให้ครบ' }, { status: 400 });
  }

  const supabase = await createClient();

  const [settingsRes, tierRes, scheduleRes, exRes] = await Promise.all([
    supabase.from('shop_settings').select('*').eq('id', 1).single(),
    supabase
      .from('service_tiers')
      .select('id, duration_min, services(buffer_after_min, travel_before_min, travel_after_min)')
      .eq('id', tierId)
      .single(),
    supabase.from('staff_schedules').select('*').eq('staff_id', staffId).eq('is_active', true).maybeSingle(),
    supabase
      .from('schedule_exceptions')
      .select('*')
      .eq('exception_date', dateStr)
      .or(`staff_id.is.null,staff_id.eq.${staffId}`),
  ]);

  if (tierRes.error || !tierRes.data) {
    return NextResponse.json({ error: 'ไม่พบข้อมูลบริการ' }, { status: 404 });
  }

  const settings = settingsRes.data;
  const openTime = (settings?.open_time as string)?.slice(0, 5) ?? '10:00';
  const closeTime = (settings?.close_time as string)?.slice(0, 5) ?? '22:00';

  const svcRaw = tierRes.data.services as
    | { buffer_after_min: number; travel_before_min: number; travel_after_min: number }
    | { buffer_after_min: number; travel_before_min: number; travel_after_min: number }[]
    | null;
  const svc = Array.isArray(svcRaw) ? svcRaw[0] : svcRaw;

  const durationMin = tierRes.data.duration_min as number;
  const bufferMin = svc?.buffer_after_min ?? settings?.default_buffer_min ?? 10;
  const travelBefore = locationType === 'ON_SITE' ? (svc?.travel_before_min ?? 30) : 0;
  const travelAfter = locationType === 'ON_SITE' ? (svc?.travel_after_min ?? 30) : 0;

  // 1) ตรวจวันทำงานประจำสัปดาห์ (RRULE BYDAY)
  const dayDate = new Date(`${dateStr}T00:00:00+07:00`);
  const dayCode = DAY_CODES[dayDate.getUTCDay()]; // +07:00 อาจขยับวันเล็กน้อย ใช้ getDay จาก local string แทนด้านล่าง
  const [y, m, d] = dateStr.split('-').map(Number);
  const localDayCode = DAY_CODES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];

  if (scheduleRes.data?.rrule) {
    const match = (scheduleRes.data.rrule as string).match(/BYDAY=([A-Z,]+)/);
    const allowedDays = match ? match[1].split(',') : [...DAY_CODES];
    if (!allowedDays.includes(localDayCode || dayCode)) {
      return NextResponse.json({ slots: [], reason: 'ช่างไม่ได้เข้างานในวันนี้ (RRULE)' });
    }
  }

  // 2) ตรวจวันลา / วันหยุดร้าน (EXDATE)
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

  // 3) ดึงช่วงเวลาไม่ว่าง (VFREEBUSY) ผ่านฟังก์ชันปลอดภัย (ไม่เปิดเผยชื่อลูกค้าอื่น)
  const rangeStart = `${dateStr}T00:00:00+07:00`;
  const rangeEnd = `${dateStr}T23:59:59+07:00`;
  const { data: busyData } = await supabase.rpc('get_busy_slots', {
    p_staff_id: staffId,
    p_range_start: rangeStart,
    p_range_end: rangeEnd,
  });

  const busyRanges = (busyData ?? []).map((b: { reserved_from: string; reserved_until: string }) => ({
    start: new Date(b.reserved_from).getTime(),
    end: new Date(b.reserved_until).getTime(),
  }));

  // แปลงเวลาเปิด-ปิด เป็นนาทีจาก 00:00
  const toMin = (hhmm: string) => {
    const [hh, mm] = hhmm.split(':').map(Number);
    return hh * 60 + mm;
  };
  const openMin = toMin(openTime);
  const closeMin = toMin(closeTime);
  const nowMs = Date.now();
  const stepMin = 30;

  const slots: {
    startIso: string;
    label: string;
    endLabel: string;
    available: boolean;
    reason?: string;
  }[] = [];

  for (let startM = openMin; startM + durationMin <= closeMin; startM += stepMin) {
    const hh = String(Math.floor(startM / 60)).padStart(2, '0');
    const mm = String(startM % 60).padStart(2, '0');
    const endM = startM + durationMin;
    const ehh = String(Math.floor(endM / 60)).padStart(2, '0');
    const emm = String(endM % 60).padStart(2, '0');

    const startIso = `${dateStr}T${hh}:${mm}:00+07:00`;
    const startMs = new Date(startIso).getTime();
    const reservedFromMs = startMs - travelBefore * 60_000;
    const reservedUntilMs =
      startMs + (durationMin + (locationType === 'ON_SITE' ? travelAfter : bufferMin)) * 60_000;

    let available = true;
    let reason: string | undefined;

    if (startMs < nowMs) {
      available = false;
      reason = 'เลยเวลาแล้ว';
    } else if (busyRanges.some((r: { start: number; end: number }) => reservedFromMs < r.end && reservedUntilMs > r.start)) {
      available = false;
      reason = 'มีคิวแล้ว';
    }

    slots.push({
      startIso,
      label: `${hh}:${mm}`,
      endLabel: `${ehh}:${emm}`,
      available,
      reason,
    });
  }

  return NextResponse.json({ slots, durationMin, bufferMin });
}