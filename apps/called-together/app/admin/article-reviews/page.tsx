import { redirect } from "next/navigation";
import { reviewIndependence } from "../../../domain/accounts";
import { articleReviewSubject } from "../../../domain/articles";
import { currentAdminSession } from "../../../server/admin/access";
import { adminAttention } from "../../../server/admin/attention";
import { articles } from "../../../server/articles/repository";
import { articleService } from "../../../server/articles/service";
import { logProfileFailure } from "../../../server/profiles/log";
import { ArticleBody } from "../../articles/article-body";
import { AdminShell } from "../admin-shell";
import { AuthControls } from "../auth-controls";
import {
  ArticleReviewDetail,
  ArticleReviewNotice,
  PendingArticles,
} from "./article-review";

/** Article Submissions awaiting review (#28), or one Article's Submission with `?article=`. */
export default async function ArticleReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ article?: string | string[] }>;
}) {
  const session = await currentAdminSession();
  if (!session) redirect("/admin/login?returnTo=/admin/article-reviews");
  // Never rejects; read alongside the review page.
  const attention = adminAttention(session);
  let content;
  if (!session.roles.includes("Approver"))
    content = (
      <ArticleReviewNotice
        title="Article reviews"
        severity="error"
        back={false}
      >
        Article reviews require the Approver role.
      </ArticleReviewNotice>
    );
  else
    try {
      const params = await searchParams;
      if (Array.isArray(params.article)) throw new Error();
      const service = articleService(articles);
      if (!params.article)
        content = (
          <PendingArticles pending={await service.reviewQueue(session)} />
        );
      else {
        const review = await service.readForReview(session, params.article);
        if (!review) throw new Error();
        const { selfApproval, allowed } = reviewIndependence(
          session,
          articleReviewSubject(review),
        );
        content = (
          <ArticleReviewDetail
            key={`${review.id}:${review.openSubmissionId ?? "none"}`}
            review={review}
            body={
              review.submittedVersion?.body ? (
                <ArticleBody body={review.submittedVersion.body} />
              ) : null
            }
            selfReview={selfApproval}
            canDecide={allowed}
          />
        );
      }
    } catch (error) {
      logProfileFailure("Article review page", error);
      content = (
        <ArticleReviewNotice
          title="Article review unavailable"
          severity="error"
        >
          This article could not be loaded. Reload, or return to the review
          list.
        </ArticleReviewNotice>
      );
    }
  return (
    <AdminShell
      section="article-reviews"
      roles={session.roles}
      attention={await attention}
      accountName={session.identity.displayName}
      actions={<AuthControls action="logout" />}
    >
      {content}
    </AdminShell>
  );
}
