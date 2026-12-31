'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Save,
  ShieldCheck,
  User,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { ROLE_LABELS, SHOP_CONFIG } from '@/lib/constants/shop';
import type { UserRole } from '@/types/database';

const DAY_LABELS: Record<string, string> = {
  MO: 'จ.',
  TU: 'อ.',
  WE: 'พ.',
  TH: 'พฤ.',
  FR: 'ศ.',
  SA: 'ส.',
  SU: 'อา.',
};

interface ProfileRecord {
  id: string;
  email: string | null;
  full_name: string;
  nickname: string | null;
  phone: string | null;
  role: UserRole;
  specialty: string | null;
  avatar_url: string | null;
  is_active: boolean;
}

interface StaffScheduleRow {
  id: string;
  rrule: string;
  work_start_time: string;
  work_end_time: string;
  dtstart: string;
  until_date: string | null;
}

function getAllowedDays(rrule: string): string[] {
  const match = rrule.match(/BYDAY=([A-Z,]+)/);
  return match ? match[1].split(',').filter(Boolean) : Object.keys(DAY_LABELS);
}

export default function StaffProfilePage() {
  const supabase = useMemo(() => createClient(), []);

  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [schedules, setSchedules] = useState<StaffScheduleRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [fullName, setFullName] = useState('');
  const [nickname, setNickname] = useState('');
  const [phone, setPhone] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const flash = (type: 'ok' | 'err', text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 5000);
  };

  useEffect(() => {
    let cancelled = false;

    const loadProfile = async () => {
      setLoading(true);
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || cancelled) {
        setLoading(false);
        return;
      }

      const [pRes, sRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, email, full_name, nickname, phone, role, specialty, avatar_url, is_active')
          .eq('id', user.id)
          .single(),
        supabase
          .from('staff_schedules')
          .select('id, rrule, work_start_time, work_end_time, dtstart, until_date')
          .eq('staff_id', user.id)
          .eq('is_active', true)
          .order('dtstart', { ascending: false }),
      ]);

      if (cancelled) return;

      if (pRes.error) {
        setMsg({ type: 'err', text: `โหลดข้อมูลส่วนตัวไม่สำเร็จ: ${pRes.error.message}` });
      } else if (pRes.data) {
        const p = pRes.data as ProfileRecord;
        setProfile(p);
        setFullName(p.full_name ?? '');
        setNickname(p.nickname ?? '');
        setPhone(p.phone ?? '');
        setSpecialty(p.specialty ?? '');
        setAvatarUrl(p.avatar_url ?? '');
      }

      setSchedules((sRes.data as StaffScheduleRow[]) ?? []);
      setLoading(false);
    };

    loadProfile();
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      return flash('err', 'กรุณากรอกชื่อ-นามสกุล');
    }

    const trimmedPhone = phone.trim();
    if (trimmedPhone && !/^[0-9+\-\s]{9,15}$/.test(trimmedPhone)) {
      return flash('err', 'รูปแบบเบอร์โทรศัพท์ไม่ถูกต้อง');
    }

    const trimmedAvatar = avatarUrl.trim();
    if (trimmedAvatar && !/^https?:\/\//i.test(trimmedAvatar)) {
      return flash('err', 'ลิงก์รูปโปรไฟล์ต้องขึ้นต้นด้วย http:// หรือ https://');
    }

    setSavingProfile(true);
    const { data, error } = await supabase
      .from('profiles')
      .update({
        full_name: trimmedName,
        nickname: nickname.trim() || null,
        phone: trimmedPhone || null,
        specialty: specialty.trim() || null,
        avatar_url: trimmedAvatar || null,
      })
      .eq('id', profile.id)
      .select('id, email, full_name, nickname, phone, role, specialty, avatar_url, is_active')
      .single();
    setSavingProfile(false);

    if (error) {
      return flash('err', error.message);
    }

    setProfile(data as ProfileRecord);
    flash('ok', 'บันทึกข้อมูลส่วนตัวเรียบร้อยแล้ว');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      return flash('err', 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร');
    }
    if (newPassword !== confirmPassword) {
      return flash('err', 'รหัสผ่านใหม่และยืนยันรหัสผ่านไม่ตรงกัน');
    }

    setSavingPassword(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setSavingPassword(false);

    if (error) {
      return flash('err', error.message);
    }

    setNewPassword('');
    setConfirmPassword('');
    flash('ok', 'เปลี่ยนรหัสผ่านเรียบร้อยแล้ว');
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-400">
        กำลังโหลดข้อมูลส่วนตัว...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-stone-900">
          <User className="h-6 w-6 text-amber-800" />
          ข้อมูลส่วนตัวช่าง
        </h1>
        <p className="text-sm text-stone-500">
          แก้ไขชื่อที่แสดงให้ลูกค้าเห็น ความถนัด เบอร์ติดต่อ และเปลี่ยนรหัสผ่านบัญชีของคุณ
        </p>
      </div>

      {msg && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-sm ${
            msg.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {msg.text}
        </div>
      )}

      {profile && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Edit Form */}
          <form
            onSubmit={handleSaveProfile}
            className="space-y-4 rounded-xl border border-stone-200 bg-white p-6 lg:col-span-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-stone-900">{profile.full_name}</h2>
                <p className="text-xs text-stone-500">{profile.email ?? '-'}</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
                <ShieldCheck className="h-3.5 w-3.5" />
                {ROLE_LABELS[profile.role]}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-stone-700">ชื่อ-นามสกุล *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-800"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-stone-700">ชื่อเล่น (แสดงตอนลูกค้าเลือกช่าง)</label>
                <input
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="เช่น ช่างบี"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-800"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-stone-700">เบอร์โทรศัพท์</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0812345678"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-800"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-stone-700">ความถนัด / สาขาที่เชี่ยวชาญ</label>
                <input
                  type="text"
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  placeholder="เช่น ตัดผมชาย, ทำสี, ดัดวอลลุ่ม"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-800"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-stone-700">ลิงก์รูปโปรไฟล์ (ไม่บังคับ)</label>
              <input
                type="url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-800"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {savingProfile ? 'กำลังบันทึก...' : 'บันทึกข้อมูลส่วนตัว'}
              </button>
            </div>
          </form>

          {/* Right column: Schedule summary + Password */}
          <div className="space-y-6">
            <section className="space-y-3 rounded-xl border border-stone-200 bg-white p-5">
              <h3 className="flex items-center gap-1.5 text-base font-bold text-stone-900">
                <CalendarDays className="h-4 w-4 text-amber-800" />
                ตารางเข้างานปัจจุบัน
              </h3>
              {schedules.length === 0 ? (
                <p className="text-xs text-stone-500">
                  ยังไม่มีตารางเฉพาะรายบุคคล (ใช้เวลาทำการร้าน {SHOP_CONFIG.openTime} –{' '}
                  {SHOP_CONFIG.closeTime} น.)
                </p>
              ) : (
                schedules.map((s) => {
                  const days = getAllowedDays(s.rrule);
                  return (
                    <div
                      key={s.id}
                      className="space-y-2 rounded-lg border border-stone-200 bg-stone-50 p-3 text-xs"
                    >
                      <p className="flex items-center gap-1 font-semibold text-stone-800">
                        <Clock className="h-3.5 w-3.5 text-amber-800" />
                        {s.work_start_time.slice(0, 5)} – {s.work_end_time.slice(0, 5)} น.
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].map((code) => (
                          <span
                            key={code}
                            className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                              days.includes(code)
                                ? 'bg-amber-900 text-white'
                                : 'bg-stone-200 text-stone-400'
                            }`}
                          >
                            {DAY_LABELS[code]}
                          </span>
                        ))}
                      </div>
                      <p className="text-[11px] text-stone-500">
                        เริ่มใช้ {s.dtstart}
                        {s.until_date ? ` ถึง ${s.until_date}` : ''}
                      </p>
                    </div>
                  );
                })
              )}
              <p className="text-[11px] text-stone-400">
                * หากต้องการปรับวันหยุดหรือเวลาเข้างาน กรุณาแจ้งเจ้าของร้าน (Admin)
              </p>
            </section>

            <form
              onSubmit={handleChangePassword}
              className="space-y-3 rounded-xl border border-stone-200 bg-white p-5"
            >
              <h3 className="flex items-center gap-1.5 text-base font-bold text-stone-900">
                <KeyRound className="h-4 w-4 text-amber-800" />
                เปลี่ยนรหัสผ่าน
              </h3>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-stone-700">รหัสผ่านใหม่</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="อย่างน้อย 6 ตัวอักษร"
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 pr-9 text-sm outline-none focus:border-amber-800"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                    aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-stone-700">ยืนยันรหัสผ่านใหม่</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-amber-800"
                />
              </div>

              <button
                type="submit"
                disabled={savingPassword}
                className="w-full rounded-lg border border-amber-900 px-4 py-2 text-sm font-semibold text-amber-900 transition hover:bg-amber-900 hover:text-white disabled:opacity-50"
              >
                {savingPassword ? 'กำลังเปลี่ยนรหัสผ่าน...' : 'อัปเดตรหัสผ่าน'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}