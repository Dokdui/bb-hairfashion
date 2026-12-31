'use client';

import { useEffect, useState } from 'react';
import { Star, Download, XCircle, CalendarClock } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getSatisfactionLabel } from '@/lib/constants/shop';

interface CustomerBooking {
  id: string;
  booking_code: string;
  dtstart: string;
  dtend: string;
  status: string;
  price_snapshot: number;
  staff_id: string;
  services: { name: string } | null;
  service_tiers: { name: string; duration_min: number } | null;
  staff: { full_name: string } | null;
  reviews: { id: string; avg_score: number; comment: string | null }[];
}

export default function MyBookingsPage() {
  const supabase = createClient();
  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [scores, setScores] = useState({
    quality: 5,
    punctuality: 5,
    cleanliness: 5,
    service: 5,
    comment: '',
  });
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadBookings = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from('bookings')
      .select(
        'id, booking_code, dtstart, dtend, status, price_snapshot, staff_id, services(name), service_tiers(name, duration_min), staff:profiles!bookings_staff_id_fkey(full_name), reviews(id, avg_score, comment)'
      )
      .eq('customer_id', user.id)
      .order('dtstart', { ascending: false });

    setBookings((data as unknown as CustomerBooking[]) ?? []);
  };

  useEffect(() => {
    loadBookings();
  }, []);

  const flash = (type: 'ok' | 'err', text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
  };

  const cancelBooking = async (b: CustomerBooking) => {
    const hoursLeft = (new Date(b.dtstart).getTime() - Date.now()) / 3_600_000;
    if (hoursLeft < 2) {
      return flash('err', 'ยกเลิกหรือเลื่อนคิวออนไลน์ได้ล่วงหน้าอย่างน้อย 2 ชั่วโมง หากฉุกเฉินกรุณาโทรหาร้าน');
    }
    const { error } = await supabase.from('bookings').update({ status: 'CANCELLED' }).eq('id', b.id);
    if (error) return flash('err', error.message);
    flash('ok', `ยกเลิกคิว ${b.booking_code} เรียบร้อย`);
    loadBookings();
  };

  const submitReview = async (b: CustomerBooking) => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase.from('reviews').insert({
      booking_id: b.id,
      customer_id: user.id,
      staff_id: b.staff_id,
      score_quality: scores.quality,
      score_punctuality: scores.punctuality,
      score_cleanliness: scores.cleanliness,
      score_service: scores.service,
      comment: scores.comment.trim() || null,
    });
    if (error) return flash('err', error.message);
    setReviewingId(null);
    flash('ok', 'ขอบคุณสำหรับคะแนนความพึงพอใจครับ!');
    loadBookings();
  };

  const previewAvg =
    (scores.quality + scores.punctuality + scores.cleanliness + scores.service) / 4;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">ประวัติการจองบริการของฉัน</h1>
        <p className="text-sm text-stone-500">
          ตรวจสอบสถานะคิว ดาวน์โหลดไฟล์ .ics และให้คะแนนความพึงพอใจหลังใช้บริการเสร็จสิ้น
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
            คุณยังไม่เคยจองคิวกับทางร้าน
          </div>
        ) : (
          bookings.map((b) => {
            const existingReview = b.reviews?.[0];
            const canReview = b.status === 'COMPLETED' && !existingReview;
            const canCancel = b.status === 'CONFIRMED' || b.status === 'PENDING';

            return (
              <div key={b.id} className="rounded-xl border border-stone-200 bg-white p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-amber-900">{b.booking_code}</span>
                      <span className="rounded bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-700">
                        {b.status}
                      </span>
                    </div>
                    <h2 className="mt-1 text-lg font-bold text-stone-900">
                      {b.services?.name} ({b.service_tiers?.name})
                    </h2>
                    <p className="text-sm text-stone-600">
                      ช่าง: {b.staff?.full_name ?? '-'} ·{' '}
                      {new Date(b.dtstart).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })} ·{' '}
                      {Number(b.price_snapshot).toLocaleString()} บาท
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`/api/calendar-ics?bookingId=${b.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium hover:bg-stone-100"
                    >
                      <Download className="h-3.5 w-3.5" /> .ics
                    </a>
                    {canCancel && (
                      <button
                        onClick={() => cancelBooking(b)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        <XCircle className="h-3.5 w-3.5" /> ยกเลิกคิว
                      </button>
                    )}
                    {canReview && (
                      <button
                        onClick={() => setReviewingId(reviewingId === b.id ? null : b.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
                      >
                        <Star className="h-3.5 w-3.5" /> ให้คะแนนความพึงพอใจ
                      </button>
                    )}
                  </div>
                </div>

                {existingReview && (
                  <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-950">
                    ประเมินแล้ว: <strong>{Number(existingReview.avg_score).toFixed(2)} / 5.00</strong> (
                    {getSatisfactionLabel(Number(existingReview.avg_score))})
                    {existingReview.comment ? ` — "${existingReview.comment}"` : ''}
                  </div>
                )}

                {reviewingId === b.id && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-4 space-y-3">
                    <div className="flex items-center justify-between text-sm font-semibold text-amber-950">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarClock className="h-4 w-4" /> แบบประเมินความพึงพอใจ (1–5 คะแนน)
                      </span>
                      <span>
                        เฉลี่ย {previewAvg.toFixed(2)} ({getSatisfactionLabel(previewAvg)})
                      </span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                      {(
                        [
                          ['quality', 'ฝีมือ/ผลลัพธ์ทรงผม'],
                          ['punctuality', 'ความตรงต่อเวลา'],
                          ['cleanliness', 'ความสะอาดของร้าน'],
                          ['service', 'การบริการของช่าง'],
                        ] as const
                      ).map(([key, label]) => (
                        <label key={key} className="block space-y-1">
                          <span className="font-medium text-stone-700">{label}</span>
                          <select
                            value={scores[key]}
                            onChange={(e) => setScores({ ...scores, [key]: Number(e.target.value) })}
                            className="w-full rounded border border-stone-300 bg-white px-2 py-1.5"
                          >
                            {[5, 4, 3, 2, 1].map((n) => (
                              <option key={n} value={n}>
                                {n} คะแนน
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                    <input
                      placeholder="ข้อเสนอแนะเพิ่มเติม (ถ้ามี)"
                      value={scores.comment}
                      onChange={(e) => setScores({ ...scores, comment: e.target.value })}
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                    />
                    <button
                      onClick={() => submitReview(b)}
                      className="rounded-lg bg-amber-900 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800"
                    >
                      ส่งคะแนนประเมิน
                    </button>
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