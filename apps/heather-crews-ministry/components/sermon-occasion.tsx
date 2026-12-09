import { Typography } from "@mui/material";
import type { Event, Location } from "../catalogue/catalogue";
import { formatDate, formatLocation } from "../formatting/formatting";

/** When and where a Sermon or Presentation was given. */
export type Occasion = { date: string; event?: Event; location?: Location };

export type SermonOccasionProps = {
  sermon: Occasion;
  variant?: "body1" | "body2";
};

/** When and where a Sermon or Presentation was given: "date · Event ·
 * Location", the Event and Location only when there are any. */
export function SermonOccasion({
  sermon,
  variant = "body1",
}: SermonOccasionProps) {
  return (
    <Typography variant={variant} color="text.secondary">
      <time dateTime={sermon.date}>{formatDate(sermon.date)}</time>
      {sermon.event && <> · {sermon.event.name}</>}
      {sermon.location && <> · {formatLocation(sermon.location)}</>}
    </Typography>
  );
}
