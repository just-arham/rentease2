const ART: Record<string, { bg: string; svg: JSX.Element }> = {
  Cameras: { bg: "#DB8238", svg: (<svg viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="40" fill="#33401E" /><circle cx="48" cy="48" r="26" fill="#EBC874" /><circle cx="48" cy="48" r="12" fill="#33401E" /></svg>) },
  Tools: { bg: "#33401E", svg: (<svg viewBox="0 0 110 90" aria-hidden="true"><rect x="8" y="30" width="70" height="30" rx="4" fill="#EBC874" /><circle cx="84" cy="45" r="18" fill="#E5563B" /><rect x="30" y="60" width="16" height="24" fill="#DB8238" /></svg>) },
  "Event gear": { bg: "#E5563B", svg: (<svg viewBox="0 0 84 100" aria-hidden="true"><rect x="4" y="4" width="76" height="92" rx="8" fill="#33401E" /><circle cx="42" cy="34" r="12" fill="#EBC874" /><circle cx="42" cy="68" r="20" fill="#EBC874" /></svg>) },
  Camping: { bg: "#EBC874", svg: (<svg viewBox="0 0 96 80" aria-hidden="true"><polygon points="48,6 92,74 4,74" fill="#33401E" /><polygon points="48,34 66,74 30,74" fill="#DB8238" /></svg>) },
  Electronics: { bg: "#A9B09A", svg: (<svg viewBox="0 0 96 90" aria-hidden="true"><path d="M16 56V48a32 32 0 0 1 64 0v8" fill="none" stroke="#33401E" strokeWidth="8" strokeLinecap="round" /><rect x="8" y="52" width="20" height="30" rx="6" fill="#E5563B" /><rect x="68" y="52" width="20" height="30" rx="6" fill="#E5563B" /></svg>) },
};

export default function ItemIcon({ category, className = "h-40", size = 96 }: { category: string; className?: string; size?: number }) {
  const a = ART[category] ?? ART.Electronics;
  return (
    <div className={"flex items-center justify-center rounded-sm " + className} style={{ background: a.bg }}>
      <div style={{ width: size }}>{a.svg}</div>
    </div>
  );
}
