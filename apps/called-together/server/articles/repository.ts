import "server-only";
import sql from "mssql";
import { database } from "../database";
import {
  ArticleError,
  slugErrorMessages,
  type ArticleDraftContent,
  type ArticleDraftSave,
  type ArticleEditorView,
  type ArticleSearchPage,
  type SlugChange,
  type SlugError,
} from "../../domain/articles";
import {
  isArticleBody,
  type ArticleLanguage,
  type RowVersion,
} from "../../domain/editorial";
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
}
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
      .input("Query", sql.NVarChar(200), input.query ?? null)
      .input("Page", sql.Int, input.page ?? null);
    const content = input.content;
    if (content)
      request
        .input("Title", sql.NVarChar(300), content.title || null)
        .input("Summary", sql.NVarChar(2000), content.summary || null)
        .input(
          "BodyJson",
          sql.NVarChar(sql.MAX),
          content.body ? JSON.stringify(content.body) : null,
        )
        .input(
          "SeoDescription",
          sql.NVarChar(500),
          content.seoDescription || null,
        )
        .input(
          "SharingImageUrl",
          sql.NVarChar(2048),
          content.sharingImageUrl || null,
        )
        .input(
          "SharingImageAlt",
          sql.NVarChar(500),
          content.sharingImageAlt || null,
        );
    const slug = input.slug;
    if (slug)
      request
        .input("SlugMode", sql.VarChar(10), slug.mode)
        .input(
          "Slug",
          sql.VarChar(160),
          slug.mode === "set" ? slug.slug || null : null,
        )
        .input(
          "SlugCandidates",
          sql.NVarChar(sql.MAX),
          slug.mode === "generate" ? JSON.stringify(slug.candidates) : null,
        );
    return await request.execute("dbo.ArticleOperation");
  } catch (error) {
    if (error instanceof sql.RequestError) {
      if (error.number === 53303)
        throw new ArticleError("Article access denied.", 403);
      if (error.number === 53309)
        throw new ArticleError(
          // The procedure's own messages name the conflict without private data.
          error.message || "Article changed or is busy. Reload and try again.",
          409,
        );
      if (error.number === 53312)
        throw new ArticleError("Create your author profile first.", 400);
      // The slug trigger's backstop: normally the procedure keeps the old slug.
      if (error.number === 53313)
        throw new ArticleError(slugErrorMessages.taken, 400, "slug");
      if (error.number === 53300)
        throw new ArticleError(
          error.message || "Check the article fields.",
          400,
        );
      if (error.number === 53503)
        throw new ArticleError("Articles are busy. Try again.", 503);
    }
    throw error;
  }
}

type Row = Record<string, unknown>;
const text = (value: unknown) => (value == null ? "" : String(value));
const iso = (value: unknown) => (value as Date).toISOString();
const hex = (value: unknown): RowVersion =>
  `0x${Buffer.from(value as Uint8Array).toString("hex")}`;
const draftSave = (row: Row): ArticleDraftSave => ({
  articleId: String(row.id),
  rowVersion: hex(row.rowVersion),
  slug: text(row.slug),
  slugError: (row.slugError as SlugError | null) ?? null,
});
/** Stored bodies passed the version 1 check when saved; anything else reads as empty. */
function storedBody(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const body: unknown = JSON.parse(value);
    return isArticleBody(body) ? body : null;
  } catch {
    return null;
  }
}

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
      authorName: text(row.authorName),
      guestAuthor: Boolean(row.guest),
      own: Boolean(row.own),
      createdYear: Number(row.createdYear),
      title: text(row.title),
      summary: text(row.summary),
      body: storedBody(row.bodyJson),
      slug: text(row.slug),
      seoDescription: text(row.seoDescription),
      sharingImageUrl: text(row.sharingImageUrl),
      sharingImageAlt: text(row.sharingImageAlt),
      status: row.status as DraftStatus,
      rowVersion: hex(row.rowVersion),
      updatedAt: iso(row.updatedAt),
      published:
        row.publishedAt == null
          ? null
          : {
              slug: text(row.publishedSlug),
              title: text(row.publishedTitle),
              publishedAt: iso(row.publishedAt),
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
        title: text(row.title),
        publishedTitle:
          row.publishedTitle == null ? null : String(row.publishedTitle),
        slug: text(row.slug),
        publishedSlug:
          row.publishedSlug == null ? null : String(row.publishedSlug),
        authorName: text(row.authorName),
        guestAuthor: Boolean(row.guest),
        status: row.status as DraftStatus,
        updatedAt: iso(row.updatedAt),
        publishedAt: row.publishedAt == null ? null : iso(row.publishedAt),
      })),
      hasMore: rows.some((row) => Boolean(row.hasMore)),
    };
  },
};
