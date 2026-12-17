import type { Quote } from "../catalogue/catalogue";
import { formatWorkDate } from "../formatting/formatting";
import { watchUrl } from "./recording-urls";

/** Where a Quote's credit points, ready to render in the browser: "— Heather
 * Crews, in the Devotional [Abandoned], April 20, 2021". */
export type QuoteCredit = {
  /** What the source is, such as "the Devotional"; empty for a Work or
   * Coverage, whose title says enough. */
  kind: string;
  /** The linked text: the source's title, or Coverage's outlet. */
  title: string;
  date: string;
  href: string;
  /** True when the link leaves the site. */
  external: boolean;
};

/** Links a Quote to its page on the site where it has one; otherwise to
 * where it was published, or to its video where the words begin. */
export function quoteCredit({ source, recording }: Quote): QuoteCredit {
  const atVideo = () => {
    if (!recording) throw new Error("A Quote from a video needs a Recording");
    return watchUrl(recording);
  };
  switch (source.kind) {
    case "sermon": {
      const { slug, title, date } = source.sermon;
      return credit("the Sermon", title, date, `/sermons/${slug}`);
    }
    case "presentation": {
      const { slug, title, date } = source.presentation;
      return credit("the Presentation", title, date, `/presentations/${slug}`);
    }
    case "devotional": {
      const { title, date } = source.devotional;
      return credit("the Devotional", title, date, atVideo());
    }
    case "interview": {
      const { title, date } = source.interview;
      return credit("the Interview", title, date, atVideo());
    }
    case "work": {
      const { slug, title, date, source: where } = source.work;
      const href = where.kind === "external" ? where.url : `/read/${slug}`;
      return credit("", title, date, href);
    }
    case "coverage": {
      const { outlet, date, url } = source.coverage;
      return credit("", outlet, date, url);
    }
  }
}

function credit(
  kind: string,
  title: string,
  date: string,
  href: string,
): QuoteCredit {
  return {
    kind,
    title,
    date: formatWorkDate(date),
    href,
    external: /^https?:/.test(href),
  };
}
