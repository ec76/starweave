"use client";
import { useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  InputAdornment,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import {
  articleFieldMaxLength,
  articleLanguageLabel,
  articleSubmitProblem,
  type ArticleEditorView,
  type ArticleField,
} from "../../../domain/articles";
import type { ArticleBodyV1, RowVersion } from "../../../domain/editorial";
import { slugMaxLength } from "../../../domain/article-slugs";
import { sendAdminAction } from "../admin-action";
import { useCsrf } from "../auth-controls";
import { panelSx } from "../profiles/profile-revision";
import {
  SaveIndicator,
  statusColor,
  statusLabel,
  visuallyHiddenSx,
} from "../save-indicator";
import { useDraftAutosave } from "../use-autosave";
import { ArticleBodyEditor } from "./article-body-editor";

type TextKey = keyof typeof articleFieldMaxLength;
const prose: TextKey[] = [
  "title",
  "summary",
  "seoDescription",
  "sharingImageAlt",
];
interface ArticleDraftForm {
  title: string;
  summary: string;
  body: ArticleBodyV1 | null;
  slug: string;
  seoDescription: string;
  sharingImageUrl: string;
  sharingImageAlt: string;
}
type SlugMode = "keep" | "set" | "generate";

const formFrom = (article: ArticleEditorView): ArticleDraftForm => ({
  title: article.title,
  summary: article.summary,
  body: article.body,
  slug: article.slug,
  seoDescription: article.seoDescription,
  sharingImageUrl: article.sharingImageUrl,
  sharingImageAlt: article.sharingImageAlt,
});

/** Posts one autosave of the whole Draft (Editor contract, `database/article-drafts.md`). */
async function sendArticleSave(
  draft: ArticleDraftForm,
  slugMode: SlugMode,
  articleId: string,
  rowVersion: RowVersion | null,
) {
  const fields: Record<string, string> = {
    action: "autosave",
    articleId,
    expectedRowVersion: rowVersion ?? "",
    title: draft.title,
    summary: draft.summary,
    body: draft.body ? JSON.stringify(draft.body) : "",
    slugMode,
    seoDescription: draft.seoDescription,
    sharingImageUrl: draft.sharingImageUrl,
    sharingImageAlt: draft.sharingImageAlt,
  };
  if (slugMode === "set") fields.slug = draft.slug;
  const result = await sendAdminAction(
    "/api/admin/articles",
    fields,
    "Not saved. Your edits are kept; try again.",
  );
  if ("error" in result)
    return { ...result, field: result.field as ArticleField | undefined };
  return {
    saved: {
      id: articleId,
      rowVersion: result.body.rowVersion as RowVersion,
      body: result.body,
    },
  };
}

/**
 * An Article's one Draft (app ADR 0002). Every field saves automatically as the
 * whole Draft. While the Draft has no address, each save with a title asks the
 * server to generate one; typing an address or Regenerate asks for that
 * instead. An address the server refuses (invalid, or taken by another
 * article) keeps the previous one, and the rest still saves. Only when another
 * article takes the same address at the same moment (53313) is the whole save
 * refused, as a field error on Address, until the address changes.
 */
export function ArticleEditor({ article }: { article: ArticleEditorView }) {
  const [draft, setDraft] = useState(() => formFrom(article));
  const [status, setStatus] = useState(article.status);
  const [slugError, setSlugError] = useState("");
  // An edit to a submitted Draft withdraws it only once the save is confirmed.
  const [withdrawPending, setWithdrawPending] = useState(false);
  const [withdrawn, setWithdrawn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [notice, setNotice] = useState("");
  // Stays through edits until the writer submits again (app ADR 0002).
  const [feedback, setFeedback] = useState(article.feedback);
  // The address the server holds now, and the writer's latest address intent.
  const serverSlug = useRef(article.slug);
  const slugIntent = useRef<{ mode: SlugMode; edit: number }>({
    mode: "keep",
    edit: 0,
  });
  // What the request in flight asked for (one runs at a time).
  const sent = useRef<{ mode: SlugMode; edit: number }>(slugIntent.current);
  const csrf = useCsrf();
  const autosave = useDraftAutosave<ArticleDraftForm, ArticleField>({
    id: article.id,
    rowVersion: article.rowVersion,
    // The address mode is decided when sending, so a save queued behind the
    // first generated address keeps it rather than generating again.
    send: (next, _id, rowVersion) => {
      const intent = slugIntent.current;
      const mode: SlugMode =
        intent.mode !== "keep"
          ? intent.mode
          : !serverSlug.current && next.title.trim()
            ? "generate"
            : "keep";
      sent.current = { mode, edit: intent.edit };
      return sendArticleSave(next, mode, article.id, rowVersion);
    },
    onSaved: (body) => {
      // Any saved edit withdraws an open Submission and returns Changes
      // requested to Editing (app ADR 0002).
      if (status === "submitted") setWithdrawn(true);
      setWithdrawPending(false);
      setStatus("editing");
      serverSlug.current = String(body.slug ?? "");
      const { mode, edit } = sent.current;
      // A save that kept the address leaves the field and its error alone.
      if (mode === "keep") return;
      // An address edit made since this save was sent is still to come.
      const newer = slugIntent.current.edit !== edit;
      if (!newer) slugIntent.current = { mode: "keep", edit };
      if (typeof body.slugError === "string") {
        setSlugError(String(body.error ?? ""));
        // A refused typed address stays in the field to be corrected.
        if (mode === "set") return;
      } else if (!newer) setSlugError("");
      if (!newer)
        setDraft((current) => ({ ...current, slug: serverSlug.current }));
    },
  });
  const ready =
    !csrf.pending && !csrf.error && autosave.state !== "conflict" && !busy;
  const errors = autosave.fieldErrors;
  // A refused address stays in the field while the server keeps the previous
  // one: submitting then would send an address the writer is not shown.
  const problem =
    slugError || errors.slug
      ? "Fix the address before submitting."
      : articleSubmitProblem(draft);

  const save = (next: ArticleDraftForm) => autosave.schedule(next);
  const edit = <K extends keyof ArticleDraftForm>(
    key: K,
    value: ArticleDraftForm[K],
  ) => {
    const next = { ...draft, [key]: value };
    setNotice("");
    setSubmitError("");
    if (status === "submitted") setWithdrawPending(true);
    if (key === "slug") {
      slugIntent.current = { mode: "set", edit: slugIntent.current.edit + 1 };
      setSlugError("");
    }
    setDraft(next);
    save(next);
  };
  const regenerate = () => {
    slugIntent.current = {
      mode: "generate",
      edit: slugIntent.current.edit + 1,
    };
    setSlugError("");
    save(draft);
    void autosave.flush();
  };
  const flush = () => void autosave.flush();
  /** Submits exactly what was last saved: any pending autosave goes first. */
  const submit = async () => {
    setBusy(true);
    setSubmitError("");
    setNotice("");
    if (!(await autosave.flush())) {
      setBusy(false);
      setSubmitError(
        "Your latest edits are not saved yet, so nothing was submitted.",
      );
      return;
    }
    const { rowVersion } = autosave.current();
    const result = await sendAdminAction(
      "/api/admin/articles",
      {
        action: "submit",
        articleId: article.id,
        expectedRowVersion: rowVersion ?? "",
      },
      "Article could not be submitted. Try again.",
    );
    setBusy(false);
    if ("error" in result) {
      // A stale Draft is handled like a stale autosave: reload to continue.
      if (result.status === 409) autosave.stop(result.error);
      else setSubmitError(result.error);
      return;
    }
    autosave.adopt({
      id: article.id,
      rowVersion: result.body.rowVersion as RowVersion,
    });
    setStatus("submitted");
    setFeedback(null);
    setWithdrawn(false);
    setNotice(
      "Submitted for review. Editing again will withdraw the submission.",
    );
  };
  const previewHref = `/admin/articles/${article.id}/preview`;

  const text = (
    key: TextKey,
    label: string,
    options: { multiline?: boolean; helper?: string } = {},
  ) => (
    <TextField
      label={label}
      value={draft[key]}
      multiline={options.multiline}
      minRows={options.multiline ? 3 : undefined}
      disabled={!ready}
      error={!!errors[key]}
      helperText={errors[key] ?? options.helper}
      slotProps={{
        htmlInput: {
          maxLength: articleFieldMaxLength[key],
          // Text fields in the article's language; addresses are not prose.
          ...(prose.includes(key) ? { lang: article.language } : {}),
        },
      }}
      onChange={(event) => edit(key, event.target.value)}
      onBlur={flush}
    />
  );

  return (
    <Stack spacing={3}>
      <Box>
        <Typography component="h1" variant="h1">
          {article.title ? `Article: ${article.title}` : "Article"}
        </Typography>
        <Stack
          direction="row"
          sx={{ mt: 1, flexWrap: "wrap", alignItems: "center", gap: 1 }}
        >
          <Typography>
            By {article.authorName || "Unnamed author"} ·{" "}
            {articleLanguageLabel[article.language]}
          </Typography>
          {article.guestAuthor && <Chip label="Guest" />}
        </Stack>
      </Box>
      <Paper variant="outlined" sx={panelSx}>
        <Stack spacing={1.5}>
          <Stack
            direction="row"
            sx={{ flexWrap: "wrap", gap: 1, alignItems: "center" }}
          >
            <Typography component="h2" variant="h3">
              Draft
            </Typography>
            <Chip color={statusColor[status]} label={statusLabel[status]} />
          </Stack>
          {/* Status changes and autosave progress are announced politely. */}
          <Stack role="status" spacing={1}>
            <Box component="span" sx={visuallyHiddenSx}>
              Draft status: {statusLabel[status]}
            </Box>
            {notice && <Typography>{notice}</Typography>}
            {withdrawPending && (
              <Typography>
                Your edit will withdraw the submission from review once it is
                saved.
              </Typography>
            )}
            {withdrawn && status === "editing" && (
              <Typography>
                Your edit withdrew the submission from review. Submit again when
                ready.
              </Typography>
            )}
            <SaveIndicator
              state={autosave.state}
              error={autosave.error}
              savedAt={autosave.savedAt}
              onRetry={() => void autosave.retry()}
            />
          </Stack>
          {status === "submitted" && !notice && !withdrawPending && (
            <Typography>
              An Approver will review it. Editing withdraws it from review.
            </Typography>
          )}
          {feedback && status !== "submitted" && (
            <Alert severity="warning">
              Changes requested by {feedback.reviewedBy}:{" "}
              <Typography
                component="span"
                lang={feedback.language}
                sx={{ whiteSpace: "pre-wrap" }}
              >
                {feedback.text}
              </Typography>
            </Alert>
          )}
          <Typography variant="body2">
            {article.published
              ? "Visitors see the published version until a new one is approved."
              : "Visitors see nothing until a version is approved."}
          </Typography>
          {submitError && <Alert severity="error">{submitError}</Alert>}
          {status !== "submitted" && problem && (
            <Typography id="article-submit-help" variant="body2">
              {problem}
            </Typography>
          )}
          <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
            <Button
              variant="contained"
              sx={{ minHeight: 44 }}
              aria-describedby={
                status !== "submitted" && problem
                  ? "article-submit-help"
                  : undefined
              }
              disabled={!ready || status === "submitted" || !!problem}
              onClick={() => void submit()}
            >
              Submit for review
            </Button>
            <Button
              variant="outlined"
              href={previewHref}
              sx={{ minHeight: 44 }}
              onClick={async (event) => {
                // Preview what was typed: save first, then open the preview.
                event.preventDefault();
                if (await autosave.flush()) window.location.assign(previewHref);
              }}
            >
              Preview draft
            </Button>
          </Stack>
        </Stack>
      </Paper>
      {csrf.error && (
        <Alert severity="error">
          Saving is unavailable. Reload to try again.
        </Alert>
      )}
      <Paper variant="outlined" sx={panelSx}>
        <Stack
          component="form"
          spacing={2}
          noValidate
          onSubmit={(event) => event.preventDefault()}
        >
          {text("title", "Title")}
          {text("summary", "Summary", {
            multiline: true,
            helper: "Shown on article cards and at the top of the article.",
          })}
          <ArticleBodyEditor
            label="Body"
            lang={article.language}
            value={draft.body}
            disabled={!ready}
            error={errors.body}
            onChange={(body) => edit("body", body)}
            onBlur={flush}
          />
          <Stack
            direction="row"
            sx={{ flexWrap: "wrap", alignItems: "flex-start", gap: 1 }}
          >
            <TextField
              label="Address"
              value={draft.slug}
              disabled={!ready}
              error={!!(slugError || errors.slug)}
              helperText={
                slugError ||
                errors.slug ||
                (article.published && draft.slug !== article.published.slug
                  ? `Visitors keep using /articles/${article.published.slug} until a new version is approved; the article then moves to this address.`
                  : "Generated from the first title; you can change it.")
              }
              sx={{ flex: "1 1 320px" }}
              slotProps={{
                htmlInput: { maxLength: slugMaxLength },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">/articles/</InputAdornment>
                  ),
                },
              }}
              onChange={(event) => edit("slug", event.target.value)}
              onBlur={flush}
            />
            <Button
              variant="outlined"
              disabled={!ready}
              sx={{ minHeight: 56 }}
              onClick={regenerate}
            >
              Regenerate address
            </Button>
          </Stack>
          {text("seoDescription", "Search description", {
            multiline: true,
            helper: "Shown by search engines. The summary is used if blank.",
          })}
          {text("sharingImageUrl", "Sharing image URL (HTTPS)")}
          {text("sharingImageAlt", "Sharing image description")}
        </Stack>
      </Paper>
    </Stack>
  );
}
