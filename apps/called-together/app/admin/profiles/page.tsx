import { redirect } from "next/navigation";
import { Alert, Link } from "@mui/material";
import { currentAdminSession } from "../../../server/admin/access";
import { adminAttention } from "../../../server/admin/attention";
import { logProfileFailure } from "../../../server/profiles/log";
import { profiles } from "../../../server/profiles/repository";
import { profileService } from "../../../server/profiles/service";
import { AdminPageHeader, AdminShell } from "../admin-shell";
import { AuthControls } from "../auth-controls";
import { ProfileWorkspace } from "./profile-workspace";

export default async function ProfilesPage({
  searchParams,
}: {
  searchParams: Promise<{ profile?: string | string[] }>;
}) {
  const session = await currentAdminSession();
  if (!session) redirect("/admin/login?returnTo=/admin/profiles");
  // Never rejects; read alongside the profile.
  const attention = adminAttention(session);
  let content;
  try {
    const params = await searchParams;
    if (Array.isArray(params.profile)) throw new Error();
    const service = profileService(profiles);
    const profile = await service.read(session, params.profile ?? null);
    content = (
      // Keyed by the URL, not the profile id: a first save creates the id.
      <ProfileWorkspace
        key={params.profile ?? "mine"}
        profile={profile}
        actorId={session.actorId}
        // Search is refused in SQL too; this only hides the picker (#84).
        canPickAuthor={
          session.roles.includes("Administrator") &&
          session.roles.includes("Writer")
        }
      />
    );
  } catch (error) {
    logProfileFailure("Profile page", error);
    // A heading even here: on phones the header shows no page title (#75).
    content = (
      <>
        <AdminPageHeader title="Author profile" />
        <Alert severity="error">
          Profile unavailable. Writer access and profile ownership are required.{" "}
          <Link href="/admin/profiles">Try my profile again</Link>
        </Alert>
      </>
    );
  }
  return (
    <AdminShell
      section="profiles"
      roles={session.roles}
      attention={await attention}
      accountName={session.identity.displayName}
      actions={<AuthControls action="logout" />}
    >
      {content}
    </AdminShell>
  );
}
