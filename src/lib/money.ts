const ZERO_DECIMAL_CURRENCIES = new Set([
  "BIF",
  "CLP",
  "DJF",
  "GNF",
  "ISK",
  "JPY",
  "KMF",
  "KRW",
  "PYG",
  "RWF",
  "UGX",
  "VND",
  "VUV",
  "XAF",
  "XOF",
  "XPF",
]);

const THREE_DECIMAL_CURRENCIES = new Set([
  "BHD",
  "IQD",
  "JOD",
  "KWD",
  "LYD",
  "OMR",
  "TND",
]);

export function currencyDecimalPlaces(currency: string): number {
  const code = currency.trim().toUpperCase();
  if (ZERO_DECIMAL_CURRENCIES.has(code)) {
    return 0;
  }
  if (THREE_DECIMAL_CURRENCIES.has(code)) {
    return 3;
  }
  return 2;
}

export function minorUnitsPerMajor(currency: string): number {
  return 10 ** currencyDecimalPlaces(currency);
}

export function assertMinorUnits(amount: number, label = "amount"): void {
  if (!Number.isInteger(amount)) {
    throw new Error(`${label} must be a whole number of minor units.`);
  }
}

export function assertNonNegativeMinorUnits(
  amount: number,
  label = "amount",
): void {
  assertMinorUnits(amount, label);
  if (amount < 0) {
    throw new Error(`${label} cannot be negative.`);
  }
}

export function majorToMinor(amount: number, currency: string): number {
  const factor = minorUnitsPerMajor(currency);
  const minor = Math.round(amount * factor);
  assertMinorUnits(minor);
  return minor;
}

export function minorToMajor(amount: number, currency: string): number {
  assertMinorUnits(amount);
  return amount / minorUnitsPerMajor(currency);
}

export function applyPercentDiscount(
  priceMinor: number,
  percent: number,
): number {
  assertNonNegativeMinorUnits(priceMinor, "price");
  if (!Number.isInteger(percent) || percent < 1 || percent > 90) {
    throw new Error("Discount percent must be a whole number from 1 to 90.");
  }
  return Math.round((priceMinor * (100 - percent)) / 100);
}

export function formatMoney(amountMinor: number, currency: string): string {
  assertMinorUnits(amountMinor);
  const code = currency.trim().toUpperCase();
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: code,
    minimumFractionDigits: currencyDecimalPlaces(code),
    maximumFractionDigits: currencyDecimalPlaces(code),
  }).format(minorToMajor(amountMinor, code));
}
