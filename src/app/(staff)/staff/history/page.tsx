'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  History,
  MessageSquareQuote,
  RefreshCw,
  Scissors,
  Search,
  Star,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getSatisfactionLabel, SHOP_CONFIG } from '@/lib/constants/shop';

const STATUS_META: Record<string, { label: string; className: string }> = {
  COMPLETED: { label: 'เสร็จสิ้น', className: 'bg-emerald-100 text-emerald-900 border-emerald-200' },
  CANCELLED: { label: 'ยกเลิก', className: 'bg-stone-100 text-stone-600 border-stone-200' },
  NO_SHOW: { label: 'ไม่มาตามนัด', className: 'bg-orange-100 text-orange-900 border-orange-200' },
  REJECTED: { label: 'ปฏิเสธ', className: 'bg-red-100 text-red-800 border-red-200' },
};

type StatusFilter = 'ALL' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW' | 'REJECTED';

interface BookableStaff {
  id: string;
  full_name: string;
  nickname: string | null;
}

interface HistoryBooking {
  id: string;
  booking_code: string;
  source: 'ONLINE' | 'WALK_IN';
  location_type: 'IN_SHOP' | 'ON_SITE';
  location_address: string | null;
  event_type: string | null;
  walkin_customer_name: string | null;
  price_snapshot: number | string;
  duration_min_snapshot: number;
  dtstart: string;
  dtend: string;
  actual_start_at: string | null;
  actual_end_at: string | null;
  status: string;
  staff_note: string | null;
  services: { name: string } | { name: string }[] | null;
  service_tiers: { name: string; duration_min: number } | { name: string; duration_min: number }[] | null;
  customer:
    | { full_name: string; phone: string | null }
    | { full_name: string; phone: string | null }[]
    | null;
}

interface ReviewRow {
  id: string;
  booking_id: string;
  score_quality: number;
  score_punctuality: number;
  score_cleanliness: number;
  score_service: number;
  avg_score: number | string;
  comment: string | null;
  created_at: string;
}

function pickOne<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

function getBangkokMonthStr(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SHOP_CONFIG.timezone,
    year: 'numeric',
    month: '2-digit',
  }).format(new Date(iso));
}

