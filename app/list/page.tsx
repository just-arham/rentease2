"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { CATEGORIES, rs, suggestPrice } from "@/lib/pricing";

const ANGLES = ["Front", "Back", "Close-up of any wear or damage"];
type Grade = { condition: "good" | "bad" | "unusable"; confidence: number; item_matches: boolean; defects: string[]; photo_issues: string[]; reasoning: string };

export default function ListItem() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [step, setStep] = useState<"details" | "camera" | "grading" | "result">("details");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [value, setValue] = useState("");
  const [description, setDescription] = useState("");
  const [blobs, setBlobs] = useState<Blob[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [grade, setGrade] = useState<Grade | null>(null);
  const [price, setPrice] = useState(0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [instant, setInstant] = useState(false);

  // camera state
  const videoRef = useRef<HTMLVideoElement>(null);
  const streak = useRef(0);
  const [checks, setChecks] = useState([false, false, false]);
  const [ready, setReady] = useState(false);
  const [camError, setCamError] = useState("");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);

  useEffect(() => {
    if (step !== "camera") return;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval>;
    let cancelled = false;
    streak.current = 0;
    setReady(false);
    if (!navigator.mediaDevices?.getUserMedia) { setCamError("The camera needs a secure (https) connection and a device with a camera."); return; }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then((s) => {
        if (cancelled) { s.getTracks().forEach((t) => t.stop()); return; }
        stream = s;
        const v = videoRef.current!;
        v.srcObject = s;
        v.play().catch(() => {});
        timer = setInterval(runChecks, 250);
      })
      .catch(() => setCamError("The camera could not be opened. Allow camera access in your browser, and use a device with a camera."));
    return () => {
      cancelled = true;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  function runChecks() {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const w = 160, h = 120;
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(v, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    const g = new Float32Array(w * h);
    let sum = 0;
    for (let i = 0; i < w * h; i++) { g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; sum += g[i]; }
    const brightness = sum / (w * h);
    let a = 0, b = 0, n = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const l = g[i - w] + g[i + w] + g[i - 1] + g[i + 1] - 4 * g[i];
      a += l; b += l * l; n++;
    }
    const sharp = b / n - (a / n) * (a / n);
    const ok = [brightness > 60 && brightness < 200, sharp > 40, Math.min(v.videoWidth, v.videoHeight) >= 480];
    streak.current = ok.every(Boolean) ? streak.current + 1 : 0;
    setChecks(ok);
    setReady(streak.current >= 5);
  }

  function snap() {
    const v = videoRef.current!;
    const scale = Math.min(1, 800 / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    c.toBlob(
      (blob) => {
        if (!blob) return;
        const nb = [...blobs, blob];
        setBlobs(nb);
        setPreviews([...previews, URL.createObjectURL(blob)]);
        streak.current = 0;
        setReady(false);
        if (nb.length >= 3) runGrading(nb);
      },
      "image/jpeg",
      0.75
    );
  }

  const toB64 = (b: Blob) => new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.readAsDataURL(b); });

  async function runGrading(list: Blob[]) {
    setStep("grading");
    setErr("");
    try {
      const { data: s } = await supabase.auth.getSession();
      const photos = await Promise.all(list.map(toB64));
      const res = await fetch("/api/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + s.session?.access_token },
        body: JSON.stringify({ title, category, photos }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Grading failed");
      setGrade(j);
      if (j.condition !== "unusable") setPrice(suggestPrice(+value, j.condition));
      setStep("result");
    } catch (e) {
      setErr((e as Error).message);
      setStep("result");
      setGrade(null);
    }
  }

  function startOver() {
    setBlobs([]); setPreviews([]); setGrade(null); setErr(""); setCamError(""); setStep("details");
  }

  async function publish() {
    if (!grade || grade.condition === "unusable" || !userId) return;
    setBusy(true);
    setErr("");
    try {
      const urls: string[] = [];
      for (let i = 0; i < blobs.length; i++) {
        const path = `${userId}/${Date.now()}-${i}.jpg`;
        const { error } = await supabase.storage.from("item-photos").upload(path, blobs[i], { contentType: "image/jpeg" });
        if (error) throw error;
        urls.push(supabase.storage.from("item-photos").getPublicUrl(path).data.publicUrl);
      }
      const pending = grade.confidence < 0.7 || !grade.item_matches;
      const { error } = await supabase.from("items").insert({
        owner_id: userId, title, category, description, market_value: +value, condition: grade.condition,
        daily_price: price, emoji: "📦", photos: urls, ai_confidence: grade.confidence, ai_notes: grade.reasoning, review_status: pending ? "pending" : "approved", instant_book: instant,
      });
      if (error) throw error;
      router.push("/?submitted=" + (pending ? "review" : "live"));
    } catch (e) {
      setErr("Could not publish: " + (e as { message?: string }).message);
      setBusy(false);
    }
  }

  if (userId === undefined) return <p className="text-muted">Loading…</p>;
  if (userId === null) return <p>Please <Link href="/login" className="underline">sign in</Link> to list an item.</p>;

  const names = ["Lighting", "Sharpness", "Resolution"];
  const sugg = grade && grade.condition !== "unusable" ? suggestPrice(+value, grade.condition) : 0;

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="font-display text-2xl text-forest">List an item</h1>

      {step === "details" && (
        <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); setStep("camera"); }}>
          <input className="input" required placeholder="What is it? (e.g. Canon DSLR with lens)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
          <input className="input" required type="number" min={500} placeholder="Market value in rupees" value={value} onChange={(e) => setValue(e.target.value)} />
          <textarea className="input" rows={3} placeholder="Describe what is included" value={description} onChange={(e) => setDescription(e.target.value)} />
          <button className="btn w-full">Next: take photos</button>
        </form>
      )}

      {step === "camera" && (
        <div className="mt-4">
          <p className="text-sm text-muted">Photo {blobs.length + 1} of 3: <b className="text-ink">{ANGLES[blobs.length]}</b>. The button unlocks when the picture is sharp and well lit. Gallery uploads are not allowed.</p>
          {camError ? <p className="mt-3 rounded-sm bg-red-50 p-3 text-red-800">{camError}</p> : (
            <>
              <video ref={videoRef} playsInline muted className="mt-3 w-full rounded-sm bg-black" />
              <div className="mt-2 flex flex-wrap gap-2 text-sm">
                {names.map((n, i) => <span key={n} className={"rounded-full px-3 py-1 " + (checks[i] ? "bg-mist text-forest" : "bg-red-50 text-red-800")}>{checks[i] ? "OK" : "Fix"}: {n}</span>)}
                <span className={"rounded-full px-3 py-1 " + (ready ? "bg-mist text-forest" : "bg-amber-100 text-amber-800")}>{ready ? "Hold still: ready" : "Hold steady…"}</span>
              </div>
              <button className="btn mt-3 w-full" disabled={!ready} onClick={snap}>Take photo</button>
            </>
          )}
          <div className="mt-3 flex gap-2">{previews.map((p) => /* eslint-disable-next-line @next/next/no-img-element */ <img key={p} src={p} alt="" className="h-16 w-24 rounded-sm object-cover" />)}</div>
        </div>
      )}

      {step === "grading" && <p className="mt-6 text-muted">Checking your photos… this takes a few seconds.</p>}

      {step === "result" && (
        <div className="mt-4 space-y-3">
          <div className="flex gap-2">{previews.map((p) => /* eslint-disable-next-line @next/next/no-img-element */ <img key={p} src={p} alt="" className="h-16 w-24 rounded-sm object-cover" />)}</div>
          {!grade ? (
            <>
              <p className="rounded-sm bg-red-50 p-3 text-red-800">{err}</p>
              <button className="btn" onClick={() => runGrading(blobs)}>Try the check again</button>
            </>
          ) : (
            <div className="tile p-4">
              <p>Condition: <b>{grade.condition === "good" ? "Good" : grade.condition === "bad" ? "Bad" : "Unusable"}</b> <span className="text-muted">({Math.round(grade.confidence * 100)}% sure)</span></p>
              <p className="mt-1 text-sm">{grade.reasoning}</p>
              {grade.defects.length > 0 && <p className="mt-1 text-sm text-muted">Noted: {grade.defects.join(", ")}</p>}
              {!grade.item_matches && <p className="mt-2 rounded-sm bg-amber-100 p-2 text-sm text-amber-800">The photos may not show a “{title}”. Retake them if that is wrong.</p>}
              {grade.confidence < 0.7 && <p className="mt-2 text-sm text-amber-800">Low confidence: this listing would go to a human check in a full launch.</p>}
              {grade.condition === "unusable" ? (
                <p className="mt-3 font-medium">This item can’t be listed. Repair it or sell it instead.</p>
              ) : (
                <div className="mt-3">
                  <p className="text-sm">Suggested price: <b>{rs(sugg)} per day</b> (4% of value × condition × demand). You can adjust it by up to 20%.</p>
                  <input className="input mt-2 w-40" type="number" min={Math.round(sugg * 0.8)} max={Math.round(sugg * 1.2)} value={price} onChange={(e) => setPrice(+e.target.value)} aria-label="Daily price" />
                </div>
              )}
            </div>
          )}
          {err && grade && <p className="text-sm text-red-700">{err}</p>}
          {grade && grade.condition !== "unusable" && (
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={instant} onChange={(e) => setInstant(e.target.checked)} />
              <span>Accept bookings instantly at my price. Renters book without waiting for me, first come first served. Leave this off to review requests and compare offers.</span></label>
          )}
          <div className="flex gap-2">
            {grade && grade.condition !== "unusable" && <button className="btn" disabled={busy || price < sugg * 0.8 || price > sugg * 1.2} onClick={publish}>{busy ? "Publishing…" : "Publish listing"}</button>}
            <button className="btn-line" onClick={startOver}>Start over</button>
          </div>
        </div>
      )}
    </div>
  );
}
