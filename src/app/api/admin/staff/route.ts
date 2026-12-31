import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentProfile } from '@/lib/supabase/auth';
import { createAdminClient } from '@/lib/supabase/admin';

const createStaffSchema = z.object({
  full_name: z.string().trim().min(2, 'กรุณากรอกชื่อ-นามสกุล'),
  nickname: z.string().trim().optional(),
  phone: z.string().trim().regex(/^0[0-9]{9}$/, 'เบอร์โทรศัพท์ต้องเป็นตัวเลข 10 หลัก ขึ้นต้นด้วย 0'),
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง'),
  password: z.string().min(6, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร'),
  role: z.enum(['staff', 'admin']),
  specialty: z.string().trim().optional(),
});

export async function POST(req: Request) {
  const current = await getCurrentProfile();
  if (!current || current.role !== 'admin') {
    return NextResponse.json({ error: 'เฉพาะผู้ดูแลระบบเท่านั้น' }, { status: 403 });
  }

  const body = await req.json();
  const parsed = createStaffSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' },
      { status: 400 }
    );
  }

  const adminSupabase = createAdminClient();
  const { data: created, error: createError } = await adminSupabase.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: {
      full_name: parsed.data.full_name,
      phone: parsed.data.phone,
    },
  });

  if (createError || !created.user) {
    return NextResponse.json(
      { error: createError?.message ?? 'ไม่สามารถสร้างบัญชีผู้ใช้ได้' },
      { status: 400 }
    );
  }

  const { error: updateError } = await adminSupabase
    .from('profiles')
    .update({
      full_name: parsed.data.full_name,
      nickname: parsed.data.nickname || null,
      phone: parsed.data.phone,
      role: parsed.data.role,
      specialty: parsed.data.specialty || null,
      is_active: true,
    })
    .eq('id', created.user.id);

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  // สร้างตารางงานเริ่มต้น จ.-อา. 10:00-22:00 (RFC 5545 RRULE)
  await adminSupabase.from('staff_schedules').insert({
    staff_id: created.user.id,
    rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA,SU',
    work_start_time: '10:00',
    work_end_time: '22:00',
  });

  return NextResponse.json({ ok: true, id: created.user.id });
}