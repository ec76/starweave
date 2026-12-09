"use client";

import { Box, ButtonBase } from "@mui/material";
import { useState } from "react";

export type YouTubePlayerProps = {
  videoId: string;
  /** Names the player for assistive technology, such as the Sermon title. */
  title: string;
};

/**
 * A click-to-load facade: shows the video's thumbnail and a play button, and
 * only loads YouTube's privacy-enhanced (no-cookie) player once the visitor
 * presses play. The play button is a link to the video on YouTube, so it
 * still works without JavaScript.
 */
export function YouTubePlayer({ videoId, title }: YouTubePlayerProps) {
  const [playing, setPlaying] = useState(false);
  const encodedVideoId = encodeURIComponent(videoId);

  return (
    <Box
      sx={{
        position: "relative",
        aspectRatio: "16 / 9",
        width: "100%",
        bgcolor: "common.black",
        borderRadius: 1,
        overflow: "hidden",
      }}
    >
      {playing ? (
        <Box
          component="iframe"
          src={`https://www.youtube-nocookie.com/embed/${encodedVideoId}?autoplay=1`}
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
          href={`https://www.youtube.com/watch?v=${encodedVideoId}`}
          aria-label={`Play ${title}`}
          onClick={(event: React.MouseEvent) => {
            event.preventDefault();
            setPlaying(true);
          }}
          sx={{
            position: "absolute",
            inset: 0,
            backgroundImage: `url(https://i.ytimg.com/vi/${encodedVideoId}/hqdefault.jpg)`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            "&:focus-visible": {
              outline: "3px solid",
              outlineColor: "primary.main",
              outlineOffset: -3,
            },
          }}
        >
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
        </ButtonBase>
      )}
    </Box>
  );
}
