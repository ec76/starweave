import type { Sermon } from "../catalogue/catalogue";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});

/** "September 10, 2023" for a Sermon dated 2023-09-10. */
export function formatSermonDate(sermon: Sermon): string {
  return dateFormat.format(new Date(`${sermon.date}T00:00:00Z`));
}

/** "Lawai Valley SDA Church, Kauai, HI". */
export function formatLocation({ location }: Sermon): string {
  return `${location.name}, ${location.city}, ${location.state}`;
}
