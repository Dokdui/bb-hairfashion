'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Scissors } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { registerSchema } from '@/lib/validators/auth';
import { SHOP_CONFIG } from '@/lib/constants/shop';

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const parsed = registerSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'กรุณาตรวจสอบข้อมูลที่กรอก');
      return;
    }

    setLoading(true);
    const supabase = createClient();

    const { data, error: signUpError } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        data: {
          full_name: parsed.data.full_name,
          phone: parsed.data.phone,
        },
      },
    });

    if (signUpError) {
      setLoading(false);
      setError(
        signUpError.message.toLowerCase().includes('already registered')
          ? 'อีเมลนี้ถูกใช้งานแล้ว กรุณาเข้าสู่ระบบ'
          : signUpError.message
      );
      return;
    }

    if (data.session) {
      router.push('/booking');
      router.refresh();
      return;
    }

    setLoading(false);
    setNotice('สมัครสมาชิกสำเร็จ! กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ (หรือปิด Confirm email ใน Supabase ช่วงพัฒนา)');
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-100 p-4">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-900 text-white">
            <Scissors className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-stone-900">สมัครสมาชิก</h1>
          <p className="mt-1 text-sm text-stone-500">{SHOP_CONFIG.name}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              {notice}
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium text-stone-700">ชื่อ-นามสกุล</label>
            <input
              name="full_name"
              value={form.full_name}
              onChange={handleChange}
              placeholder="เช่น สมชาย ใจดี"
              required
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-stone-900 focus:border-amber-700 focus:outline-none focus:ring-1 focus:ring-amber-700"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-stone-700">เบอร์โทรศัพท์ (10 หลัก)</label>
            <input
              name="phone"
              type="tel"
              value={form.phone}
              onChange={handleChange}
              placeholder="0812345678"
              maxLength={10}
              required
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-stone-900 focus:border-amber-700 focus:outline-none focus:ring-1 focus:ring-amber-700"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-stone-700">อีเมล</label>
            <input
              name="email"
              type="email"
              value={form.email}
              onChange={handleChange}
              placeholder="name@example.com"
              required
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-stone-900 focus:border-amber-700 focus:outline-none focus:ring-1 focus:ring-amber-700"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-stone-700">รหัสผ่าน</label>
            <input
              name="password"
              type="password"
              value={form.password}
              onChange={handleChange}
              placeholder="อย่างน้อย 6 ตัวอักษร"
              required
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-stone-900 focus:border-amber-700 focus:outline-none focus:ring-1 focus:ring-amber-700"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-stone-700">ยืนยันรหัสผ่าน</label>
            <input
              name="confirmPassword"
              type="password"
              value={form.confirmPassword}
              onChange={handleChange}
              placeholder="กรอกรหัสผ่านอีกครั้ง"
              required
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-stone-900 focus:border-amber-700 focus:outline-none focus:ring-1 focus:ring-amber-700"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-amber-900 py-2.5 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
          >
            {loading ? 'กำลังสมัครสมาชิก...' : 'สมัครสมาชิก'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-stone-600">
          มีบัญชีอยู่แล้ว?{' '}
          <Link href="/login" className="font-semibold text-amber-900 hover:underline">
            เข้าสู่ระบบ
          </Link>
        </p>
      </div>
    </main>
  );
}