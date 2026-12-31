'use client';

import { useEffect, useState } from 'react';
import { UserPlus, CalendarOff, Trash2, Search } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { Profile, UserRole } from '@/types/database';

interface ScheduleRow {
  id: string;
  staff_id: string;
  rrule: string;
  work_start_time: string;
  work_end_time: string;
}

interface ExceptionRow {
  id: string;
  staff_id: string | null;
  exception_date: string;
  exception_type: 'DAY_OFF' | 'LEAVE' | 'SHOP_HOLIDAY';
  reason: string | null;
}

const DAYS = [
  { code: 'MO', label: 'จ.' },
  { code: 'TU', label: 'อ.' },
  { code: 'WE', label: 'พ.' },
  { code: 'TH', label: 'พฤ.' },
  { code: 'FR', label: 'ศ.' },
  { code: 'SA', label: 'ส.' },
  { code: 'SU', label: 'อา.' },
];

export default function AdminStaffPage() {
  const supabase = createClient();
  const [staffList, setStaffList] = useState<Profile[]>([]);
  const [schedules, setSchedules] = useState<ScheduleRow[]>([]);
  const [exceptions, setExceptions] = useState<ExceptionRow[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [newStaff, setNewStaff] = useState({
    full_name: '',
    nickname: '',
    phone: '',
    email: '',
    password: '',
    role: 'staff' as 'staff' | 'admin',
    specialty: '',
  });

  const [exForm, setExForm] = useState({
    staff_id: '' as string, // '' = วันหยุดทั้งร้าน
    exception_date: '',
    exception_type: 'LEAVE' as 'DAY_OFF' | 'LEAVE' | 'SHOP_HOLIDAY',
    reason: '',
  });

  const loadAll = async () => {
    setLoading(true);
    const [pRes, sRes, eRes] = await Promise.all([
      supabase.from('profiles').select('*').in('role', ['staff', 'admin']).order('full_name'),
      supabase.from('staff_schedules').select('*').eq('is_active', true),
      supabase
        .from('schedule_exceptions')
        .select('*')
        .order('exception_date', { ascending: false })
        .limit(30),
    ]);
    setStaffList((pRes.data as Profile[]) ?? []);
    setSchedules((sRes.data as ScheduleRow[]) ?? []);
    setExceptions((eRes.data as ExceptionRow[]) ?? []);
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const showMsg = (type: 'ok' | 'err', text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newStaff),
    });
    const data = await res.json();
    if (!res.ok) return showMsg('err', data.error ?? 'เพิ่มพนักงานไม่สำเร็จ');
    showMsg('ok', 'เพิ่มพนักงานและสร้างตารางงานเริ่มต้นเรียบร้อย');
    setNewStaff({
      full_name: '',
      nickname: '',
      phone: '',
      email: '',
      password: '',
      role: 'staff',
      specialty: '',
    });
    loadAll();
  };

  const toggleActive = async (p: Profile) => {
    const { error } = await supabase
      .from('profiles')
      .update({ is_active: !p.is_active })
      .eq('id', p.id);
    if (error) return showMsg('err', error.message);
    showMsg('ok', p.is_active ? 'ระงับบัญชีแล้ว' : 'เปิดใช้งานบัญชีแล้ว');
    loadAll();
  };

  const changeRole = async (p: Profile, role: UserRole) => {
    const { error } = await supabase.from('profiles').update({ role }).eq('id', p.id);
    if (error) return showMsg('err', error.message);
    showMsg('ok', `อัปเดตสิทธิ์ของ ${p.full_name} เป็น ${role} แล้ว`);
    loadAll();
  };

  const saveWorkDays = async (staffId: string, dayCodes: string[]) => {
    if (dayCodes.length === 0) return showMsg('err', 'กรุณาเลือกวันทำงานอย่างน้อย 1 วัน');
    const rrule = `FREQ=WEEKLY;BYDAY=${dayCodes.join(',')}`;
    const existing = schedules.find((s) => s.staff_id === staffId);
    const { error } = existing
      ? await supabase.from('staff_schedules').update({ rrule }).eq('id', existing.id)
      : await supabase.from('staff_schedules').insert({
          staff_id: staffId,
          rrule,
          work_start_time: '10:00',
          work_end_time: '22:00',
        });
    if (error) return showMsg('err', error.message);
    showMsg('ok', 'บันทึกตารางงานประจำสัปดาห์ (RRULE) แล้ว');
    loadAll();
  };

  const handleAddException = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exForm.exception_date) return showMsg('err', 'กรุณาเลือกวันที่');
    const { error } = await supabase.from('schedule_exceptions').insert({
      staff_id: exForm.staff_id || null,
      exception_date: exForm.exception_date,
      exception_type: exForm.staff_id ? exForm.exception_type : 'SHOP_HOLIDAY',
      reason: exForm.reason || null,
    });
    if (error) return showMsg('err', error.message);
    showMsg('ok', 'เพิ่มวันลา / วันหยุด (EXDATE) เรียบร้อย');
    setExForm({ staff_id: '', exception_date: '', exception_type: 'LEAVE', reason: '' });
    loadAll();
  };

  const deleteException = async (id: string) => {
    const { error } = await supabase.from('schedule_exceptions').delete().eq('id', id);
    if (error) return showMsg('err', error.message);
    loadAll();
  };

  const getActiveDays = (staffId: string): string[] => {
    const row = schedules.find((s) => s.staff_id === staffId);
    if (!row) return DAYS.map((d) => d.code);
    const match = row.rrule.match(/BYDAY=([A-Z,]+)/);
    return match ? match[1].split(',') : DAYS.map((d) => d.code);
  };

  const filtered = staffList.filter((p) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      p.full_name.toLowerCase().includes(q) ||
      (p.nickname ?? '').toLowerCase().includes(q) ||
      (p.phone ?? '').includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">จัดการพนักงานและตารางงาน</h1>
          <p className="text-sm text-stone-500">
            เพิ่ม/แก้ไขพนักงาน กำหนดสิทธิ์ และตั้งค่าตารางงานมาตรฐาน RFC 5545 (RRULE & EXDATE)
          </p>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่อ / เบอร์โทร..."
            className="rounded-lg border border-stone-300 bg-white py-1.5 pl-9 pr-3 text-sm focus:border-amber-700 focus:outline-none"
          />
        </div>
      </div>

      {msg && (
        <div
          className={`rounded-lg border px-4 py-2 text-sm ${
            msg.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* ฟอร์มเพิ่มพนักงาน */}
      <form
        onSubmit={handleCreateStaff}
        className="grid gap-3 rounded-xl border border-stone-200 bg-white p-5 md:grid-cols-4"
      >
        <div className="md:col-span-4 flex items-center gap-2 font-semibold text-stone-900">
          <UserPlus className="h-4 w-4 text-amber-800" /> เพิ่มช่าง / พนักงานใหม่
        </div>
        <input
          required
          placeholder="ชื่อ-นามสกุล *"
          value={newStaff.full_name}
          onChange={(e) => setNewStaff({ ...newStaff, full_name: e.target.value })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <input
          placeholder="ชื่อเล่น (เช่น ช่างบอย)"
          value={newStaff.nickname}
          onChange={(e) => setNewStaff({ ...newStaff, nickname: e.target.value })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <input
          required
          placeholder="เบอร์โทร 10 หลัก *"
          maxLength={10}
          value={newStaff.phone}
          onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <input
          placeholder="ความถนัด (เช่น ทำสี, ยืดผม)"
          value={newStaff.specialty}
          onChange={(e) => setNewStaff({ ...newStaff, specialty: e.target.value })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <input
          required
          type="email"
          placeholder="อีเมลเข้าระบบ *"
          value={newStaff.email}
          onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <input
          required
          type="password"
          placeholder="รหัสผ่าน (≥ 6 ตัว) *"
          value={newStaff.password}
          onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <select
          value={newStaff.role}
          onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value as 'staff' | 'admin' })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        >
          <option value="staff">สิทธิ์: ช่าง / พนักงาน</option>
          <option value="admin">สิทธิ์: ผู้ดูแลระบบ (Admin)</option>
        </select>
        <button
          type="submit"
          className="rounded-lg bg-amber-900 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800"
        >
          บันทึกพนักงานใหม่
        </button>
      </form>

      {/* รายชื่อพนักงาน + ตารางทำงาน RRULE */}
      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
            <tr>
              <th className="px-4 py-3">ชื่อพนักงาน</th>
              <th className="px-4 py-3">ติดต่อ</th>
              <th className="px-4 py-3">สิทธิ์</th>
              <th className="px-4 py-3">วันทำงานประจำ (RRULE)</th>
              <th className="px-4 py-3">สถานะ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-stone-400">
                  กำลังโหลดข้อมูล...
                </td>
              </tr>
            ) : (
              filtered.map((p) => {
                const activeDays = getActiveDays(p.id);
                return (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-stone-900">
                        {p.full_name} {p.nickname ? `(${p.nickname})` : ''}
                      </div>
                      <div className="text-xs text-stone-500">{p.specialty ?? '-'}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-stone-600">
                      <div>{p.phone ?? '-'}</div>
                      <div>{p.email ?? '-'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={p.role}
                        onChange={(e) => changeRole(p, e.target.value as UserRole)}
                        className="rounded border border-stone-300 px-2 py-1 text-xs"
                      >
                        <option value="staff">staff</option>
                        <option value="admin">admin</option>
                        <option value="customer">customer</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {DAYS.map((d) => {
                          const on = activeDays.includes(d.code);
                          return (
                            <button
                              key={d.code}
                              type="button"
                              onClick={() => {
                                const next = on
                                  ? activeDays.filter((x) => x !== d.code)
                                  : [...activeDays, d.code];
                                saveWorkDays(p.id, next);
                              }}
                              className={`rounded px-2 py-0.5 text-xs font-medium ${
                                on
                                  ? 'bg-amber-900 text-white'
                                  : 'bg-stone-100 text-stone-500 hover:bg-stone-200'
                              }`}
                            >
                              {d.label}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => toggleActive(p)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          p.is_active
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-stone-200 text-stone-600'
                        }`}
                      >
                        {p.is_active ? 'ใช้งานปกติ' : 'ปิดใช้งาน'}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* จัดการวันลา / วันหยุดร้าน (EXDATE) */}
      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="mb-3 flex items-center gap-2 font-semibold text-stone-900">
          <CalendarOff className="h-4 w-4 text-amber-800" /> วันลาช่าง / วันหยุดร้าน (RFC 5545 EXDATE)
        </h2>
        <form onSubmit={handleAddException} className="mb-4 grid gap-3 md:grid-cols-4">
          <select
            value={exForm.staff_id}
            onChange={(e) => setExForm({ ...exForm, staff_id: e.target.value })}
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
          >
            <option value="">หยุดทั้งร้าน (SHOP_HOLIDAY)</option>
            {staffList.map((p) => (
              <option key={p.id} value={p.id}>
                เฉพาะช่าง: {p.full_name}
              </option>
            ))}
          </select>
          <input
            type="date"
            required
            value={exForm.exception_date}
            onChange={(e) => setExForm({ ...exForm, exception_date: e.target.value })}
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
          <input
            placeholder="เหตุผล (เช่น ลากิจ / หยุดปีใหม่)"
            value={exForm.reason}
            onChange={(e) => setExForm({ ...exForm, reason: e.target.value })}
            className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-800"
          >
            บันทึกวันหยุด
          </button>
        </form>

        <div className="space-y-2">
          {exceptions.length === 0 ? (
            <p className="text-sm text-stone-400">ยังไม่มีรายการวันลาหรือวันหยุดพิเศษ</p>
          ) : (
            exceptions.map((ex) => {
              const owner = staffList.find((s) => s.id === ex.staff_id);
              return (
                <div
                  key={ex.id}
                  className="flex items-center justify-between rounded-lg border border-stone-100 bg-stone-50 px-3 py-2 text-sm"
                >
                  <div>
                    <span className="font-semibold text-stone-900">{ex.exception_date}</span>{' '}
                    <span className="text-stone-600">
                      — {owner ? `ช่าง ${owner.full_name}` : 'หยุดทั้งร้าน'}
                    </span>
                    {ex.reason && <span className="ml-2 text-xs text-stone-500">({ex.reason})</span>}
                  </div>
                  <button
                    onClick={() => deleteException(ex.id)}
                    className="text-red-600 hover:text-red-800"
                    title="ลบวันหยุด"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}