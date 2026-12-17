import { Box, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import type { Photo } from "../catalogue/catalogue";
import { photoSources } from "../photos/photo-sizes";

export type SitePhotoProps = {
  photo: Photo;
  /** The `sizes` attribute: how wide the photo is shown at each viewport, so
   * the browser picks the smallest file that is sharp enough. */
  sizes: string;
  /** Crops the photo to this aspect ratio (CSS `aspect-ratio`, such as
   * "3 / 1"), keeping its centre; otherwise its own shape. */
  aspectRatio?: string;
  /** Which part of the photo a crop keeps (CSS `object-position`, such as
   * "50% 20%"); the centre by default. */
  objectPosition?: string;
  /** Words shown beneath the photo, before its photographer's credit. */
  caption?: string;
  /** Loads the photo straight away; for a photo at the top of the page. */
  priority?: boolean;
  sx?: SxProps<Theme>;
};

/** A photo from the content folder, served at responsive sizes with its
 * alternative text, an optional caption, and its photographer's credit when
 * known. */
export function SitePhoto({
  photo,
  sizes,
  aspectRatio,
  objectPosition,
  caption,
  priority = false,
  sx,
}: SitePhotoProps) {
  const { src, srcSet } = photoSources(photo);
  return (
    <Box component="figure" sx={[{ m: 0 }, ...(Array.isArray(sx) ? sx : [sx])]}>
      <Box
        component="img"
        src={src}
        srcSet={srcSet}
        sizes={sizes}
        alt={photo.alt}
        width={photo.width}
        height={photo.height}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        sx={{
          display: "block",
          width: "100%",
          height: "auto",
          borderRadius: 3,
          objectFit: "cover",
          ...(aspectRatio ? { aspectRatio } : {}),
          ...(objectPosition ? { objectPosition } : {}),
        }}
      />
      {caption || photo.credit ? (
        <Typography
          component="figcaption"
          variant="caption"
          color="text.secondary"
          sx={{ display: "block", mt: 0.75 }}
        >
          {[caption, photo.credit ? `Photo: ${photo.credit}` : undefined]
            .filter(Boolean)
            .join(" · ")}
        </Typography>
      ) : null}
    </Box>
  );
}
