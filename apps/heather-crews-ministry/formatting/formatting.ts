import type { Location } from "../catalogue/catalogue";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});

/** "September 10, 2023" for the ISO date 2023-09-10. */
export function formatDate(isoDate: string): string {
  return dateFormat.format(new Date(`${isoDate}T00:00:00Z`));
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
