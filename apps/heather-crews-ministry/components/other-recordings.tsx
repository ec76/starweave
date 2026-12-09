import { Typography } from "@mui/material";
import { SiteAnchor } from "@repo/ui/site-anchor";
import { Fragment } from "react";
import type { Recording } from "../catalogue/catalogue";
import { formatLanguage } from "../formatting/formatting";
import { platformNames, watchUrl } from "./recording-urls";

export type OtherRecordingsProps = {
  /** Every Recording but the Primary one, in order of preference. */
  recordings: Recording[];
  /** The Primary Recording's language. */
  primaryLanguage: string;
};

/** Links to a work's other Recordings, so it can still be watched when a
 * platform is blocked: "Also on Vimeo" for the same language, "Also
 * available in Portuguese (YouTube)" for others. */
export function OtherRecordings({
  recordings,
  primaryLanguage,
}: OtherRecordingsProps) {
  const sameLanguage = recordings.filter(
    (recording) => recording.language === primaryLanguage,
  );
  const otherLanguages = recordings.filter(
    (recording) => recording.language !== primaryLanguage,
  );

  return (
    <>
      {sameLanguage.length > 0 && (
        <Typography color="text.secondary">
          Also on{" "}
          <RecordingLinks
            recordings={sameLanguage}
            label={(recording) => platformNames[recording.platform]}
          />
        </Typography>
      )}
      {otherLanguages.length > 0 && (
        <Typography color="text.secondary">
          Also available in{" "}
          <RecordingLinks
            recordings={otherLanguages}
            label={(recording) =>
              `${formatLanguage(recording.language)} (${platformNames[recording.platform]})`
            }
          />
        </Typography>
      )}
    </>
  );
}

function RecordingLinks({
  recordings,
  label,
}: {
  recordings: Recording[];
  label: (recording: Recording) => string;
}) {
  return recordings.map((recording, index) => (
    <Fragment key={watchUrl(recording)}>
      {index > 0 && ", "}
      <SiteAnchor href={watchUrl(recording)}>{label(recording)}</SiteAnchor>
    </Fragment>
  ));
}
