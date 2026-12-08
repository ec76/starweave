"use client";
import { useCallback } from "react";
import type { RowVersion } from "../../../domain/editorial";
import type { ProfileContent } from "../../../domain/profiles";
import { useDraftAutosave } from "../use-autosave";
import { sendProfileAction } from "./profile-actions";

export { autosaveDelay, type AutosaveState } from "../use-autosave";

/**
 * The profile draft's autosave (`../use-autosave.ts`). The first save creates
 * the profile, so the id may start null; a taken name is a field error.
 */
export function useAutosave(initial: {
  profileId: string | null;
  rowVersion: RowVersion | null;
  /** Called after the server confirms each save. */
  onSaved?: () => void;
}) {
  const { onSaved } = initial;
  const autosave = useDraftAutosave<ProfileContent, "displayName">({
    id: initial.profileId,
    rowVersion: initial.rowVersion,
    send: async (content, profileId, rowVersion) => {
      const fields: Record<string, string> = { action: "autosave", ...content };
      if (profileId) fields.profileId = profileId;
      if (rowVersion) fields.expectedRowVersion = rowVersion;
      const result = await sendProfileAction(
        fields,
        "Not saved. Your edits are kept; try again.",
      );
      if ("error" in result) return result;
      return {
        saved: {
          id: String(result.body.profileId),
          rowVersion: result.body.rowVersion as RowVersion,
          body: result.body,
        },
      };
    },
    onSaved: onSaved && (() => onSaved()),
  });
  const { adopt: adoptDraft, current: currentDraft } = autosave;
  const adopt = useCallback(
    (write: { profileId: string; rowVersion: RowVersion }) =>
      adoptDraft({ id: write.profileId, rowVersion: write.rowVersion }),
    [adoptDraft],
  );
  const current = useCallback(() => {
    const draft = currentDraft();
    return { profileId: draft.id, rowVersion: draft.rowVersion };
  }, [currentDraft]);
  return { ...autosave, adopt, current };
}
