/** Turns Supabase / network errors into a short message for toasts. */
export function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const e = err as { message?: string; code?: string } | null;
  if (!e?.message) return fallback;
  if (e.code === '23505' && /daily_plans_day/i.test(e.message)) {
    return 'Only one task per day is allowed until you run supabase/migrations/010_daily_multi.sql in the Supabase SQL Editor.';
  }
  if (e.code === '23505') return 'That already exists (duplicate value).';
  if (e.code === '42501' || /row-level security/i.test(e.message)) return 'You do not have permission to do that.';
  if (e.code === '42P01' || /relation .* does not exist|could not find the table/i.test(e.message)) {
    return 'Database tables are missing — run supabase/migrations/002_topics.sql.';
  }
  if (/failed to fetch|network/i.test(e.message)) return 'Network error — check your connection.';
  return e.message;
}
