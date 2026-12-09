export default function ConditionBadge({ c }: { c: string }) {
  const good = c === "good";
  return <span className={"rounded-full px-2 py-0.5 text-xs font-medium " + (good ? "bg-mist text-forest" : "bg-amber-100 text-amber-800")}>{good ? "Good condition" : "Bad condition"}</span>;
}
