export default function ConditionBadge({ c }: { c: string }) {
  const good = c === "good";
  return <span className={"rounded-sm px-2 py-0.5 text-xs font-medium " + (good ? "bg-olive text-ink" : "bg-[#F2D3B0] text-[#7A3F17]")}>{good ? "Good condition" : "Bad condition"}</span>;
}
