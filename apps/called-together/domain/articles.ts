import type { ArticleBodyV1, ArticleLanguage, RowVersion } from "./editorial";
import type { DraftStatus } from "./profiles";

/** Longest body JSON the server stores (`CK_ArticleDrafts_Body`). */
export const articleBodyMaxLength = 500_000;

/** What the writer edits in an Article's Draft; any field may be blank. */
export interface ArticleDraftContent {
  title: string;
  summary: string;
  /** Null while the writer has not typed a body yet. */
  body: ArticleBodyV1 | null;
  seoDescription: string;
  sharingImageUrl: string;
  sharingImageAlt: string;
}

/**
 * How an autosave treats the Slug: leave it, set it to what the writer typed, or
 * generate it from the title (the first title, and Regenerate).
 */
export type SlugChange =
  | { mode: "keep" }
  | { mode: "set"; slug: string }
  | { mode: "generate"; candidates: string[] };

/** Why an autosave kept the previous slug while saving everything else. */
export type SlugError = "taken" | "invalid";
export const slugErrorMessages: Record<SlugError, string> = {
  taken: "Another article already uses this address.",
  invalid:
    "Use lowercase letters, numbers and single hyphens, up to 160 characters.",
};

/** An Article as its editor shows it: the Draft, plus the Published Version's identity. */
export interface ArticleEditorView extends ArticleDraftContent {
  id: string;
  language: ArticleLanguage;
  authorId: string;
  authorName: string;
  guestAuthor: boolean;
  /** The signed-in Writer's own Author is credited. */
  own: boolean;
  /** For slug generation: the year the Article was created. */
  createdYear: number;
  slug: string;
  status: DraftStatus;
  rowVersion: RowVersion;
  updatedAt: string;
  /** Null until first publication. */
  published: { slug: string; title: string; publishedAt: string } | null;
}

/** After an autosave: the Draft's new token and the slug it now holds. */
export interface ArticleDraftSave {
  articleId: string;
  rowVersion: RowVersion;
  slug: string;
  slugError: SlugError | null;
}

export interface ArticleSearchResult {
  id: string;
  language: ArticleLanguage;
  /** The Draft's title; may differ from the Published title. */
  title: string;
  publishedTitle: string | null;
  slug: string;
  publishedSlug: string | null;
  authorName: string;
  guestAuthor: boolean;
  status: DraftStatus;
  updatedAt: string;
  publishedAt: string | null;
}
export interface ArticleSearchPage {
  articles: ArticleSearchResult[];
  hasMore: boolean;
}

export type ArticleField =
  | "language"
  | "title"
  | "summary"
  | "body"
  | "slug"
  | "seoDescription"
  | "sharingImageUrl"
  | "sharingImageAlt";

export class ArticleError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 | 409 | 503,
    /** The form field the error belongs to, rather than the whole action. */
    readonly field?: ArticleField,
  ) {
    super(message);
  }
}
