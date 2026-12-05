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
  const [notice, setNotice] = useState<{
    kind: ProfileNoticeKind;
    from: ProfileHistory | null;
  } | null>(null);
  const refresh = (kind: ProfileNoticeKind) => {
    setNotice({ kind, from: profile });
    startTransition(() => router.refresh());
  };
  const landed =
    !!notice &&
    !pending &&
    !!profile &&
    (notice.kind === "saved"
      ? profile.latestRevisionId !== (notice.from?.latestRevisionId ?? null)
      : profile.openSubmissionId !== null &&
        profile.openSubmissionId !== notice.from?.openSubmissionId);
  return (
    <ProfileEditor
      key={profile?.latestRevisionId ?? "none"}
      profile={profile}
      notice={
        notice && (
          <ProfileNotice
            kind={notice.kind}
            revisionNumber={
              landed ? (profile?.revisions[0]?.number ?? null) : null
            }
            focus={landed}
          />
        )
      }
      onSaved={() => refresh("saved")}
      onSubmitted={() => refresh("submitted")}
      onEdit={() => setNotice(null)}
    />
  );
}
