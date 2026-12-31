import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getCurrentProfile } from '@/lib/supabase/auth';
import { ROLE_LABELS, SHOP_CONFIG } from '@/lib/constants/shop';
import LogoutButton from '@/components/layout/LogoutButton';

export default async function CustomerLayout({ children }: { children: React.ReactNode }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect('/login');
  if (!profile.is_active) redirect('/login');

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-6">
            <Link href="/booking" className="font-bold text-amber-900">
              {SHOP_CONFIG.name}
            </Link>
            <nav className="hidden gap-4 text-sm text-stone-700 md:flex">
              <Link href="/booking" className="hover:text-amber-900">จองคิว</Link>
              <Link href="/my-bookings" className="hover:text-amber-900">การจองของฉัน</Link>
              <Link href="/profile" className="hover:text-amber-900">โปรไฟล์</Link>
              <Link href="/manual" className="hover:text-amber-900">คู่มือ</Link>
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-right text-xs text-stone-600 sm:block">
              <strong className="block text-sm text-stone-900">{profile.full_name}</strong>
              {ROLE_LABELS[profile.role]}
            </span>
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}