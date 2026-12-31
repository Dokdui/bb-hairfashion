'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export default function CustomerProfilePage() {
  const supabase = createClient();
  const [userId, setUserId] = useState('');
  const [form, setForm] = useState({ full_name: '', phone: '', allergies_note: '' });
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setUserId(user.id);
      const { data } = await supabase
        .from('profiles')
        .select('full_name, phone, allergies_note')
        .eq('id', user.id)
        .single();
      if (data) {
        setForm({
          full_name: data.full_name ?? '',
          phone: data.phone ?? '',
          allergies_note: data.allergies_note ?? '',
        });
      }
    })();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: form.full_name.trim(),
        phone: form.phone.trim() || null,
        allergies_note: form.allergies_note.trim() || null,
      })
      .eq('id', userId);
    setMsg(error ? `ผิดพลาด: ${error.message}` : 'บันทึกข้อมูลส่วนตัวเรียบร้อยแล้ว');
  };

  return (
    <form
      onSubmit={handleSave}
      className="mx-auto max-w-lg rounded-xl border border-stone-200 bg-white p-6 space-y-4"
    >
      <h1 className="text-xl font-bold text-stone-900">แก้ไขข้อมูลส่วนตัว</h1>
      {msg && (
        <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{msg}</div>
      )}
      <div>
        <label className="mb-1 block text-sm font-medium text-stone-700">ชื่อ-นามสกุล</label>
        <input
          required
          value={form.full_name}
          onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-stone-700">เบอร์โทรศัพท์</label>
        <input
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-stone-700">
          ประวัติแพ้สารเคมี / หมายเหตุถึงช่าง
        </label>
        <textarea
          rows={3}
          value={form.allergies_note}
          onChange={(e) => setForm({ ...form, allergies_note: e.target.value })}
          className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
      </div>
      <button
        type="submit"
        className="rounded-lg bg-amber-900 px-5 py-2 text-sm font-semibold text-white hover:bg-amber-800"
      >
        บันทึกการเปลี่ยนแปลง
      </button>
    </form>
  );
}