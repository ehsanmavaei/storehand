import { z } from "zod";
import {
  addZonedDays,
  lastNDaysRange,
  startOfZonedDay,
  zonedLocalTimeToUtc,
  type DateRange,
} from "@/lib/dates";

export const dateRangeInputSchema = z.object({
  days: z.number().int().min(1).max(365).optional(),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export type DateRangeInput = z.infer<typeof dateRangeInputSchema>;

function parseIsoDate(value: string): {
  year: number;
  month: number;
  day: number;
} {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) {
    throw new Error("Date must use YYYY-MM-DD.");
  }
  return { year, month, day };
}

export function resolveDateRange(
  input: DateRangeInput,
  now: Date,
  timeZone: string,
  defaultDays = 30,
): DateRange {
  if (input.startDate || input.endDate) {
    const startDate = input.startDate ?? input.endDate;
    const endDate = input.endDate ?? input.startDate;
    if (!startDate || !endDate) {
      throw new Error("A date range needs a start date and an end date.");
    }
    const startParts = parseIsoDate(startDate);
    const endParts = parseIsoDate(endDate);
    const start = zonedLocalTimeToUtc(
      { ...startParts, hour: 0, minute: 0, second: 0 },
      timeZone,
    );
    const endDay = zonedLocalTimeToUtc(
      { ...endParts, hour: 0, minute: 0, second: 0 },
      timeZone,
    );
    const end = addZonedDays(endDay, 1, timeZone);
    if (end <= start) {
      throw new Error("The end date must be on or after the start date.");
    }
    return { start, end };
  }

  return lastNDaysRange(input.days ?? defaultDays, now, timeZone);
}

export function todayInTimeZone(now: Date, timeZone: string): string {
  const start = startOfZonedDay(now, timeZone);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(start);
}
