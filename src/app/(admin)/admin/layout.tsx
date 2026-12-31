import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getCurrentProfile } from '@/lib/supabase/auth';
import { ROLE_LABELS, SHOP_CONFIG } from '@/lib/constants/shop';
import AccessDenied from '@/components/layout/AccessDenied';
import LogoutButton from '@/components/layout/LogoutButton';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect('/login');
  if (!profile.is_active) redirect('/login');
  if (profile.role !== 'admin') {
    return <AccessDenied role={profile.role} />;
  }

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-6">
            <Link href="/admin/dashboard" className="font-bold text-amber-900">
              {SHOP_CONFIG.name} · Admin
            </Link>
            <nav className="hidden gap-4 text-sm text-stone-700 lg:flex">
              <Link href="/admin/dashboard" className="hover:text-amber-900">ภาพรวม</Link>
              <Link href="/admin/bookings" className="hover:text-amber-900">คิว & Walk-in</Link>
              <Link href="/admin/staff" className="hover:text-amber-900">พนักงาน</Link>
              <Link href="/admin/customers" className="hover:text-amber-900">ลูกค้า/ติดต่อ</Link>
              <Link href="/admin/services" className="hover:text-amber-900">บริการ</Link>
              <Link href="/admin/inventory" className="hover:text-amber-900">สต็อก</Link>
              <Link href="/admin/reports" className="hover:text-amber-900">รายงาน</Link>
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
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}