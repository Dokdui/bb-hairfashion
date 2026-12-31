-- ============================================================================
-- B&B Hairfashion cut & Glow — Initial Database Schema (Phase 2)
-- Supports: 3 Roles, RFC 5545, Walk-in & On-site, Inventory, Contact Logs,
--           Satisfaction Reviews, Atomic Anti-Collision Booking & RLS
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ----------------------------------------------------------------------------
-- 1. Helper Trigger & Sequence
-- ----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.booking_code_seq START 1;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Shop Settings (Singleton: เวลาเปิด-ปิด 10:00 - 22:00, Asia/Bangkok)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shop_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  shop_name TEXT NOT NULL DEFAULT 'B&B Hairfashion cut & Glow',
  tagline TEXT NOT NULL DEFAULT 'รับออกแบบทรงผมทั้งบุรุษและสตรี บริการจบครบวงจร โดยช่างผู้ชำนาญการ',
  timezone TEXT NOT NULL DEFAULT 'Asia/Bangkok',
  open_time TIME NOT NULL DEFAULT '10:00',
  close_time TIME NOT NULL DEFAULT '22:00',
  default_buffer_min INTEGER NOT NULL DEFAULT 10 CHECK (default_buffer_min >= 0),
  late_grace_min INTEGER NOT NULL DEFAULT 15 CHECK (late_grace_min >= 0),
  reschedule_cutoff_hours INTEGER NOT NULL DEFAULT 2 CHECK (reschedule_cutoff_hours >= 0),
  phone TEXT,
  line_id TEXT,
  address TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 3. Profiles (3 บทบาท: admin, staff, customer)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT NOT NULL,
  nickname TEXT,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('admin', 'staff', 'customer')),
  specialty TEXT,
  avatar_url TEXT,
  allergies_note TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

-- กันผู้ใช้แก้ไข role หรือ is_active ของตัวเองผ่าน Browser
CREATE OR REPLACE FUNCTION public.prevent_role_self_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (OLD.role IS DISTINCT FROM NEW.role OR OLD.is_active IS DISTINCT FROM NEW.is_active)
     AND auth.uid() IS NOT NULL
     AND COALESCE(public.current_user_role(), '') <> 'admin' THEN
    RAISE EXCEPTION 'เฉพาะผู้ดูแลระบบเท่านั้นที่แก้ไขสิทธิ์การใช้งานหรือสถานะบัญชีได้';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_prevent_role_change ON public.profiles;
CREATE TRIGGER trg_profiles_prevent_role_change
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_role_self_change();

-- สร้างโปรไฟล์อัตโนมัติทุกครั้งที่มีคนสมัครสมาชิก (บังคับเป็น customer เสมอ)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, phone, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''), split_part(COALESCE(NEW.email, 'customer'), '@', 1)),
    NULLIF(trim(NEW.raw_user_meta_data->>'phone'), ''),
    'customer'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 4. Services & Service Tiers (รองรับระยะเวลาแบบช่วง เช่น 30-50 น., 4-6 ชม.)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT,
  duration_display TEXT NOT NULL,
  allow_onsite BOOLEAN NOT NULL DEFAULT false,
  buffer_after_min INTEGER NOT NULL DEFAULT 10 CHECK (buffer_after_min >= 0),
  travel_before_min INTEGER NOT NULL DEFAULT 0 CHECK (travel_before_min >= 0),
  travel_after_min INTEGER NOT NULL DEFAULT 0 CHECK (travel_after_min >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_services_updated_at ON public.services;
CREATE TRIGGER trg_services_updated_at
  BEFORE UPDATE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.service_tiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  duration_min INTEGER NOT NULL CHECK (duration_min > 0),
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (service_id, name)
);

-- ----------------------------------------------------------------------------
-- 5. Staff Schedules (RFC 5545 RRULE) & Exceptions (EXDATE)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rrule TEXT NOT NULL DEFAULT 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA,SU',
  work_start_time TIME NOT NULL DEFAULT '10:00',
  work_end_time TIME NOT NULL DEFAULT '22:00',
  dtstart DATE NOT NULL DEFAULT CURRENT_DATE,
  until_date DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (work_start_time < work_end_time)
);

