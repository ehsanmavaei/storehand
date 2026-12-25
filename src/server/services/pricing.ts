import { applyPercentDiscount } from "@/lib/money";

export type DiscountWindow = {
  percent: number;
  startsAt: Date;
  endsAt: Date;
  cancelledAt: Date | null;
};

export function isDiscountActive(
  discount: DiscountWindow,
  now: Date,
): boolean {
  return (
    discount.cancelledAt === null &&
    discount.startsAt <= now &&
    discount.endsAt > now
  );
}

export function salePriceMinor(
  priceMinor: number,
  discounts: DiscountWindow[],
  now: Date,
): number {
  const active = discounts.find((discount) => isDiscountActive(discount, now));
  if (!active) {
    return priceMinor;
  }
  return applyPercentDiscount(priceMinor, active.percent);
}
