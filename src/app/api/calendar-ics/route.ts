import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

function toIcsUtc(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const bookingId = searchParams.get('bookingId');

  if (!bookingId) {
    return NextResponse.json({ error: 'กรุณาระบุ bookingId' }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: booking, error } = await supabase
    .from('bookings')
    .select(
      'uid_rfc5545, booking_code, dtstart, dtend, status, location_type, location_address, services(name), service_tiers(name)'
    )
    .eq('id', bookingId)
    .single();

  if (error || !booking) {
    return NextResponse.json({ error: 'ไม่พบรายการจองหรือไม่มีสิทธิ์เข้าถึง' }, { status: 404 });
  }

  const svcRaw = booking.services as { name: string } | { name: string }[] | null;
  const tierRaw = booking.service_tiers as { name: string } | { name: string }[] | null;
  const svcName = (Array.isArray(svcRaw) ? svcRaw[0]?.name : svcRaw?.name) ?? 'บริการทำผม';
  const tierName = (Array.isArray(tierRaw) ? tierRaw[0]?.name : tierRaw?.name) ?? '';

  const location =
    booking.location_type === 'ON_SITE'
      ? (booking.location_address ?? 'งานนอกสถานที่')
      : 'B&B Hairfashion cut & Glow (ในร้าน)';

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BB Hairfashion cut & Glow//Booking System//TH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${booking.uid_rfc5545}`,
    `DTSTAMP:${toIcsUtc(new Date().toISOString())}`,
    `DTSTART:${toIcsUtc(booking.dtstart)}`,
    `DTEND:${toIcsUtc(booking.dtend)}`,
    `SUMMARY:${svcName} ${tierName ? `(${tierName})` : ''} - ${booking.booking_code}`,
    `LOCATION:${location.replace(/\n/g, ' ')}`,
    `STATUS:${booking.status === 'CANCELLED' ? 'CANCELLED' : 'CONFIRMED'}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT60M',
    'ACTION:DISPLAY',
    'DESCRIPTION:แจ้งเตือนนัดหมายที่ร้าน B&B Hairfashion cut & Glow อีก 1 ชั่วโมง',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  return new NextResponse(icsLines, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${booking.booking_code}.ics"`,
    },
  });
}