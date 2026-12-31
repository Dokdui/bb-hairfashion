'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  RefreshCw,
  Scissors,
  UserCheck,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { SHOP_CONFIG } from '@/lib/constants/shop';

const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;
const DAY_LABELS: Record<string, string> = {
  MO: 'จ.',
  TU: 'อ.',
  WE: 'พ.',
  TH: 'พฤ.',
  FR: 'ศ.',
  SA: 'ส.',
  SU: 'อา.',
};

const EXCEPTION_LABELS: Record<string, string> = {
  DAY_OFF: 'วันหยุดประจำ',
  LEAVE: 'ลางาน',
  SHOP_HOLIDAY: 'วันหยุดร้าน',
};

const STATUS_META: Record<string, { label: string; className: string }> = {
  PENDING: { label: 'รอยืนยัน', className: 'bg-amber-100 text-amber-900 border-amber-200' },
  CONFIRMED: { label: 'ยืนยันแล้ว', className: 'bg-sky-100 text-sky-900 border-sky-200' },
  IN_PROGRESS: { label: 'กำลังให้บริการ', className: 'bg-indigo-100 text-indigo-900 border-indigo-200' },
  COMPLETED: { label: 'เสร็จสิ้น', className: 'bg-emerald-100 text-emerald-900 border-emerald-200' },
  CANCELLED: { label: 'ยกเลิก', className: 'bg-stone-100 text-stone-600 border-stone-200' },
  NO_SHOW: { label: 'ไม่มาตามนัด', className: 'bg-orange-100 text-orange-900 border-orange-200' },
  REJECTED: { label: 'ปฏิเสธ', className: 'bg-red-100 text-red-800 border-red-200' },
};

interface BookableStaff {
  id: string;
  full_name: string;
  nickname: string | null;
  specialty: string | null;
}

interface StaffScheduleRow {
  id: string;
  rrule: string;
  work_start_time: string;
  work_end_time: string;
  dtstart: string;
  until_date: string | null;
  is_active: boolean;
}

interface ScheduleExceptionRow {
  id: string;
  staff_id: string | null;
  exception_date: string;
  start_time: string | null;
  end_time: string | null;
  exception_type: 'DAY_OFF' | 'LEAVE' | 'SHOP_HOLIDAY';
  reason: string | null;
}

interface ScheduleBooking {
  id: string;
  booking_code: string;
  source: 'ONLINE' | 'WALK_IN';
  location_type: 'IN_SHOP' | 'ON_SITE';
  location_address: string | null;
  event_type: string | null;
  walkin_customer_name: string | null;
  walkin_customer_phone: string | null;
  dtstart: string;
  dtend: string;
  reserved_from: string;
  reserved_until: string;
  status: string;
  price_snapshot: number | string;
  duration_min_snapshot: number;
  customer_note: string | null;
  services: { name: string } | { name: string }[] | null;
  service_tiers: { name: string; duration_min: number } | { name: string; duration_min: number }[] | null;
  customer:
    | { full_name: string; phone: string | null; allergies_note: string | null }
    | { full_name: string; phone: string | null; allergies_note: string | null }[]
    | null;
}

function pickOne<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

