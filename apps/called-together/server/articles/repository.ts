import "server-only";
import sql from "mssql";
import { database } from "../database";
import { procedureError } from "../procedure-errors";
import { parseArticleBody } from "../../domain/article-body";
import { slugMaxLength } from "../../domain/article-slugs";
import {
  ArticleError,
  articleFeedbackMaxLength,
  articleFieldMaxLength,
  articleSearchQueryMaxLength,
  slugErrorMessages,
  type ArticleDraftContent,
  type ArticleDraftSave,
  type ArticleEditorView,
  type ArticleReview,
  type ArticleSearchPage,
  type ArticleSubmissionRecord,
  type PendingArticle,
  type SlugChange,
  type SlugError,
} from "../../domain/articles";
import type { ArticleLanguage, RowVersion } from "../../domain/editorial";
import type { DraftStatus } from "../../domain/profiles";
import type { ArticleRepository } from "./service";

interface OperationInput {
  articleId?: string;
  language?: ArticleLanguage;
  authorId?: string | null;
  rowVersion?: RowVersion;
  content?: ArticleDraftContent;
  slug?: SlugChange;
  query?: string;
  page?: number;
  submissionId?: string;
  versionId?: string;
  feedback?: string;
  feedbackLanguage?: ArticleLanguage;
}
const limit = articleFieldMaxLength;
async function operation(
  sessionId: string,
  action: string,
  input: OperationInput = {},
) {
  try {
    const request = (await database.getPool())
      .request()
      .input("SessionId", sql.NVarChar(36), sessionId)
      .input("Action", sql.VarChar(20), action)
      .input("ArticleId", sql.UniqueIdentifier, input.articleId ?? null)
      .input("Language", sql.VarChar(2), input.language ?? null)
      .input("AuthorId", sql.UniqueIdentifier, input.authorId ?? null)
      .input(
        "ExpectedRowVersion",
        sql.VarBinary(8),
        input.rowVersion ? Buffer.from(input.rowVersion.slice(2), "hex") : null,
      )
      .input(
        "Query",
        sql.NVarChar(articleSearchQueryMaxLength),
        input.query ?? null,
      )
      .input("Page", sql.Int, input.page ?? null);
    // Review parameters (0019) go only with the review actions, so draft
    // actions still run against 0018 while the app deploys before the migration.
    if (input.submissionId !== undefined)
      request
        .input("SubmissionId", sql.UniqueIdentifier, input.submissionId)
        // The procedure keeps its storage names (ArticleRevisions) until the
        // rename that follows #28.
        .input(
          "ExpectedRevisionId",
          sql.UniqueIdentifier,
          input.versionId ?? null,
        )
        .input(
          "Feedback",
          sql.NVarChar(articleFeedbackMaxLength),
          input.feedback ?? null,
        )
        .input(
          "FeedbackLanguage",
          sql.VarChar(2),
          input.feedbackLanguage ?? null,
        );
    const content = input.content;
    if (content)
      request
        .input("Title", sql.NVarChar(limit.title), content.title || null)
        .input("Summary", sql.NVarChar(limit.summary), content.summary || null)
        .input(
          "BodyJson",
          sql.NVarChar(sql.MAX),
          content.body ? JSON.stringify(content.body) : null,
        )
        .input(
          "SeoDescription",
          sql.NVarChar(limit.seoDescription),
          content.seoDescription || null,
        )
        .input(
          "SharingImageUrl",
          sql.NVarChar(limit.sharingImageUrl),
          content.sharingImageUrl || null,
        )
        .input(
          "SharingImageAlt",
          sql.NVarChar(limit.sharingImageAlt),
          content.sharingImageAlt || null,
        );
    const slug = input.slug;
    if (slug)
      request
        .input("SlugMode", sql.VarChar(10), slug.mode)
        .input(
          "Slug",
          sql.VarChar(slugMaxLength),
          slug.mode === "set" ? slug.slug || null : null,
        )
        .input(
          "SlugCandidates",
          sql.NVarChar(sql.MAX),
          slug.mode === "generate" ? JSON.stringify(slug.candidates) : null,
        );
    return await request.execute("dbo.ArticleOperation");
  } catch (error) {
    procedureError(error, {
      53303: () => new ArticleError("Article access denied.", 403),
      // The procedure's own messages name the conflict without private data.
      53309: (message) =>
        new ArticleError(
          message || "Article changed or is busy. Reload and try again.",
          409,
        ),
      53312: () => new ArticleError("Create your author profile first.", 400),
      // The slug trigger's backstop: normally the procedure keeps the old slug.
      53313: () => new ArticleError(slugErrorMessages.taken, 400, "slug"),
      53300: (message) =>
        new ArticleError(message || "Check the article fields.", 400),
      53503: () => new ArticleError("Articles are busy. Try again.", 503),
    });
  }
}

