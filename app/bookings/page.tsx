"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { rs } from "@/lib/pricing";

type Row = { id: string; start_date: string | null; offer_per_day: number | null; days: number; rental_pkr: number; fee_pkr: number; deposit_pkr: number; status: string; items: { title: string; emoji: string } | null };
const LABEL: Record<string, string> = { requested: "Waiting for the owner", accepted: "Accepted: pay the booking fee", confirmed: "Confirmed", declined: "Declined by the owner", expired: "Expired" };

export default function Bookings() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [signedIn, setSignedIn] = useState(true);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    await supabase.rpc("expire_old_bookings");
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return setSignedIn(false);
    const { data } = await supabase.from("bookings").select("*, items(title, emoji)").eq("renter_id", u.user.id).order("created_at", { ascending: false });
    setRows((data as unknown as Row[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function pay(id: string) {
    setErr("");
    const { error } = await supabase.from("bookings").update({ status: "confirmed" }).eq("id", id);
    if (error) setErr("Could not confirm: " + error.message);
    load();
  }

  if (!signedIn) return <p>Please <Link href="/login" className="underline">sign in</Link> to see your bookings.</p>;
  if (!rows) return <p className="text-muted">Loading…</p>;
  return (
    <div>
      <h1 className="font-display text-2xl text-forest">My bookings</h1>
      {err && <p className="mt-2 text-sm text-red-700">{err}</p>}
      {rows.length === 0 ? <p className="mt-4 text-muted">No bookings yet. <Link href="/" className="underline">Find something to rent</Link>.</p> : (
        <ul className="mt-4 space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="tile p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span><span className="mr-2 text-2xl">{r.items?.emoji}</span><b>{r.items?.title}</b> for {r.days} day(s){r.start_date ? ", from " + r.start_date : ""}{r.offer_per_day ? " at " + rs(r.offer_per_day) + " per day" : ""}</span>
                <span className={"rounded-full px-3 py-1 text-sm " + (r.status === "confirmed" ? "bg-mist text-forest" : (r.status === "declined" || r.status === "expired") ? "bg-red-50 text-red-800" : "bg-amber-100 text-amber-800")}>{LABEL[r.status] ?? r.status}</span>
              </div>
              <p className="mt-1 text-sm text-muted">Rental {rs(r.rental_pkr)} and deposit {rs(r.deposit_pkr)} go to the owner. Booking fee {rs(r.fee_pkr)} is paid online.</p>
              {r.status === "accepted" && <button className="btn mt-3" onClick={() => pay(r.id)}>Pay booking fee {rs(r.fee_pkr)}</button>}
              {r.status === "confirmed" && <p className="mt-2 text-sm text-forest">Pay the deposit and arrange pickup with the owner. Contact details are shared here in the full launch.</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
