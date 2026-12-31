import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  Clock,
  MapPin,
  MessageCircle,
  Phone,
  Scissors,
  Sparkles,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { SHOP_CONFIG } from '@/lib/constants/shop';

interface ServiceTierRow {
  id: string;
  name: string;
  duration_min: number;
  price: number | string;
  is_active: boolean;
  sort_order: number;
}

interface ServiceRow {
  id: string;
  code: string;
  name: string;
  category: string;
  description: string | null;
  duration_display: string;
  allow_onsite: boolean;
  buffer_after_min: number;
  travel_before_min: number;
  travel_after_min: number;
  sort_order: number;
  service_tiers: ServiceTierRow[] | null;
}

function formatPrice(value: number | string): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return '-';
  return num.toLocaleString('th-TH', {
    minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export default async function ServicesPage() {
  const supabase = await createClient();

  const [settingsRes, servicesRes] = await Promise.all([
    supabase
      .from('shop_settings')
      .select('shop_name, tagline, open_time, close_time, phone, line_id, address')
      .eq('id', 1)
      .maybeSingle(),
    supabase
      .from('services')
      .select(
        'id, code, name, category, description, duration_display, allow_onsite, buffer_after_min, travel_before_min, travel_after_min, sort_order, service_tiers(id, name, duration_min, price, is_active, sort_order)'
      )
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
  ]);

  const settings = settingsRes.data;
  const shopName = settings?.shop_name ?? SHOP_CONFIG.name;
  const openTime = settings?.open_time ? String(settings.open_time).slice(0, 5) : SHOP_CONFIG.openTime;
  const closeTime = settings?.close_time ? String(settings.close_time).slice(0, 5) : SHOP_CONFIG.closeTime;

  const services = ((servicesRes.data as unknown as ServiceRow[]) ?? []).map((svc) => ({
    ...svc,
    tiers: (svc.service_tiers ?? [])
      .filter((t) => t.is_active)
      .sort((a, b) => a.sort_order - b.sort_order || Number(a.price) - Number(b.price)),
  }));

  const categories = Array.from(new Set(services.map((s) => s.category)));

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-900 text-white">
              <Scissors className="h-4 w-4" />
            </span>
            <span className="text-sm font-bold tracking-tight text-amber-950 sm:text-base">
              {shopName}
            </span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/"
              className="hidden items-center gap-1 rounded-lg px-3 py-2 text-sm text-stone-600 transition hover:bg-stone-100 sm:inline-flex"
            >
              <ArrowLeft className="h-4 w-4" />
              หน้าแรก
            </Link>
            <Link
              href="/login"
              className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-700 transition hover:bg-stone-100 sm:px-4 sm:py-2"
            >
              เข้าสู่ระบบ
            </Link>
            <Link
              href="/booking"
              className="rounded-lg bg-amber-900 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-amber-800 sm:px-4 sm:py-2"
            >
              จองคิวเลย
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6 sm:py-14">
        {/* Intro */}
        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-2xl space-y-2.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900">
                <Sparkles className="h-3.5 w-3.5" />
                บริการทั้งหมด {services.length} รายการ
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
                รายการบริการและอัตราค่าบริการ
              </h1>
              <p className="text-sm leading-relaxed text-stone-600 sm:text-base">
                {settings?.tagline ?? SHOP_CONFIG.tagline}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs text-stone-600 sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-amber-800" />
                  เปิดบริการ {openTime} – {closeTime} น.
                </span>
                {settings?.phone && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-4 w-4 text-amber-800" />
                    {settings.phone}
                  </span>
                )}
                {settings?.line_id && (
                  <span className="inline-flex items-center gap-1.5">
                    <MessageCircle className="h-4 w-4 text-amber-800" />
                    LINE: {settings.line_id}
                  </span>
                )}
              </div>
            </div>

            <Link
              href="/booking"
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-amber-800"
            >
              <CalendarCheck className="h-4 w-4" />
              เลือกบริการและจองคิว
            </Link>
          </div>
        </section>

        {servicesRes.error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            ไม่สามารถโหลดข้อมูลบริการได้ในขณะนี้: {servicesRes.error.message}
          </div>
        )}

        {!servicesRes.error && services.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
            ยังไม่มีรายการบริการที่เปิดให้บริการในขณะนี้
          </div>
        ) : (
          categories.map((category) => {
            const items = services.filter((s) => s.category === category);
            return (
              <section key={category} className="space-y-4">
                <div className="flex items-center justify-between border-b border-stone-200 pb-2">
                  <h2 className="text-lg font-bold text-stone-900 sm:text-xl">{category}</h2>
                  <span className="text-xs text-stone-500">{items.length} บริการ</span>
                </div>

                <div className="grid gap-5 md:grid-cols-2">
                  {items.map((svc) => (
                    <article
                      key={svc.id}
                      className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 shadow-sm transition hover:border-amber-200"
                    >
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <span className="font-mono text-[11px] font-semibold text-stone-400">
                              {svc.code}
                            </span>
                            <h3 className="text-lg font-bold text-stone-900">{svc.name}</h3>
                          </div>
                          {svc.allow_onsite && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-900">
                              <MapPin className="h-3 w-3" />
                              รองรับนอกสถานที่
                            </span>
                          )}
                        </div>

                        {svc.description && (
                          <p className="text-sm leading-relaxed text-stone-600">{svc.description}</p>
                        )}

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-500">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-amber-800" />
                            ใช้เวลาประมาณ: <strong className="text-stone-700">{svc.duration_display}</strong>
                          </span>
                          <span>เวลาพักเตรียมคิว: {svc.buffer_after_min} นาที</span>
                          {svc.allow_onsite && (
                            <span>
                              เดินทางนอกสถานที่: ก่อน {svc.travel_before_min} / หลัง {svc.travel_after_min} นาที
                            </span>
                          )}
                        </div>

                        {svc.tiers.length > 0 ? (
                          <div className="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-stone-50/70">
                            {svc.tiers.map((tier) => (
                              <div
                                key={tier.id}
                                className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                              >
                                <div>
                                  <div className="font-medium text-stone-800">{tier.name}</div>
                                  <div className="text-xs text-stone-500">{tier.duration_min} นาที</div>
                                </div>
                                <div className="shrink-0 font-semibold text-amber-900">
                                  {formatPrice(tier.price)} บาท
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-500">
                            ติดต่อร้านเพื่อสอบถามราคาเพิ่มเติม
                          </p>
                        )}
                      </div>

                      <div className="mt-4 pt-3">
                        <Link
                          href="/booking"
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-900 px-4 py-2 text-sm font-semibold text-amber-900 transition hover:bg-amber-900 hover:text-white"
                        >
                          จองบริการนี้
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            );
          })
        )}

        {settings?.address && (
          <section className="rounded-2xl border border-stone-200 bg-white p-5 text-sm text-stone-600">
            <span className="inline-flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" />
              <span>
                <strong className="text-stone-900">ที่ตั้งร้าน:</strong> {settings.address}
              </span>
            </span>
          </section>
        )}
      </main>

      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-center text-xs text-stone-500 sm:flex-row sm:px-6 sm:text-sm">
          <p>© 2026 {shopName}</p>
          <p>
            เวลาทำการ {openTime} – {closeTime} น.
          </p>
        </div>
      </footer>
    </div>
  );
}