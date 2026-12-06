"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ProfileHistory } from "../../../domain/profiles";
import { ProfileEditor } from "./profile-editor";

/**
 * The profile editor wired to the router: after a submit or Copy into draft,
 * server data refreshes around the editor without remounting it, so the draft
 * being typed is never reset.
 */
export function ProfileWorkspace({
  profile,
}: {
  profile: ProfileHistory | null;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  return (
    <ProfileEditor
      profile={profile}
      onRefresh={() => startTransition(() => router.refresh())}
    />
  );
}
