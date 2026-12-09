import { Typography } from "@mui/material";
import type { Sermon } from "../catalogue/catalogue";
import { formatDate, formatLocation } from "../formatting/formatting";

export type SermonOccasionProps = {
  sermon: Sermon;
  variant?: "body1" | "body2";
};

/** When and where a Sermon was preached: "date · Location". */
export function SermonOccasion({
  sermon,
  variant = "body1",
}: SermonOccasionProps) {
  return (
    <Typography variant={variant} color="text.secondary">
      <time dateTime={sermon.date}>{formatDate(sermon.date)}</time> ·{" "}
      {formatLocation(sermon.location)}
    </Typography>
  );
}