CREATE TABLE IF NOT EXISTS public.schedule_exceptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE, -- NULL = วันหยุดทั้งร้าน
  exception_date DATE NOT NULL,
  start_time TIME, -- NULL = หยุดทั้งวัน
  end_time TIME,
  exception_type TEXT NOT NULL CHECK (exception_type IN ('DAY_OFF', 'LEAVE', 'SHOP_HOLIDAY')),
  reason TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (start_time IS NULL AND end_time IS NULL)
    OR (start_time IS NOT NULL AND end_time IS NOT NULL AND start_time < end_time)
  )
);

-- ----------------------------------------------------------------------------
-- 6. Bookings (RFC 5545 VEVENT + Walk-in + On-site + Exclusion Constraint)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uid_rfc5545 TEXT UNIQUE NOT NULL,
  booking_code TEXT UNIQUE NOT NULL,
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL, -- NULL ได้สำหรับ Walk-in
  walkin_customer_name TEXT,
  walkin_customer_phone TEXT,
  staff_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
  service_tier_id UUID NOT NULL REFERENCES public.service_tiers(id) ON DELETE RESTRICT,
  source TEXT NOT NULL DEFAULT 'ONLINE' CHECK (source IN ('ONLINE', 'WALK_IN')),
  location_type TEXT NOT NULL DEFAULT 'IN_SHOP' CHECK (location_type IN ('IN_SHOP', 'ON_SITE')),
  location_address TEXT,
  event_type TEXT, -- เช่น งานรับปริญญา / งานแต่ง / งานสังคม
  price_snapshot NUMERIC(10, 2) NOT NULL CHECK (price_snapshot >= 0),
  duration_min_snapshot INTEGER NOT NULL CHECK (duration_min_snapshot > 0),
  dtstart TIMESTAMPTZ NOT NULL,
  dtend TIMESTAMPTZ NOT NULL,
  reserved_from TIMESTAMPTZ NOT NULL,
  reserved_until TIMESTAMPTZ NOT NULL,
  actual_start_at TIMESTAMPTZ,
  actual_end_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'CONFIRMED' CHECK (
    status IN ('PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'REJECTED')
  ),
  reschedule_count INTEGER NOT NULL DEFAULT 0 CHECK (reschedule_count >= 0),
  customer_note TEXT,
  staff_note TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (dtstart < dtend),
  CHECK (reserved_from < reserved_until),
  CHECK (reserved_from <= dtstart),
  CHECK (customer_id IS NOT NULL OR walkin_customer_name IS NOT NULL),
  CONSTRAINT bookings_no_staff_overlap
    EXCLUDE USING gist (
      staff_id WITH =,
      tstzrange(reserved_from, reserved_until, '[)') WITH &&
    )
    WHERE (status IN ('PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED'))
);

CREATE INDEX IF NOT EXISTS idx_bookings_staff_time ON public.bookings (staff_id, reserved_from, reserved_until);
CREATE INDEX IF NOT EXISTS idx_bookings_customer ON public.bookings (customer_id, dtstart DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON public.bookings (status, dtstart);

DROP TRIGGER IF EXISTS trg_bookings_updated_at ON public.bookings;
CREATE TRIGGER trg_bookings_updated_at
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.booking_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  old_status TEXT,
  new_status TEXT,
  old_dtstart TIMESTAMPTZ,
  new_dtstart TIMESTAMPTZ,
  old_staff_id UUID,
  new_staff_id UUID,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 7. Inventory (Stock สินค้า เช่น สีย้อมผม + สูตรตัดตามบริการ + ประวัติตัด)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL,
  stock_qty NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  reorder_level NUMERIC(10, 2) NOT NULL DEFAULT 3 CHECK (reorder_level >= 0),
  unit_cost NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_inventory_items_updated_at ON public.inventory_items;
CREATE TRIGGER trg_inventory_items_updated_at
  BEFORE UPDATE ON public.inventory_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.service_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  inventory_item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  default_qty NUMERIC(10, 2) NOT NULL CHECK (default_qty > 0),
  UNIQUE (service_id, inventory_item_id)
);

