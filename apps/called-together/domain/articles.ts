import type {
  ArticleBodyV1,
  ArticleLanguage,
  JsonValue,
  RowVersion,
} from "./editorial";
import type { ReviewSubject } from "./accounts";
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
  published: ArticlePublication | null;
  /** The Submission awaiting review; an edit withdraws it. */
  openSubmissionId: string | null;
  /**
   * The Approver's feedback on the latest Submission when changes were
   * requested; it stays through edits until the writer submits again.
   */
  feedback: ArticleFeedback | null;
}
/** What visitors see now: the Published Version's address, title and time. */
export interface ArticlePublication {
  slug: string;
  title: string;
  publishedAt: string;
}
export interface ArticleFeedback {
  text: string;
  /** The Approver may write in either language. */
  language: ArticleLanguage;
  reviewedBy: string;
  decidedAt: string;
}

/** A body with text or an image; an emptied editor still holds a blank paragraph. */
function hasContent(node: JsonValue): boolean {
  if (Array.isArray(node)) return node.some(hasContent);
  if (node === null || typeof node !== "object") return false;
  if (node.type === "image") return true;
  if (node.type === "text")
    return typeof node.text === "string" && node.text.trim() !== "";
  return node.content !== undefined && hasContent(node.content);
}

/**
 * Why the Draft cannot be submitted yet, or null. A published article needs a
 * title, summary, body (text or an image) and address; `dbo.ArticleOperation`
 * repeats the check.
 */
export function articleSubmitProblem(
  draft: Pick<ArticleDraftContent, "title" | "summary" | "body"> & {
    slug: string;
  },
): string | null {
  if (!draft.title.trim()) return "Add a title.";
  if (!draft.summary.trim()) return "Add a summary.";
  if (!draft.body || !hasContent(draft.body.content))
    return "Write the article's body.";
  if (!draft.slug.trim()) return "Add an address.";
  return null;
}

/** After submit: the new Submission, its Submitted Version, and the Draft's new token. */
export interface ArticleDraftSubmit {
  submissionId: string;
  versionId: string;
  rowVersion: RowVersion;
}

/** An Article Submission awaiting review, as the Approvers' list shows it. */
export interface PendingArticle {
  id: string;
  language: ArticleLanguage;
  /** The Submitted Version's title. */
  title: string;
  authorName: string;
  guestAuthor: boolean;
  submissionId: string;
  submittedBy: string;
  submittedAt: string;
  /** A Published Version exists, so approval (#29) would replace it. */
  published: boolean;
}

/** The Submitted Version: the unchangeable copy of the Draft taken at submit. */
export interface SubmittedArticleVersion extends ArticleDraftContent {
  submissionId: string;
  versionId: string;
  slug: string;
  submittedByActorId: string;
  submittedBy: string;
  submittedAt: string;
}

/** One Submission of an Article and what became of it. */
export interface ArticleSubmissionRecord {
  id: string;
  submittedBy: string;
  submittedAt: string;
  decision: "approved" | "changes_requested" | null;
  feedback: string | null;
  feedbackLanguage: ArticleLanguage | null;
  reviewedBy: string | null;
  decidedAt: string | null;
  selfReview: boolean;
  withdrawnAt: string | null;
}

/** An Article as an Approver reviews it. */
export interface ArticleReview {
  id: string;
  language: ArticleLanguage;
  authorName: string;
  guestAuthor: boolean;
  /** The owning Writer's actor; null for a Guest Author. */
  ownerActorId: string | null;
  openSubmissionId: string | null;
  /** The open Submission's Submitted Version; null when nothing awaits review. */
  submittedVersion: SubmittedArticleVersion | null;
  /** Who shaped the Submitted Version: they count as its authors (Self-approval rule). */
  contributors: { actorId: string; name: string }[];
  /** Newest first. */
  submissions: ArticleSubmissionRecord[];
  published: ArticlePublication | null;
}

/**
 * Who authored what is under review, for `reviewIndependence`: the owner, the
 * submitter and everyone who shaped the Submitted Version (app ADR 0002).
 */
export function articleReviewSubject(review: ArticleReview): ReviewSubject {
  return {
    ownerActorId: review.ownerActorId,
    authorActorIds: [
      review.submittedVersion?.submittedByActorId ?? null,
      ...review.contributors.map((contributor) => contributor.actorId),
    ],
  };
}

/** Longest feedback an Approver can send (`ArticleReviewDecisions.Feedback`). */
export const articleFeedbackMaxLength = 4000;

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
  | "sharingImageAlt"
  | "feedback"
  | "feedbackLanguage";

export class ArticleError extends FieldError<ArticleField> {}
