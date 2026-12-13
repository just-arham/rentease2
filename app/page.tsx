"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { CATEGORIES, Item, rs } from "@/lib/pricing";
import ConditionBadge from "@/components/ConditionBadge";
import ItemIcon from "@/components/ItemIcon";

export default function Home() {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [recs, setRecs] = useState<{ why: string; list: Item[] }>({ why: "", list: [] });
  const [banner, setBanner] = useState("");

  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("submitted");
    if (v === "review") setBanner("Your listing was sent for a quick review because the AI was not fully sure. It will appear once approved.");
    if (v === "live") setBanner("Your listing is live.");
  }, []);

  useEffect(() => {
    supabase.from("items").select("*").order("created_at", { ascending: false }).then(({ data }) => {
      setItems(((data as Item[]) ?? []).filter((i) => (i.review_status ?? "approved") === "approved"));
      setLoading(false);
    });
  }, []);


  useEffect(() => {
    if (!items.length) return;
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      const newest = items.slice(0, 4);
      if (!u.user) return setRecs({ why: "Newest listings. Sign in and browse to get picks made for you.", list: newest });
      const since = new Date(Date.now() - 30 * 864e5).toISOString();
      const { data: ev } = await supabase.from("events").select("type,item_id,category").eq("user_id", u.user.id).gte("created_at", since).order("created_at", { ascending: true }).limit(300);
      const events = ev ?? [];
      if (!events.length) return setRecs({ why: "Newest listings. Search and open items to personalise this row.", list: newest });
      const w: Record<string, number> = { book: 5, save: 3, view: 1.5, search: 1 };
      const score: Record<string, number> = {};
      events.forEach((e, i) => { if (e.category) score[e.category] = (score[e.category] || 0) + (w[e.type] || 1) * Math.pow(0.9, events.length - 1 - i); });
      const seen = new Set(events.filter((e) => e.item_id).map((e) => e.item_id));
      const list = items.filter((i) => score[i.category] && !seen.has(i.id) && i.owner_id !== u.user!.id).sort((a, b) => score[b.category] - score[a.category]).slice(0, 4);
      const top = Object.entries(score).sort((a, b) => b[1] - a[1])[0]?.[0];
      setRecs(list.length ? { why: "Because you looked at " + top + " recently", list } : { why: "Newest listings", list: newest });
    })();
  }, [items]);

  const shown = items.filter(
    (i) => (!cat || i.category === cat) && (i.title + " " + i.category + " " + i.description).toLowerCase().includes(q.toLowerCase())
  );

  // log what people search for (used later for recommendations)
  useEffect(() => {
    if (q.trim().length < 3 || shown.length === 0) return;
    const t = setTimeout(async () => {
      const { data } = await supabase.auth.getUser();
      if (data.user) await supabase.from("events").insert({ user_id: data.user.id, type: "search", category: shown[0].category, query: q.trim() });
    }, 900);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <section className="hero">
      <h1 className="max-w-2xl font-display text-3xl leading-tight text-ink sm:text-5xl">Borrow it from a neighbour’s shelf.</h1>
      <p className="mt-3 max-w-xl text-ink">Cameras, tools, party and camping gear from people in your city, checked by AI for condition and priced fairly.</p>
      {banner && <p className="mt-4 rounded-sm bg-mist p-3 text-forest">{banner}</p>}
      <input className="input mt-6 max-w-xl bg-white" placeholder="Search for a drill, camera, tent…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search items" />
      </section>
      <div className="mt-4 flex flex-wrap gap-2">
        {["", ...CATEGORIES].map((c) => (
          <button key={c} onClick={() => setCat(c)} className={"rounded-sm border px-3 py-1 text-sm " + (cat === c ? "border-ink bg-ink text-sand" : "border-sage hover:bg-olive/50")}>{c || "All"}</button>
        ))}
      </div>

      {!q && !cat && recs.list.length > 0 && (
        <div className="mt-8">
          <h2 className="font-display text-xl text-forest">On the shelf for you</h2>
          <p className="text-sm text-muted">{recs.why}</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recs.list.map((i) => (
              <Link key={i.id} href={"/item/" + i.id} className="tile bg-sand/40 p-3 hover:border-ink">
                <ItemIcon category={i.category} className="h-20" size={56} />
                <h3 className="mt-1 text-sm font-medium">{i.title}</h3>
                <p className="text-sm text-muted">{rs(i.daily_price)} per day</p>
              </Link>
            ))}
          </div>
        </div>
      )}
      {loading ? (
        <p className="mt-8 text-muted">Loading items…</p>
      ) : shown.length === 0 ? (
        <p className="mt-8 text-muted">No items match. Try another word or category.</p>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((i) => (
            <Link key={i.id} href={"/item/" + i.id} className="tile p-3 hover:border-ink">
              {i.photos?.[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={i.photos[0]} alt={i.title} className="h-40 w-full rounded-sm object-cover" />
              ) : (
                <ItemIcon category={i.category} className="h-40" />
              )}
              <h2 className="mt-3 font-display text-lg">{i.title}</h2>
              <p className="text-sm text-muted">{i.category}</p>
              <div className="mt-2 flex items-center justify-between">
                <span className="font-semibold">{rs(i.daily_price)} <span className="text-sm font-normal text-muted">per day</span></span>
                <ConditionBadge c={i.condition} />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
