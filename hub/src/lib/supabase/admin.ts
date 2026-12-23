import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "../env";

/** Secret key: bypasses RLS. Only for Storage signed URLs and Auth user administration. */
export const supabaseAdmin = () =>
  createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SECRET_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } });
