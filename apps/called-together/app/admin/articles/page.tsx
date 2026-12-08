import { redirect } from "next/navigation";
import { Alert, Stack } from "@mui/material";
import { currentAdminSession } from "../../../server/admin/access";
import { adminAttention } from "../../../server/admin/attention";
import { articles } from "../../../server/articles/repository";
import { articleService } from "../../../server/articles/service";
import { logProfileFailure } from "../../../server/profiles/log";
import { AdminPageHeader, AdminShell } from "../admin-shell";
import { AuthControls } from "../auth-controls";
import { ArticleList } from "./article-list";
import { CreateArticle } from "./create-article";

export default async function ArticlesPage() {
  const session = await currentAdminSession();
  if (!session) redirect("/admin/login?returnTo=/admin/articles");
  // Never rejects; read alongside the list.
  const attention = adminAttention(session);
  let content;
  try {
    // Recently edited first; Writers see their own, Administrators all.
    const first = await articleService(articles).search(session, "", "1");
    content = (
      <Stack spacing={3}>
        <CreateArticle
          // Crediting another Author is refused in SQL too; this hides the picker.
          canPickAuthor={
            session.roles.includes("Administrator") &&
            session.roles.includes("Writer")
          }
        />
        <ArticleList initial={first} />
      </Stack>
    );
  } catch (error) {
    logProfileFailure("Articles page", error);
    content = (
      <Alert severity="error">
        Articles unavailable. Writer access is required.
      </Alert>
    );
  }
  return (
    <AdminShell
      section="articles"
      roles={session.roles}
      attention={await attention}
      accountName={session.identity.displayName}
      actions={<AuthControls action="logout" />}
    >
      <AdminPageHeader title="Articles" />
      {content}
    </AdminShell>
  );
}
