/** Longest slug the database accepts (`CK_Articles_Slug`). */
export const slugMaxLength = 160;

/**
 * A web-address-friendly slug: lowercase, accents folded (á→a, ñ→n), every run of
 * other characters turned into one hyphen, cut at a word boundary within `max`.
 */
export function slugify(text: string, max = slugMaxLength): string {
  const words = text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  let slug = "";
  for (const word of words) {
    const next = slug ? `${slug}-${word}` : word;
    if (next.length > max) break;
    slug = next;
  }
  const [first] = words;
  if (!slug && first) slug = first.slice(0, max);
  return slug;
}

/** Numbered fallbacks tried after title, author name and year (-2 to -99). */
const numberedFallbacks = 98;

/**
 * Slugs to try, in order, when generating one for an Article: the title, then the
 * title with the Author's name, then also the year, then also a number. The server
 * keeps the first one no other Article holds.
 */
export function slugCandidates(
  title: string,
  authorName: string,
  year: number,
): string[] {
  if (!slugify(title)) return [];
  const author = slugify(authorName);
  const withSuffix = (suffix: string) => {
    if (!suffix) return slugify(title);
    const base = slugify(title, slugMaxLength - suffix.length - 1);
    return base ? `${base}-${suffix}` : "";
  };
  const authored = author ? `${author}-${year}` : `${year}`;
  const suffixes = [
    "",
    ...(author ? [author] : []),
    authored,
    ...Array.from(
      { length: numberedFallbacks },
      (_, i) => `${authored}-${i + 2}`,
    ),
  ];
  return [...new Set(suffixes.map(withSuffix).filter(Boolean))];
}
