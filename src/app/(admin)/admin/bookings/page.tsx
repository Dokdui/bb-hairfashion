'use client';

import { useEffect, useState } from 'react';
import { UserPlus, Calendar, Download } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface BookingRow {
  id: string;
  booking_code: string;
  source: 'ONLINE' | 'WALK_IN';
  location_type: 'IN_SHOP' | 'ON_SITE';
  walkin_customer_name: string | null;
  walkin_customer_phone: string | null;
  dtstart: string;
  dtend: string;
  status: string;
  price_snapshot: number;
  services: { name: string } | null;
  service_tiers: { name: string; duration_min: number } | null;
  customer: { full_name: string; phone: string | null } | null;
  staff: { full_name: string; nickname: string | null } | null;
}

interface StaffItem {
  id: string;
  full_name: string;
  nickname: string | null;
}

interface TierOption {
  id: string;
  name: string;
  duration_min: number;
  service_name: string;
}

export default function AdminBookingsPage() {
  const supabase = createClient();
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [staffList, setStaffList] = useState<StaffItem[]>([]);
  const [tiers, setTiers] = useState<TierOption[]>([]);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [walkIn, setWalkIn] = useState({
    name: '',
    phone: '',
    staff_id: '',
    tier_id: '',
    start_time: new Date().toISOString().slice(0, 16), // YYYY-MM-DDTHH:mm
  });

  const loadAll = async () => {
    const [bRes, stRes, sRes] = await Promise.all([
      supabase
        .from('bookings')
        .select(
          'id, booking_code, source, location_type, walkin_customer_name, walkin_customer_phone, dtstart, dtend, status, price_snapshot, services(name), service_tiers(name, duration_min), customer:profiles!bookings_customer_id_fkey(full_name, phone), staff:profiles!bookings_staff_id_fkey(full_name, nickname)'
        )
        .order('dtstart', { ascending: false })
        .limit(50),
      supabase.rpc('get_bookable_staff'),
      supabase.from('services').select('name, service_tiers(id, name, duration_min)').eq('is_active', true),
    ]);
    setBookings((bRes.data as unknown as BookingRow[]) ?? []);
    const st = (stRes.data as StaffItem[]) ?? [];
    setStaffList(st);
    const flatTiers: TierOption[] = [];
    for (const s of sRes.data ?? []) {
      for (const t of (s.service_tiers ?? []) as { id: string; name: string; duration_min: number }[]) {
        flatTiers.push({ id: t.id, name: t.name, duration_min: t.duration_min, service_name: s.name });
      }
    }
    setTiers(flatTiers);
    if (!walkIn.staff_id && st[0]) setWalkIn((w) => ({ ...w, staff_id: st[0].id }));
    if (!walkIn.tier_id && flatTiers[0]) setWalkIn((w) => ({ ...w, tier_id: flatTiers[0].id }));
  };

  useEffect(() => {
    loadAll();
  }, []);

  const flash = (type: 'ok' | 'err', text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 5000);
  };

  const handleAddWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const dtstartIso = `${walkIn.start_time}:00+07:00`;
    const { error } = await supabase.rpc('create_booking_atomic', {
      p_staff_id: walkIn.staff_id,
      p_service_tier_id: walkIn.tier_id,
      p_dtstart: dtstartIso,
      p_source: 'WALK_IN',
      p_location_type: 'IN_SHOP',
      p_walkin_name: walkIn.name,
      p_walkin_phone: walkIn.phone || null,
    });
    if (error) return flash('err', error.message);
    flash('ok', 'เพิ่มคิว Walk-in ด่วนเรียบร้อย (ล็อกช่องเวลาหน้าลูกค้าแล้ว)');
    setWalkIn((w) => ({ ...w, name: '', phone: '' }));
    loadAll();
  };

  const updateStatus = async (id: string, status: string) => {
    const { error } = await supabase.from('bookings').update({ status }).eq('id', id);
    if (error) return flash('err', error.message);
    flash('ok', `อัปเดตสถานะเป็น ${status} แล้ว`);
    loadAll();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">จัดการคิวทั้งหมด & รับลูกค้า Walk-in</h1>
        <p className="text-sm text-stone-500">
          ฐานข้อมูลเดียวกับหน้าจองออนไลน์ — ถ้าคิว Walk-in ชนกับคิวออนไลน์ ระบบจะแจ้งเตือนและกันซ้อนทันที
        </p>
      </div>

      {msg && (
        <div
          className={`rounded-lg border px-4 py-2 text-sm ${
            msg.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* ฟอร์ม Walk-in ด่วน */}
      <form
        onSubmit={handleAddWalkIn}
        className="grid gap-3 rounded-xl border border-amber-300 bg-amber-50 p-5 md:grid-cols-6"
      >
        <div className="md:col-span-6 flex items-center gap-2 font-semibold text-amber-950">
          <UserPlus className="h-4 w-4" /> เพิ่มคิว Walk-in ด่วนหน้าร้าน
        </div>
        <input
          required
          placeholder="ชื่อลูกค้า *"
          value={walkIn.name}
          onChange={(e) => setWalkIn({ ...walkIn, name: e.target.value })}
          className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
        />
        <input
          placeholder="เบอร์โทร (ถ้ามี)"
          value={walkIn.phone}
          onChange={(e) => setWalkIn({ ...walkIn, phone: e.target.value })}
          className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
        />
        <select
          value={walkIn.staff_id}
          onChange={(e) => setWalkIn({ ...walkIn, staff_id: e.target.value })}
          className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
        >
          {staffList.map((s) => (
            <option key={s.id} value={s.id}>
              {s.full_name}
            </option>
          ))}
        </select>
        <select
          value={walkIn.tier_id}
          onChange={(e) => setWalkIn({ ...walkIn, tier_id: e.target.value })}
          className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
        >
          {tiers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.service_name} - {t.name} ({t.duration_min} น.)
            </option>
          ))}
        </select>
        <input
          type="datetime-local"
          required
          value={walkIn.start_time}
          onChange={(e) => setWalkIn({ ...walkIn, start_time: e.target.value })}
          className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="rounded-lg bg-amber-900 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800"
        >
          รับ Walk-in
        </button>
      </form>

      {/* ตารางคิวทั้งหมด */}
      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
            <tr>
              <th className="px-4 py-3">รหัส / ที่มา</th>
              <th className="px-4 py-3">ลูกค้า</th>
              <th className="px-4 py-3">บริการ / ช่าง</th>
              <th className="px-4 py-3">วันเวลา</th>
              <th className="px-4 py-3">สถานะ</th>
              <th className="px-4 py-3">ปฏิทิน</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {bookings.map((b) => (
              <tr key={b.id}>
                <td className="px-4 py-3">
                  <div className="font-mono text-xs font-semibold text-stone-900">{b.booking_code}</div>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      b.source === 'WALK_IN'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-sky-100 text-sky-900'
                    }`}
                  >
                    {b.source}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-stone-900">
                    {b.customer?.full_name ?? b.walkin_customer_name ?? '-'}
                  </div>
                  <div className="text-xs text-stone-500">
                    {b.customer?.phone ?? b.walkin_customer_phone ?? '-'}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-stone-800">{b.services?.name ?? '-'}</div>
                  <div className="text-xs text-stone-500">ช่าง: {b.staff?.full_name ?? '-'}</div>
                </td>
                <td className="px-4 py-3 text-xs text-stone-700">
                  <Calendar className="mr-1 inline h-3.5 w-3.5 text-amber-800" />
                  {new Date(b.dtstart).toLocaleString('th-TH', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </td>
                <td className="px-4 py-3">
                  <select
                    value={b.status}
                    onChange={(e) => updateStatus(b.id, e.target.value)}
                    className="rounded border border-stone-300 px-2 py-1 text-xs"
                  >
                    <option value="PENDING">PENDING</option>
                    <option value="CONFIRMED">CONFIRMED</option>
                    <option value="IN_PROGRESS">IN_PROGRESS</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="CANCELLED">CANCELLED</option>
                    <option value="NO_SHOW">NO_SHOW</option>
                  </select>
                </td>
                <td className="px-4 py-3">
                  <a
                    href={`/api/calendar-ics?bookingId=${b.id}`}
                    className="inline-flex items-center gap-1 rounded border border-stone-300 px-2 py-1 text-xs hover:bg-stone-100"
                  >
                    <Download className="h-3 w-3" /> .ics
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}