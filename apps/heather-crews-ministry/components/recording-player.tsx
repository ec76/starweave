"use client";

import { Box, ButtonBase, Typography } from "@mui/material";
import { useState } from "react";
import type { Recording } from "../catalogue/catalogue";
import {
  embedUrl,
  platformNames,
  siteVideoPath,
  watchUrl,
} from "./recording-urls";

export type RecordingPlayerProps = {
  recording: Recording;
  /** Names the player for assistive technology, such as the Sermon title. */
  title: string;
  /** The public path of the Recording's self-hosted still, if it has one
   * (see `recordingThumbnail`); without one the player shows a plain play
   * panel. */
  thumbnail?: string;
};

/**
 * A click-to-load facade: shows a self-hosted still (where there is one) and
 * a play button, and only loads the platform's player once the visitor
 * presses play, at the Recording's start time. YouTube plays from its
 * privacy-enhanced (no-cookie) domain and Vimeo with tracking off. The play
 * button is a link to the video on its platform, so it still works without
 * JavaScript.
 */
export function RecordingPlayer({
  recording,
  title,
  thumbnail,
}: RecordingPlayerProps) {
  const [playing, setPlaying] = useState(false);

  if (recording.platform === "site") {
    return (
      <Box
        component="video"
        aria-label={title}
        controls
        playsInline
        preload="none"
        poster={thumbnail}
        src={siteVideoPath(recording.videoId, recording.startSeconds)}
        sx={{
          display: "block",
          width: "100%",
          aspectRatio: "9 / 16",
          bgcolor: "common.black",
          borderRadius: 1,
        }}
      />
    );
  }

  return (
    <Box
      sx={{
        position: "relative",
        aspectRatio:
          recording.platform === "youtube" && recording.portraitPoster
            ? "9 / 16"
            : "16 / 9",
        width: "100%",
        bgcolor: "common.black",
        borderRadius: 1,
        overflow: "hidden",
      }}
    >
      {playing ? (
        <Box
          component="iframe"
          src={embedUrl(recording)}
          title={title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          sx={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            border: 0,
          }}
        />
      ) : (
        <ButtonBase
          href={watchUrl(recording)}
          aria-label={`Play ${title}`}
          onClick={(event: React.MouseEvent) => {
            event.preventDefault();
            setPlaying(true);
          }}
          sx={{
            position: "absolute",
            inset: 0,
            flexDirection: "column",
            gap: 1.5,
            backgroundImage: thumbnail ? `url(${thumbnail})` : undefined,
            backgroundSize: "cover",
            backgroundPosition: "center",
            "&:focus-visible": {
              outline: "3px solid",
              outlineColor: "primary.main",
              outlineOffset: -3,
            },
          }}
        >
          <PlayGlyph />
          {thumbnail ? null : (
            <Typography variant="body2" sx={{ color: "common.white" }}>
              Play on {platformNames[recording.platform]}
            </Typography>
          )}
        </ButtonBase>
      )}
    </Box>
  );
}

/** The round play symbol drawn over a still or the plain play panel. */
export function PlayGlyph() {
  return (
    <Box
      aria-hidden
      sx={{
        width: 72,
        height: 72,
        borderRadius: "50%",
        bgcolor: "rgba(0, 0, 0, 0.7)",
        display: "grid",
        placeItems: "center",
        "&::after": {
          content: '""',
          ml: "6px",
          borderStyle: "solid",
          borderWidth: "14px 0 14px 24px",
          borderColor: "transparent transparent transparent white",
        },
      }}
    />
  );
}