function getBangkokTodayStr(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SHOP_CONFIG.timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function shiftDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function getDayCodeFromDateStr(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return DAY_CODES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

function getAllowedDays(rrule: string): string[] {
  const match = rrule.match(/BYDAY=([A-Z,]+)/);
  return match ? match[1].split(',').filter(Boolean) : [...DAY_CODES];
}

function formatTimeTH(iso: string): string {
  return new Date(iso).toLocaleTimeString('th-TH', {
    timeZone: SHOP_CONFIG.timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatDateLongTH(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00+07:00`).toLocaleDateString('th-TH', {
    timeZone: SHOP_CONFIG.timezone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function StaffSchedulePage() {
  const supabase = useMemo(() => createClient(), []);
  const todayStr = useMemo(() => getBangkokTodayStr(), []);

  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [selectedStaffId, setSelectedStaffId] = useState<string>('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [staffOptions, setStaffOptions] = useState<BookableStaff[]>([]);

  const [schedules, setSchedules] = useState<StaffScheduleRow[]>([]);
  const [exceptions, setExceptions] = useState<ScheduleExceptionRow[]>([]);
  const [bookings, setBookings] = useState<ScheduleBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || cancelled) return;

      const { data: profile } = await supabase
        .from('profiles')
        .select('id, role, full_name')
        .eq('id', user.id)
        .maybeSingle();

      if (cancelled) return;

      setSelectedStaffId(user.id);
      if (profile?.role === 'admin') {
        setIsAdmin(true);
        const { data: staffData } = await supabase.rpc('get_bookable_staff');
        if (!cancelled) {
          setStaffOptions((staffData as BookableStaff[]) ?? []);
        }
      }
    };

    init();
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  useEffect(() => {
    if (!selectedStaffId) return;
    let cancelled = false;

    const loadScheduleData = async () => {
      setLoading(true);
      setErrorMsg(null);

      const rangeStart = `${selectedDate}T00:00:00+07:00`;
      const rangeEnd = `${selectedDate}T23:59:59+07:00`;

      const [schedRes, exRes, bookRes] = await Promise.all([
        supabase
          .from('staff_schedules')
          .select('id, rrule, work_start_time, work_end_time, dtstart, until_date, is_active')
          .eq('staff_id', selectedStaffId)
          .eq('is_active', true)
          .order('dtstart', { ascending: false }),
        supabase
          .from('schedule_exceptions')
          .select('id, staff_id, exception_date, start_time, end_time, exception_type, reason')
          .gte('exception_date', selectedDate)
          .or(`staff_id.is.null,staff_id.eq.${selectedStaffId}`)
          .order('exception_date', { ascending: true })
          .limit(20),
        supabase
          .from('bookings')
          .select(
            'id, booking_code, source, location_type, location_address, event_type, walkin_customer_name, walkin_customer_phone, dtstart, dtend, reserved_from, reserved_until, status, price_snapshot, duration_min_snapshot, customer_note, services(name), service_tiers(name, duration_min), customer:profiles!bookings_customer_id_fkey(full_name, phone, allergies_note)'
          )
          .eq('staff_id', selectedStaffId)
          .lt('reserved_from', rangeEnd)
          .gt('reserved_until', rangeStart)
          .order('reserved_from', { ascending: true }),
      ]);

      if (cancelled) return;

      const firstErr = schedRes.error ?? exRes.error ?? bookRes.error;
      if (firstErr) {
        setErrorMsg(firstErr.message);
      }

      setSchedules((schedRes.data as StaffScheduleRow[]) ?? []);
      setExceptions((exRes.data as ScheduleExceptionRow[]) ?? []);
      setBookings((bookRes.data as unknown as ScheduleBooking[]) ?? []);
      setLoading(false);
    };

    loadScheduleData();
    return () => {
      cancelled = true;
    };
  }, [selectedStaffId, selectedDate, refreshKey, supabase]);

  const activeScheduleForDate = useMemo(() => {
    return (
      schedules.find((s) => {
        if (s.dtstart && selectedDate < s.dtstart) return false;
        if (s.until_date && selectedDate > s.until_date) return false;
        return true;
      }) ?? schedules[0] ?? null
    );
  }, [schedules, selectedDate]);

  const dayCode = getDayCodeFromDateStr(selectedDate);
  const allowedDays = activeScheduleForDate ? getAllowedDays(activeScheduleForDate.rrule) : [...DAY_CODES];
  const isWithinScheduleRange = activeScheduleForDate
    ? (!activeScheduleForDate.dtstart || selectedDate >= activeScheduleForDate.dtstart) &&
      (!activeScheduleForDate.until_date || selectedDate <= activeScheduleForDate.until_date)
    : true;
  const isWorkingDay = isWithinScheduleRange && allowedDays.includes(dayCode);

  const dayExceptions = exceptions.filter((ex) => ex.exception_date === selectedDate);
  const upcomingExceptions = exceptions.filter((ex) => ex.exception_date > selectedDate);
  const hasFullDayOff = dayExceptions.some((ex) => !ex.start_time || !ex.end_time);

  const activeBookings = bookings.filter((b) =>
    ['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED'].includes(b.status)
  );
  const totalMinutes = activeBookings.reduce((sum, b) => sum + Number(b.duration_min_snapshot || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header & controls */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-stone-900">
            <CalendarDays className="h-6 w-6 text-amber-800" />
            ตารางงานประจำวัน (RFC 5545)
          </h1>
          <p className="text-sm text-stone-500">
            ตรวจสอบรอบวันเข้างาน (RRULE), วันลา/วันหยุดร้าน (EXDATE) และช่วงเวลาล็อกคิวจริงรวม buffer
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && staffOptions.length > 0 && (
            <label className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm">
              <UserCheck className="h-4 w-4 text-amber-800" />
              <select
                value={selectedStaffId}
                onChange={(e) => setSelectedStaffId(e.target.value)}
                className="bg-transparent text-stone-800 outline-none"
              >
                {staffOptions.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.full_name}
                    {st.nickname ? ` (${st.nickname})` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="inline-flex items-center rounded-lg border border-stone-300 bg-white">
            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftDateStr(d, -1))}
              className="p-2 text-stone-600 hover:bg-stone-100"
              aria-label="วันก่อนหน้า"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              className="border-x border-stone-200 bg-transparent px-2.5 py-1.5 text-sm text-stone-800 outline-none"
            />
            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftDateStr(d, 1))}
              className="p-2 text-stone-600 hover:bg-stone-100"
              aria-label="วันถัดไป"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSelectedDate(todayStr)}
            className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-100"
          >
            วันนี้
          </button>

          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            รีเฟรช
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          โหลดข้อมูลไม่สำเร็จ: {errorMsg}
        </div>
      )}

      {/* RRULE & Daily Summary */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-stone-200 bg-white p-4 md:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-stone-500">วันที่เลือก</p>
              <h2 className="text-lg font-bold text-stone-900">{formatDateLongTH(selectedDate)}</h2>
            </div>
            <span
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                hasFullDayOff
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : isWorkingDay
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-stone-200 bg-stone-100 text-stone-700'
              }`}
            >
              {hasFullDayOff
                ? 'หยุดทั้งวัน (EXDATE)'
                : isWorkingDay
                  ? 'วันเข้างานปกติ'
                  : 'วันหยุดตามตาราง (RRULE)'}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-stone-600">
            <span className="inline-flex items-center gap-1 font-medium text-stone-800">
              <Clock className="h-3.5 w-3.5 text-amber-800" />
              เวลาทำงาน:
            </span>
            <span>
              {activeScheduleForDate
                ? `${activeScheduleForDate.work_start_time.slice(0, 5)} – ${activeScheduleForDate.work_end_time.slice(0, 5)} น.`
                : `${SHOP_CONFIG.openTime} – ${SHOP_CONFIG.closeTime} น. (ค่าเริ่มต้นร้าน)`}
            </span>
            <span className="text-stone-300">|</span>
            <span>วันทำงาน:</span>
            <div className="flex flex-wrap gap-1">
              {['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].map((code) => {
                const active = allowedDays.includes(code);
                return (
                  <span
                    key={code}
                    className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                      active ? 'bg-amber-900 text-white' : 'bg-stone-100 text-stone-400'
                    }`}
                  >
                    {DAY_LABELS[code]}
                  </span>
                );
              })}
            </div>
          </div>

          {activeScheduleForDate && (
            <p className="mt-2 font-mono text-[11px] text-stone-400">
              RRULE: {activeScheduleForDate.rrule} · เริ่มใช้ {activeScheduleForDate.dtstart}
              {activeScheduleForDate.until_date ? ` ถึง ${activeScheduleForDate.until_date}` : ''}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-4 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-stone-500">สรุปคิววันนี้</p>
            <p className="mt-1 text-3xl font-bold text-amber-900">{activeBookings.length} คิว</p>
          </div>
          <p className="mt-3 text-xs text-stone-600">
            เวลารวมบริการ: <strong className="text-stone-900">{totalMinutes} นาที</strong> (
            {(totalMinutes / 60).toFixed(1)} ชม.)
          </p>
        </div>
      </div>

      {/* Day Exceptions Banner */}
      {dayExceptions.length > 0 && (
        <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-950">
            <AlertCircle className="h-4 w-4 text-amber-800" />
            ข้อยกเว้นตารางงานในวันนี้ (EXDATE)
          </p>
          <ul className="space-y-1 text-sm text-amber-900">
            {dayExceptions.map((ex) => (
              <li key={ex.id}>
                • <strong>{EXCEPTION_LABELS[ex.exception_type] ?? ex.exception_type}</strong>{' '}
                {ex.staff_id === null ? '(ทั้งร้าน)' : '(เฉพาะคุณ)'}{' '}
                {ex.start_time && ex.end_time
                  ? `เวลา ${ex.start_time.slice(0, 5)} – ${ex.end_time.slice(0, 5)} น.`
                  : 'ตลอดทั้งวัน'}
                {ex.reason ? ` — ${ex.reason}` : ''}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Booking Timeline */}
      <section className="space-y-3">
        <h3 className="text-lg font-bold text-stone-900">รายการคิวและช่วงล็อกเวลา</h3>

        {loading ? (
          <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-400">
            กำลังโหลดตารางงาน...
          </div>
        ) : bookings.length === 0 ? (
          <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
            ไม่มีคิวในช่วงวันที่เลือก
          </div>
        ) : (
          <div className="space-y-3">
            {bookings.map((b) => {
              const svc = pickOne(b.services);
              const tier = pickOne(b.service_tiers);
              const customer = pickOne(b.customer);
              const clientName = customer?.full_name ?? b.walkin_customer_name ?? 'ลูกค้า Walk-in';
              const clientPhone = customer?.phone ?? b.walkin_customer_phone;
              const statusInfo = STATUS_META[b.status] ?? {
                label: b.status,
                className: 'bg-stone-100 text-stone-700 border-stone-200',
              };

              return (
                <div
                  key={b.id}
                  className="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="flex gap-4">
                    <div className="w-24 shrink-0 rounded-lg border border-amber-200 bg-amber-50 px-2 py-2 text-center">
                      <div className="text-sm font-bold text-amber-950">
                        {formatTimeTH(b.dtstart)}
                      </div>
                      <div className="text-[11px] text-amber-800">ถึง {formatTimeTH(b.dtend)}</div>
                      <div className="mt-1 border-t border-amber-200/80 pt-1 text-[10px] text-stone-600">
                        ล็อก {formatTimeTH(b.reserved_from)}–{formatTimeTH(b.reserved_until)}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-amber-900">
                          {b.booking_code}
                        </span>
                        <span
                          className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${statusInfo.className}`}
                        >
                          {statusInfo.label}
                        </span>
                        <span className="rounded bg-stone-100 px-2 py-0.5 text-[11px] text-stone-700">
                          {b.source === 'WALK_IN' ? 'Walk-in' : 'ออนไลน์'}
                        </span>
                        <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] text-amber-900">
                          {b.location_type === 'ON_SITE' ? 'นอกสถานที่' : 'ในร้าน'}
                        </span>
                      </div>

                      <h4 className="flex items-center gap-1.5 text-base font-bold text-stone-900">
                        <Scissors className="h-4 w-4 text-amber-800" />
                        {svc?.name ?? 'บริการ'} {tier ? `(${tier.name} · ${tier.duration_min} น.)` : ''}
                      </h4>

                      <p className="text-sm text-stone-600">
                        ลูกค้า: <strong className="text-stone-900">{clientName}</strong>
                        {clientPhone ? ` · ${clientPhone}` : ''}
                      </p>

                      {b.location_type === 'ON_SITE' && (
                        <p className="inline-flex items-start gap-1 text-xs text-amber-900">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>
                            {b.event_type ? `[${b.event_type}] ` : ''}
                            {b.location_address ?? '-'}
                          </span>
                        </p>
                      )}

                      {b.customer_note && (
                        <p className="text-xs text-stone-500">หมายเหตุลูกค้า: {b.customer_note}</p>
                      )}

                      {customer?.allergies_note && (
                        <p className="text-xs font-semibold text-red-600">
                          ⚠ แจ้งเตือนแพ้สารเคมี/หมายเหตุสำคัญ: {customer.allergies_note}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Upcoming Exceptions */}
      {upcomingExceptions.length > 0 && (
        <section className="rounded-xl border border-stone-200 bg-white p-5 space-y-3">
          <h3 className="text-base font-bold text-stone-900">วันหยุด / วันลาที่กำลังจะมาถึง</h3>
          <div className="divide-y divide-stone-100 text-sm">
            {upcomingExceptions.map((ex) => (
              <div key={ex.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <span className="font-semibold text-stone-900">{ex.exception_date}</span>{' '}
                  <span className="text-stone-600">
                    — {EXCEPTION_LABELS[ex.exception_type] ?? ex.exception_type}{' '}
                    {ex.staff_id === null ? '(ทั้งร้าน)' : '(ส่วนตัว)'}
                  </span>
                  {ex.reason && <span className="text-stone-500"> · {ex.reason}</span>}
                </div>
                <span className="text-xs text-stone-500">
                  {ex.start_time && ex.end_time
                    ? `${ex.start_time.slice(0, 5)} – ${ex.end_time.slice(0, 5)} น.`
                    : 'ทั้งวัน'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}