type Row = Record<string, unknown>;
const textOrEmpty = (value: unknown) => (value == null ? "" : String(value));
const textOrNull = (value: unknown) => (value == null ? null : String(value));
const isoTime = (value: unknown) => (value as Date).toISOString();
const rowVersionOf = (value: unknown): RowVersion =>
  `0x${Buffer.from(value as Uint8Array).toString("hex")}`;
const draftSave = (row: Row): ArticleDraftSave => ({
  articleId: String(row.id),
  rowVersion: rowVersionOf(row.rowVersion),
  slug: textOrEmpty(row.slug),
  slugError: (row.slugError as SlugError | null) ?? null,
});
/**
 * Stored bodies passed `parseArticleBody` when saved; parsing again on read
 * means the editor only ever receives the version 1 elements. Anything else
 * (a body from before 0018) reads as empty.
 */
function storedBody(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const result = parseArticleBody(JSON.parse(value));
    return result.ok ? result.body : null;
  } catch {
    return null;
  }
}

const publishedOf = (row: Row) =>
  row.publishedAt == null
    ? null
    : {
        slug: textOrEmpty(row.publishedSlug),
        title: textOrEmpty(row.publishedTitle),
        publishedAt: isoTime(row.publishedAt),
      };
const timeOrNull = (value: unknown) => (value == null ? null : isoTime(value));

