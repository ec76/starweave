import "server-only";
import { AdminAccessError } from "../../domain/accounts";
import { ProfileError } from "../../domain/profiles";
import { requestAdminSession } from "../admin/access";
import { adminConfig } from "../admin/config";
import { adminJson, csrfForm } from "../admin/handlers";
import { profiles } from "./repository";
import { profileService } from "./service";

const failure: Record<string, string> = {
  add_author: "Author could not be added. Try again.",
  autosave: "Profile could not be saved. Your edits are kept; try again.",
  copy_to_draft: "That version could not be copied. Try again.",
  submit: "Profile could not be submitted. Try again.",
  approve: "Review could not be recorded. Try again.",
  request_changes: "Review could not be recorded. Try again.",
};
/**
 * The author picker's search (#84): `?q=` and `?page=`, as one JSON page of
 * Authors plus whether another page exists.
 */
export async function profileSearch(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    if ([...params.keys()].some((key) => params.getAll(key).length !== 1))
      return adminJson({ error: "Invalid author search." }, 400);
    const session = await requestAdminSession(request);
    return adminJson(
      await profileService(profiles).search(
        session,
        params.get("q") ?? "",
        params.get("page") ?? "1",
      ),
    );
  } catch (error) {
    if (error instanceof AdminAccessError || error instanceof ProfileError)
      return adminJson({ error: error.message }, error.status);
    return adminJson({ error: "Author search unavailable. Try again." }, 503);
  }
}
/** One POST per profile action (app ADR 0002). */
export async function profilePost(request: Request) {
  let action = "autosave";
  try {
    // Profile fields permit Unicode prose; retain a bounded body while allowing
    // the documented field lengths at their maximum UTF-8 representation.
    const form = await csrfForm(request, adminConfig(), 32768);
    if (!form)
      return adminJson(
        { error: "Invalid profile request. Reload and try again." },
        403,
      );
    const requested = form.get("action");
    // Pages from before autosave sent "save" (or no action): ask for a reload.
    if (requested === null || requested === "save")
      return adminJson({ error: "Reload the page to keep editing." }, 400);
    if (typeof requested !== "string" || !(requested in failure))
      return adminJson({ error: "Invalid profile action." }, 400);
    action = requested;
    const session = await requestAdminSession(request);
    const service = profileService(profiles);
    if (action === "add_author")
      return adminJson({
        added: true,
        profileId: await service.addAuthor(session, form),
      });
    if (action === "autosave") {
      const draft = await service.autosave(session, form);
      return adminJson({
        saved: true,
        profileId: draft.profileId,
        rowVersion: draft.rowVersion,
      });
    }
    if (action === "copy_to_draft") {
      const draft = await service.copyToDraft(session, form);
      return adminJson({ copied: true, rowVersion: draft.rowVersion });
    }
    if (action === "submit") {
      const draft = await service.submit(session, form);
      return adminJson({
        submitted: true,
        submissionId: draft.submissionId,
        rowVersion: draft.rowVersion,
      });
    }
    await service.review(session, form);
    return adminJson({ reviewed: action });
  } catch (error) {
    if (error instanceof AdminAccessError || error instanceof ProfileError)
      return adminJson(
        {
          error: error.message,
          // A field error (a taken name) names its field so the editor shows it there.
          ...(error instanceof ProfileError && error.field
            ? { field: error.field }
            : {}),
        },
        error.status,
      );
    return adminJson({ error: failure[action] }, 503);
  }
}
