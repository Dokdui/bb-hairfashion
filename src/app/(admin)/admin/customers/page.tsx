'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useState } from 'react';
import { Search, PhoneCall, Pin, MessageSquarePlus } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { Profile } from '@/types/database';

interface ContactLog {
  id: string;
  customer_id: string;
  channel: 'PHONE' | 'LINE' | 'FACEBOOK' | 'IN_PERSON' | 'EMAIL';
  summary: string;
  is_pinned: boolean;
  created_at: string;
}

const CHANNEL_LABEL: Record<ContactLog['channel'], string> = {
  PHONE: 'โทรศัพท์',
  LINE: 'LINE',
  FACEBOOK: 'Facebook',
  IN_PERSON: 'หน้าร้าน',
  EMAIL: 'อีเมล',
};

export default function AdminCustomersPage() {
  const supabase = createClient();
  const [customers, setCustomers] = useState<Profile[]>([]);
  const [selected, setSelected] = useState<Profile | null>(null);
  const [logs, setLogs] = useState<ContactLog[]>([]);
  const [search, setSearch] = useState('');
  const [allergyNote, setAllergyNote] = useState('');
  const [logForm, setLogForm] = useState({
    channel: 'PHONE' as ContactLog['channel'],
    summary: '',
    is_pinned: false,
  });
  const [msg, setMsg] = useState<string | null>(null);

  const loadCustomers = async () => {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('role', 'customer')
      .order('created_at', { ascending: false });
    const list = (data as Profile[]) ?? [];
    setCustomers(list);
    if (!selected && list.length > 0) {
      selectCustomer(list[0]);
    }
  };

  const loadLogs = async (customerId: string) => {
    const { data } = await supabase
      .from('contact_logs')
      .select('*')
      .eq('customer_id', customerId)
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false });
    setLogs((data as ContactLog[]) ?? []);
  };

  useEffect(() => {
    loadCustomers();
  }, []);

  const selectCustomer = (c: Profile) => {
    setSelected(c);
    setAllergyNote(c.allergies_note ?? '');
    loadLogs(c.id);
  };

  const flash = (text: string) => {
    setMsg(text);
    setTimeout(() => setMsg(null), 3500);
  };

  const saveAllergyNote = async () => {
    if (!selected) return;
    const { error } = await supabase
      .from('profiles')
      .update({ allergies_note: allergyNote.trim() || null })
      .eq('id', selected.id);
    if (error) return flash(`ผิดพลาด: ${error.message}`);
    flash('บันทึกหมายเหตุสำคัญ/การแพ้สารเคมีเรียบร้อย');
    setCustomers((prev) =>
      prev.map((c) => (c.id === selected.id ? { ...c, allergies_note: allergyNote.trim() || null } : c))
    );
  };

  const handleAddLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !logForm.summary.trim()) return;
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { error } = await supabase.from('contact_logs').insert({
      customer_id: selected.id,
      staff_id: user?.id ?? null,
      channel: logForm.channel,
      summary: logForm.summary.trim(),
      is_pinned: logForm.is_pinned,
    });
    if (error) return flash(`ผิดพลาด: ${error.message}`);
    setLogForm({ channel: 'PHONE', summary: '', is_pinned: false });
    flash('บันทึกประวัติการติดต่อแล้ว');
    loadLogs(selected.id);
  };

  const filtered = customers.filter((c) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      c.full_name.toLowerCase().includes(q) ||
      (c.phone ?? '').includes(q) ||
      (c.email ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">ข้อมูลลูกค้าและประวัติการติดต่อ</h1>
          <p className="text-sm text-stone-500">
            บันทึกการโทรยืนยันคิว แจ้งเลื่อน และหมายเหตุสำคัญเช่น การแพ้สารเคมีทำสีผม
          </p>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่อ / เบอร์ / อีเมล..."
            className="rounded-lg border border-stone-300 bg-white py-1.5 pl-9 pr-3 text-sm"
          />
        </div>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">
          {msg}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        {/* รายชื่อลูกค้า */}
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-stone-700">
            รายชื่อลูกค้า ({filtered.length})
          </h2>
          <div className="space-y-2">
            {filtered.length === 0 ? (
              <p className="text-sm text-stone-400">ยังไม่มีลูกค้าที่สมัครสมาชิก</p>
            ) : (
              filtered.map((c) => (
                <button
                  key={c.id}
                  onClick={() => selectCustomer(c)}
                  className={`w-full rounded-lg border px-3 py-2.5 text-left text-sm transition ${
                    selected?.id === c.id
                      ? 'border-amber-700 bg-amber-50'
                      : 'border-stone-100 bg-stone-50 hover:bg-stone-100'
                  }`}
                >
                  <div className="font-semibold text-stone-900">{c.full_name}</div>
                  <div className="text-xs text-stone-500">
                    {c.phone ?? '-'} · {c.email ?? '-'}
                  </div>
                  {c.allergies_note && (
                    <div className="mt-1 text-xs font-medium text-red-600">
                      ⚠ {c.allergies_note}
                    </div>
                  )}
                </button>
              ))
            )}
          </div>
        </div>

        {/* รายละเอียด & Contact Logs */}
        <div className="space-y-4 lg:col-span-2">
          {!selected ? (
            <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-400">
              เลือกลูกค้าทางซ้ายเพื่อดูและบันทึกประวัติการติดต่อ
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-stone-200 bg-white p-5">
                <h2 className="text-lg font-bold text-stone-900">{selected.full_name}</h2>
                <p className="text-sm text-stone-600">
                  โทร: {selected.phone ?? '-'} · อีเมล: {selected.email ?? '-'}
                </p>

                <div className="mt-4">
                  <label className="mb-1 block text-xs font-semibold text-stone-600">
                    หมายเหตุสำคัญ / ประวัติแพ้สารเคมี (แสดงให้ช่างเห็น)
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={allergyNote}
                      onChange={(e) => setAllergyNote(e.target.value)}
                      placeholder="เช่น แพ้แอมโมเนีย / ผมเคยฟอกมาแล้ว"
                      className="flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm"
                    />
                    <button
                      onClick={saveAllergyNote}
                      className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800"
                    >
                      บันทึก
                    </button>
                  </div>
                </div>
              </div>

              <form
                onSubmit={handleAddLog}
                className="space-y-3 rounded-xl border border-stone-200 bg-white p-5"
              >
                <div className="flex items-center gap-2 font-semibold text-stone-900">
                  <MessageSquarePlus className="h-4 w-4 text-amber-800" /> บันทึกประวัติการติดต่อใหม่
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  <select
                    value={logForm.channel}
                    onChange={(e) =>
                      setLogForm({ ...logForm, channel: e.target.value as ContactLog['channel'] })
                    }
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="PHONE">โทรศัพท์</option>
                    <option value="LINE">LINE</option>
                    <option value="FACEBOOK">Facebook</option>
                    <option value="IN_PERSON">หน้าร้าน</option>
                    <option value="EMAIL">อีเมล</option>
                  </select>
                  <input
                    required
                    placeholder="รายละเอียดการติดต่อ *"
                    value={logForm.summary}
                    onChange={(e) => setLogForm({ ...logForm, summary: e.target.value })}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm md:col-span-2"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs text-stone-600">
                    <input
                      type="checkbox"
                      checked={logForm.is_pinned}
                      onChange={(e) => setLogForm({ ...logForm, is_pinned: e.target.checked })}
                    />
                    ปักหมุดเป็นบันทึกสำคัญ
                  </label>
                  <button
                    type="submit"
                    className="rounded-lg bg-amber-900 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800"
                  >
                    บันทึกประวัติ
                  </button>
                </div>
              </form>

              <div className="rounded-xl border border-stone-200 bg-white p-5">
                <h3 className="mb-3 flex items-center gap-2 font-semibold text-stone-900">
                  <PhoneCall className="h-4 w-4 text-amber-800" /> ประวัติการติดต่อ ({logs.length})
                </h3>
                {logs.length === 0 ? (
                  <p className="text-sm text-stone-400">ยังไม่มีประวัติการติดต่อ</p>
                ) : (
                  <div className="space-y-2">
                    {logs.map((log) => (
                      <div
                        key={log.id}
                        className={`rounded-lg border px-3 py-2.5 text-sm ${
                          log.is_pinned
                            ? 'border-amber-200 bg-amber-50'
                            : 'border-stone-100 bg-stone-50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                            {log.is_pinned && <Pin className="h-3.5 w-3.5" />}
                            {CHANNEL_LABEL[log.channel]}
                          </span>
                          <span className="text-xs text-stone-400">
                            {new Date(log.created_at).toLocaleString('th-TH')}
                          </span>
                        </div>
                        <p className="mt-1 text-stone-800">{log.summary}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}