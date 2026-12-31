import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง'),
  password: z.string().min(6, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร'),
});

export const registerSchema = z
  .object({
    full_name: z.string().trim().min(2, 'กรุณากรอกชื่อ-นามสกุล (อย่างน้อย 2 ตัวอักษร)'),
    phone: z
      .string()
      .trim()
      .regex(/^0[0-9]{9}$/, 'เบอร์โทรศัพท์ต้องเป็นตัวเลข 10 หลัก ขึ้นต้นด้วย 0'),
    email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง'),
    password: z.string().min(6, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร'),
    confirmPassword: z.string().min(6, 'กรุณายืนยันรหัสผ่าน'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน',
    path: ['confirmPassword'],
  });