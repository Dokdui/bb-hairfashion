-- ============================================================================
-- B&B Hairfashion cut & Glow — Initial Seed Data (Idempotent)
-- ราคาในไฟล์นี้เป็นราคาตัวอย่าง สามารถปรับเป็นราคาจริงของร้านผ่านหน้า Admin ได้
-- ============================================================================

INSERT INTO public.shop_settings (id, shop_name, open_time, close_time, timezone, default_buffer_min, late_grace_min, reschedule_cutoff_hours)
VALUES (1, 'B&B Hairfashion cut & Glow', '10:00', '22:00', 'Asia/Bangkok', 10, 15, 2)
ON CONFLICT (id) DO NOTHING;

-- 10 บริการหลักของร้าน
INSERT INTO public.services (code, name, category, description, duration_display, allow_onsite, buffer_after_min, travel_before_min, travel_after_min, sort_order)
VALUES
  ('men-cut',        'ตัดผมชาย',        'ตัดผม',           'ออกแบบและตัดผมชายตามรูปหน้า', '30–50 นาที', false, 10, 0, 0, 1),
  ('women-cut',      'ตัดผมหญิง (รวมสระ)', 'ตัดผม',       'ตัดและจัดแต่งทรงผมหญิงรวมสระไดร์', '45–60 นาที', false, 10, 0, 0, 2),
  ('men-straight',   'ยืดผมชาย',        'ยืดผม',           'ยืดผมชายตรงเรียบเป็นธรรมชาติ', '180 นาที (3 ชม.)', false, 15, 0, 0, 3),
  ('women-straight', 'ยืดผมหญิง',       'ยืดผม',           'ยืดผมหญิงเรียบตรง เงางาม ตามระดับความยาว', '4–6 ชั่วโมง', false, 15, 0, 0, 4),
  ('men-color',      'ทำสีผมผู้ชาย',    'ทำสีผม',          'ทำสีผมผู้ชาย ระยะเวลาขึ้นกับระดับสีและการฟอก', '2–3 ชั่วโมง', false, 15, 0, 0, 5),
  ('women-color',    'ทำสีผมผู้หญิง',   'ทำสีผม',          'ทำสีผมผู้หญิง ระยะเวลาขึ้นกับความยาวและระดับสี', '3–5 ชั่วโมง', false, 15, 0, 0, 6),
  ('spiral-perm',    'ดัดฝอย',          'ดัดผม',           'ดัดผมทรงฝอยเพิ่มวอลลุ่มและสไตล์', '180 นาที (3 ชม.)', false, 15, 0, 0, 7),
  ('volume-straight','ยืดผมวอลลุ่ม',    'ยืดผม',           'ยืดโคนตรงปลายงุ้มเป็นธรรมชาติมีวอลลุ่ม', '240 นาที (4 ชม.)', false, 15, 0, 0, 8),
  ('treatment',      'ทรีตเมนต์',       'บำรุงผม',         'บำรุงและฟื้นฟูเส้นผมอย่างล้ำลึก', '60 นาที (1 ชม.)', false, 10, 0, 0, 9),
  ('makeup-hair',    'แต่งหน้าทำผม',    'แต่งหน้า/นอกสถานที่', 'รับแต่งหน้าทำผม งานรับปริญญา งานแต่ง และงานสังคมต่างๆ (รับงานนอกสถานที่)', '120 นาที (2 ชม.)', true, 15, 30, 30, 10)
ON CONFLICT (code) DO NOTHING;

