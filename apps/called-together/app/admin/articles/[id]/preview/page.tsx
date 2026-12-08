import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Alert, Container, Link } from "@mui/material";
import { currentAdminSession } from "../../../../../server/admin/access";
import { articles } from "../../../../../server/articles/repository";
import { articleService } from "../../../../../server/articles/service";
import { logProfileFailure } from "../../../../../server/profiles/log";
import { tokens } from "../../../../design-tokens";
import { DraftPreview } from "../../draft-preview";

export const metadata: Metadata = {
  title: "Preview | Called Together",
  robots: { index: false, follow: false },
};

export default async function ArticlePreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await currentAdminSession();
  if (!session)
    redirect(
      `/admin/login?returnTo=${encodeURIComponent(`/admin/articles/${id}/preview`)}`,
    );
  let article = null;
  try {
    // The same read as the editor: owner, or an Administrator who is a Writer.
    article = await articleService(articles).read(session, id);
  } catch (error) {
    logProfileFailure("Article preview", error);
  }
  if (!article)
    return (
      <Container maxWidth="lg" sx={{ py: tokens.layout.section }}>
        <Alert severity="error">
          Preview unavailable. Writer access and article ownership are required.{" "}
          <Link href="/admin/articles">Back to articles</Link>
        </Alert>
      </Container>
    );
  return <DraftPreview article={article} />;
}
