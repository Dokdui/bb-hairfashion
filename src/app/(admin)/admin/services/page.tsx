'use client';

import { useEffect, useState } from 'react';
import { Scissors, Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface ServiceTier {
  id: string;
  service_id: string;
  name: string;
  duration_min: number;
  price: number;
  is_active: boolean;
}

interface ServiceRow {
  id: string;
  code: string;
  name: string;
  category: string;
  duration_display: string;
  allow_onsite: boolean;
  buffer_after_min: number;
  is_active: boolean;
  service_tiers: ServiceTier[];
}

export default function AdminServicesPage() {
  const supabase = createClient();
  const [services, setServices] = useState<ServiceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [newSvc, setNewSvc] = useState({
    name: '',
    category: 'ตัดผม',
    duration_display: '',
    allow_onsite: false,
    tier_name: 'มาตรฐาน',
    duration_min: 60,
    price: 300,
  });

  const loadServices = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('services')
      .select('*, service_tiers(*)')
      .order('sort_order');
    setServices((data as ServiceRow[]) ?? []);
    setLoading(false);
  };

  useEffect(() => {
    loadServices();
  }, []);

  const flash = (text: string) => {
    setMsg(text);
    setTimeout(() => setMsg(null), 3500);
  };

  const updateTier = async (tier: ServiceTier, price: number, duration_min: number) => {
    const { error } = await supabase
      .from('service_tiers')
      .update({ price, duration_min })
      .eq('id', tier.id);
    if (error) return flash(`ผิดพลาด: ${error.message}`);
    flash(`อัปเดต "${tier.name}" เรียบร้อย`);
    loadServices();
  };

  const toggleService = async (svc: ServiceRow) => {
    await supabase.from('services').update({ is_active: !svc.is_active }).eq('id', svc.id);
    loadServices();
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = `svc-${Date.now()}`;
    const { data: created, error } = await supabase
      .from('services')
      .insert({
        code,
        name: newSvc.name,
        category: newSvc.category,
        duration_display: newSvc.duration_display || `${newSvc.duration_min} นาที`,
        allow_onsite: newSvc.allow_onsite,
        sort_order: services.length + 1,
      })
      .select()
      .single();

    if (error || !created) return flash(`ผิดพลาด: ${error?.message}`);

    await supabase.from('service_tiers').insert({
      service_id: created.id,
      name: newSvc.tier_name,
      duration_min: newSvc.duration_min,
      price: newSvc.price,
    });

    setNewSvc({
      name: '',
      category: 'ตัดผม',
      duration_display: '',
      allow_onsite: false,
      tier_name: 'มาตรฐาน',
      duration_min: 60,
      price: 300,
    });
    flash('เพิ่มบริการใหม่เรียบร้อย');
    loadServices();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">จัดการบริการ ราคา และระยะเวลา</h1>
        <p className="text-sm text-stone-500">
          แก้ราคา/นาทีของแต่ละระดับบริการแล้วระบบปฏิทินจองคิวจะใช้ค่าใหม่ทันที
        </p>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">
          {msg}
        </div>
      )}

      {/* เพิ่มบริการใหม่ */}
      <form
        onSubmit={handleAddService}
        className="grid gap-3 rounded-xl border border-stone-200 bg-white p-5 md:grid-cols-6"
      >
        <div className="md:col-span-6 flex items-center gap-2 font-semibold text-stone-900">
          <Plus className="h-4 w-4 text-amber-800" /> เพิ่มประเภทบริการใหม่
        </div>
        <input
          required
          placeholder="ชื่อบริการ *"
          value={newSvc.name}
          onChange={(e) => setNewSvc({ ...newSvc, name: e.target.value })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm md:col-span-2"
        />
        <input
          required
          placeholder="หมวด (เช่น ตัดผม)"
          value={newSvc.category}
          onChange={(e) => setNewSvc({ ...newSvc, category: e.target.value })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <input
          type="number"
          min={15}
          required
          placeholder="นาที"
          value={newSvc.duration_min}
          onChange={(e) => setNewSvc({ ...newSvc, duration_min: Number(e.target.value) })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <input
          type="number"
          min={0}
          required
          placeholder="ราคา (บาท)"
          value={newSvc.price}
          onChange={(e) => setNewSvc({ ...newSvc, price: Number(e.target.value) })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="rounded-lg bg-amber-900 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800"
        >
          เพิ่มบริการ
        </button>
      </form>

      {/* รายการบริการและระดับราคา */}
      <div className="space-y-4">
        {loading ? (
          <p className="text-sm text-stone-400">กำลังโหลดข้อมูลบริการ...</p>
        ) : (
          services.map((svc) => (
            <div key={svc.id} className="rounded-xl border border-stone-200 bg-white p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Scissors className="h-4 w-4 text-amber-800" />
                  <h2 className="font-bold text-stone-900">{svc.name}</h2>
                  <span className="rounded bg-stone-100 px-2 py-0.5 text-xs text-stone-600">
                    {svc.duration_display}
                  </span>
                  {svc.allow_onsite && (
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
                      รับนอกสถานที่
                    </span>
                  )}
                </div>
                <button
                  onClick={() => toggleService(svc)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    svc.is_active
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-stone-200 text-stone-600'
                  }`}
                >
                  {svc.is_active ? 'เปิดให้บริการ' : 'ปิดชั่วคราว'}
                </button>
              </div>

              <div className="space-y-2">
                {svc.service_tiers.map((tier) => (
                  <TierRowEditor key={tier.id} tier={tier} onSave={updateTier} />
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function TierRowEditor({
  tier,
  onSave,
}: {
  tier: ServiceTier;
  onSave: (tier: ServiceTier, price: number, duration: number) => void;
}) {
  const [price, setPrice] = useState(Number(tier.price));
  const [duration, setDuration] = useState(tier.duration_min);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-stone-50 px-3 py-2 text-sm">
      <span className="font-medium text-stone-800">{tier.name}</span>
      <div className="flex items-center gap-2">
        <label className="text-xs text-stone-500">นาที</label>
        <input
          type="number"
          min={15}
          value={duration}
          onChange={(e) => setDuration(Number(e.target.value))}
          className="w-20 rounded border border-stone-300 bg-white px-2 py-1 text-right text-xs"
        />
        <label className="text-xs text-stone-500">บาท</label>
        <input
          type="number"
          min={0}
          value={price}
          onChange={(e) => setPrice(Number(e.target.value))}
          className="w-24 rounded border border-stone-300 bg-white px-2 py-1 text-right text-xs"
        />
        <button
          type="button"
          onClick={() => onSave(tier, price, duration)}
          className="rounded bg-stone-900 px-3 py-1 text-xs font-medium text-white hover:bg-stone-800"
        >
          บันทึก
        </button>
      </div>
    </div>
  );
}