import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getCurrentProfile } from '@/lib/supabase/auth';
import { ROLE_LABELS, SHOP_CONFIG } from '@/lib/constants/shop';
import AccessDenied from '@/components/layout/AccessDenied';
import LogoutButton from '@/components/layout/LogoutButton';

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect('/login');
  if (!profile.is_active) redirect('/login');
  if (profile.role !== 'staff' && profile.role !== 'admin') {
    return <AccessDenied role={profile.role} />;
  }

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-6">
            <Link href="/staff/dashboard" className="font-bold text-amber-900">
              {SHOP_CONFIG.name} · ช่าง
            </Link>
            <nav className="hidden gap-4 text-sm text-stone-700 md:flex">
              <Link href="/staff/dashboard" className="hover:text-amber-900">แดชบอร์ด</Link>
              <Link href="/staff/schedule" className="hover:text-amber-900">ตารางงาน</Link>
              <Link href="/staff/bookings" className="hover:text-amber-900">คิวของฉัน</Link>
              <Link href="/staff/history" className="hover:text-amber-900">ประวัติงาน</Link>
              <Link href="/staff/profile" className="hover:text-amber-900">ข้อมูลส่วนตัว</Link>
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