"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@mui/material";
import type { ProfileHistory } from "../../../domain/profiles";
import { ProfileEditor } from "./profile-editor";

export type ProfileNoticeKind = "saved" | "submitted";

/**
 * Confirms a save or submission. Shows interim text until the refreshed
 * server data arrives, then names the revision.
 */
export function ProfileNotice({
  kind,
  revisionNumber,
  focus = false,
}: {
  kind: ProfileNoticeKind;
  /** Null while the refreshed profile is still loading. */
  revisionNumber: number | null;
  focus?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);
  const text =
    kind === "saved"
      ? revisionNumber === null
        ? "Profile saved. Updating history…"
        : `Revision ${revisionNumber} saved. It stays private until an Approver approves it.`
      : revisionNumber === null
        ? "Profile submitted. Updating review status…"
        : `Revision ${revisionNumber} submitted for review. You can keep saving; submit again after an Approver decides.`;
  return (
    <Alert ref={ref} severity="success" role="alert" tabIndex={-1}>
      {text}
    </Alert>
  );
}

/** The action to confirm, identified by what the server returned. */
type ProfileAction =
  | { kind: "saved"; revisionId: string }
  | { kind: "submitted"; submissionId: string; revisionNumber: number };

/**
 * The revision number to confirm once the refreshed profile reflects the
 * action, or null while it does not yet. Uses the ids the server returned,
 * not the latest revision, so a concurrent save in another tab cannot be
 * named instead; a submission counts once it is in the history, even if an
 * Approver has already decided it.
 */
function refreshedRevisionNumber(
  action: ProfileAction,
  profile: ProfileHistory | null,
): number | null {
  if (action.kind === "saved")
    return (
      profile?.revisions.find((revision) => revision.id === action.revisionId)
        ?.number ?? null
    );
  return profile?.submissions.some(
    (submission) => submission.id === action.submissionId,
  )
    ? action.revisionNumber
    : null;
}

/**
 * The profile editor plus feedback that survives the editor's remount when
 * `router.refresh()` delivers the newly saved revision.
 */
export function ProfileWorkspace({
  profile,
}: {
  profile: ProfileHistory | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [action, setAction] = useState<ProfileAction | null>(null);
  const refresh = (next: ProfileAction) => {
    setAction(next);
    startTransition(() => router.refresh());
  };
  const revisionNumber =
    action && !pending ? refreshedRevisionNumber(action, profile) : null;
  const hasRefreshedResult = revisionNumber !== null;
  return (
    <ProfileEditor
      key={profile?.latestRevisionId ?? "none"}
      profile={profile}
      notice={
        action && (
          <ProfileNotice
            kind={action.kind}
            revisionNumber={revisionNumber}
            focus={hasRefreshedResult}
          />
        )
      }
      onSaved={(revisionId) => refresh({ kind: "saved", revisionId })}
      onSubmitted={(submission) =>
        refresh({ kind: "submitted", ...submission })
      }
      // Keep a pending confirmation until it has been shown and focused.
      onEdit={() => {
        if (hasRefreshedResult) setAction(null);
      }}
    />
  );
}
