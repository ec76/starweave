"use client";
import { useState, type ReactNode } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  FormControlLabel,
  FormLabel,
  Link,
  Paper,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import {
  articleFeedbackMaxLength,
  articleLanguageLabel,
  type ArticleReview,
  type ArticleSubmissionRecord,
  type PendingArticle,
} from "../../../domain/articles";
import type { ArticleLanguage } from "../../../domain/editorial";
import { sendAdminAction } from "../admin-action";
import { ActivityTime } from "../activity-time";
import { AdminPageHeader } from "../admin-shell";
import { useCsrf } from "../auth-controls";
import { panelSx, touchLinkSx } from "../profiles/profile-revision";

const backLink = (
  <Link href="/admin/article-reviews" sx={touchLinkSx}>
    Back to article reviews
  </Link>
);

/** A page-level state that still has one H1: restricted, unavailable or empty. */
export function ArticleReviewNotice({
  title,
  severity,
  children,
  back = true,
}: {
  title: string;
  severity: "error" | "info";
  children: React.ReactNode;
  back?: boolean;
}) {
  return (
    <Stack spacing={2}>
      <AdminPageHeader title={title} />
      <Alert severity={severity}>{children}</Alert>
      {back && backLink}
    </Stack>
  );
}

/** "By author · language", with a Guest chip for a Guest Author. */
function AuthorLine({
  authorName,
  language,
  guestAuthor,
}: {
  authorName: string;
  language: ArticleLanguage;
  guestAuthor: boolean;
}) {
  return (
    <Stack
      direction="row"
      sx={{ flexWrap: "wrap", alignItems: "center", gap: 1 }}
    >
      <Typography>
        By {authorName || "Unnamed author"} · {articleLanguageLabel[language]}
      </Typography>
      {guestAuthor && <Chip label="Guest" />}
    </Stack>
  );
}

/** Article Submissions awaiting review, oldest first. */
export function PendingArticles({ pending }: { pending: PendingArticle[] }) {
  return (
    <Stack spacing={3}>
      <AdminPageHeader
        title="Article reviews"
        description="Read each submitted article as it will be published, and send it back with feedback if it needs changes."
      />
      <Typography component="h2" variant="h2">
        Awaiting review
      </Typography>
      {pending.length === 0 && (
        <Typography>No articles are awaiting review.</Typography>
      )}
      {pending.map((article) => (
        <Paper key={article.submissionId} variant="outlined" sx={panelSx}>
          <Stack spacing={1}>
            <Typography component="h3" variant="h3">
              <Link
                href={`/admin/article-reviews?article=${article.id}`}
                lang={article.language}
                sx={touchLinkSx}
              >
                {article.title}
              </Link>
            </Typography>
            <AuthorLine
              authorName={article.authorName}
              language={article.language}
              guestAuthor={article.guestAuthor}
            />
            <Typography>
              Submitted by {article.submittedBy} ·{" "}
              <ActivityTime instant={article.submittedAt} />
            </Typography>
            <Typography variant="body2">
              {article.published
                ? "Replaces the published version."
                : "Not yet published."}
            </Typography>
          </Stack>
        </Paper>
      ))}
    </Stack>
  );
}

function SubmissionOutcome({ record }: { record: ArticleSubmissionRecord }) {
  if (record.withdrawnAt)
    return (
      <Typography>
        Withdrawn by an edit · <ActivityTime instant={record.withdrawnAt} />
      </Typography>
    );
  if (record.decision && record.decidedAt)
    return (
      <Stack spacing={0.5}>
        <Typography>
          {record.decision === "approved" ? "Approved" : "Changes requested"} by{" "}
          {record.reviewedBy}
          {record.selfReview && record.decision === "approved"
            ? " (self-approval)"
            : ""}{" "}
          · <ActivityTime instant={record.decidedAt} />
        </Typography>
        {record.feedback && (
          <Typography
            lang={record.feedbackLanguage ?? undefined}
            sx={{ whiteSpace: "pre-wrap" }}
          >
            {record.feedback}
          </Typography>
        )}
      </Stack>
    );
  return <Typography>Awaiting review</Typography>;
}

function Detail({ label, children }: { label: string; children: string }) {
  return (
    <Box>
      <Typography component="h3" variant="subtitle2">
        {label}
      </Typography>
      <Typography sx={{ overflowWrap: "anywhere" }}>{children}</Typography>
    </Box>
  );
}

/**
 * The open Submission's Submitted Version as visitors would read it, its address and
 * sharing details, and the Request changes form. Approval arrives with
 * publication (#29). Without an open Submission it shows the history only.
 * `selfReview` and `canDecide` come from `reviewIndependence`, the rule the
 * service and database enforce.
 */
