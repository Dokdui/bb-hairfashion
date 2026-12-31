import type { UserRole } from '@/types/database';

export const SHOP_CONFIG = {
  name: 'B&B Hairfashion cut & Glow',
  tagline: 'รับออกแบบทรงผมทั้งบุรุษและสตรี บริการจบครบวงจร โดยช่างผู้ชำนาญการ',
  timezone: 'Asia/Bangkok',
  openTime: '10:00',
  closeTime: '22:00',
  defaultBufferMin: 10,
  lateGraceMin: 15,
  rescheduleCutoffHours: 2,
} as const;

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'เจ้าของร้าน (ผู้ดูแลระบบ)',
  staff: 'ช่าง / พนักงาน',
  customer: 'ลูกค้า',
};

export const ROLE_HOME_PATH: Record<UserRole, string> = {
  admin: '/admin/dashboard',
  staff: '/staff/dashboard',
  customer: '/booking',
};

export function getSatisfactionLabel(score: number): string {
  const s = Number(score.toFixed(2));
  if (s >= 4.21) return 'มากที่สุด';
  if (s >= 3.41) return 'มาก';
  if (s >= 2.61) return 'ปานกลาง';
  if (s >= 1.81) return 'น้อย';
  if (s >= 1.0) return 'น้อยที่สุด';
  return '-';
}