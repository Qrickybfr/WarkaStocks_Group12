const ADDIS_TIME_ZONE = "Africa/Addis_Ababa";
const FIXED_LOCALE = "en-GB";

const dateFormatter = new Intl.DateTimeFormat(FIXED_LOCALE, {
  timeZone: ADDIS_TIME_ZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat(FIXED_LOCALE, {
  timeZone: ADDIS_TIME_ZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const dateKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: ADDIS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const quantityFormatter = new Intl.NumberFormat(FIXED_LOCALE);

export function formatMoney(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return "ETB 0.00";
  }

  const raw =
    typeof value === "number"
      ? Number.isFinite(value)
        ? String(value)
        : ""
      : value.trim();

  if (!raw) {
    return "ETB 0.00";
  }

  const match = /^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(raw);
  if (!match) {
    return "ETB 0.00";
  }

  const sign = match[1] === "-" ? "-" : "";
  const intDigits = (match[2] ?? "0").replace(/^0+(?=\d)/, "") || "0";
  const fracDigits = (match[3] ?? match[4] ?? "").slice(0, 2).padEnd(2, "0");

  const isZero = intDigits === "0" && fracDigits === "00";
  const formattedInt = intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  return `ETB ${isZero ? "" : sign}${formattedInt}.${fracDigits}`;
}

/**
 * Formats an ISO timestamp as a date in Africa/Addis_Ababa (e.g. "15 Dec 2026").
 * Returns "-" for invalid or missing dates.
 */
export function formatDate(iso: string | null | undefined): string {
  if (!iso || typeof iso !== "string" || !iso.trim()) {
    return "-";
  }

  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return dateFormatter.format(date);
}

/**
 * Formats an ISO timestamp as a date and time in Africa/Addis_Ababa (e.g. "15 Dec 2026, 20:07").
 * Returns "-" for invalid or missing dates.
 */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso || typeof iso !== "string" || !iso.trim()) {
    return "-";
  }

  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return dateTimeFormatter.format(date);
}

/**
 * Formats an integer or numeric quantity with thousands separators.
 * Returns "-" for missing or non-finite values.
 */
export function formatQuantity(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) {
    return "-";
  }

  return quantityFormatter.format(n);
}

/** The Addis Ababa calendar day of a timestamp as YYYY-MM-DD, or "" if invalid. */
export function addisDateKey(iso: string | null | undefined): string {
  const date = new Date(iso ?? "");
  return Number.isNaN(date.getTime()) ? "" : dateKeyFormatter.format(date);
}
