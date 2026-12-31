'use client';

import { useEffect, useState } from 'react';
import { Calendar, Clock, Scissors, MapPin, Download, CheckCircle2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface ServiceTier {
  id: string;
  name: string;
  duration_min: number;
  price: number;
}

interface ServiceItem {
  id: string;
  name: string;
  category: string;
  duration_display: string;
  allow_onsite: boolean;
  service_tiers: ServiceTier[];
}

interface StaffItem {
  id: string;
  full_name: string;
  nickname: string | null;
  specialty: string | null;
}

interface SlotItem {
  startIso: string;
  label: string;
  endLabel: string;
  available: boolean;
  reason?: string;
}

export default function CustomerBookingPage() {
  const supabase = createClient();
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [staffList, setStaffList] = useState<StaffItem[]>([]);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [selectedTierId, setSelectedTierId] = useState('');
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [locationType, setLocationType] = useState<'IN_SHOP' | 'ON_SITE'>('IN_SHOP');
  const [locationAddress, setLocationAddress] = useState('');
  const [eventType, setEventType] = useState('');
  const [note, setNote] = useState('');

  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [slotReason, setSlotReason] = useState<string | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdBooking, setCreatedBooking] = useState<{
    id: string;
    booking_code: string;
    status: string;
    dtstart: string;
  } | null>(null);

  useEffect(() => {
    (async () => {
      const [sRes, stRes] = await Promise.all([
        supabase
          .from('services')
          .select('id, name, category, duration_display, allow_onsite, service_tiers(id, name, duration_min, price)')
          .eq('is_active', true)
          .order('sort_order'),
        supabase.rpc('get_bookable_staff'),
      ]);
      const svcList = (sRes.data as ServiceItem[]) ?? [];
      setServices(svcList);
      if (svcList[0]) {
        setSelectedServiceId(svcList[0].id);
        setSelectedTierId(svcList[0].service_tiers[0]?.id ?? '');
      }
      const stList = (stRes.data as StaffItem[]) ?? [];
      setStaffList(stList);
      if (stList[0]) setSelectedStaffId(stList[0].id);
    })();
  }, []);

  const currentService = services.find((s) => s.id === selectedServiceId);
  const currentTier = currentService?.service_tiers.find((t) => t.id === selectedTierId);

  useEffect(() => {
    if (!selectedStaffId || !date || !selectedTierId) return;
    setLoadingSlots(true);
    setSelectedSlot('');
    setSlotReason(null);
    fetch(
      `/api/availability?staffId=${encodeURIComponent(selectedStaffId)}&date=${encodeURIComponent(date)}&tierId=${encodeURIComponent(selectedTierId)}&locationType=${locationType}`
    )
      .then((r) => r.json())
      .then((d) => {
        setSlots(d.slots ?? []);
        setSlotReason(d.reason ?? null);
      })
      .finally(() => setLoadingSlots(false));
  }, [selectedStaffId, date, selectedTierId, locationType]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedSlot) {
      setError('กรุณาเลือกช่วงเวลาว่างที่ต้องการ');
      return;
    }

    setSubmitting(true);
    const { data, error: rpcError } = await supabase.rpc('create_booking_atomic', {
      p_staff_id: selectedStaffId,
      p_service_tier_id: selectedTierId,
      p_dtstart: selectedSlot,
      p_source: 'ONLINE',
      p_location_type: locationType,
      p_location_address: locationType === 'ON_SITE' ? locationAddress : null,
      p_event_type: locationType === 'ON_SITE' ? eventType : null,
      p_customer_note: note || null,
    });
    setSubmitting(false);

    if (rpcError || !data) {
      setError(rpcError?.message ?? 'ไม่สามารถจองคิวได้ กรุณาลองใหม่');
      return;
    }

    setCreatedBooking({
      id: data.id,
      booking_code: data.booking_code,
      status: data.status,
      dtstart: data.dtstart,
    });
  };

  if (createdBooking) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
        <h1 className="mt-3 text-xl font-bold text-stone-900">จองคิวสำเร็จ!</h1>
        <p className="mt-1 text-sm text-stone-600">
          รหัสการจอง: <strong className="font-mono text-amber-900">{createdBooking.booking_code}</strong>
        </p>
        <p className="mt-1 text-xs text-stone-500">
          สถานะ: {createdBooking.status === 'PENDING' ? 'รอร้านอนุมัติ (งานนอกสถานที่)' : 'ยืนยันคิวแล้ว'}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <a
            href={`/api/calendar-ics?bookingId=${createdBooking.id}`}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-900 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800"
          >
            <Download className="h-4 w-4" /> เพิ่มลงปฏิทิน (.ics)
          </a>
          <button
            onClick={() => {
              setCreatedBooking(null);
              setSelectedSlot('');
            }}
            className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100"
          >
            จองคิวเพิ่ม
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">จองคิวบริการออนไลน์</h1>
        <p className="text-sm text-stone-500">
          ร้านเปิดให้บริการทุกวัน 10:00 – 22:00 น. (คำนวณเวลาว่างมาตรฐาน RFC 5545 VFREEBUSY)
        </p>
      </div>

      <form onSubmit={handleBook} className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          {/* 1. บริการและระดับ */}
          <div className="rounded-xl border border-stone-200 bg-white p-5 space-y-3">
            <h2 className="flex items-center gap-2 font-semibold text-stone-900">
              <Scissors className="h-4 w-4 text-amber-800" /> 1. เลือกบริการและช่าง
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              <select
                value={selectedServiceId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedServiceId(id);
                  const svc = services.find((s) => s.id === id);
                  setSelectedTierId(svc?.service_tiers[0]?.id ?? '');
                  if (!svc?.allow_onsite) setLocationType('IN_SHOP');
                }}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.duration_display})
                  </option>
                ))}
              </select>

              <select
                value={selectedTierId}
                onChange={(e) => setSelectedTierId(e.target.value)}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                {(currentService?.service_tiers ?? []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} — {Number(t.price).toLocaleString()} บาท ({t.duration_min} นาที)
                  </option>
                ))}
              </select>

              <select
                value={selectedStaffId}
                onChange={(e) => setSelectedStaffId(e.target.value)}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              >
                {staffList.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.full_name} {st.nickname ? `(${st.nickname})` : ''}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={date}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setDate(e.target.value)}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            {currentService?.allow_onsite && (
              <div className="space-y-3 rounded-lg bg-amber-50 p-3">
                <div className="flex flex-wrap items-center gap-4 text-sm font-medium text-amber-900">
                  <MapPin className="h-4 w-4" />
                  <label className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      checked={locationType === 'IN_SHOP'}
                      onChange={() => setLocationType('IN_SHOP')}
                    />
                    ใช้บริการในร้าน
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      checked={locationType === 'ON_SITE'}
                      onChange={() => setLocationType('ON_SITE')}
                    />
                    รับงานนอกสถานที่ (บวกเวลาเดินทางไป-กลับ)
                  </label>
                </div>
                {locationType === 'ON_SITE' && (
                  <div className="grid gap-2 md:grid-cols-2">
                    <input
                      required
                      placeholder="ประเภทงาน เช่น รับปริญญา / งานแต่ง"
                      value={eventType}
                      onChange={(e) => setEventType(e.target.value)}
                      className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
                    />
                    <input
                      required
                      placeholder="ที่อยู่ / สถานที่นัดหมาย *"
                      value={locationAddress}
                      onChange={(e) => setLocationAddress(e.target.value)}
                      className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. เลือกช่วงเวลาว่าง */}
          <div className="rounded-xl border border-stone-200 bg-white p-5">
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-stone-900">
              <Clock className="h-4 w-4 text-amber-800" /> 2. เลือกช่วงเวลาที่ว่าง ({date})
            </h2>
            {loadingSlots ? (
              <p className="text-sm text-stone-400">กำลังคำนวณช่วงเวลาว่าง...</p>
            ) : slotReason ? (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{slotReason}</p>
            ) : slots.length === 0 ? (
              <p className="text-sm text-stone-400">ไม่มีช่วงเวลาที่เปิดรับสำหรับบริการนี้ในวันที่เลือก</p>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
                {slots.map((slot) => (
                  <button
                    key={slot.startIso}
                    type="button"
                    disabled={!slot.available}
                    onClick={() => setSelectedSlot(slot.startIso)}
                    title={slot.reason ?? `ว่าง ${slot.label}-${slot.endLabel}`}
                    className={`rounded-lg border px-2 py-2 text-center text-xs font-semibold transition ${
                      selectedSlot === slot.startIso
                        ? 'border-amber-900 bg-amber-900 text-white'
                        : slot.available
                          ? 'border-stone-300 bg-white text-stone-800 hover:border-amber-700'
                          : 'cursor-not-allowed border-stone-100 bg-stone-100 text-stone-400 line-through'
                    }`}
                  >
                    {slot.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <input
            placeholder="หมายเหตุเพิ่มเติมถึงช่าง (ถ้ามี)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
          />
        </div>

        {/* สรุปการจอง */}
        <div className="h-fit rounded-xl border border-stone-200 bg-white p-5 space-y-3">
          <h2 className="flex items-center gap-2 font-bold text-stone-900">
            <Calendar className="h-4 w-4 text-amber-800" /> สรุปรายการจอง
          </h2>
          <div className="space-y-1.5 text-sm text-stone-700">
            <p><strong>บริการ:</strong> {currentService?.name ?? '-'}</p>
            <p><strong>ตัวเลือก:</strong> {currentTier?.name ?? '-'}</p>
            <p><strong>ระยะเวลา:</strong> {currentTier?.duration_min ?? 0} นาที</p>
            <p><strong>ราคาโดยประมาณ:</strong> {Number(currentTier?.price ?? 0).toLocaleString()} บาท</p>
            <p><strong>วันที่:</strong> {date}</p>
            <p>
              <strong>เวลาที่เลือก:</strong>{' '}
              {slots.find((s) => s.startIso === selectedSlot)?.label ?? 'ยังไม่ได้เลือก'}
            </p>
          </div>
          <button
            type="submit"
            disabled={submitting || !selectedSlot}
            className="w-full rounded-lg bg-amber-900 py-2.5 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
          >
            {submitting ? 'กำลังบันทึกคิว...' : 'ยืนยันการจองคิว'}
          </button>
        </div>
      </form>
    </div>
  );
}