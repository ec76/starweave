import type { ArticleBodyV1, ArticleLanguage, RowVersion } from "./editorial";
import { FieldError } from "./field-error";
import type { DraftStatus } from "./profiles";

/** Each article language's name, in that language. */
export const articleLanguageLabel: Record<ArticleLanguage, string> = {
  en: "English",
  es: "Español",
};
/** Longest body JSON the server stores (`CK_ArticleDrafts_Body`). */
export const articleBodyMaxLength = 500_000;
/** Longest text each Draft field holds: the `ArticleDrafts` column sizes in 0018. */
export const articleFieldMaxLength = {
  title: 300,
  summary: 2000,
  seoDescription: 500,
  sharingImageUrl: 2048,
  sharingImageAlt: 500,
} as const;
/** Search limits, matching `dbo.ArticleOperation`'s parameters and checks. */
export const articleSearchQueryMaxLength = 200;
export const articleSearchMaxPage = 10_000;
/** Control characters other than tab, line feed and carriage return. */
export const controlCharacters =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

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
export type SlugError = "taken" | "invalid" | "untitled";
export const slugErrorMessages: Record<SlugError, string> = {
  taken: "Another article already uses this address.",
  invalid:
    "Use lowercase letters, numbers and single hyphens, up to 160 characters.",
  untitled: "Add a title with letters or numbers to generate an address.",
};

/** An Article as its editor shows it: the Draft, plus the Published Version's identity. */
export interface ArticleEditorView extends ArticleDraftContent {
  id: string;
  language: ArticleLanguage;
  authorId: string;
  authorName: string;
  guestAuthor: boolean;
  /** The signed-in Writer's own Author is credited. */
  ownArticle: boolean;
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

export class ArticleError extends FieldError<ArticleField> {}
