"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Item, breakdown, rs } from "@/lib/pricing";
import ConditionBadge from "@/components/ConditionBadge";

type Busy = { start_date: string; end_date: string };
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const addDays = (s: string, n: number) => new Date(new Date(s + "T00:00:00Z").getTime() + n * 864e5).toISOString().slice(0, 10);

export default function ItemPage() {
  const { id } = useParams<{ id: string }>();
  const [item, setItem] = useState<Item | null>(null);
  const [days, setDays] = useState(2);
  const [start, setStart] = useState(addDays(today(), 1));
  const [offer, setOffer] = useState(0);
  const [note, setNote] = useState("");
  const [taken, setTaken] = useState<Busy[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      setUserId(u.user?.id ?? null);
      const { data } = await supabase.from("items").select("*").eq("id", id).maybeSingle();
      if (!data) { setMissing(true); return; }
      setItem(data as Item);
      setOffer((data as Item)?.daily_price ?? 0);
      const { data: b } = await supabase.rpc("item_busy", { p_item: id });
      setTaken((b as Busy[]) ?? []);
      if (data && u.user) await supabase.from("events").insert({ user_id: u.user.id, type: "view", item_id: id, category: data.category });
    })();
  }, [id]);

  if (missing) return <p>This item isn’t available. <Link href="/" className="underline">Back to all items</Link></p>;
  if (!item) return <p className="text-muted">Loading…</p>;
  const owned = !!item.owner_id;
  const bidding = owned && !item.instant_book;
  const price = bidding ? offer : item.daily_price;
  const lo = Math.ceil(item.daily_price * 0.7), hi = Math.floor(item.daily_price * 2);
  const end = addDays(start, days);
  const clash = taken.some((t) => start < t.end_date && t.start_date < end);
  const badDate = start < today();
  const badOffer = bidding && (offer < lo || offer > hi);
  const b = breakdown(item, days, price);
  const mine = !!userId && item.owner_id === userId;

  async function book() {
    if (!userId || !item) return;
    setBusy(true);
    setError("");
    const status = !owned ? "confirmed" : item.instant_book ? "accepted" : "requested";
    const { error: e } = await supabase.from("bookings").insert({
      item_id: item.id, renter_id: userId, days, start_date: start, offer_per_day: price, note: bidding ? note.trim().slice(0, 200) || null : null,
      rental_pkr: b.rental, fee_pkr: b.fee, deposit_pkr: b.deposit, status,
    });
    if (e) setError("Could not save the booking: " + e.message);
    else {
      await supabase.from("events").insert({ user_id: userId, type: "book", item_id: item.id, category: item.category });
      setDone(status);
    }
    setBusy(false);
  }

  const msg: Record<string, string> = {
    requested: "Request sent with your offer. If other people want the same dates, the owner chooses. You will see the answer under My bookings.",
    accepted: "Dates reserved for you. Pay the booking fee under My bookings within 24 hours to confirm.",
    confirmed: "Booking confirmed. See it under My bookings.",
  };

  return (
    <div className="grid gap-8 md:grid-cols-2">
      {item.photos?.length ? (
        <div className="space-y-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.photos[0]} alt={item.title} className="h-64 w-full rounded-sm object-cover" />
          <div className="flex gap-2">{item.photos.slice(1).map((u) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={u} src={u} alt="" className="h-16 w-24 rounded-sm object-cover" />
          ))}</div>
        </div>
      ) : (
        <div className="flex h-64 items-center justify-center rounded-sm bg-mist text-8xl">{item.emoji}</div>
      )}
      <div>
        <Link href="/" className="text-sm text-muted hover:underline">Back to all items</Link>
        <h1 className="mt-2 font-display text-3xl text-forest">{item.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-3"><ConditionBadge c={item.condition} /><span className="text-muted">{item.category}</span>{item.instant_book && <span className="rounded-full bg-saffron/20 px-2 py-0.5 text-xs font-medium">Instant booking</span>}</div>
        <p className="mt-4">{item.description}</p>
        <div className="mt-6 tile p-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2">From <input type="date" className="input w-40" min={today()} value={start} onChange={(e) => setStart(e.target.value)} /></label>
            <label className="flex items-center gap-2">Days
              <select className="input w-20" value={days} onChange={(e) => setDays(+e.target.value)}>{[1, 2, 3, 5, 7].map((d) => <option key={d}>{d}</option>)}</select>
            </label>
          </div>
          {taken.length > 0 && <p className="mt-2 text-xs text-muted">Already booked: {taken.map((t) => t.start_date + " to " + t.end_date).join("; ")}</p>}
          {bidding && (
            <div className="mt-3">
              <label className="flex items-center gap-2 text-sm">Your offer per day (asking {rs(item.daily_price)})
                <input type="number" className="input w-28" min={lo} max={hi} value={offer} onChange={(e) => setOffer(+e.target.value)} />
              </label>
              <p className="mt-1 text-xs text-muted">You can offer {rs(lo)} to {rs(hi)}. If several people want the same dates, the owner picks, and higher offers help.</p>
              <textarea className="input mt-2" rows={2} maxLength={200} placeholder="Optional note to the owner (what you need it for)" value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          )}
          <dl className="mt-4 space-y-1 text-sm">
            <div className="flex justify-between"><dt>Rental ({days} × {rs(price)}), paid to the owner</dt><dd>{rs(b.rental)}</dd></div>
            <div className="flex justify-between"><dt>Refundable deposit, paid to the owner</dt><dd>{rs(b.deposit)}</dd></div>
            <div className="flex justify-between border-t border-mist pt-2 font-semibold"><dt>Booking fee (20%), paid online{bidding ? " once the owner accepts" : " now"}</dt><dd>{rs(b.fee)}</dd></div>
          </dl>
          {mine ? (
            <p className="mt-4 rounded-sm bg-mist p-3 text-forest">This is your listing, so you can’t book it.</p>
          ) : done ? (
            <p className="mt-4 rounded-sm bg-mist p-3 text-forest">{msg[done]}</p>
          ) : userId ? (
            <>
              <button className="btn mt-4 w-full" onClick={book} disabled={busy || clash || badDate || badOffer}>
                {busy ? "Saving…" : bidding ? "Send request with my offer" : item.instant_book ? "Book instantly" : "Pay booking fee " + rs(b.fee)}
              </button>
              {clash && <p className="mt-2 text-sm text-red-700">These dates are already booked. Pick other dates.</p>}
              {badDate && <p className="mt-2 text-sm text-red-700">Pick a date from today onwards.</p>}
              {badOffer && <p className="mt-2 text-sm text-red-700">Your offer must be between {rs(lo)} and {rs(hi)} per day.</p>}
              <p className="mt-2 text-xs text-muted">Demo project: no real payment is taken.</p>
            </>
          ) : (
            <Link href="/login" className="btn mt-4 w-full">Sign in to book</Link>
          )}
          {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
        </div>
      </div>
    </div>
  );
}
