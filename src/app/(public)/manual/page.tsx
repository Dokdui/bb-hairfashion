import Link from 'next/link';
import { SHOP_CONFIG } from '@/lib/constants/shop';

export default function ManualPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">คู่มือการใช้งานระบบ</h1>
          <p className="text-sm text-stone-500">{SHOP_CONFIG.name} — เปิดให้บริการ 10:00–22:00 น.</p>
        </div>
        <Link href="/login" className="rounded-lg bg-amber-900 px-4 py-2 text-sm font-semibold text-white">
          ไปหน้าเข้าสู่ระบบ
        </Link>
      </div>

      <section className="rounded-xl border border-stone-200 bg-white p-5 space-y-2 text-sm text-stone-700">
        <h2 className="text-lg font-bold text-amber-900">1. สำหรับลูกค้า</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>สมัครสมาชิกและเข้าสู่ระบบ จากนั้นเลือกบริการ ระดับราคา/เวลา ช่าง วันที่ และช่วงเวลาว่าง</li>
          <li>หากเป็นงานแต่งหน้าทำผมนอกสถานที่ ให้เลือกตัวเลือกนอกสถานที่และกรอกที่อยู่</li>
          <li>หลังจองสำเร็จสามารถกดดาวน์โหลดไฟล์ <strong>.ics</strong> เพื่อบันทึกลง Google/Apple Calendar</li>
          <li>เมื่อช่างปิดงานเป็น <strong>COMPLETED</strong> สามารถให้คะแนน 1–5 ได้ (เกณฑ์ 4.21–5.00 = มากที่สุด)</li>
        </ul>
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-5 space-y-2 text-sm text-stone-700">
        <h2 className="text-lg font-bold text-amber-900">2. สำหรับช่าง / พนักงาน</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>ตรวจสอบคิวที่ได้รับมอบหมายและหมายเหตุแพ้สารเคมีของลูกค้าก่อนเริ่มงาน</li>
          <li>กด <strong>เริ่มทำ</strong> เมื่อเริ่มให้บริการ และกด <strong>เสร็จสิ้นบริการ</strong> เมื่อทำเสร็จ</li>
          <li>ยืนยันจำนวนสีย้อม/น้ำยาที่ใช้จริงเพื่อตัดสต็อก ระบบจะคืนช่องเวลาว่างที่เหลือให้อัตโนมัติ</li>
        </ul>
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-5 space-y-2 text-sm text-stone-700">
        <h2 className="text-lg font-bold text-amber-900">3. สำหรับเจ้าของร้าน (ผู้ดูแลระบบ)</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>จัดการพนักงาน สิทธิ์ ตารางทำงานประจำสัปดาห์ (RRULE) และวันลา/วันหยุดร้าน (EXDATE)</li>
          <li>รับลูกค้า Walk-in ผ่านหน้า <strong>คิว & Walk-in</strong> เพื่อล็อกช่องเวลาไม่ให้ชนคิวออนไลน์</li>
          <li>จัดการราคา/ระยะเวลาบริการ สต็อกสินค้า ประวัติการติดต่อลูกค้า และดูรายงานสรุปยอด</li>
        </ul>
      </section>
    </div>
  );
}