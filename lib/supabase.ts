import { createClient } from "@supabase/supabase-js";

if (typeof window !== "undefined" && !process.env.NEXT_PUBLIC_SUPABASE_URL) console.error("ShareShelfAi: NEXT_PUBLIC_SUPABASE_URL is not set.");
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "http://localhost:54321",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "public-anon-key-placeholder"
);
