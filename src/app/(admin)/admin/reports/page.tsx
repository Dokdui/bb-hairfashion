'use client';

import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { createClient } from '@/lib/supabase/client';
import { getSatisfactionLabel } from '@/lib/constants/shop';

interface ReportBooking {
  source: 'ONLINE' | 'WALK_IN';
  status: string;
  price_snapshot: number;
  services: { name: string } | null;
}

export default function AdminReportsPage() {
  const supabase = createClient();
  const [bookings, setBookings] = useState<ReportBooking[]>([]);
  const [avgReview, setAvgReview] = useState<number>(0);
  const [reviewCount, setReviewCount] = useState<number>(0);

  useEffect(() => {
    (async () => {
      const [bRes, rRes] = await Promise.all([
        supabase.from('bookings').select('source, status, price_snapshot, services(name)'),
        supabase.from('reviews').select('avg_score'),
      ]);
      const bList = (bRes.data as unknown as ReportBooking[]) ?? [];
      setBookings(bList);

      const rList = (rRes.data as { avg_score: number }[]) ?? [];
      setReviewCount(rList.length);
      if (rList.length > 0) {
        const sum = rList.reduce((acc, r) => acc + Number(r.avg_score), 0);
        setAvgReview(sum / rList.length);
      }
    })();
  }, []);

  const activeBookings = bookings.filter((b) => b.status !== 'CANCELLED' && b.status !== 'REJECTED');
  const completedBookings = bookings.filter((b) => b.status === 'COMPLETED');
  const onlineCount = activeBookings.filter((b) => b.source === 'ONLINE').length;
  const walkInCount = activeBookings.filter((b) => b.source === 'WALK_IN').length;
  const totalRevenue = completedBookings.reduce((sum, b) => sum + Number(b.price_snapshot), 0);

  const byServiceMap = new Map<string, { name: string; count: number; revenue: number }>();
  for (const b of activeBookings) {
    const name = b.services?.name ?? 'อื่นๆ';
    const cur = byServiceMap.get(name) ?? { name, count: 0, revenue: 0 };
    cur.count += 1;
    if (b.status === 'COMPLETED') cur.revenue += Number(b.price_snapshot);
    byServiceMap.set(name, cur);
  }
  const chartData = Array.from(byServiceMap.values());

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">รายงานสรุปการจองและผู้ใช้บริการ</h1>
        <p className="text-sm text-stone-500">
          สรุปจำนวนคิว ออนไลน์ vs Walk-in ยอดรวมบริการที่เสร็จสิ้น และความพึงพอใจ 5 ระดับ
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="text-xs text-stone-500">คิวทั้งหมด (ไม่รวมยกเลิก)</p>
          <p className="mt-1 text-2xl font-bold text-stone-900">{activeBookings.length}</p>
          <p className="text-xs text-stone-500">
            ออนไลน์ {onlineCount} · Walk-in {walkInCount}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="text-xs text-stone-500">เสร็จสิ้นบริการแล้ว</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{completedBookings.length}</p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="text-xs text-stone-500">ยอดรวมบริการที่เสร็จสิ้น</p>
          <p className="mt-1 text-2xl font-bold text-amber-900">
            {totalRevenue.toLocaleString()} บาท
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="text-xs text-stone-500">ความพึงพอใจเฉลี่ย ({reviewCount} รีวิว)</p>
          <p className="mt-1 text-2xl font-bold text-stone-900">
            {reviewCount > 0 ? avgReview.toFixed(2) : '-'}
          </p>
          <p className="text-xs font-semibold text-amber-900">
            {reviewCount > 0 ? getSatisfactionLabel(avgReview) : 'ยังไม่มีคะแนน'}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="mb-4 font-semibold text-stone-900">จำนวนคิวแยกตามประเภทบริการ</h2>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="count" name="จำนวนคิว" fill="#78350f" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}