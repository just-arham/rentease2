export default function ConditionBadge({ c }: { c: string }) {
  const good = c === "good";
  return <span className={"rounded-sm px-2 py-0.5 text-xs font-medium " + (good ? "bg-olive text-ink" : "bg-sand text-bark")}>{good ? "Good condition" : "Bad condition"}</span>;
}