CREATE TABLE IF NOT EXISTS public.inventory_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inventory_item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  change_qty NUMERIC(10, 2) NOT NULL,
  balance_after NUMERIC(10, 2) NOT NULL CHECK (balance_after >= 0),
  action_type TEXT NOT NULL CHECK (action_type IN ('STOCK_IN', 'OUT_BOOKING', 'ADJUST', 'WASTE')),
  note TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 8. Contact Logs (ประวัติข้อมูลติดต่อ + บันทึกสำคัญ เช่น แพ้สารเคมี)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.contact_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  staff_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('PHONE', 'LINE', 'FACEBOOK', 'IN_PERSON', 'EMAIL')),
  summary TEXT NOT NULL,
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 9. Satisfaction Reviews (เกณฑ์ 5 ระดับ: 4.21-5.00 มากที่สุด ฯลฯ)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID UNIQUE NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  score_quality SMALLINT NOT NULL CHECK (score_quality BETWEEN 1 AND 5),
  score_punctuality SMALLINT NOT NULL CHECK (score_punctuality BETWEEN 1 AND 5),
  score_cleanliness SMALLINT NOT NULL CHECK (score_cleanliness BETWEEN 1 AND 5),
  score_service SMALLINT NOT NULL CHECK (score_service BETWEEN 1 AND 5),
  avg_score NUMERIC(4, 2) GENERATED ALWAYS AS (
    ROUND(((score_quality + score_punctuality + score_cleanliness + score_service)::numeric / 4.0), 2)
  ) STORED,
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.get_satisfaction_label(p_score NUMERIC)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN ROUND(p_score, 2) >= 4.21 THEN 'มากที่สุด'
    WHEN ROUND(p_score, 2) >= 3.41 THEN 'มาก'
    WHEN ROUND(p_score, 2) >= 2.61 THEN 'ปานกลาง'
    WHEN ROUND(p_score, 2) >= 1.81 THEN 'น้อย'
    WHEN ROUND(p_score, 2) >= 1.00 THEN 'น้อยที่สุด'
    ELSE '-'
  END;
$$;

-- ----------------------------------------------------------------------------
-- 10. Safe Public Functions (PDPA / RFC 5545 VFREEBUSY)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_bookable_staff()
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  nickname TEXT,
  specialty TEXT,
  avatar_url TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.full_name, p.nickname, p.specialty, p.avatar_url
  FROM public.profiles p
  WHERE p.role IN ('staff', 'admin')
    AND p.is_active = true
  ORDER BY p.full_name;
$$;