export const articles: ArticleRepository = {
  async create(sessionId, language, authorId) {
    const result = await operation(sessionId, "create", { language, authorId });
    return draftSave(result.recordset[0]);
  },
  async read(sessionId, articleId) {
    const row: Row | undefined = (
      await operation(sessionId, "read", { articleId })
    ).recordset[0];
    if (!row) return null;
    const view: ArticleEditorView = {
      id: String(row.id),
      language: row.language as ArticleLanguage,
      authorId: String(row.authorId),
      authorName: textOrEmpty(row.authorName),
      guestAuthor: Boolean(row.guest),
      ownArticle: Boolean(row.ownArticle),
      createdYear: Number(row.createdYear),
      title: textOrEmpty(row.title),
      summary: textOrEmpty(row.summary),
      body: storedBody(row.bodyJson),
      slug: textOrEmpty(row.slug),
      seoDescription: textOrEmpty(row.seoDescription),
      sharingImageUrl: textOrEmpty(row.sharingImageUrl),
      sharingImageAlt: textOrEmpty(row.sharingImageAlt),
      status: row.status as DraftStatus,
      rowVersion: rowVersionOf(row.rowVersion),
      updatedAt: isoTime(row.updatedAt),
      published: publishedOf(row),
      openSubmissionId: textOrNull(row.openSubmissionId),
      feedback:
        row.feedback == null
          ? null
          : {
              text: String(row.feedback),
              language: row.feedbackLanguage as ArticleLanguage,
              reviewedBy: textOrEmpty(row.feedbackBy),
              decidedAt: isoTime(row.feedbackAt),
            },
    };
    return view;
  },
  async autosave(sessionId, articleId, rowVersion, content, slug) {
    const result = await operation(sessionId, "autosave", {
      articleId,
      rowVersion,
      content,
      slug,
    });
    return draftSave(result.recordset[0]);
  },
  async search(sessionId, query, page): Promise<ArticleSearchPage> {
    const rows: Row[] = (await operation(sessionId, "search", { query, page }))
      .recordset;
    return {
      articles: rows.map((row) => ({
        id: String(row.id),
        language: row.language as ArticleLanguage,
        title: textOrEmpty(row.title),
        publishedTitle: textOrNull(row.publishedTitle),
        slug: textOrEmpty(row.slug),
        publishedSlug: textOrNull(row.publishedSlug),
        authorName: textOrEmpty(row.authorName),
        guestAuthor: Boolean(row.guest),
        status: row.status as DraftStatus,
        updatedAt: isoTime(row.updatedAt),
        publishedAt: row.publishedAt == null ? null : isoTime(row.publishedAt),
      })),
      hasMore: rows.some((row) => Boolean(row.hasMore)),
    };
  },
  async submit(sessionId, articleId, rowVersion) {
    const row: Row = (
      await operation(sessionId, "submit", { articleId, rowVersion })
    ).recordset[0];
    return {
      submissionId: String(row.id),
      versionId: String(row.versionId),
      rowVersion: rowVersionOf(row.rowVersion),
    };
  },
  async reviewQueue(sessionId): Promise<PendingArticle[]> {
    const rows: Row[] = (await operation(sessionId, "review_list")).recordset;
    return rows.map((row) => ({
      id: String(row.id),
      language: row.language as ArticleLanguage,
      title: textOrEmpty(row.title),
      authorName: textOrEmpty(row.authorName),
      guestAuthor: Boolean(row.guest),
      submissionId: String(row.submissionId),
      submittedBy: textOrEmpty(row.submittedBy),
      submittedAt: isoTime(row.submittedAt),
      published: Boolean(row.published),
    }));
  },
  /**
   * Result sets: 1) the Article, 2) the open Submission's Submitted Version (empty when
   * nothing awaits review), 3) who shaped it, 4) every Submission, newest first.
   */
  async readForReview(sessionId, articleId): Promise<ArticleReview | null> {
    const sets = (await operation(sessionId, "review_read", { articleId }))
      .recordsets as Row[][];
    const header = sets[0]?.[0];
    if (!header) return null;
    const submitted = sets[1]?.[0];
    return {
      id: String(header.id),
      language: header.language as ArticleLanguage,
      authorName: textOrEmpty(header.authorName),
      guestAuthor: Boolean(header.guest),
      ownerActorId: textOrNull(header.ownerActorId),
      openSubmissionId: textOrNull(header.openSubmissionId),
      published: publishedOf(header),
      submittedVersion: submitted
        ? {
            submissionId: String(submitted.submissionId),
            versionId: String(submitted.versionId),
            title: textOrEmpty(submitted.title),
            summary: textOrEmpty(submitted.summary),
            body: storedBody(submitted.bodyJson),
            slug: textOrEmpty(submitted.slug),
            seoDescription: textOrEmpty(submitted.seoDescription),
            sharingImageUrl: textOrEmpty(submitted.sharingImageUrl),
            sharingImageAlt: textOrEmpty(submitted.sharingImageAlt),
            submittedByActorId: String(submitted.submittedByActorId),
            submittedBy: textOrEmpty(submitted.submittedBy),
            submittedAt: isoTime(submitted.submittedAt),
          }
        : null,
      contributors: (sets[2] ?? []).map((row) => ({
        actorId: String(row.actorId),
        name: textOrEmpty(row.name),
      })),
      submissions: (sets[3] ?? []).map((row): ArticleSubmissionRecord => ({
        id: String(row.id),
        submittedBy: textOrEmpty(row.submittedBy),
        submittedAt: isoTime(row.submittedAt),
        decision: (row.decision as ArticleSubmissionRecord["decision"]) ?? null,
        feedback: textOrNull(row.feedback),
        feedbackLanguage: (row.feedbackLanguage as ArticleLanguage) ?? null,
        reviewedBy: textOrNull(row.reviewedBy),
        decidedAt: timeOrNull(row.decidedAt),
        selfReview: Boolean(row.selfReview),
        withdrawnAt: timeOrNull(row.withdrawnAt),
      })),
    };
  },
  async requestChanges(sessionId, decision) {
    await operation(sessionId, "request_changes", decision);
  },
};