-- ระดับย่อย (Sub-tiers) เพื่อให้ปฏิทินล็อกช่องเวลาได้แม่นยำ
INSERT INTO public.service_tiers (service_id, name, duration_min, price, sort_order)
SELECT s.id, t.tier_name, t.duration_min, t.price, t.sort_order
FROM (VALUES
  ('men-cut',         'ทรงทั่วไป / เก็บรายละเอียด',        30,  150, 1),
  ('men-cut',         'ออกแบบทรง / แฟชั่น',               50,  250, 2),
  ('women-cut',       'ผมสั้น / ตัดแต่ง (รวมสระ)',        45,  300, 1),
  ('women-cut',       'ผมยาว / ออกแบบทรง (รวมสระ)',      60,  400, 2),
  ('men-straight',    'มาตรฐาน (3 ชม.)',                 180,  800, 1),
  ('women-straight',  'ผมสั้น (4 ชม.)',                  240, 1500, 1),
  ('women-straight',  'ผมประบ่า (5 ชม.)',                300, 2000, 2),
  ('women-straight',  'ผมยาว / หนา (6 ชม.)',             360, 2500, 3),
  ('men-color',       'สีทั่วไป / ไม่ฟอก (2 ชม.)',       120,  800, 1),
  ('men-color',       'ฟอกสี / ทำระดับสีสว่าง (3 ชม.)',  180, 1200, 2),
  ('women-color',     'ผมสั้น / สีพื้นฐาน (3 ชม.)',      180, 1500, 1),
  ('women-color',     'ผมประบ่า / ไฮไลต์ (4 ชม.)',       240, 2200, 2),
  ('women-color',     'ผมยาว / ฟอกสีระดับสูง (5 ชม.)',   300, 2900, 3),
  ('spiral-perm',     'มาตรฐาน (3 ชม.)',                 180, 1500, 1),
  ('volume-straight', 'มาตรฐาน (4 ชม.)',                 240, 2200, 1),
  ('treatment',       'บำรุงฟื้นฟูมาตรฐาน (1 ชม.)',        60,  500, 1),
  ('makeup-hair',     'แต่งหน้าทำผม (ในร้าน / นอกสถานที่)', 120, 1500, 1)
) AS t(service_code, tier_name, duration_min, price, sort_order)
JOIN public.services s ON s.code = t.service_code
ON CONFLICT (service_id, name) DO NOTHING;

-- สินค้าในคลังตัวอย่าง (สำหรับทดสอบระบบตัดสต็อก)
INSERT INTO public.inventory_items (sku, name, category, unit, stock_qty, reorder_level, unit_cost)
VALUES
  ('CLR-001', 'ครีมย้อมผม โทนธรรมชาติ (หลอด)', 'สีย้อมผม', 'หลอด', 20, 5, 120),
  ('CLR-002', 'ครีมฟอกสีผม / ผงฟอก',            'สีย้อมผม', 'ซอง',  15, 4,  85),
  ('STR-001', 'ชุดน้ำยายืดผม (A+B)',             'น้ำยายืด', 'ชุด',  12, 3, 250),
  ('PRM-001', 'ชุดน้ำยาดัดผม',                   'น้ำยาดัด', 'ชุด',  10, 3, 220),
  ('TRT-001', 'ครีมทรีตเมนต์บำรุงผม (กระปุกตวง)', 'บำรุงผม',  'ครั้ง', 30, 8,  60)
ON CONFLICT (sku) DO NOTHING;

-- ผูกสูตรใช้วัตถุดิบเริ่มต้นกับบริการ (ช่างปรับจำนวนที่ใช้จริงได้ตอนกดจบงาน)
INSERT INTO public.service_materials (service_id, inventory_item_id, default_qty)
SELECT s.id, i.id, m.qty
FROM (VALUES
  ('men-color',       'CLR-001', 1),
  ('women-color',     'CLR-001', 2),
  ('men-straight',    'STR-001', 1),
  ('women-straight',  'STR-001', 1),
  ('volume-straight', 'STR-001', 1),
  ('spiral-perm',     'PRM-001', 1),
  ('treatment',       'TRT-001', 1)
) AS m(service_code, item_sku, qty)
JOIN public.services s ON s.code = m.service_code
JOIN public.inventory_items i ON i.sku = m.item_sku
ON CONFLICT (service_id, inventory_item_id) DO NOTHING;