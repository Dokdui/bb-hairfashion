import Link from 'next/link';
import { ROLE_HOME_PATH, ROLE_LABELS } from '@/lib/constants/shop';
import type { UserRole } from '@/types/database';

export default function AccessDenied({ role }: { role: UserRole }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-100 p-4">
      <div className="max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-semibold text-red-600">Error 403 — Access Denied</p>
        <h1 className="mt-2 text-xl font-bold text-stone-900">คุณไม่มีสิทธิ์เข้าถึงหน้านี้</h1>
        <p className="mt-2 text-sm text-stone-600">
          บัญชีของคุณมีสิทธิ์เป็น <strong>{ROLE_LABELS[role]}</strong> ไม่สามารถเข้าใช้งานส่วนนี้ได้
        </p>
        <Link
          href={ROLE_HOME_PATH[role]}
          className="mt-6 inline-block rounded-lg bg-amber-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-800"
        >
          กลับไปยังหน้าหลักของคุณ
        </Link>
      </div>
    </main>
  );
}