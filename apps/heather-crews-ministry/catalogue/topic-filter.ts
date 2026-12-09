/** Kept apart from the catalogue (and its schemas) so the Watch page's
 * client-side filter can share it without bundling the validation code. */

/** A subject from the fixed, curated Topic list. */
export type Topic = { slug: string; name: string };

/** The items with the given Topic, in their original order; every item when
 * no Topic is given. Works for any kind that carries Topics, so Sermons and
 * Presentations share one filter. */
export function filterByTopic<T extends { topics: Topic[] }>(
  items: T[],
  topicSlug?: string,
): T[] {
  if (!topicSlug) return [...items];
  return items.filter((item) =>
    item.topics.some((topic) => topic.slug === topicSlug),
  );
}
