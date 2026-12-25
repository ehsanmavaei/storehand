export type DateRange = {
  start: Date;
  end: Date;
};

type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function zonedParts(date: Date, timeZone: string): ZonedParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  const values = Object.fromEntries(
    formatter
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
  };
}

function utcFromZonedGuess(parts: ZonedParts): number {
  return Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
}

export function zonedLocalTimeToUtc(
  parts: ZonedParts,
  timeZone: string,
): Date {
  let utc = utcFromZonedGuess(parts);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const actual = zonedParts(new Date(utc), timeZone);
    const desired = utcFromZonedGuess(parts);
    const seen = utcFromZonedGuess(actual);
    const delta = desired - seen;
    if (delta === 0) {
      return new Date(utc);
    }
    utc += delta;
  }

  return new Date(utc);
}

export function startOfZonedDay(date: Date, timeZone: string): Date {
  const parts = zonedParts(date, timeZone);
  return zonedLocalTimeToUtc(
    {
      year: parts.year,
      month: parts.month,
      day: parts.day,
      hour: 0,
      minute: 0,
      second: 0,
    },
    timeZone,
  );
}

export function addZonedDays(
  date: Date,
  days: number,
  timeZone: string,
): Date {
  const parts = zonedParts(date, timeZone);
  const shifted = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day + days, 12, 0, 0),
  );
  const shiftedParts = zonedParts(shifted, "UTC");
  return zonedLocalTimeToUtc(
    {
      year: shiftedParts.year,
      month: shiftedParts.month,
      day: shiftedParts.day,
      hour: parts.hour,
      minute: parts.minute,
      second: parts.second,
    },
    timeZone,
  );
}

export function lastNDaysRange(
  days: number,
  now: Date,
  timeZone: string,
): DateRange {
  if (!Number.isInteger(days) || days < 1) {
    throw new Error("Date range length must be a positive whole number of days.");
  }

  const startOfToday = startOfZonedDay(now, timeZone);
  const start = addZonedDays(startOfToday, -(days - 1), timeZone);
  const end = addZonedDays(startOfToday, 1, timeZone);
  return { start, end };
}

export function isWithinRange(value: Date, range: DateRange): boolean {
  return value >= range.start && value < range.end;
}

export function formatInTimeZone(
  date: Date,
  timeZone: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    dateStyle: "medium",
    timeStyle: "short",
    ...options,
  }).format(date);
}
