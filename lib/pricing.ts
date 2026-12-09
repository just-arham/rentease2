export type Item = {
  id: string; title: string; category: string; description: string;
  market_value: number; condition: "good" | "bad"; daily_price: number; emoji: string; photos?: string[] | null; owner_id?: string | null; instant_book?: boolean; review_status?: string; ai_confidence?: number | null; ai_notes?: string | null;
};
export const CATEGORIES = ["Cameras", "Tools", "Event gear", "Camping", "Electronics"];
export const BOOKING_FEE_RATE = 0.2; // paid online to the platform
export const DEPOSIT_RATE = 0.2; // paid directly to the owner
export const rs = (n: number) => "Rs " + Math.round(n).toLocaleString("en-PK");
export function breakdown(item: Item, days: number, price?: number) {
  const rental = (price ?? item.daily_price) * days;
  return { rental, fee: Math.round(rental * BOOKING_FEE_RATE), deposit: Math.round((item.market_value * DEPOSIT_RATE) / 100) * 100 };
}

export const CONDITION_MULTIPLIER = { good: 1, bad: 0.65 } as const;
// about 4% of market value per day, scaled by condition, with a small demand factor
export function suggestPrice(marketValue: number, condition: "good" | "bad") {
  return Math.round((marketValue * 0.04 * CONDITION_MULTIPLIER[condition] * 1.1) / 10) * 10;
}
