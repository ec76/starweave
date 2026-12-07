import "server-only";
import type { AdminSession } from "../../domain/admin-auth";
import { accountId, requireRoles } from "../../domain/accounts";
import { parseArticleBody } from "../../domain/article-body";
import { slugCandidates } from "../../domain/article-slugs";
import {
  ArticleError,
  articleBodyMaxLength,
  type ArticleDraftContent,
  type ArticleDraftSave,
  type ArticleEditorView,
  type ArticleField,
  type ArticleSearchPage,
  type SlugChange,
} from "../../domain/articles";
import {
  isArticleLanguage,
  isRowVersion,
  isSlug,
  type ArticleLanguage,
  type RowVersion,
} from "../../domain/editorial";

// The repository rechecks live identity, roles and ownership in the same
// transaction as the operation. Client fields never supply an actor or owner.
export interface ArticleRepository {
  /** A new Article and its empty Draft; `authorId` null credits the caller's own Author. */
  create(
    sessionId: string,
    language: ArticleLanguage,
    authorId: string | null,
  ): Promise<ArticleDraftSave>;
  read(sessionId: string, articleId: string): Promise<ArticleEditorView | null>;
  autosave(
    sessionId: string,
    articleId: string,
    expectedRowVersion: RowVersion,
    content: ArticleDraftContent,
    slug: SlugChange,
  ): Promise<ArticleDraftSave>;
  search(
    sessionId: string,
    query: string,
    page: number,
  ): Promise<ArticleSearchPage>;
}

const reference = (value: unknown) => {
  try {
    return accountId(value);
  } catch {
    throw new ArticleError("Invalid article reference.", 400);
  }
};
const token = (value: unknown) => {
  if (typeof value === "string" && isRowVersion(value.toLowerCase()))
    return value.toLowerCase() as RowVersion;
  throw new ArticleError("Reload the page to keep editing.", 400);
};
const controlCharacters = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/;

/**
 * Draft fields as typed. Autosave keeps work in progress, so text gets only
 * length and control-character checks; Submit (#28) checks completeness. The
 * body is always parsed against the version 1 elements (app ADR 0001).
 */
function draftContent(form: FormData): ArticleDraftContent {
  const text = (key: ArticleField, max: number) => {
    const value = form.get(key) ?? "";
    if (
      typeof value !== "string" ||
      value.trim().length > max ||
      controlCharacters.test(value)
    )
      throw new ArticleError(`Use at most ${max} characters.`, 400, key);
    return value.trim();
  };
  return {
    title: text("title", 300),
    summary: text("summary", 2000),
    body: draftBody(form.get("body")),
    seoDescription: text("seoDescription", 500),
    sharingImageUrl: text("sharingImageUrl", 2048),
    sharingImageAlt: text("sharingImageAlt", 500),
  };
}
function draftBody(value: FormDataEntryValue | null) {
  if (value === null || value === "") return null;
  if (typeof value !== "string" || value.length > articleBodyMaxLength)
    throw new ArticleError("The body is too long.", 400, "body");
  let json: unknown;
  try {
    json = JSON.parse(value);
  } catch {
    throw new ArticleError("The body could not be read.", 400, "body");
  }
  const result = parseArticleBody(json);
  if (!result.ok) throw new ArticleError(result.problem, 400, "body");
  return result.body;
}

export function articleService(repository: ArticleRepository) {
  return {
    /**
     * Language and Author are chosen now and never change. A Writer credits
     * their own Author (which needs a profile Draft); crediting another
     * Author is checked in SQL against the Administrator role.
     */
    async create(session: AdminSession | null, form: FormData) {
      const current = requireRoles(session, ["Writer"]);
      const language = form.get("language");
      if (!isArticleLanguage(language))
        throw new ArticleError(
          "Choose the article's language.",
          400,
          "language",
        );
      const author = form.get("authorId");
      return repository.create(
        current.id,
        language,
        author ? reference(author) : null,
      );
    },
    async read(session: AdminSession | null, id: unknown) {
      const current = requireRoles(session, ["Writer"]);
      return repository.read(current.id, reference(id));
    },
    /**
     * Saves the Draft as typed. A typed slug that is not a valid slug is left
     * out, and the rest still saves; a taken one is refused the same way in SQL.
     */
    async autosave(
      session: AdminSession | null,
      form: FormData,
    ): Promise<ArticleDraftSave> {
      const current = requireRoles(session, ["Writer"]);
      const id = reference(form.get("articleId"));
      const expected = token(form.get("expectedRowVersion"));
      const content = draftContent(form);
      let change: SlugChange = { mode: "keep" };
      let invalidSlug = false;
      const mode = form.get("slugMode") ?? "keep";
      if (mode === "set") {
        const typed = form.get("slug");
        const slug = typeof typed === "string" ? typed.trim() : "";
        if (slug === "" || isSlug(slug)) change = { mode: "set", slug };
        else invalidSlug = true;
      } else if (mode === "generate") {
        if (content.title) {
          const article = await repository.read(current.id, id);
          if (!article) throw new ArticleError("Article access denied.", 403);
          const candidates = slugCandidates(
            content.title,
            article.authorName,
            article.createdYear,
          );
          if (candidates.length) change = { mode: "generate", candidates };
        }
      } else if (mode !== "keep")
        throw new ArticleError("Reload the page to keep editing.", 400);
      const saved = await repository.autosave(
        current.id,
        id,
        expected,
        content,
        change,
      );
      return invalidSlug ? { ...saved, slugError: "invalid" } : saved;
    },
    /** A Writer finds their own Articles; an Administrator who is also a Writer finds all. */
    async search(session: AdminSession | null, query: unknown, page: unknown) {
      const current = requireRoles(session, ["Writer"]);
      if (
        typeof query !== "string" ||
        query.trim().length > 200 ||
        /[\x00-\x1f\x7f]/.test(query) ||
        typeof page !== "string" ||
        !/^[1-9][0-9]{0,4}$/.test(page) ||
        Number(page) > 10000
      )
        throw new ArticleError("Invalid article search.", 400);
      return repository.search(current.id, query.trim(), Number(page));
    },
  };
}
