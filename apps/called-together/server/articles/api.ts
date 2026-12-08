import "server-only";
import { slugErrorMessages } from "../../domain/articles";
import { requestAdminSession } from "../admin/access";
import { adminConfig } from "../admin/config";
import { adminJson, csrfForm, editorialErrorJson } from "../admin/handlers";
import { articles } from "./repository";
import { articleService } from "./service";

const failure: Record<string, string> = {
  create: "Article could not be created. Try again.",
  autosave: "Article could not be saved. Your edits are kept; try again.",
  submit: "Article could not be submitted. Try again.",
  request_changes: "Review could not be recorded. Try again.",
};
/** A body of up to 500,000 characters, at up to 3 bytes each, plus the other fields. */
const maximumFormBytes = 1_600_000;

/**
 * `?q=` and `?page=`: one page of the Articles the signed-in Writer may edit.
 * Editor pages read their Draft on the server, as profile pages do.
 */
export async function articleSearch(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    if ([...params.keys()].some((key) => params.getAll(key).length !== 1))
      return adminJson({ error: "Invalid article search." }, 400);
    const session = await requestAdminSession(request);
    return adminJson(
      await articleService(articles).search(
        session,
        params.get("q") ?? "",
        params.get("page") ?? "1",
      ),
    );
  } catch (error) {
    return editorialErrorJson(error, "Article search unavailable. Try again.");
  }
}

/**
 * One POST per article action: create, autosave or submit the Draft, or (for
 * Approvers) request changes on the open Submission. An autosave sends
 * the whole Draft; while it has no slug, the editor asks for one with
 * `slugMode=generate` (database/article-drafts.md).
 */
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
    if (action === "submit") {
      const submitted = await service.submit(session, form);
      return adminJson({
        submitted: true,
        submissionId: submitted.submissionId,
        rowVersion: submitted.rowVersion,
      });
    }
    if (action === "request_changes") {
      await service.requestChanges(session, form);
      return adminJson({ reviewed: action });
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
    return editorialErrorJson(error, failure[action] ?? failure.autosave!);
  }
}
