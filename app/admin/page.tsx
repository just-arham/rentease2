"use client";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Item, rs } from "@/lib/pricing";

export default function Admin() {
  const [state, setState] = useState<"loading" | "denied" | "ok">("loading");
  const [pending, setPending] = useState<Item[]>([]);
  const [err, setErr] = useState("");
  const [spot, setSpot] = useState<Item[]>([]);

  const load = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return setState("denied");
    const { data: a } = await supabase.from("admins").select("user_id").eq("user_id", u.user.id).maybeSingle();
    if (!a) return setState("denied");
    const { data } = await supabase.from("items").select("*").eq("review_status", "pending").order("created_at", { ascending: false });
    setPending((data as Item[]) ?? []);
    setState("ok");
  }, []);
  useEffect(() => { load(); }, [load]);

  async function approve(id: string) {
    const { error } = await supabase.from("items").update({ review_status: "approved" }).eq("id", id);
    setErr(error ? error.message : "");
    load();
  }
  async function remove(id: string) {
    const { error } = await supabase.from("items").delete().eq("id", id);
    setErr(error ? error.message : "");
    load();
  }

  async function pickSpotChecks() {
    const { data } = await supabase.from("items").select("*").eq("review_status", "approved").not("ai_confidence", "is", null).limit(100);
    const all = ((data as Item[]) ?? []).sort(() => Math.random() - 0.5);
    setSpot(all.slice(0, 5));
  }
  async function spotAct(id: string, what: "ok" | "review" | "remove") {
    let error: { message: string } | null = null;
    if (what === "review") ({ error } = await supabase.from("items").update({ review_status: "pending" }).eq("id", id));
    if (what === "remove") ({ error } = await supabase.from("items").delete().eq("id", id));
    setErr(error ? error.message : "");
    if (!error) setSpot((l) => l.filter((i) => i.id !== id));
    load();
  }

  if (state === "loading") return <p className="text-muted">Loading…</p>;
  if (state === "denied") return <p>This page is for administrators only.</p>;
  return (
    <div>
      <h1 className="font-display text-2xl text-forest">Listings waiting for review</h1>
      <p className="mt-1 text-sm text-muted">Listings appear here when the AI was less than 70% sure or the photos did not match the item.</p>
      {err && <p className="mt-2 text-sm text-red-700">{err}</p>}
      {pending.length === 0 ? <p className="mt-4 text-muted">Nothing to review.</p> : (
        <ul className="mt-4 space-y-4">
          {pending.map((i) => (
            <li key={i.id} className="tile p-4">
              <div className="flex gap-2">{(i.photos ?? []).map((u) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={u} src={u} alt="" className="h-20 w-28 rounded-sm object-cover" />
              ))}</div>
              <p className="mt-2"><b>{i.title}</b> ({i.category}) graded <b>{i.condition}</b>, {Math.round((i.ai_confidence ?? 0) * 100)}% sure. Suggested {rs(i.daily_price)} per day.</p>
              {i.ai_notes && <p className="text-sm text-muted">{i.ai_notes}</p>}
              <div className="mt-3 flex gap-2">
                <button className="btn" onClick={() => approve(i.id)}>Approve</button>
                <button className="btn-line" onClick={() => remove(i.id)}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <h2 className="mt-10 font-display text-xl text-forest">Random spot check</h2>
      <p className="text-sm text-muted">Listings the AI approved on its own are never all reviewed. Check a random sample to catch mistakes.</p>
      <button className="btn-line mt-3" onClick={pickSpotChecks}>Pick 5 random approved listings</button>
      <ul className="mt-4 space-y-4">
        {spot.map((i) => (
          <li key={i.id} className="tile p-4">
            <div className="flex gap-2">{(i.photos ?? []).map((u) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={u} src={u} alt="" className="h-20 w-28 rounded-sm object-cover" />
            ))}</div>
            <p className="mt-2"><b>{i.title}</b> graded <b>{i.condition}</b>, {Math.round((i.ai_confidence ?? 0) * 100)}% sure. {i.ai_notes}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn" onClick={() => spotAct(i.id, "ok")}>Looks fine</button>
              <button className="btn-line" onClick={() => spotAct(i.id, "review")}>Send back to review</button>
              <button className="btn-line" onClick={() => spotAct(i.id, "remove")}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
