"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export default function Header() {
  const [email, setEmail] = useState<string | null>(null);
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    async function load(uid: string | null | undefined, mail: string | null | undefined) {
      setEmail(mail ?? null);
      if (!uid) return setAdmin(false);
      const { data } = await supabase.from("admins").select("user_id").eq("user_id", uid).maybeSingle();
      setAdmin(!!data);
    }
    supabase.auth.getSession().then(({ data }) => load(data.session?.user.id, data.session?.user.email));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { load(s?.user.id, s?.user.email); });
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <header className="border-b border-mist bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="font-display text-xl font-bold text-forest">RentEase</Link>
        <nav className="flex flex-wrap items-center gap-4 text-sm">
          {email ? (
            <>
              <Link href="/list" className="hover:underline">List an item</Link>
              <Link href="/owner" className="hover:underline">Requests</Link>
              <Link href="/bookings" className="hover:underline">My bookings</Link>
              {admin && <Link href="/admin" className="font-medium text-saffron hover:underline">Admin</Link>}
              <button className="text-muted hover:underline" onClick={() => supabase.auth.signOut()}>Sign out</button>
            </>
          ) : (
            <Link href="/login" className="btn-line">Sign in</Link>
          )}
        </nav>
      </div>
    </header>
  );
}
