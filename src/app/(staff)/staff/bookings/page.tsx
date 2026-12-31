'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  MessageSquarePlus,
  PackageCheck,
  Pin,
  Play,
  RefreshCw,
  Scissors,
  Search,
  UserCheck,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { SHOP_CONFIG } from '@/lib/constants/shop';

type ActiveStatusFilter = 'ALL' | 'PENDING' | 'CONFIRMED' | 'IN_PROGRESS';
type ContactChannel = 'PHONE' | 'LINE' | 'FACEBOOK' | 'IN_PERSON' | 'EMAIL';

const STATUS_META: Record<string, { label: string; className: string }> = {
  PENDING: { label: 'รอยืนยัน', className: 'border-amber-200 bg-amber-100 text-amber-900' },
  CONFIRMED: { label: 'ยืนยันแล้ว', className: 'border-sky-200 bg-sky-100 text-sky-900' },
  IN_PROGRESS: { label: 'กำลังให้บริการ', className: 'border-indigo-200 bg-indigo-100 text-indigo-900' },
};

const CHANNEL_LABELS: Record<ContactChannel, string> = {
  PHONE: 'โทรศัพท์',
  LINE: 'LINE',
  FACEBOOK: 'Facebook',
  IN_PERSON: 'หน้าร้าน',
  EMAIL: 'อีเมล',
};

interface BookableStaff {
  id: string;
  full_name: string;
  nickname: string | null;
}

interface ActiveBooking {
  id: string;
  booking_code: string;
  customer_id: string | null;
  source: 'ONLINE' | 'WALK_IN';
  location_type: 'IN_SHOP' | 'ON_SITE';
  location_address: string | null;
  event_type: string | null;
  walkin_customer_name: string | null;
  walkin_customer_phone: string | null;
  price_snapshot: number | string;
  duration_min_snapshot: number;
  dtstart: string;
  dtend: string;
  reserved_from: string;
  reserved_until: string;
  actual_start_at: string | null;
  status: string;
  service_id: string;
  customer_note: string | null;
  staff_note: string | null;
  services: { name: string } | { name: string }[] | null;
  service_tiers: { name: string; duration_min: number } | { name: string; duration_min: number }[] | null;
  customer:
    | { full_name: string; phone: string | null; allergies_note: string | null }
    | { full_name: string; phone: string | null; allergies_note: string | null }[]
    | null;
}

interface InventoryOption {
  id: string;
  name: string;
  unit: string;
  stock_qty: number;
}

interface MaterialDefault {
  service_id: string;
  inventory_item_id: string;
  default_qty: number;
}

function pickOne<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

