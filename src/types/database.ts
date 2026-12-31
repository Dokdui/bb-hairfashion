export type UserRole = 'admin' | 'staff' | 'customer';

export interface Profile {
  id: string;
  email: string | null;
  full_name: string;
  nickname: string | null;
  phone: string | null;
  role: UserRole;
  specialty: string | null;
  avatar_url: string | null;
  allergies_note: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}