export function ArticleReviewDetail({
  review,
  body,
  selfReview,
  canDecide,
}: {
  review: ArticleReview;
  /**
   * The Submitted Version's body, rendered on the server by the shared
   * `ArticleBody` (app ADR 0001) so the renderer stays out of the client bundle.
   */
  body?: ReactNode;
  selfReview: boolean;
  canDecide: boolean;
}) {
  const csrf = useCsrf();
  const [feedback, setFeedback] = useState("");
  const [feedbackLanguage, setFeedbackLanguage] = useState<ArticleLanguage>(
    review.language,
  );
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const submitted = review.submittedVersion;
  const history = (
    <>
      <Typography component="h2" variant="h2">
        Review history
      </Typography>
      {review.submissions.length === 0 && (
        <Typography>This article has not been submitted yet.</Typography>
      )}
      {review.submissions.map((record) => (
        <Paper key={record.id} variant="outlined" sx={panelSx}>
          <Stack spacing={1}>
            <Typography component="h3" variant="h3">
              Submitted <ActivityTime instant={record.submittedAt} />
            </Typography>
            <Typography>Submitted by {record.submittedBy}</Typography>
            <SubmissionOutcome record={record} />
          </Stack>
        </Paper>
      ))}
    </>
  );
  if (!submitted)
    return (
      <Stack spacing={3}>
        <AdminPageHeader
          title={`Review history: ${review.published?.title || "Article"}`}
        />
        <Alert severity="info">
          No submission of this article is awaiting review. Earlier submissions
          and decisions are listed below.
        </Alert>
        {backLink}
        {history}
      </Stack>
    );

  const requestChanges = async () => {
    if (!feedback.trim()) {
      setError("Describe the changes needed before requesting them.");
      return;
    }
    setBusy(true);
    setError("");
    const result = await sendAdminAction(
      "/api/admin/articles",
      {
        action: "request_changes",
        articleId: review.id,
        submissionId: submitted.submissionId,
        versionId: submitted.versionId,
        feedback,
        feedbackLanguage,
      },
      "Review could not be recorded. Try again.",
    );
    setBusy(false);
    if ("error" in result) setError(result.error);
    else setDone(true);
  };
  const movesFrom =
    review.published && review.published.slug !== submitted.slug
      ? review.published.slug
      : null;
  return (
    <Stack spacing={3}>
      <AdminPageHeader
        title={`Review: ${submitted.title}`}
        description="Approving and publishing arrive in a later update; for now you can request changes."
      />
      <AuthorLine
        authorName={review.authorName}
        language={review.language}
        guestAuthor={review.guestAuthor}
      />
      <Typography>
        Submitted by {submitted.submittedBy} ·{" "}
        <ActivityTime instant={submitted.submittedAt} />
        {review.contributors.length > 0 &&
          ` · Edited by ${review.contributors.map((c) => c.name).join(", ")}`}
      </Typography>
      <Paper variant="outlined" sx={panelSx}>
        <Stack spacing={2}>
          <Typography component="h2" variant="h3">
            As submitted
          </Typography>
          <Box component="article" lang={review.language}>
            <Typography component="p" variant="h2" sx={{ mb: 1 }}>
              {submitted.title}
            </Typography>
            <Typography sx={{ mb: 2, fontWeight: 500 }}>
              {submitted.summary}
            </Typography>
            {body}
          </Box>
        </Stack>
      </Paper>
      <Paper variant="outlined" sx={panelSx}>
        <Stack spacing={2}>
          <Typography component="h2" variant="h3">
            Address and sharing
          </Typography>
          <Detail label="Address">{`/articles/${submitted.slug}`}</Detail>
          {movesFrom && (
            <Typography variant="body2">
              Published now at /articles/{movesFrom}; approval would move it.
            </Typography>
          )}
          <Detail label="Search description">
            {submitted.seoDescription || "None: the summary is used."}
          </Detail>
          <Detail label="Sharing image">
            {submitted.sharingImageUrl
              ? `${submitted.sharingImageUrl} (${submitted.sharingImageAlt})`
              : "None"}
          </Detail>
        </Stack>
      </Paper>
      {selfReview && (
        <Alert severity={canDecide ? "warning" : "error"}>
          {canDecide
            ? "You own, submitted or edited this article. As an Administrator and Writer you may still decide; your decision will be recorded as reviewing your own work."
            : "You own, submitted or edited this article. Another Approver must review it."}
        </Alert>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      {done ? (
        <Stack spacing={2}>
          <Typography role="status">
            Changes requested. The writer can now see your feedback.
          </Typography>
          {backLink}
        </Stack>
      ) : (
        canDecide && (
          <Paper variant="outlined" sx={panelSx}>
            <Stack spacing={2}>
              <Box>
                <FormLabel id="feedback-language">Feedback language</FormLabel>
                <RadioGroup
                  row
                  aria-labelledby="feedback-language"
                  value={feedbackLanguage}
                  onChange={(event) =>
                    setFeedbackLanguage(event.target.value as ArticleLanguage)
                  }
                >
                  {(["en", "es"] as const).map((language) => (
                    <FormControlLabel
                      key={language}
                      value={language}
                      disabled={busy}
                      control={<Radio />}
                      label={articleLanguageLabel[language]}
                    />
                  ))}
                </RadioGroup>
              </Box>
              <TextField
                label="Feedback for the writer"
                helperText="Required. The writer sees it with their draft."
                value={feedback}
                multiline
                minRows={3}
                disabled={busy}
                slotProps={{
                  htmlInput: {
                    maxLength: articleFeedbackMaxLength,
                    lang: feedbackLanguage,
                  },
                }}
                onChange={(event) => setFeedback(event.target.value)}
              />
              <Button
                variant="outlined"
                disabled={busy || csrf.pending || csrf.error}
                sx={{ alignSelf: "flex-start", minHeight: 44 }}
                onClick={() => void requestChanges()}
              >
                Request changes
              </Button>
            </Stack>
          </Paper>
        )
      )}
      {history}
    </Stack>
  );
}