function formatDateTimeTH(iso: string): string {
  return new Date(iso).toLocaleString('th-TH', {
    timeZone: SHOP_CONFIG.timezone,
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function formatTimeTH(iso: string): string {
  return new Date(iso).toLocaleTimeString('th-TH', {
    timeZone: SHOP_CONFIG.timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatCurrency(val: number | string): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('th-TH', {
    minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export default function StaffBookingsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [currentUserId, setCurrentUserId] = useState('');
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [staffOptions, setStaffOptions] = useState<BookableStaff[]>([]);

  const [bookings, setBookings] = useState<ActiveBooking[]>([]);
  const [inventory, setInventory] = useState<InventoryOption[]>([]);
  const [defaults, setDefaults] = useState<MaterialDefault[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  const [statusFilter, setStatusFilter] = useState<ActiveStatusFilter>('ALL');
  const [query, setQuery] = useState('');

  // Complete panel state
  const [activeCompleteId, setActiveCompleteId] = useState<string | null>(null);
  const [materialQty, setMaterialQty] = useState<Record<string, number>>({});
  const [staffNote, setStaffNote] = useState('');
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  // Contact log panel state
  const [activeContactId, setActiveContactId] = useState<string | null>(null);
  const [contactChannel, setContactChannel] = useState<ContactChannel>('PHONE');
  const [contactSummary, setContactSummary] = useState('');
  const [contactPinned, setContactPinned] = useState(false);

  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const flash = (type: 'ok' | 'err', text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 6000);
  };

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || cancelled) return;

      const { data: profile } = await supabase
        .from('profiles')
        .select('id, role')
        .eq('id', user.id)
        .maybeSingle();

      if (cancelled) return;

      setCurrentUserId(user.id);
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

    const loadData = async () => {
      setLoading(true);

      const [bRes, iRes, mRes] = await Promise.all([
        supabase
          .from('bookings')
          .select(
            'id, booking_code, customer_id, source, location_type, location_address, event_type, walkin_customer_name, walkin_customer_phone, price_snapshot, duration_min_snapshot, dtstart, dtend, reserved_from, reserved_until, actual_start_at, status, service_id, customer_note, staff_note, services(name), service_tiers(name, duration_min), customer:profiles!bookings_customer_id_fkey(full_name, phone, allergies_note)'
          )
          .eq('staff_id', selectedStaffId)
          .in('status', ['PENDING', 'CONFIRMED', 'IN_PROGRESS'])
          .order('dtstart', { ascending: true }),
        supabase
          .from('inventory_items')
          .select('id, name, unit, stock_qty')
          .eq('is_active', true)
          .order('name'),
        supabase.from('service_materials').select('service_id, inventory_item_id, default_qty'),
      ]);

      if (cancelled) return;

      const firstErr = bRes.error ?? iRes.error ?? mRes.error;
      if (firstErr) {
        setMsg({ type: 'err', text: `โหลดข้อมูลไม่สำเร็จ: ${firstErr.message}` });
      }

      setBookings((bRes.data as unknown as ActiveBooking[]) ?? []);
      setInventory((iRes.data as InventoryOption[]) ?? []);
      setDefaults((mRes.data as MaterialDefault[]) ?? []);
      setLoading(false);
    };

    loadData();
    return () => {
      cancelled = true;
    };
  }, [selectedStaffId, refreshKey, supabase]);

  const filteredBookings = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (q) {
        const svcName = pickOne(b.services)?.name ?? '';
        const clientName = pickOne(b.customer)?.full_name ?? b.walkin_customer_name ?? '';
        const phone = pickOne(b.customer)?.phone ?? b.walkin_customer_phone ?? '';
        const hay = `${b.booking_code} ${clientName} ${phone} ${svcName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, statusFilter, query]);

  const counts = useMemo(
    () => ({
      ALL: bookings.length,
      PENDING: bookings.filter((b) => b.status === 'PENDING').length,
      CONFIRMED: bookings.filter((b) => b.status === 'CONFIRMED').length,
      IN_PROGRESS: bookings.filter((b) => b.status === 'IN_PROGRESS').length,
    }),
    [bookings]
  );

  const startService = async (bookingId: string) => {
    setSubmittingId(bookingId);
    const { data, error } = await supabase
      .from('bookings')
      .update({ status: 'IN_PROGRESS', actual_start_at: new Date().toISOString() })
      .eq('id', bookingId)
      .eq('status', 'CONFIRMED')
      .select('id')
      .maybeSingle();
    setSubmittingId(null);

    if (error) {
      return flash('err', error.message);
    }
    if (!data) {
      return flash(
        'err',
        'ไม่สามารถเปลี่ยนสถานะเป็นกำลังให้บริการได้ (อาจติดสิทธิ์ RLS สำหรับช่าง หรือสถานะคิวถูกเปลี่ยนแล้ว) — ช่างสามารถกด "เสร็จสิ้นบริการ" เพื่อปิดงานผ่าน RPC ได้ทันที หรือเพิ่ม RPC start_booking_atomic ใน Supabase'
      );
    }

    flash('ok', 'เปลี่ยนสถานะเป็น "กำลังให้บริการ" แล้ว');
    setRefreshKey((k) => k + 1);
  };

  const openCompletePanel = (b: ActiveBooking) => {
    setActiveContactId(null);
    if (activeCompleteId === b.id) {
      setActiveCompleteId(null);
      return;
    }
    setActiveCompleteId(b.id);
    setStaffNote(b.staff_note ?? '');
    const initQty: Record<string, number> = {};
    for (const m of defaults.filter((d) => d.service_id === b.service_id)) {
      initQty[m.inventory_item_id] = Number(m.default_qty);
    }
    setMaterialQty(initQty);
  };

  const handleComplete = async (bookingId: string) => {
    setSubmittingId(bookingId);
    const materialsPayload = Object.entries(materialQty)
      .filter(([, qty]) => Number(qty) > 0)
      .map(([item_id, qty]) => ({ item_id, qty: Number(qty) }));

    const { error } = await supabase.rpc('complete_booking_atomic', {
      p_booking_id: bookingId,
      p_materials: materialsPayload,
      p_staff_note: staffNote.trim() || null,
    });
    setSubmittingId(null);

    if (error) {
      return flash('err', error.message);
    }

    setActiveCompleteId(null);
    flash('ok', 'ปิดงานเรียบร้อย! ระบบตัดสต็อกและคืนช่องเวลาว่างที่เหลือให้แล้ว');
    setRefreshKey((k) => k + 1);
  };

  const openContactPanel = (b: ActiveBooking) => {
    setActiveCompleteId(null);
    if (activeContactId === b.id) {
      setActiveContactId(null);
      return;
    }
    setActiveContactId(b.id);
    setContactChannel('PHONE');
    setContactSummary('');
    setContactPinned(false);
  };

  const handleSaveContactLog = async (b: ActiveBooking) => {
    if (!b.customer_id) {
      return flash('err', 'บันทึกการติดต่อได้เฉพาะลูกค้าที่เป็นสมาชิกเท่านั้น');
    }
    if (!contactSummary.trim()) {
      return flash('err', 'กรุณากรอกรายละเอียดการติดต่อ');
    }

    setSubmittingId(b.id);
    const { error } = await supabase.from('contact_logs').insert({
      customer_id: b.customer_id,
      booking_id: b.id,
      staff_id: currentUserId || null,
      channel: contactChannel,
      summary: contactSummary.trim(),
      is_pinned: contactPinned,
    });
    setSubmittingId(null);

    if (error) {
      return flash('err', error.message);
    }

    setActiveContactId(null);
    setContactSummary('');
    setContactPinned(false);
    flash('ok', 'บันทึกประวัติการติดต่อลูกค้าแล้ว');
  };

  const STATUS_TABS: { key: ActiveStatusFilter; label: string }[] = [
    { key: 'ALL', label: `ทั้งหมด (${counts.ALL})` },
    { key: 'PENDING', label: `รอยืนยัน (${counts.PENDING})` },
    { key: 'CONFIRMED', label: `ยืนยันแล้ว (${counts.CONFIRMED})` },
    { key: 'IN_PROGRESS', label: `กำลังทำ (${counts.IN_PROGRESS})` },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">คิวของฉัน (งานที่รอดำเนินการ)</h1>
          <p className="text-sm text-stone-500">
            จัดการคิวที่รอรับบริการ เริ่มงาน บันทึกการติดต่อลูกค้า และปิดงานตัดสต็อก — ดูงานที่ปิดแล้วได้ที่{' '}
            <Link href="/staff/history" className="font-medium text-amber-900 underline-offset-4 hover:underline">
              ประวัติงาน
            </Link>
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

      {msg && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-sm ${
            msg.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === tab.key
                  ? 'bg-amber-900 text-white'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหารหัสคิว / ชื่อลูกค้า / เบอร์ / บริการ"
            className="w-full rounded-lg border border-stone-300 py-1.5 pl-8 pr-3 text-sm outline-none focus:border-amber-800"
          />
        </div>
      </div>

      {/* Booking List */}
      {loading ? (
        <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-400">
          กำลังโหลดรายการคิว...
        </div>
      ) : filteredBookings.length === 0 ? (
        <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
          ไม่มีคิวที่รอดำเนินการตามเงื่อนไขที่เลือก
        </div>
      ) : (
        <div className="space-y-4">
          {filteredBookings.map((b) => {
            const svc = pickOne(b.services);
            const tier = pickOne(b.service_tiers);
            const customer = pickOne(b.customer);
            const clientName = customer?.full_name ?? b.walkin_customer_name ?? 'ลูกค้า Walk-in';
            const clientPhone = customer?.phone ?? b.walkin_customer_phone;
            const statusInfo = STATUS_META[b.status] ?? {
              label: b.status,
              className: 'border-stone-200 bg-stone-100 text-stone-700',
            };
            const isCompleteOpen = activeCompleteId === b.id;
            const isContactOpen = activeContactId === b.id;
            const busy = submittingId === b.id;

            return (
              <article
                key={b.id}
                className="rounded-xl border border-stone-200 bg-white p-5 space-y-4"
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                  <div className="space-y-1.5">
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

                    <h2 className="flex items-center gap-1.5 text-lg font-bold text-stone-900">
                      <Scissors className="h-4 w-4 text-amber-800" />
                      {svc?.name ?? 'บริการ'}{' '}
                      {tier ? `(${tier.name} · ${b.duration_min_snapshot} น.)` : ''}
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-stone-600">
                      <span>
                        ลูกค้า: <strong className="text-stone-900">{clientName}</strong>
                        {clientPhone ? ` (${clientPhone})` : ''}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-amber-800" />
                        {formatDateTimeTH(b.dtstart)} – {formatTimeTH(b.dtend)} น.
                      </span>
                    </div>

                    <p className="text-xs text-stone-500">
                      ช่วงล็อกเวลาจริง (รวมพัก/เดินทาง): {formatTimeTH(b.reserved_from)} –{' '}
                      {formatTimeTH(b.reserved_until)} น. · ค่าบริการ:{' '}
                      <strong className="text-stone-800">{formatCurrency(b.price_snapshot)} บาท</strong>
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
                      <p className="text-xs text-stone-600">หมายเหตุลูกค้า: {b.customer_note}</p>
                    )}

                    {customer?.allergies_note && (
                      <p className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        แจ้งเตือนลูกค้า: {customer.allergies_note}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {b.customer_id && (
                      <button
                        type="button"
                        onClick={() => openContactPanel(b)}
                        disabled={busy}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-50"
                      >
                        <MessageSquarePlus className="h-3.5 w-3.5" />
                        บันทึกติดต่อ
                      </button>
                    )}
                    {b.status === 'CONFIRMED' && (
                      <button
                        type="button"
                        onClick={() => startService(b.id)}
                        disabled={busy}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
                      >
                        <Play className="h-3.5 w-3.5" />
                        เริ่มทำ
                      </button>
                    )}
                    {(b.status === 'CONFIRMED' || b.status === 'IN_PROGRESS') && (
                      <button
                        type="button"
                        onClick={() => openCompletePanel(b)}
                        disabled={busy}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        เสร็จสิ้นบริการ
                      </button>
                    )}
                  </div>
                </div>

                {/* Complete & Stock Deduction Panel */}
                {isCompleteOpen && (
                  <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-950">
                      <PackageCheck className="h-4 w-4" />
                      ยืนยันการใช้สินค้า/วัตถุดิบเพื่อตัดสต็อก
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {inventory.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between rounded border border-stone-200 bg-white px-3 py-2 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-stone-800">{item.name}</div>
                            <div className="text-stone-400">
                              คงเหลือ {item.stock_qty} {item.unit}
                            </div>
                          </div>
                          <input
                            type="number"
                            min={0}
                            step="0.5"
                            value={materialQty[item.id] ?? 0}
                            onChange={(e) =>
                              setMaterialQty((prev) => ({
                                ...prev,
                                [item.id]: Number(e.target.value),
                              }))
                            }
                            className="w-16 rounded border border-stone-300 px-2 py-1 text-right"
                          />
                        </div>
                      ))}
                    </div>
                    <input
                      placeholder="บันทึกหลังให้บริการ (เช่น เสร็จเร็วกว่ากำหนด 20 นาที / สีที่ใช้)"
                      value={staffNote}
                      onChange={(e) => setStaffNote(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveCompleteId(null)}
                        className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="button"
                        onClick={() => handleComplete(b.id)}
                        disabled={busy}
                        className="rounded-lg bg-emerald-800 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                      >
                        {busy ? 'กำลังบันทึก...' : 'ยืนยันปิดงาน & ตัดสต็อก'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Contact Log Panel */}
                {isContactOpen && (
                  <div className="space-y-3 rounded-lg border border-stone-200 bg-stone-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-sm font-semibold text-stone-900">
                        <MessageSquarePlus className="h-4 w-4 text-amber-800" />
                        บันทึกประวัติการติดต่อลูกค้า
                      </p>
                      <label className="inline-flex items-center gap-1.5 text-xs text-stone-700">
                        <input
                          type="checkbox"
                          checked={contactPinned}
                          onChange={(e) => setContactPinned(e.target.checked)}
                        />
                        <Pin className="h-3.5 w-3.5 text-amber-800" />
                        ปักหมุดบันทึกสำคัญ
                      </label>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <select
                        value={contactChannel}
                        onChange={(e) => setContactChannel(e.target.value as ContactChannel)}
                        className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                      >
                        {(Object.keys(CHANNEL_LABELS) as ContactChannel[]).map((ch) => (
                          <option key={ch} value={ch}>
                            {CHANNEL_LABELS[ch]}
                          </option>
                        ))}
                      </select>

                      <input
                        placeholder="สรุปการพูดคุย เช่น ลูกค้าแจ้งแพ้แอมโมเนีย / ขอเลื่อนนิดหน่อย"
                        value={contactSummary}
                        onChange={(e) => setContactSummary(e.target.value)}
                        className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm sm:col-span-2"
                      />
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveContactId(null)}
                        className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveContactLog(b)}
                        disabled={busy}
                        className="rounded-lg bg-amber-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
                      >
                        {busy ? 'กำลังบันทึก...' : 'บันทึกการติดต่อ'}
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}