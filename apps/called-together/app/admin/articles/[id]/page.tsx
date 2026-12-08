import { redirect } from "next/navigation";
import { Alert, Link } from "@mui/material";
import { currentAdminSession } from "../../../../server/admin/access";
import { adminAttention } from "../../../../server/admin/attention";
import { articles } from "../../../../server/articles/repository";
import { articleService } from "../../../../server/articles/service";
import { logProfileFailure } from "../../../../server/profiles/log";
import { AdminPageHeader, AdminShell } from "../../admin-shell";
import { AuthControls } from "../../auth-controls";
import { ArticleEditor } from "../article-editor";

export default async function ArticleEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await currentAdminSession();
  if (!session)
    redirect(
      `/admin/login?returnTo=${encodeURIComponent(`/admin/articles/${id}`)}`,
    );
  // Never rejects; read alongside the article.
  const attention = adminAttention(session);
  let content;
  try {
    // Ownership is checked in SQL: another Writer's article reads as null.
    const article = await articleService(articles).read(session, id);
    content = article ? (
      <ArticleEditor key={article.id} article={article} />
    ) : (
      <Unavailable />
    );
  } catch (error) {
    logProfileFailure("Article page", error);
    content = <Unavailable />;
  }
  return (
    <AdminShell
      section="articles"
      roles={session.roles}
      attention={await attention}
      accountName={session.identity.displayName}
      actions={<AuthControls action="logout" />}
    >
      {content}
    </AdminShell>
  );
}

function Unavailable() {
  // A heading even here: on phones the header shows no page title (#75).
  return (
    <>
      <AdminPageHeader title="Article" />
      <Alert severity="error">
        Article unavailable. Writer access and article ownership are required.{" "}
        <Link href="/admin/articles">Back to articles</Link>
      </Alert>
    </>
  );
}
