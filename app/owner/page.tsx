"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { rs } from "@/lib/pricing";

type Row = { id: string; item_id: string; renter_id: string; start_date: string | null; days: number; offer_per_day: number | null; note: string | null; rental_pkr: number; status: string; created_at: string; items: { title: string; emoji: string } | null };
type Mine = { id: string; title: string; emoji: string; daily_price: number; instant_book: boolean };
const endOf = (r: Row) => new Date(new Date(r.start_date!).getTime() + r.days * 864e5).toISOString().slice(0, 10);
const overlap = (a: Row, b: Row) => a.item_id === b.item_id && !!a.start_date && !!b.start_date && a.start_date < endOf(b) && b.start_date < endOf(a);

export default function OwnerRequests() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [mine, setMine] = useState<Mine[]>([]);
  const [signedIn, setSignedIn] = useState(true);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    await supabase.rpc("expire_old_bookings");
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return setSignedIn(false);
    const { data } = await supabase.from("bookings").select("id,item_id,renter_id,start_date,days,offer_per_day,note,rental_pkr,status,created_at,items!inner(title,emoji,owner_id)").eq("items.owner_id", u.user.id).order("created_at", { ascending: false });
    setRows((data as unknown as Row[]) ?? []);
    const { data: m } = await supabase.from("items").select("id,title,emoji,daily_price,instant_book").eq("owner_id", u.user.id);
    setMine((m as Mine[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function answer(r: Row, status: "accepted" | "declined") {
    setMsg("");
    const { error } = await supabase.from("bookings").update({ status }).eq("id", r.id);
    if (error) setMsg("Could not save: " + error.message);
    else if (status === "accepted") setMsg("Accepted. Any other requests for the same dates were declined automatically.");
    load();
  }
  async function toggle(i: Mine) {
    await supabase.from("items").update({ instant_book: !i.instant_book }).eq("id", i.id);
    load();
  }

  if (!signedIn) return <p>Please <Link href="/login" className="underline">sign in</Link> to see requests.</p>;
  if (!rows) return <p className="text-muted">Loading…</p>;
  const open = rows.filter((r) => r.status === "requested");
  const rest = rows.filter((r) => r.status !== "requested");
  const maxOffer = (r: Row) => Math.max(...open.filter((o) => o.id === r.id || overlap(r, o)).map((o) => o.rental_pkr));
  const hoursLeft = (r: Row) => Math.max(0, Math.round(12 - (Date.now() - new Date(r.created_at).getTime()) / 36e5));

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-forest">Requests for my items</h1>
      {msg && <p className="mt-3 rounded-md bg-mist p-3 text-forest">{msg}</p>}

      <h2 className="mt-6 font-display text-xl font-bold text-forest">Waiting for your answer</h2>
      <p className="text-sm text-muted">Requests expire after 12 hours without an answer. When several people want the same dates, compare their offers and notes, then accept one. The others are declined for you.</p>
      {open.length === 0 ? <p className="mt-3 text-muted">No open requests.</p> : (
        <ul className="mt-3 space-y-3">
          {[...open].sort((a, b) => a.item_id.localeCompare(b.item_id) || b.rental_pkr - a.rental_pkr).map((r) => {
            const rivals = open.filter((o) => o.id !== r.id && overlap(r, o));
            return (
              <li key={r.id} className="rounded-lg border border-mist bg-white p-4">
                <p><span className="mr-2 text-2xl">{r.items?.emoji}</span><b>{r.items?.title}</b>, {r.days} day(s){r.start_date ? " from " + r.start_date : ""}</p>
                <p className="mt-1">Offer <b>{r.offer_per_day ? rs(r.offer_per_day) : "asking price"} per day</b>, total rental {rs(r.rental_pkr)}. <span className="text-sm text-muted">Renter {r.renter_id.slice(-4)}</span></p>
                {r.note && <p className="mt-1 text-sm">“{r.note}”</p>}
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  {rivals.length > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">Competing with {rivals.length} other request(s) for these dates</span>}
                  {rivals.length > 0 && r.rental_pkr === maxOffer(r) && <span className="rounded-full bg-mist px-2 py-0.5 text-forest">Highest offer</span>}
                  <span className="rounded-full bg-mist px-2 py-0.5">Expires in about {hoursLeft(r)} h</span>
                </div>
                <div className="mt-3 flex gap-2">
                  <button className="btn" onClick={() => answer(r, "accepted")}>Accept this one</button>
                  <button className="btn-line" onClick={() => answer(r, "declined")}>Decline</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="mt-8 font-display text-xl font-bold text-forest">My listings</h2>
      {mine.length === 0 ? <p className="mt-2 text-muted">You have not listed anything yet.</p> : (
        <ul className="mt-3 space-y-2">
          {mine.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-mist bg-white p-3">
              <span>{i.emoji} <b>{i.title}</b> <span className="text-sm text-muted">{rs(i.daily_price)} per day</span></span>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={i.instant_book} onChange={() => toggle(i)} />Instant booking</label>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 font-display text-xl font-bold text-forest">Earlier requests</h2>
      {rest.length === 0 ? <p className="mt-2 text-muted">Nothing yet.</p> : (
        <ul className="mt-3 space-y-2">
          {rest.map((r) => (
            <li key={r.id} className="rounded-lg border border-mist bg-white p-3 text-sm">
              {r.items?.emoji} <b>{r.items?.title}</b>, {r.days} day(s){r.start_date ? " from " + r.start_date : ""}, {rs(r.rental_pkr)}. <span className="text-muted">{({ accepted: "Accepted, waiting for the renter to pay the fee", confirmed: "Confirmed", declined: "Declined", expired: "Expired" } as Record<string, string>)[r.status] ?? r.status}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
