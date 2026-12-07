/** Row shape of public.profiles (see supabase/migrations/001_profiles.sql). */
export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  is_admin: boolean;
  created_at: string;
  updated_at: string;
}
