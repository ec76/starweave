import { Typography } from "@mui/material";
import type { Event, Location } from "../catalogue/catalogue";
import { formatDate, formatLocation } from "../formatting/formatting";

/** When and where a Sermon or Presentation was given. */
export type GivenAt = { date: string; event?: Event; location?: Location };

export type GivenAtLineProps = {
  given: GivenAt;
  variant?: "body1" | "body2";
};

/** When and where a Sermon or Presentation was given: "date · Event ·
 * Location", the Event and Location only when there are any. */
export function GivenAtLine({ given, variant = "body1" }: GivenAtLineProps) {
  return (
    <Typography variant={variant} color="text.secondary">
      <time dateTime={given.date}>{formatDate(given.date)}</time>
      {given.event && <> · {given.event.name}</>}
      {given.location && <> · {formatLocation(given.location)}</>}
    </Typography>
  );
}
