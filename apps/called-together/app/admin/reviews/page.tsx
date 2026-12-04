import { redirect } from "next/navigation";
import { Alert, Link } from "@mui/material";
import { currentAdminSession } from "../../../server/admin/access";
import { profiles } from "../../../server/profiles/repository";
import { profileService } from "../../../server/profiles/service";
import { AdminShell } from "../admin-shell";
import { AuthControls } from "../auth-controls";
import { PendingProfiles, ProfileReview } from "./profile-review";

export default async function ReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ profile?: string | string[] }>;
}) {
  const session = await currentAdminSession();
  if (!session) redirect("/admin/login?returnTo=/admin/reviews");
  let content;
  if (!session.roles.includes("Approver"))
    content = (
      <Alert severity="error">Profile reviews require the Approver role.</Alert>
    );
  else
    try {
      const params = await searchParams;
      if (Array.isArray(params.profile)) throw new Error();
      const service = profileService(profiles);
      if (!params.profile)
        content = (
          <PendingProfiles pending={await service.listPending(session)} />
        );
      else {
        const profile = await service.readForReview(session, params.profile);
        if (!profile) throw new Error();
        const submission = profile.submissions.find(
          (value) => value.id === profile.openSubmissionId,
        );
        const creator = profile.revisions.find(
          (value) => value.id === submission?.revisionId,
        )?.actorId;
        const actor = session.actorId.toLowerCase();
        const selfReview = [creator, profile.ownerActorId].some(
          (id) => id?.toLowerCase() === actor,
        );
        content = (
          <ProfileReview
            key={`${profile.id}:${profile.openSubmissionId ?? "none"}`}
            profile={profile}
            selfReview={selfReview}
            canDecide={
              !selfReview ||
              (session.roles.includes("Administrator") &&
                session.roles.includes("Writer"))
            }
          />
        );
      }
    } catch {
      content = (
        <Alert severity="error">
          Profile review unavailable.{" "}
          <Link href="/admin/reviews">Back to profile reviews</Link>
        </Alert>
      );
    }
  return (
    <AdminShell
      section="reviews"
      roles={session.roles}
      accountName={session.identity.displayName}
      actions={<AuthControls action="logout" />}
    >
      {content}
    </AdminShell>
  );
}
