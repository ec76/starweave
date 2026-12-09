import "server-only";
import type { AdminSession } from "../../domain/admin-auth";
import type { AdminAttention } from "../../domain/admin-attention";
import { logProfileFailure } from "../profiles/log";
import { profiles } from "../profiles/repository";
import { profileService } from "../profiles/service";
import type { ProfileRepository } from "../profiles/service";
import { articles } from "../articles/repository";
import { articleService } from "../articles/service";
import type { ArticleRepository } from "../articles/service";

/** A failed lookup shows no marker instead of breaking the page. */
async function orNoMarker<T>(
  fallback: T,
  lookup: () => Promise<T>,
): Promise<T> {
  try {
    return await lookup();
  } catch (error) {
    logProfileFailure("Admin navigation attention", error);
    return fallback;
  }
}

/**
 * What the admin navigation flags for this account (#70), read once per
 * request: a Writer's own draft with Changes requested, and for Approvers
 * the number of profiles and of articles awaiting review. Roles the account
 * lacks cost no query.
 */
export async function adminAttention(
  session: AdminSession,
  repository: ProfileRepository = profiles,
  articleRepository: ArticleRepository = articles,
): Promise<AdminAttention> {
  const service = profileService(repository);
  const approver = session.roles.includes("Approver");
  const [changesRequested, profileReviews, articleReviews] = await Promise.all([
    session.roles.includes("Writer")
      ? orNoMarker(false, async () => {
          const own = await service.read(session, null);
          return own?.draft?.status === "changes_requested";
        })
      : false,
    approver
      ? orNoMarker(
          0,
          async () => (await service.reviewQueue(session, "1")).pending.length,
        )
      : 0,
    approver
      ? orNoMarker(
          0,
          async () =>
            (await articleService(articleRepository).reviewQueue(session))
              .length,
        )
      : 0,
  ]);
  return { changesRequested, profileReviews, articleReviews };
}
