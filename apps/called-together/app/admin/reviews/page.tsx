import { redirect } from "next/navigation";
import { reviewIndependence } from "../../../domain/accounts";
import { currentAdminSession } from "../../../server/admin/access";
import { adminAttention } from "../../../server/admin/attention";
import { logProfileFailure } from "../../../server/profiles/log";
import { profiles } from "../../../server/profiles/repository";
import { profileService } from "../../../server/profiles/service";
import { AdminShell } from "../admin-shell";
import { AuthControls } from "../auth-controls";
import { PendingProfiles, ProfileReview, ReviewNotice } from "./profile-review";

export default async function ReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{
    profile?: string | string[];
    page?: string | string[];
  }>;
}) {
  const session = await currentAdminSession();
  if (!session) redirect("/admin/login?returnTo=/admin/reviews");
  // Never rejects; read alongside the review page.
  const attention = adminAttention(session);
  let content;
  if (!session.roles.includes("Approver"))
    content = (
      <ReviewNotice title="Profile reviews" severity="error" back={false}>
        Profile reviews require the Approver role.
      </ReviewNotice>
    );
  else
    try {
      const params = await searchParams;
      if (Array.isArray(params.profile) || Array.isArray(params.page))
        throw new Error();
      const service = profileService(profiles);
      if (!params.profile)
        content = (
          <PendingProfiles
            queue={await service.reviewQueue(session, params.page ?? "1")}
          />
        );
      else {
        const profile = await service.readForReview(session, params.profile);
        if (!profile) throw new Error();
        const submission = profile.submissions.find(
          (value) => value.id === profile.openSubmissionId,
        );
        const { selfApproval, allowed } = reviewIndependence(session, {
          ownerActorId: profile.ownerActorId,
          authorActorIds: [
            submission?.submittedByActorId ?? null,
            ...profile.contributorActorIds,
          ],
        });
        content = (
          <ProfileReview
            key={`${profile.id}:${profile.openSubmissionId ?? "none"}`}
            profile={profile}
            selfReview={selfApproval}
            canDecide={allowed}
          />
        );
      }
    } catch (error) {
      logProfileFailure("Profile review page", error);
      content = (
        <ReviewNotice title="Profile review unavailable" severity="error">
          This profile could not be loaded. Reload, or return to the review
          list.
        </ReviewNotice>
      );
    }
  return (
    <AdminShell
      section="reviews"
      roles={session.roles}
      attention={await attention}
      accountName={session.identity.displayName}
      actions={<AuthControls action="logout" />}
    >
      {content}
    </AdminShell>
  );
}
