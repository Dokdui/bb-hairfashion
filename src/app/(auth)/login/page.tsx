'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Scissors } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { loginSchema } from '@/lib/validators/auth';
import { ROLE_HOME_PATH, SHOP_CONFIG } from '@/lib/constants/shop';
import type { UserRole } from '@/types/database';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง');
      return;
    }

    setLoading(true);
    const supabase = createClient();

    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (signInError || !data.user) {
      setLoading(false);
      setError(
        signInError?.message === 'Email not confirmed'
          ? 'อีเมลนี้ยังไม่ได้รับการยืนยัน (กรุณาปิด Confirm email ใน Supabase ช่วงทดสอบ)'
          : 'อีเมลหรือรหัสผ่านไม่ถูกต้อง'
      );
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role, is_active')
      .eq('id', data.user.id)
      .single();

    if (profileError || !profile) {
      await supabase.auth.signOut();
      setLoading(false);
      setError('ไม่พบข้อมูลโปรไฟล์ผู้ใช้ในระบบ กรุณาติดต่อผู้ดูแลร้าน');
      return;
    }

    if (!profile.is_active) {
      await supabase.auth.signOut();
      setLoading(false);
      setError('บัญชีนี้ถูกระงับการใช้งานชั่วคราว กรุณาติดต่อร้าน');
      return;
    }

    const role = profile.role as UserRole;
    router.push(ROLE_HOME_PATH[role] ?? '/booking');
    router.refresh();
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-100 p-4">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-900 text-white">
            <Scissors className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-stone-900">{SHOP_CONFIG.name}</h1>
          <p className="mt-1 text-sm text-stone-500">เข้าสู่ระบบจองคิวและจัดการร้าน</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium text-stone-700">อีเมล</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              required
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-stone-900 focus:border-amber-700 focus:outline-none focus:ring-1 focus:ring-amber-700"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-stone-700">รหัสผ่าน</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="อย่างน้อย 6 ตัวอักษร"
              required
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-stone-900 focus:border-amber-700 focus:outline-none focus:ring-1 focus:ring-amber-700"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-amber-900 py-2.5 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
          >
            {loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-stone-600">
          ยังไม่มีบัญชีลูกค้า?{' '}
          <Link href="/register" className="font-semibold text-amber-900 hover:underline">
            สมัครสมาชิก
          </Link>
        </p>
      </div>
    </main>
  );
}