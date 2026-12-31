'use client';

import { useEffect, useState } from 'react';
import { Package, Plus, AlertTriangle, ArrowDownCircle, ArrowUpCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  stock_qty: number;
  reorder_level: number;
  unit_cost: number;
  is_active: boolean;
}

interface InventoryLog {
  id: string;
  change_qty: number;
  balance_after: number;
  action_type: string;
  note: string | null;
  created_at: string;
  inventory_items: { name: string; unit: string } | null;
}

export default function AdminInventoryPage() {
  const supabase = createClient();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [logs, setLogs] = useState<InventoryLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [newItem, setNewItem] = useState({
    sku: '',
    name: '',
    category: 'สีย้อมผม',
    unit: 'หลอด',
    stock_qty: 10,
    reorder_level: 3,
    unit_cost: 100,
  });

  const loadAll = async () => {
    setLoading(true);
    const [iRes, lRes] = await Promise.all([
      supabase.from('inventory_items').select('*').order('category').order('name'),
      supabase
        .from('inventory_logs')
        .select('id, change_qty, balance_after, action_type, note, created_at, inventory_items(name, unit)')
        .order('created_at', { ascending: false })
        .limit(20),
    ]);
    setItems((iRes.data as InventoryItem[]) ?? []);
    setLogs((lRes.data as unknown as InventoryLog[]) ?? []);
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const flash = (type: 'ok' | 'err', text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data, error } = await supabase
      .from('inventory_items')
      .insert({
        sku: newItem.sku.trim().toUpperCase(),
        name: newItem.name.trim(),
        category: newItem.category,
        unit: newItem.unit.trim(),
        stock_qty: Number(newItem.stock_qty),
        reorder_level: Number(newItem.reorder_level),
        unit_cost: Number(newItem.unit_cost),
      })
      .select()
      .single();

    if (error || !data) return flash('err', error?.message ?? 'เพิ่มสินค้าไม่สำเร็จ');

    if (Number(newItem.stock_qty) > 0) {
      await supabase.from('inventory_logs').insert({
        inventory_item_id: data.id,
        change_qty: Number(newItem.stock_qty),
        balance_after: Number(newItem.stock_qty),
        action_type: 'STOCK_IN',
        note: 'รับเข้าเริ่มต้น',
      });
    }

    setNewItem({
      sku: '',
      name: '',
      category: 'สีย้อมผม',
      unit: 'หลอด',
      stock_qty: 10,
      reorder_level: 3,
      unit_cost: 100,
    });
    flash('ok', 'เพิ่มสินค้าเข้าคลังเรียบร้อย');
    loadAll();
  };

  const adjustStock = async (item: InventoryItem, delta: number, actionType: 'STOCK_IN' | 'ADJUST' | 'WASTE', note: string) => {
    const nextQty = Number(item.stock_qty) + delta;
    if (nextQty < 0) {
      return flash('err', `ไม่สามารถตัดเกินจำนวนคงเหลือได้ (${item.stock_qty} ${item.unit})`);
    }

    const { error } = await supabase
      .from('inventory_items')
      .update({ stock_qty: nextQty })
      .eq('id', item.id);

    if (error) return flash('err', error.message);

    await supabase.from('inventory_logs').insert({
      inventory_item_id: item.id,
      change_qty: delta,
      balance_after: nextQty,
      action_type: actionType,
      note: note || (delta > 0 ? 'เติมสต็อก' : 'ปรับลดสต็อก'),
    });

    flash('ok', `อัปเดตสต็อก "${item.name}" เป็น ${nextQty} ${item.unit} แล้ว`);
    loadAll();
  };

  const lowStockCount = items.filter((i) => Number(i.stock_qty) <= Number(i.reorder_level)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">จัดการสต็อกสินค้าและวัสดุ</h1>
          <p className="text-sm text-stone-500">
            เช่น สีย้อมผม น้ำยายืด น้ำยาดัด ทรีตเมนต์ — ระบบจะตัดอัตโนมัติเมื่อช่างกดจบงาน
          </p>
        </div>
        {lowStockCount > 0 && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">
            <AlertTriangle className="h-4 w-4" /> มีสินค้าใกล้หมด/หมด {lowStockCount} รายการ
          </div>
        )}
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

      {/* เพิ่มสินค้าใหม่ */}
      <form
        onSubmit={handleAddItem}
        className="grid gap-3 rounded-xl border border-stone-200 bg-white p-5 md:grid-cols-6"
      >
        <div className="md:col-span-6 flex items-center gap-2 font-semibold text-stone-900">
          <Plus className="h-4 w-4 text-amber-800" /> เพิ่มสินค้า / วัตถุดิบใหม่
        </div>
        <input
          required
          placeholder="รหัส SKU (เช่น CLR-003)"
          value={newItem.sku}
          onChange={(e) => setNewItem({ ...newItem, sku: e.target.value })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <input
          required
          placeholder="ชื่อสินค้า *"
          value={newItem.name}
          onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm md:col-span-2"
        />
        <input
          required
          placeholder="หน่วย (หลอด/ชุด/ซอง)"
          value={newItem.unit}
          onChange={(e) => setNewItem({ ...newItem, unit: e.target.value })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <input
          type="number"
          min={0}
          required
          placeholder="จำนวนเริ่มต้น"
          value={newItem.stock_qty}
          onChange={(e) => setNewItem({ ...newItem, stock_qty: Number(e.target.value) })}
          className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="rounded-lg bg-amber-900 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800"
        >
          เพิ่มเข้าคลัง
        </button>
      </form>

      {/* ตารางสินค้าคงเหลือ */}
      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
            <tr>
              <th className="px-4 py-3">รหัส</th>
              <th className="px-4 py-3">ชื่อสินค้า</th>
              <th className="px-4 py-3">หมวดหมู่</th>
              <th className="px-4 py-3 text-right">คงเหลือ</th>
              <th className="px-4 py-3 text-right">จุดแจ้งเตือน</th>
              <th className="px-4 py-3">ปรับยอดด่วน</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-stone-400">
                  กำลังโหลดข้อมูลคลังสินค้า...
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const isLow = Number(item.stock_qty) <= Number(item.reorder_level);
                return (
                  <tr key={item.id} className={isLow ? 'bg-amber-50/50' : ''}>
                    <td className="px-4 py-3 font-mono text-xs text-stone-500">{item.sku}</td>
                    <td className="px-4 py-3 font-semibold text-stone-900">
                      <span className="inline-flex items-center gap-1.5">
                        <Package className="h-4 w-4 text-amber-800" />
                        {item.name}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-stone-600">{item.category}</td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          Number(item.stock_qty) === 0
                            ? 'bg-red-100 text-red-800'
                            : isLow
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {item.stock_qty} {item.unit}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-stone-500">
                      {item.reorder_level} {item.unit}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => adjustStock(item, 5, 'STOCK_IN', 'รับเข้าเพิ่ม +5')}
                          className="rounded bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800"
                        >
                          +5
                        </button>
                        <button
                          onClick={() => adjustStock(item, 1, 'STOCK_IN', 'รับเข้าเพิ่ม +1')}
                          className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          +1
                        </button>
                        <button
                          onClick={() => adjustStock(item, -1, 'ADJUST', 'ปรับลด -1')}
                          className="rounded bg-stone-200 px-2.5 py-1 text-xs font-medium text-stone-800 hover:bg-stone-300"
                        >
                          -1
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ประวัติการเคลื่อนไหวสต็อก */}
      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="mb-3 font-semibold text-stone-900">ประวัติการรับเข้า–ตัดสต็อกล่าสุด</h2>
        {logs.length === 0 ? (
          <p className="text-sm text-stone-400">ยังไม่มีประวัติการเคลื่อนไหวสต็อก</p>
        ) : (
          <div className="space-y-2 text-sm">
            {logs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-stone-50 px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  {Number(log.change_qty) >= 0 ? (
                    <ArrowUpCircle className="h-4 w-4 text-emerald-700" />
                  ) : (
                    <ArrowDownCircle className="h-4 w-4 text-red-600" />
                  )}
                  <span className="font-medium text-stone-900">
                    {log.inventory_items?.name ?? 'สินค้า'}
                  </span>
                  <span
                    className={`font-semibold ${
                      Number(log.change_qty) >= 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {Number(log.change_qty) > 0 ? `+${log.change_qty}` : log.change_qty}{' '}
                    {log.inventory_items?.unit ?? ''}
                  </span>
                  <span className="text-xs text-stone-500">
                    (คงเหลือ {log.balance_after}) {log.note ? `· ${log.note}` : ''}
                  </span>
                </div>
                <span className="text-xs text-stone-400">
                  {new Date(log.created_at).toLocaleString('th-TH')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}