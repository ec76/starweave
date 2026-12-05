import "server-only";
import { AdminAccessError } from "../../domain/accounts";
import { ProfileError } from "../../domain/profiles";
import { requestAdminSession } from "../admin/access";
import { adminConfig } from "../admin/config";
import { adminJson, csrfForm } from "../admin/handlers";
import { profiles } from "./repository";
import { profileService } from "./service";

const failure: Record<string, string> = {
  save: "Profile could not be saved. Keep your edits and try again.",
  submit: "Profile could not be submitted. Try again.",
  approve: "Review could not be recorded. Try again.",
  request_changes: "Review could not be recorded. Try again.",
};
/** One POST per profile action; `action` defaults to save for older clients. */
export async function profilePost(request: Request) {
  let action = "save";
  try {
    // Profile fields permit Unicode prose; retain a bounded body while allowing
    // the documented field lengths at their maximum UTF-8 representation.
    const form = await csrfForm(request, adminConfig(), 32768);
    if (!form)
      return adminJson(
        { error: "Invalid profile request. Reload and try again." },
        403,
      );
    const requested = form.get("action") ?? "save";
    if (typeof requested !== "string" || !(requested in failure))
      return adminJson({ error: "Invalid profile action." }, 400);
    action = requested;
    const session = await requestAdminSession(request);
    const service = profileService(profiles);
    if (action === "save") {
      const revisionId = await service.save(session, form);
      return adminJson({ saved: true, revisionId });
    }
    if (action === "submit") {
      const submissionId = await service.submit(session, form);
      return adminJson({ submitted: true, submissionId });
    }
    await service.review(session, form);
    return adminJson({ reviewed: action });
  } catch (error) {
    if (error instanceof AdminAccessError || error instanceof ProfileError)
      return adminJson({ error: error.message }, error.status);
    return adminJson({ error: failure[action] }, 503);
  }
}