function formatDateTimeTH(iso: string): string {
  return new Date(iso).toLocaleString('th-TH', {
    timeZone: SHOP_CONFIG.timezone,
    dateStyle: 'medium',
    timeStyle: 'short',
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

export default function StaffHistoryPage() {
  const supabase = useMemo(() => createClient(), []);

  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [staffOptions, setStaffOptions] = useState<BookableStaff[]>([]);

  const [bookings, setBookings] = useState<HistoryBooking[]>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [monthFilter, setMonthFilter] = useState('');
  const [query, setQuery] = useState('');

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

    const loadHistory = async () => {
      setLoading(true);
      setErrorMsg(null);

      const [bookRes, revRes] = await Promise.all([
        supabase
          .from('bookings')
          .select(
            'id, booking_code, source, location_type, location_address, event_type, walkin_customer_name, price_snapshot, duration_min_snapshot, dtstart, dtend, actual_start_at, actual_end_at, status, staff_note, services(name), service_tiers(name, duration_min), customer:profiles!bookings_customer_id_fkey(full_name, phone)'
          )
          .eq('staff_id', selectedStaffId)
          .in('status', ['COMPLETED', 'CANCELLED', 'NO_SHOW', 'REJECTED'])
          .order('dtstart', { ascending: false })
          .limit(200),
        supabase
          .from('reviews')
          .select(
            'id, booking_id, score_quality, score_punctuality, score_cleanliness, score_service, avg_score, comment, created_at'
          )
          .eq('staff_id', selectedStaffId)
          .order('created_at', { ascending: false }),
      ]);

      if (cancelled) return;

      const firstErr = bookRes.error ?? revRes.error;
      if (firstErr) {
        setErrorMsg(firstErr.message);
      }

      setBookings((bookRes.data as unknown as HistoryBooking[]) ?? []);
      setReviews((revRes.data as ReviewRow[]) ?? []);
      setLoading(false);
    };

    loadHistory();
    return () => {
      cancelled = true;
    };
  }, [selectedStaffId, refreshKey, supabase]);

  const reviewByBookingId = useMemo(() => {
    const map = new Map<string, ReviewRow>();
    for (const r of reviews) {
      map.set(r.booking_id, r);
    }
    return map;
  }, [reviews]);

  const filteredBookings = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (monthFilter && getBangkokMonthStr(b.dtstart) !== monthFilter) return false;
      if (q) {
        const svcName = pickOne(b.services)?.name ?? '';
        const clientName = pickOne(b.customer)?.full_name ?? b.walkin_customer_name ?? '';
        const hay = `${b.booking_code} ${clientName} ${svcName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, statusFilter, monthFilter, query]);

  const stats = useMemo(() => {
    const monthScoped = monthFilter
      ? bookings.filter((b) => getBangkokMonthStr(b.dtstart) === monthFilter)
      : bookings;

    const completed = monthScoped.filter((b) => b.status === 'COMPLETED');
    const cancelledCount = monthScoped.filter((b) => b.status !== 'COMPLETED').length;
    const revenue = completed.reduce((sum, b) => sum + Number(b.price_snapshot || 0), 0);

    const matchedReviews = completed
      .map((b) => reviewByBookingId.get(b.id))
      .filter((r): r is ReviewRow => Boolean(r));
    const avgScore =
      matchedReviews.length > 0
        ? matchedReviews.reduce((sum, r) => sum + Number(r.avg_score || 0), 0) / matchedReviews.length
        : 0;

    return {
      completedCount: completed.length,
      cancelledCount,
      revenue,
      reviewCount: matchedReviews.length,
      avgScore,
    };
  }, [bookings, monthFilter, reviewByBookingId]);

  const STATUS_TABS: { key: StatusFilter; label: string }[] = [
    { key: 'ALL', label: 'ทั้งหมด' },
    { key: 'COMPLETED', label: 'เสร็จสิ้น' },
    { key: 'CANCELLED', label: 'ยกเลิก' },
    { key: 'NO_SHOW', label: 'ไม่มาตามนัด' },
    { key: 'REJECTED', label: 'ปฏิเสธ' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-stone-900">
            <History className="h-6 w-6 text-amber-800" />
            ประวัติงานและคะแนนรีวิว
          </h1>
          <p className="text-sm text-stone-500">
            ดูประวัติการให้บริการย้อนหลัง ยอดรวมบริการที่จบงาน และผลการประเมินความพึงพอใจ 5 ระดับ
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

      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          โหลดข้อมูลไม่สำเร็จ: {errorMsg}
        </div>
      )}

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-stone-500">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            งานที่เสร็จสิ้น
          </p>
          <p className="mt-1 text-2xl font-bold text-stone-900">{stats.completedCount} งาน</p>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-stone-500">
            <Banknote className="h-4 w-4 text-amber-800" />
            ยอดรวมบริการที่ปิดงาน
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-900">{formatCurrency(stats.revenue)} บาท</p>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-stone-500">
            <Star className="h-4 w-4 text-amber-500" />
            คะแนนความพึงพอใจเฉลี่ย
          </p>
          <p className="mt-1 text-2xl font-bold text-stone-900">
            {stats.reviewCount > 0 ? stats.avgScore.toFixed(2) : '-'}
            {stats.reviewCount > 0 && (
              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                {getSatisfactionLabel(stats.avgScore)}
              </span>
            )}
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500">จาก {stats.reviewCount} รีวิว</p>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-stone-500">
            <AlertTriangle className="h-4 w-4 text-orange-600" />
            ยกเลิก / ไม่มา / ปฏิเสธ
          </p>
          <p className="mt-1 text-2xl font-bold text-stone-900">{stats.cancelledCount} คิว</p>
        </div>
      </div>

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

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm text-stone-800 outline-none"
          />
          {monthFilter && (
            <button
              type="button"
              onClick={() => setMonthFilter('')}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs text-stone-600 hover:bg-stone-100"
            >
              <XCircle className="h-3.5 w-3.5" />
              ล้างเดือน
            </button>
          )}

          <div className="relative flex-1 sm:w-56 sm:flex-none">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหารหัสคิว / ลูกค้า / บริการ"
              className="w-full rounded-lg border border-stone-300 py-1.5 pl-8 pr-3 text-sm outline-none focus:border-amber-800"
            />
          </div>
        </div>
      </div>

      {/* History List */}
      {loading ? (
        <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-400">
          กำลังโหลดประวัติงาน...
        </div>
      ) : filteredBookings.length === 0 ? (
        <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
          ไม่พบประวัติงานตามเงื่อนไขที่เลือก
        </div>
      ) : (
        <div className="space-y-3">
          {filteredBookings.map((b) => {
            const svc = pickOne(b.services);
            const tier = pickOne(b.service_tiers);
            const customer = pickOne(b.customer);
            const clientName = customer?.full_name ?? b.walkin_customer_name ?? 'ลูกค้า Walk-in';
            const review = reviewByBookingId.get(b.id);
            const statusInfo = STATUS_META[b.status] ?? {
              label: b.status,
              className: 'bg-stone-100 text-stone-700 border-stone-200',
            };

            return (
              <article
                key={b.id}
                className="rounded-xl border border-stone-200 bg-white p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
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
                      {b.location_type === 'ON_SITE' && (
                        <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] text-amber-900">
                          นอกสถานที่
                        </span>
                      )}
                    </div>

                    <h2 className="flex items-center gap-1.5 text-base font-bold text-stone-900">
                      <Scissors className="h-4 w-4 text-amber-800" />
                      {svc?.name ?? 'บริการ'}{' '}
                      {tier ? `(${tier.name} · ${b.duration_min_snapshot} น.)` : ''}
                    </h2>

                    <p className="text-sm text-stone-600">
                      ลูกค้า: <strong className="text-stone-900">{clientName}</strong> · นัดหมาย:{' '}
                      {formatDateTimeTH(b.dtstart)}
                    </p>

                    {b.actual_end_at && (
                      <p className="text-xs text-stone-500">
                        จบงานจริง: {formatDateTimeTH(b.actual_end_at)}
                      </p>
                    )}

                    {b.staff_note && (
                      <p className="text-xs text-stone-600">บันทึกช่าง: {b.staff_note}</p>
                    )}
                  </div>

                  <div className="text-right">
                    <p className="text-lg font-bold text-amber-900">
                      {formatCurrency(b.price_snapshot)} บาท
                    </p>
                    {review ? (
                      <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                        <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                        {Number(review.avg_score).toFixed(2)} ({getSatisfactionLabel(Number(review.avg_score))})
                      </span>
                    ) : (
                      b.status === 'COMPLETED' && (
                        <span className="mt-1 inline-block text-xs text-stone-400">
                          ยังไม่มีรีวิว
                        </span>
                      )
                    )}
                  </div>
                </div>

                {review && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3.5 space-y-2">
                    <div className="grid grid-cols-2 gap-2 text-xs text-stone-700 sm:grid-cols-4">
                      <div>
                        คุณภาพงาน: <strong className="text-stone-900">{review.score_quality}/5</strong>
                      </div>
                      <div>
                        ตรงต่อเวลา:{' '}
                        <strong className="text-stone-900">{review.score_punctuality}/5</strong>
                      </div>
                      <div>
                        ความสะอาด:{' '}
                        <strong className="text-stone-900">{review.score_cleanliness}/5</strong>
                      </div>
                      <div>
                        การบริการ: <strong className="text-stone-900">{review.score_service}/5</strong>
                      </div>
                    </div>
                    {review.comment && (
                      <p className="flex items-start gap-1.5 border-t border-amber-200/70 pt-2 text-xs text-stone-700">
                        <MessageSquareQuote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-800" />
                        <span>{review.comment}</span>
                      </p>
                    )}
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