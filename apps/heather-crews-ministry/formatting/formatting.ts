import type { Location } from "../catalogue/catalogue";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});

/** "September 10, 2023" for the ISO date 2023-09-10. */
export function formatDate(isoDate: string): string {
  return dateFormat.format(new Date(`${isoDate}T00:00:00Z`));
}

/** "July 8 – 12, 2019" for two ISO dates; a single date when they match. */
export function formatDateRange(firstIsoDate: string, lastIsoDate: string) {
  // Node and browsers differ in the spaces ICU puts around the dash (thin,
  // narrow no-break or plain); plain ones keep server and browser text equal.
  return dateFormat
    .formatRange(
      new Date(`${firstIsoDate}T00:00:00Z`),
      new Date(`${lastIsoDate}T00:00:00Z`),
    )
    .replace(/[  ]/g, " ");
}

const monthFormat = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** A Work's date as precisely as it is known: "2016", "February 2016" or
 * "February 1, 2017". */
export function formatWorkDate(date: string): string {
  if (/^\d{4}$/.test(date)) return date;
  if (/^\d{4}-\d{2}$/.test(date)) {
    return monthFormat.format(new Date(`${date}-01T00:00:00Z`));
  }
  return formatDate(date);
}

/** "Lawai Valley Seventh-day Adventist Church, Lawai, HI". */
export function formatLocation(location: Location): string {
  return `${location.name}, ${location.city}, ${location.state}`;
}

const languageNames = new Intl.DisplayNames("en", { type: "language" });

/** "Portuguese" for the language tag "pt". */
export function formatLanguage(language: string): string {
  return languageNames.of(language) ?? language;
}
