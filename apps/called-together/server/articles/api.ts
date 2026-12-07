import "server-only";
import { AdminAccessError } from "../../domain/accounts";
import { ArticleError, slugErrorMessages } from "../../domain/articles";
import { requestAdminSession } from "../admin/access";
import { adminConfig } from "../admin/config";
import { adminJson, csrfForm } from "../admin/handlers";
import { articles } from "./repository";
import { articleService } from "./service";

const failure: Record<string, string> = {
  create: "Article could not be created. Try again.",
  autosave: "Article could not be saved. Your edits are kept; try again.",
};
/** A body of up to 500,000 characters, at up to 3 bytes each, plus the other fields. */
const maximumFormBytes = 1_600_000;

function errorResponse(error: unknown, fallback: string) {
  if (error instanceof AdminAccessError || error instanceof ArticleError)
    return adminJson(
      {
        error: error.message,
        // A field error names its field so the editor shows it there.
        ...(error instanceof ArticleError && error.field
          ? { field: error.field }
          : {}),
      },
      error.status,
    );
  return adminJson({ error: fallback }, 503);
}

/**
 * `?id=` reads one Article's Draft for its editor; otherwise `?q=` and `?page=`
 * search the Articles the signed-in Writer may edit.
 */
export async function articleGet(request: Request) {
  const params = new URL(request.url).searchParams;
  const reading = params.has("id");
  try {
    if ([...params.keys()].some((key) => params.getAll(key).length !== 1))
      return adminJson({ error: "Invalid article request." }, 400);
    const session = await requestAdminSession(request);
    const service = articleService(articles);
    if (reading) {
      const article = await service.read(session, params.get("id"));
      return article
        ? adminJson(article)
        : adminJson({ error: "Article not found." }, 404);
    }
    return adminJson(
      await service.search(
        session,
        params.get("q") ?? "",
        params.get("page") ?? "1",
      ),
    );
  } catch (error) {
    return errorResponse(
      error,
      reading
        ? "Article unavailable. Try again."
        : "Article search unavailable. Try again.",
    );
  }
}

/** One POST per article action: create, or autosave the Draft. */
export async function articlePost(request: Request) {
  let action = "autosave";
  try {
    const form = await csrfForm(request, adminConfig(), maximumFormBytes);
    if (!form)
      return adminJson(
        { error: "Invalid article request. Reload and try again." },
        403,
      );
    const requested = form.get("action");
    if (typeof requested !== "string" || !(requested in failure))
      return adminJson({ error: "Invalid article action." }, 400);
    action = requested;
    const session = await requestAdminSession(request);
    const service = articleService(articles);
    if (action === "create") {
      const created = await service.create(session, form);
      return adminJson({
        created: true,
        articleId: created.articleId,
        rowVersion: created.rowVersion,
      });
    }
    const saved = await service.autosave(session, form);
    return adminJson({
      saved: true,
      rowVersion: saved.rowVersion,
      slug: saved.slug,
      // The rest of the Draft saved; only the slug kept its previous value.
      ...(saved.slugError
        ? {
            slugError: saved.slugError,
            field: "slug",
            error: slugErrorMessages[saved.slugError],
          }
        : {}),
    });
  } catch (error) {
    return errorResponse(error, failure[action] ?? failure.autosave!);
  }
}