CREATE OR REPLACE FUNCTION public.get_busy_slots(
  p_staff_id UUID,
  p_range_start TIMESTAMPTZ,
  p_range_end TIMESTAMPTZ
)
RETURNS TABLE (
  staff_id UUID,
  reserved_from TIMESTAMPTZ,
  reserved_until TIMESTAMPTZ,
  block_status TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT b.staff_id, b.reserved_from, b.reserved_until, b.status
  FROM public.bookings b
  WHERE (p_staff_id IS NULL OR b.staff_id = p_staff_id)
    AND b.status IN ('PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED')
    AND b.reserved_from < p_range_end
    AND b.reserved_until > p_range_start
  ORDER BY b.reserved_from;
$$;

-- ----------------------------------------------------------------------------
-- 11. Atomic RPC: สร้างคิว (Online / Walk-in / On-site) ป้องกันชนเวลา
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_booking_atomic(
  p_staff_id UUID,
  p_service_tier_id UUID,
  p_dtstart TIMESTAMPTZ,
  p_source TEXT DEFAULT 'ONLINE',
  p_location_type TEXT DEFAULT 'IN_SHOP',
  p_customer_id UUID DEFAULT NULL,
  p_walkin_name TEXT DEFAULT NULL,
  p_walkin_phone TEXT DEFAULT NULL,
  p_location_address TEXT DEFAULT NULL,
  p_event_type TEXT DEFAULT NULL,
  p_customer_note TEXT DEFAULT NULL
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_settings public.shop_settings%ROWTYPE;
  v_tier public.service_tiers%ROWTYPE;
  v_service public.services%ROWTYPE;
  v_customer_id UUID;
  v_source TEXT;
  v_dtend TIMESTAMPTZ;
  v_reserved_from TIMESTAMPTZ;
  v_reserved_until TIMESTAMPTZ;
  v_local_start TIMESTAMP;
  v_local_end TIMESTAMP;
  v_status TEXT;
  v_seq BIGINT;
  v_code TEXT;
  v_new_booking public.bookings%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'กรุณาเข้าสู่ระบบก่อนทำการจอง';
  END IF;

  IF v_role = 'customer' THEN
    v_customer_id := v_uid;
    v_source := 'ONLINE';
  ELSE
    v_customer_id := p_customer_id;
    v_source := CASE WHEN p_source IN ('ONLINE', 'WALK_IN') THEN p_source ELSE 'WALK_IN' END;
  END IF;

  IF v_source = 'ONLINE' AND p_dtstart < now() THEN
    RAISE EXCEPTION 'ไม่สามารถจองเวลาย้อนหลังได้';
  END IF;

  IF v_source = 'WALK_IN' AND p_dtstart < (now() - interval '30 minutes') THEN
    RAISE EXCEPTION 'เวลาเริ่ม Walk-in ย้อนหลังเกินกำหนด';
  END IF;

  IF v_customer_id IS NULL AND COALESCE(trim(p_walkin_name), '') = '' THEN
    RAISE EXCEPTION 'กรุณาระบุชื่อลูกค้าสำหรับคิว Walk-in';
  END IF;

  -- ล็อกเฉพาะช่างคนนี้ชั่วคราวตลอด Transaction กันจองพร้อมกันเสี้ยววินาที
  PERFORM pg_advisory_xact_lock(hashtext(p_staff_id::text));

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_staff_id AND role IN ('staff', 'admin') AND is_active = true
  ) THEN
    RAISE EXCEPTION 'ไม่พบช่างที่เลือก หรือช่างปิดรับงานอยู่';
  END IF;

  SELECT * INTO v_settings FROM public.shop_settings WHERE id = 1;
  SELECT * INTO v_tier FROM public.service_tiers WHERE id = p_service_tier_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ไม่พบตัวเลือกบริการที่เลือก';
  END IF;

  SELECT * INTO v_service FROM public.services WHERE id = v_tier.service_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'บริการนี้ปิดให้บริการชั่วคราว';
  END IF;

  IF p_location_type = 'ON_SITE' THEN
    IF NOT v_service.allow_onsite THEN
      RAISE EXCEPTION 'บริการนี้ไม่รองรับการออกนอกสถานที่';
    END IF;
    IF COALESCE(trim(p_location_address), '') = '' THEN
      RAISE EXCEPTION 'กรุณาระบุสถานที่สำหรับงานนอกสถานที่';
    END IF;
  END IF;

  v_dtend := p_dtstart + make_interval(mins => v_tier.duration_min);
  v_local_start := p_dtstart AT TIME ZONE v_settings.timezone;
  v_local_end := v_dtend AT TIME ZONE v_settings.timezone;

  -- ตรวจเวลาเปิด-ปิดร้านสำหรับบริการในร้าน (BVA เช่น 21:10 ได้, 21:11 ไม่ได้สำหรับ 50 นาที)
  IF p_location_type = 'IN_SHOP' THEN
    IF v_local_start::date <> v_local_end::date
       OR v_local_start::time < v_settings.open_time
       OR v_local_end::time > v_settings.close_time THEN
      RAISE EXCEPTION 'กรุณาเลือกเวลาให้อยู่ในช่วงเปิดร้าน (% - % น.)',
        to_char(v_settings.open_time, 'HH24:MI'),
        to_char(v_settings.close_time, 'HH24:MI');
    END IF;
  END IF;

  -- ตรวจ EXDATE (วันลาช่าง / วันหยุดร้าน)
  IF EXISTS (
    SELECT 1 FROM public.schedule_exceptions ex
    WHERE (ex.staff_id IS NULL OR ex.staff_id = p_staff_id)
      AND ex.exception_type IN ('DAY_OFF', 'LEAVE', 'SHOP_HOLIDAY')
      AND ex.exception_date = v_local_start::date
      AND (
        ex.start_time IS NULL OR ex.end_time IS NULL
        OR (v_local_start::time < ex.end_time AND v_local_end::time > ex.start_time)
      )
  ) THEN
    RAISE EXCEPTION 'ช่างหรือร้านหยุดให้บริการในวันและเวลาที่เลือก';
  END IF;

  -- คำนวณช่วงเวลาล็อกจริง (รวม Buffer ทำความสะอาด หรือเวลาเดินทางนอกสถานที่)
  IF p_location_type = 'ON_SITE' THEN
    v_reserved_from := p_dtstart - make_interval(mins => v_service.travel_before_min);
    v_reserved_until := v_dtend + make_interval(mins => v_service.travel_after_min);
    v_status := CASE WHEN v_role = 'admin' THEN 'CONFIRMED' ELSE 'PENDING' END;
  ELSE
    v_reserved_from := p_dtstart;
    v_reserved_until := v_dtend + make_interval(mins => COALESCE(v_service.buffer_after_min, v_settings.default_buffer_min));
    v_status := CASE WHEN v_source = 'WALK_IN' THEN 'IN_PROGRESS' ELSE 'CONFIRMED' END;
  END IF;

  v_seq := nextval('public.booking_code_seq');
  v_code := 'BB-' || to_char(v_local_start, 'YYYYMMDD') || '-' ||
    CASE WHEN v_seq < 10000 THEN lpad(v_seq::text, 4, '0') ELSE v_seq::text END;

  BEGIN
    INSERT INTO public.bookings (
      uid_rfc5545, booking_code, customer_id, walkin_customer_name, walkin_customer_phone,
      staff_id, service_id, service_tier_id, source, location_type, location_address, event_type,
      price_snapshot, duration_min_snapshot, dtstart, dtend, reserved_from, reserved_until,
      actual_start_at, status, customer_note, created_by
    ) VALUES (
      'bk-' || gen_random_uuid()::text || '@bbhairfashion',
      v_code, v_customer_id, NULLIF(trim(p_walkin_name), ''), NULLIF(trim(p_walkin_phone), ''),
      p_staff_id, v_service.id, v_tier.id, v_source, p_location_type,
      NULLIF(trim(p_location_address), ''), NULLIF(trim(p_event_type), ''),
      v_tier.price, v_tier.duration_min, p_dtstart, v_dtend, v_reserved_from, v_reserved_until,
      CASE WHEN v_status = 'IN_PROGRESS' THEN now() ELSE NULL END,
      v_status, NULLIF(trim(p_customer_note), ''), v_uid
    )
    RETURNING * INTO v_new_booking;
  EXCEPTION
    WHEN exclusion_violation THEN
      RAISE EXCEPTION 'ช่วงเวลานี้ถูกจองแล้ว กรุณาเลือกช่วงเวลาว่างอื่น';
  END;

  INSERT INTO public.booking_history (booking_id, actor_id, action, new_status, new_dtstart, new_staff_id, note)
  VALUES (v_new_booking.id, v_uid, 'CREATED_' || v_source, v_new_booking.status, v_new_booking.dtstart, v_new_booking.staff_id, p_customer_note);

  RETURN v_new_booking;
END;
$$;

-- ----------------------------------------------------------------------------
-- 12. Atomic RPC: จบงาน + ตัดเวลาคืนสล็อตว่าง + ตัดสต็อกสินค้า
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.complete_booking_atomic(
  p_booking_id UUID,
  p_materials JSONB DEFAULT '[]'::jsonb,
  p_staff_note TEXT DEFAULT NULL
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := public.current_user_role();
  v_booking public.bookings%ROWTYPE;
  v_now TIMESTAMPTZ := now();
  v_new_reserved_until TIMESTAMPTZ;
  v_elem JSONB;
  v_item_id UUID;
  v_qty NUMERIC(10, 2);
  v_inv public.inventory_items%ROWTYPE;
  v_new_balance NUMERIC(10, 2);
  v_updated public.bookings%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR v_role NOT IN ('admin', 'staff') THEN
    RAISE EXCEPTION 'เฉพาะเจ้าของร้านหรือช่างที่ได้รับมอบหมายเท่านั้นที่ปิดงานได้';
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ไม่พบรายการจองนี้';
  END IF;

  IF v_role = 'staff' AND v_booking.staff_id <> v_uid THEN
    RAISE EXCEPTION 'คุณไม่ได้รับมอบหมายให้ดูแลคิวนี้';
  END IF;

  IF v_booking.status NOT IN ('CONFIRMED', 'IN_PROGRESS') THEN
    RAISE EXCEPTION 'สามารถจบงานได้เฉพาะคิวที่ยืนยันแล้วหรือกำลังให้บริการเท่านั้น (สถานะปัจจุบัน: %)', v_booking.status;
  END IF;

  -- ตัดสต็อกสินค้า (ถ้ามีรายการวัตถุดิบส่งเข้ามา)
  FOR v_elem IN SELECT * FROM jsonb_array_elements(COALESCE(p_materials, '[]'::jsonb))
  LOOP
    v_item_id := (v_elem->>'item_id')::uuid;
    v_qty := (v_elem->>'qty')::numeric;

    IF v_qty < 0 THEN
      RAISE EXCEPTION 'จำนวนสินค้าที่ตัดต้องไม่ติดลบ';
    END IF;
    CONTINUE WHEN v_qty = 0;

    SELECT * INTO v_inv FROM public.inventory_items WHERE id = v_item_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'ไม่พบสินค้าในคลัง (ID: %)', v_item_id;
    END IF;

    IF v_inv.stock_qty < v_qty THEN
      RAISE EXCEPTION 'สต็อก "%" ไม่เพียงพอ (คงเหลือ % % ต้องการใช้ % %)',
        v_inv.name, v_inv.stock_qty, v_inv.unit, v_qty, v_inv.unit;
    END IF;

    UPDATE public.inventory_items
    SET stock_qty = stock_qty - v_qty
    WHERE id = v_item_id
    RETURNING stock_qty INTO v_new_balance;

    INSERT INTO public.inventory_logs (
      inventory_item_id, booking_id, change_qty, balance_after, action_type, note, created_by
    ) VALUES (
      v_item_id, v_booking.id, -v_qty, v_new_balance, 'OUT_BOOKING',
      'ตัดสต็อกจากคิว ' || v_booking.booking_code, v_uid
    );
  END LOOP;

  -- ตัดเวลา: ถ้าจบงานเร็วกว่ากำหนด จะคืนช่องเวลาที่เหลือให้ว่างทันที
  -- และใช้ LEAST กันกรณีช่างกดจบงานเลยเวลาไปชนคิวถัดไปที่เริ่มแล้ว
  v_new_reserved_until := LEAST(
    v_booking.reserved_until,
    GREATEST(v_now, v_booking.reserved_from + interval '1 minute')
  );

  UPDATE public.bookings
  SET
    status = 'COMPLETED',
    actual_start_at = COALESCE(actual_start_at, v_booking.dtstart),
    actual_end_at = v_now,
    reserved_until = v_new_reserved_until,
    staff_note = COALESCE(NULLIF(trim(p_staff_note), ''), staff_note)
  WHERE id = v_booking.id
  RETURNING * INTO v_updated;

  INSERT INTO public.booking_history (booking_id, actor_id, action, old_status, new_status, note)
  VALUES (v_booking.id, v_uid, 'COMPLETED', v_booking.status, 'COMPLETED', p_staff_note);

  RETURN v_updated;
END;
$$;

-- ----------------------------------------------------------------------------
-- 13. Row Level Security (RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.shop_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedule_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

-- shop_settings
DROP POLICY IF EXISTS shop_settings_read ON public.shop_settings;
CREATE POLICY shop_settings_read ON public.shop_settings FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS shop_settings_admin ON public.shop_settings;
CREATE POLICY shop_settings_admin ON public.shop_settings FOR ALL TO authenticated
  USING (public.current_user_role() = 'admin') WITH CHECK (public.current_user_role() = 'admin');

-- profiles
DROP POLICY IF EXISTS profiles_select ON public.profiles;
CREATE POLICY profiles_select ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.current_user_role() IN ('admin', 'staff'));
DROP POLICY IF EXISTS profiles_update_self ON public.profiles;
CREATE POLICY profiles_update_self ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());
DROP POLICY IF EXISTS profiles_admin_all ON public.profiles;
CREATE POLICY profiles_admin_all ON public.profiles FOR ALL TO authenticated
  USING (public.current_user_role() = 'admin') WITH CHECK (public.current_user_role() = 'admin');

-- services & service_tiers
DROP POLICY IF EXISTS services_read ON public.services;
CREATE POLICY services_read ON public.services FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS services_admin ON public.services;
CREATE POLICY services_admin ON public.services FOR ALL TO authenticated
  USING (public.current_user_role() = 'admin') WITH CHECK (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS tiers_read ON public.service_tiers;
CREATE POLICY tiers_read ON public.service_tiers FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS tiers_admin ON public.service_tiers;
CREATE POLICY tiers_admin ON public.service_tiers FOR ALL TO authenticated
  USING (public.current_user_role() = 'admin') WITH CHECK (public.current_user_role() = 'admin');

-- schedules & exceptions (เปิดอ่านได้เพื่อให้ปฏิทินแสดงช่วงเวลาว่างได้โดยไม่เห็นข้อมูลลูกค้า)
DROP POLICY IF EXISTS schedules_read ON public.staff_schedules;
CREATE POLICY schedules_read ON public.staff_schedules FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS schedules_admin ON public.staff_schedules;
CREATE POLICY schedules_admin ON public.staff_schedules FOR ALL TO authenticated
  USING (public.current_user_role() = 'admin') WITH CHECK (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS exceptions_read ON public.schedule_exceptions;
CREATE POLICY exceptions_read ON public.schedule_exceptions FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS exceptions_admin ON public.schedule_exceptions;
CREATE POLICY exceptions_admin ON public.schedule_exceptions FOR ALL TO authenticated
  USING (public.current_user_role() = 'admin') WITH CHECK (public.current_user_role() = 'admin');

-- bookings (อ่านได้เฉพาะเจ้าของคิว, ช่างผู้รับงาน, หรือ Admin)
DROP POLICY IF EXISTS bookings_select ON public.bookings;
CREATE POLICY bookings_select ON public.bookings FOR SELECT TO authenticated
  USING (
    customer_id = auth.uid()
    OR staff_id = auth.uid()
    OR public.current_user_role() = 'admin'
  );
DROP POLICY IF EXISTS bookings_admin_all ON public.bookings;
CREATE POLICY bookings_admin_all ON public.bookings FOR ALL TO authenticated
  USING (public.current_user_role() = 'admin') WITH CHECK (public.current_user_role() = 'admin');

-- booking_history
DROP POLICY IF EXISTS history_select ON public.booking_history;
CREATE POLICY history_select ON public.booking_history FOR SELECT TO authenticated
  USING (
    public.current_user_role() = 'admin'
    OR EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = booking_id
        AND (b.customer_id = auth.uid() OR b.staff_id = auth.uid())
    )
  );

-- inventory (admin จัดการ, staff อ่านดูและตัดผ่าน RPC เท่านั้น)
DROP POLICY IF EXISTS inv_items_read ON public.inventory_items;
CREATE POLICY inv_items_read ON public.inventory_items FOR SELECT TO authenticated
  USING (public.current_user_role() IN ('admin', 'staff'));
DROP POLICY IF EXISTS inv_items_admin ON public.inventory_items;
CREATE POLICY inv_items_admin ON public.inventory_items FOR ALL TO authenticated
  USING (public.current_user_role() = 'admin') WITH CHECK (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS svc_mat_read ON public.service_materials;
CREATE POLICY svc_mat_read ON public.service_materials FOR SELECT TO authenticated
  USING (public.current_user_role() IN ('admin', 'staff'));
DROP POLICY IF EXISTS svc_mat_admin ON public.service_materials;
CREATE POLICY svc_mat_admin ON public.service_materials FOR ALL TO authenticated
  USING (public.current_user_role() = 'admin') WITH CHECK (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS inv_logs_read ON public.inventory_logs;
CREATE POLICY inv_logs_read ON public.inventory_logs FOR SELECT TO authenticated
  USING (public.current_user_role() IN ('admin', 'staff'));
DROP POLICY IF EXISTS inv_logs_admin ON public.inventory_logs;
CREATE POLICY inv_logs_admin ON public.inventory_logs FOR ALL TO authenticated
  USING (public.current_user_role() = 'admin') WITH CHECK (public.current_user_role() = 'admin');

-- contact_logs
DROP POLICY IF EXISTS contact_logs_read ON public.contact_logs;
CREATE POLICY contact_logs_read ON public.contact_logs FOR SELECT TO authenticated
  USING (public.current_user_role() IN ('admin', 'staff'));
DROP POLICY IF EXISTS contact_logs_insert ON public.contact_logs;
CREATE POLICY contact_logs_insert ON public.contact_logs FOR INSERT TO authenticated
  WITH CHECK (public.current_user_role() IN ('admin', 'staff'));
DROP POLICY IF EXISTS contact_logs_admin_mod ON public.contact_logs;
CREATE POLICY contact_logs_admin_mod ON public.contact_logs FOR UPDATE TO authenticated
  USING (public.current_user_role() = 'admin') WITH CHECK (public.current_user_role() = 'admin');
DROP POLICY IF EXISTS contact_logs_admin_del ON public.contact_logs;
CREATE POLICY contact_logs_admin_del ON public.contact_logs FOR DELETE TO authenticated
  USING (public.current_user_role() = 'admin');

-- reviews (ประเมินได้เฉพาะลูกค้าเจ้าของคิวที่ status = COMPLETED)
DROP POLICY IF EXISTS reviews_read ON public.reviews;
CREATE POLICY reviews_read ON public.reviews FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS reviews_insert ON public.reviews;
CREATE POLICY reviews_insert ON public.reviews FOR INSERT TO authenticated
  WITH CHECK (
    customer_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = booking_id
        AND b.customer_id = auth.uid()
        AND b.status = 'COMPLETED'
    )
  );

-- ----------------------------------------------------------------------------
-- 14. Function Permissions
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.create_booking_atomic(UUID, UUID, TIMESTAMPTZ, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_booking_atomic(UUID, UUID, TIMESTAMPTZ, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.complete_booking_atomic(UUID, JSONB, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_booking_atomic(UUID, JSONB, TEXT) TO authenticated;

GRANT EXECUTE ON FUNCTION public.get_bookable_staff() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_busy_slots(UUID, TIMESTAMPTZ, TIMESTAMPTZ) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_satisfaction_label(NUMERIC) TO anon, authenticated;