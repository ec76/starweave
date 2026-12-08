import "server-only";
import type { AdminSession } from "../../domain/admin-auth";
import { accountId, requireRoles } from "../../domain/accounts";
import { parseArticleBody } from "../../domain/article-body";
import { slugCandidates } from "../../domain/article-slugs";
import {
  ArticleError,
  articleBodyMaxLength,
  articleFieldMaxLength,
  articleSearchMaxPage,
  articleSearchQueryMaxLength,
  controlCharacters,
  type ArticleDraftContent,
  type ArticleDraftSave,
  type ArticleEditorView,
  type ArticleSearchPage,
  type SlugChange,
  type SlugError,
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

const articleIdFrom = (value: unknown) => {
  try {
    return accountId(value);
  } catch {
    throw new ArticleError("Invalid article reference.", 400);
  }
};
const rowVersionFrom = (value: unknown) => {
  if (typeof value === "string" && isRowVersion(value.toLowerCase()))
    return value.toLowerCase() as RowVersion;
  throw new ArticleError("Reload the page to keep editing.", 400);
};

/**
 * Draft fields as typed. Autosave keeps work in progress, so text gets only
 * length and control-character checks; Submit (#28) checks completeness. The
 * body is always parsed against the version 1 elements (app ADR 0001). A field
 * the form leaves out saves as blank: the editor sends the whole Draft.
 */
function draftContent(form: FormData): ArticleDraftContent {
  const field = (key: keyof typeof articleFieldMaxLength) => {
    const max = articleFieldMaxLength[key];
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
    title: field("title"),
    summary: field("summary"),
    body: draftBody(form.get("body")),
    seoDescription: field("seoDescription"),
    sharingImageUrl: field("sharingImageUrl"),
    sharingImageAlt: field("sharingImageAlt"),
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
  /**
   * The slug part of an autosave. A typed slug that is not a valid slug, or a
   * request to generate one without a usable title, keeps the previous slug and
   * reports why; the rest of the Draft still saves.
   */
  async function slugChange(
    sessionId: string,
    articleId: string,
    form: FormData,
    title: string,
  ): Promise<{ change: SlugChange; error?: SlugError }> {
    const mode = form.get("slugMode") ?? "keep";
    if (mode === "keep") return { change: { mode: "keep" } };
    if (mode === "set") {
      const typed = form.get("slug");
      const slug = typeof typed === "string" ? typed.trim() : "";
      return slug === "" || isSlug(slug)
        ? { change: { mode: "set", slug } }
        : { change: { mode: "keep" }, error: "invalid" };
    }
    if (mode !== "generate")
      throw new ArticleError("Reload the page to keep editing.", 400);
    const untitled = { change: { mode: "keep" }, error: "untitled" } as const;
    if (!title) return untitled;
    const article = await repository.read(sessionId, articleId);
    if (!article) throw new ArticleError("Article access denied.", 403);
    const candidates = slugCandidates(
      title,
      article.authorName,
      article.createdYear,
    );
    return candidates.length
      ? { change: { mode: "generate", candidates } }
      : untitled;
  }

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
        author ? articleIdFrom(author) : null,
      );
    },
    /** The Draft for its editor page, which reads it on the server. */
    async read(session: AdminSession | null, id: unknown) {
      const current = requireRoles(session, ["Writer"]);
      return repository.read(current.id, articleIdFrom(id));
    },
    /**
     * Saves the Draft as typed. A slug that is refused (invalid here, taken in
     * SQL) keeps the previous one, and the rest still saves.
     */
    async autosave(
      session: AdminSession | null,
      form: FormData,
    ): Promise<ArticleDraftSave> {
      const current = requireRoles(session, ["Writer"]);
      const id = articleIdFrom(form.get("articleId"));
      const expected = rowVersionFrom(form.get("expectedRowVersion"));
      const content = draftContent(form);
      const slug = await slugChange(current.id, id, form, content.title);
      const saved = await repository.autosave(
        current.id,
        id,
        expected,
        content,
        slug.change,
      );
      return slug.error ? { ...saved, slugError: slug.error } : saved;
    },
    /** A Writer finds their own Articles; an Administrator who is also a Writer finds all. */
    async search(session: AdminSession | null, query: unknown, page: unknown) {
      const current = requireRoles(session, ["Writer"]);
      if (
        typeof query !== "string" ||
        query.trim().length > articleSearchQueryMaxLength ||
        controlCharacters.test(query) ||
        typeof page !== "string" ||
        !/^[1-9][0-9]{0,4}$/.test(page) ||
        Number(page) > articleSearchMaxPage
      )
        throw new ArticleError("Invalid article search.", 400);
      return repository.search(current.id, query.trim(), Number(page));
    },
  };
}
