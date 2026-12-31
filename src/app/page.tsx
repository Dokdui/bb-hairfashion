import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Clock,
  MapPin,
  Scissors,
  Sparkles,
  Star,
} from 'lucide-react';

const HIGHLIGHTS = [
  {
    icon: Sparkles,
    title: 'ครบ 10 บริการดูแลเส้นผมและความงาม',
    description: 'ครอบคลุมทั้งบริการภายในร้านและแพ็กเกจสำหรับงานนอกสถานที่ พร้อมระบุระยะเวลาใช้บริการชัดเจน',
  },
  {
    icon: CalendarCheck,
    title: 'เช็กคิวว่างและจองออนไลน์ทันที',
    description: 'ตรวจสอบช่วงเวลาว่างของช่างแบบเรียลไทม์ ลดปัญหาคิวชนระหว่างลูกค้าจองล่วงหน้าและ Walk-in',
  },
  {
    icon: MapPin,
    title: 'รองรับการนัดหมายนอกสถานที่',
    description: 'วางแผนคิวงานนอกสถานที่และส่งออกไฟล์ปฏิทิน (.ics) เพื่อบันทึกเวลานัดหมายลงมือถือได้สะดวก',
  },
  {
    icon: Star,
    title: 'ติดตามประวัติและให้คะแนนบริการ',
    description: 'ดูรายการจองย้อนหลังและประเมินความพึงพอใจ 5 ระดับหลังจบงานได้โดยตรงจากบัญชีของคุณ',
  },
];

const QUICK_STEPS = [
  'สมัครสมาชิกหรือเข้าสู่ระบบด้วยอีเมลของคุณ',
  'เลือกบริการ ช่างที่ต้องการ และช่วงเวลาที่ว่าง',
  'ยืนยันการจองพร้อมรับไฟล์ปฏิทิน (.ics) กันลืม',
  'เช็กสถานะคิวและประเมินความพึงพอใจหลังรับบริการ',
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-900 text-white">
              <Scissors className="h-4 w-4" />
            </span>
            <span className="text-sm font-bold tracking-tight text-amber-950 sm:text-base">
              B&amp;B Hairfashion cut &amp; Glow
            </span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/manual"
              className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-stone-600 transition hover:bg-stone-100 hover:text-stone-900 sm:inline-flex"
            >
              <BookOpen className="h-4 w-4" />
              คู่มือใช้งาน
            </Link>
            <Link
              href="/services"
              className="rounded-lg px-3 py-2 text-sm text-stone-600 transition hover:bg-stone-100 hover:text-stone-900"
            >
              บริการทั้งหมด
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

      <main>
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-4 py-1.5 text-xs font-medium text-amber-900 sm:text-sm">
              <Clock className="h-4 w-4" />
              เวลาทำการ 10:00 – 22:00 น.
            </div>

            <h1 className="text-3xl font-bold leading-tight tracking-tight text-stone-900 sm:text-5xl">
              จองคิวทำผมง่ายขึ้นที่{' '}
              <span className="text-amber-900">B&amp;B Hairfashion cut &amp; Glow</span>
            </h1>

            <p className="mt-5 text-base leading-relaxed text-stone-600 sm:text-lg">
              เลือกรับบริการได้ครบทั้ง 10 รายการ ทั้งในร้านและงานนอกสถานที่
              เช็กตารางเวลาว่างของช่างแบบเรียลไทม์ พร้อมระบบบันทึกคิวลงปฏิทินส่วนตัว
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/booking"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-900 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-800 sm:w-auto sm:text-base"
              >
                จองคิวออนไลน์
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/register"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-6 py-3.5 text-sm font-semibold text-stone-800 transition hover:bg-stone-100 sm:w-auto sm:text-base"
              >
                สมัครสมาชิกใหม่
              </Link>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-stone-600">
              <Link href="/my-bookings" className="underline-offset-4 hover:text-amber-900 hover:underline">
                ตรวจสอบคิวของฉัน
              </Link>
              <span className="text-stone-300">•</span>
              <Link href="/manual" className="underline-offset-4 hover:text-amber-900 hover:underline">
                ดูวิธีจองคิวและใช้งานระบบ
              </Link>
            </div>
          </div>
        </section>

        {/* Highlights */}
        <section className="border-y border-stone-200 bg-white py-14 sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-10 text-center">
              <h2 className="text-2xl font-bold text-stone-900 sm:text-3xl">
                จุดเด่นของระบบจองคิวร้านเรา
              </h2>
              <p className="mt-2 text-sm text-stone-600 sm:text-base">
                ออกแบบเพื่อลดการรอคิวหน้าร้านและจัดการตารางช่างอย่างแม่นยำ
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-stone-200 bg-stone-50/70 p-6 transition hover:border-amber-200 hover:bg-amber-50/30"
                  >
                    <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-amber-900 text-white">
                      <Icon className="h-5 w-5" />
                    </span>
                    <h3 className="text-base font-semibold text-stone-900">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-stone-600">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Booking steps */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="grid items-center gap-8 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-10 lg:grid-cols-2">
            <div>
              <h2 className="text-2xl font-bold text-stone-900 sm:text-3xl">
                ขั้นตอนการจองง่าย ๆ ในไม่กี่นาที
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-stone-600 sm:text-base">
                รองรับการใช้งานทั้งบนมือถือและคอมพิวเตอร์ ตรวจสอบเวลาว่างและสถานะการนัดหมายได้ตลอดเวลา
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/booking"
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-amber-800"
                >
                  เริ่มจองคิว
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/manual"
                  className="inline-flex items-center gap-2 rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-medium text-stone-700 transition hover:bg-stone-100"
                >
                  อ่านคู่มือ
                </Link>
              </div>
            </div>

            <ul className="space-y-3.5">
              {QUICK_STEPS.map((step, index) => (
                <li
                  key={step}
                  className="flex items-start gap-3 rounded-xl border border-stone-200 bg-stone-50 px-4 py-3"
                >
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" />
                  <span className="text-sm text-stone-800 sm:text-base">
                    <strong className="mr-1.5 font-semibold text-amber-900">
                      {index + 1}.
                    </strong>
                    {step}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-center text-xs text-stone-500 sm:flex-row sm:px-6 sm:text-sm">
          <p>© 2026 B&amp;B Hairfashion cut &amp; Glow</p>
          <p>เวลาทำการ 10:00 – 22:00 น.</p>
        </div>
      </footer>
    </div>
  );
}