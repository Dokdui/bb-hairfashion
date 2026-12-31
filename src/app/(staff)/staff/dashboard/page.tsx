'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Play, Scissors, PackageCheck } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface StaffBooking {
  id: string;
  booking_code: string;
  source: 'ONLINE' | 'WALK_IN';
  location_type: 'IN_SHOP' | 'ON_SITE';
  location_address: string | null;
  walkin_customer_name: string | null;
  dtstart: string;
  dtend: string;
  actual_end_at: string | null;
  status: string;
  service_id: string;
  services: { name: string } | null;
  service_tiers: { name: string; duration_min: number } | null;
  customer: { full_name: string; phone: string | null; allergies_note: string | null } | null;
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

export default function StaffDashboardPage() {
  const supabase = createClient();
  const [bookings, setBookings] = useState<StaffBooking[]>([]);
  const [inventory, setInventory] = useState<InventoryOption[]>([]);
  const [defaults, setDefaults] = useState<MaterialDefault[]>([]);
  const [activeCompleteId, setActiveCompleteId] = useState<string | null>(null);
  const [materialQty, setMaterialQty] = useState<Record<string, number>>({});
  const [staffNote, setStaffNote] = useState('');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const [bRes, iRes, mRes] = await Promise.all([
      supabase
        .from('bookings')
        .select(
          'id, booking_code, source, location_type, location_address, walkin_customer_name, dtstart, dtend, actual_end_at, status, service_id, services(name), service_tiers(name, duration_min), customer:profiles!bookings_customer_id_fkey(full_name, phone, allergies_note)'
        )
        .eq('staff_id', user.id)
        .order('dtstart', { ascending: false })
        .limit(30),
      supabase.from('inventory_items').select('id, name, unit, stock_qty').eq('is_active', true).order('name'),
      supabase.from('service_materials').select('service_id, inventory_item_id, default_qty'),
    ]);

    setBookings((bRes.data as unknown as StaffBooking[]) ?? []);
    setInventory((iRes.data as InventoryOption[]) ?? []);
    setDefaults((mRes.data as MaterialDefault[]) ?? []);
  };

  useEffect(() => {
    loadData();
  }, []);

  const flash = (type: 'ok' | 'err', text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 5000);
  };

  const startService = async (id: string) => {
    const { error } = await supabase
      .from('bookings')
      .update({ status: 'IN_PROGRESS', actual_start_at: new Date().toISOString() })
      .eq('id', id);
    if (error) return flash('err', error.message);
    flash('ok', 'เริ่มให้บริการแล้ว');
    loadData();
  };

  const openCompleteModal = (b: StaffBooking) => {
    setActiveCompleteId(b.id);
    setStaffNote('');
    const initQty: Record<string, number> = {};
    for (const m of defaults.filter((d) => d.service_id === b.service_id)) {
      initQty[m.inventory_item_id] = Number(m.default_qty);
    }
    setMaterialQty(initQty);
  };

  const handleComplete = async (bookingId: string) => {
    const materialsPayload = Object.entries(materialQty)
      .filter(([, qty]) => Number(qty) > 0)
      .map(([item_id, qty]) => ({ item_id, qty: Number(qty) }));

    const { error } = await supabase.rpc('complete_booking_atomic', {
      p_booking_id: bookingId,
      p_materials: materialsPayload,
      p_staff_note: staffNote || null,
    });

    if (error) return flash('err', error.message);
    setActiveCompleteId(null);
    flash('ok', 'ปิดงานเรียบร้อย! ระบบตัดสต็อกและคืนช่องเวลาว่างที่เหลือให้แล้ว');
    loadData();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">รายการคิวที่ได้รับมอบหมาย</h1>
        <p className="text-sm text-stone-500">
          กดจบงานเมื่อทำผมเสร็จ — ระบบจะตัดสต็อกอัตโนมัติและคืนช่องเวลาว่างหากเสร็จเร็วกว่ากำหนด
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

      <div className="space-y-3">
        {bookings.length === 0 ? (
          <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-400">
            ยังไม่มีคิวที่ได้รับมอบหมาย
          </div>
        ) : (
          bookings.map((b) => {
            const clientName = b.customer?.full_name ?? b.walkin_customer_name ?? 'ลูกค้า Walk-in';
            const allergy = b.customer?.allergies_note;
            const isOpenComplete = activeCompleteId === b.id;

            return (
              <div key={b.id} className="rounded-xl border border-stone-200 bg-white p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-amber-900">{b.booking_code}</span>
                      <span className="rounded bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-700">
                        {b.status}
                      </span>
                      <span className="rounded bg-sky-50 px-2 py-0.5 text-xs text-sky-800">
                        {b.source}
                      </span>
                    </div>
                    <h2 className="mt-1 flex items-center gap-2 text-lg font-bold text-stone-900">
                      <Scissors className="h-4 w-4 text-amber-800" />
                      {b.services?.name} ({b.service_tiers?.name} · {b.service_tiers?.duration_min} น.)
                    </h2>
                    <p className="text-sm text-stone-600">
                      ลูกค้า: <strong>{clientName}</strong> ·{' '}
                      {new Date(b.dtstart).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })}
                    </p>
                    {b.location_type === 'ON_SITE' && (
                      <p className="text-xs text-amber-900">งานนอกสถานที่: {b.location_address}</p>
                    )}
                    {allergy && (
                      <p className="mt-1 text-xs font-semibold text-red-600">⚠ แจ้งเตือนลูกค้า: {allergy}</p>
                    )}
                  </div>

                  <div className="flex gap-2">
                    {b.status === 'CONFIRMED' && (
                      <button
                        onClick={() => startService(b.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-800"
                      >
                        <Play className="h-3.5 w-3.5" /> เริ่มทำ
                      </button>
                    )}
                    {(b.status === 'CONFIRMED' || b.status === 'IN_PROGRESS') && (
                      <button
                        onClick={() => (isOpenComplete ? setActiveCompleteId(null) : openCompleteModal(b))}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> เสร็จสิ้นบริการ
                      </button>
                    )}
                  </div>
                </div>

                {isOpenComplete && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-950">
                      <PackageCheck className="h-4 w-4" /> ยืนยันการใช้สินค้า/วัตถุดิบเพื่อตัดสต็อก
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {inventory.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between rounded bg-white px-3 py-2 text-xs border border-stone-200"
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
                      placeholder="บันทึกหลังทำผม (เช่น เสร็จเร็วกว่ากำหนด 20 นาที)"
                      value={staffNote}
                      onChange={(e) => setStaffNote(e.target.value)}
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => setActiveCompleteId(null)}
                        className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                      >
                        ยกเลิก
                      </button>
                      <button
                        onClick={() => handleComplete(b.id)}
                        className="rounded-lg bg-emerald-800 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900"
                      >
                        ยืนยันปิดงาน & ตัดสต็อก
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}