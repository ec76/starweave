"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  FormLabel,
  Link,
  Radio,
  RadioGroup,
  Stack,
  Typography,
} from "@mui/material";
import { articleLanguageLabel } from "../../../domain/articles";
import type { ArticleLanguage } from "../../../domain/editorial";
import type { AuthorOption } from "../../../domain/profiles";
import { sendAdminAction } from "../admin-action";
import { AuthorPicker, authorLabel } from "../profiles/author-picker";

const languages = Object.keys(articleLanguageLabel) as ArticleLanguage[];

/**
 * Creates an Article and opens its editor. Language and Author are chosen
 * here and never change. A Writer credits their own Author; an Administrator
 * who is also a Writer may credit any Author, including Guest Authors.
 */
export function CreateArticle({ canPickAuthor }: { canPickAuthor: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState<ArticleLanguage>("en");
  const [author, setAuthor] = useState<AuthorOption | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsProfile, setNeedsProfile] = useState(false);

  const create = async () => {
    setBusy(true);
    setError("");
    const fields: Record<string, string> = { action: "create", language };
    // No Author means the caller's own.
    if (author && !author.own) fields.authorId = author.id;
    const result = await sendAdminAction(
      "/api/admin/articles",
      fields,
      "Article could not be created. Try again.",
    );
    if ("error" in result) {
      setBusy(false);
      setError(result.error);
      // Crediting yourself, a refusal (400) can only mean no author profile;
      // crediting someone else, it may be about that Author instead.
      setNeedsProfile(result.status === 400 && (!author || author.own));
      return;
    }
    router.push(`/admin/articles/${String(result.body.articleId)}`);
  };

  return (
    <>
      <Button
        variant="contained"
        sx={{ alignSelf: "flex-start", minHeight: 44 }}
        onClick={() => {
          setError("");
          setOpen(true);
        }}
      >
        New article
      </Button>
      <Dialog
        open={open}
        onClose={() => !busy && setOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <Box
          component="form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy) void create();
          }}
        >
          <DialogTitle>New article</DialogTitle>
          <DialogContent>
            <Stack spacing={3} sx={{ pt: 1 }}>
              <Typography variant="body2">
                The language and author cannot be changed later.
              </Typography>
              <FormControl>
                <FormLabel id="new-article-language">Language</FormLabel>
                <RadioGroup
                  row
                  aria-labelledby="new-article-language"
                  value={language}
                  onChange={(event) =>
                    setLanguage(event.target.value as ArticleLanguage)
                  }
                >
                  {languages.map((code) => (
                    <FormControlLabel
                      key={code}
                      value={code}
                      control={<Radio />}
                      label={articleLanguageLabel[code]}
                      lang={code}
                      sx={{ minHeight: 44 }}
                    />
                  ))}
                </RadioGroup>
              </FormControl>
              {canPickAuthor && (
                <Stack spacing={1}>
                  <AuthorPicker value={author} onChoose={setAuthor} />
                  <Typography variant="body2">
                    Author: {author ? authorLabel(author) : "me"}
                  </Typography>
                </Stack>
              )}
              {error && (
                <Alert severity="error">
                  {error}{" "}
                  {needsProfile && (
                    <Link href="/admin/profiles">Open my author profile</Link>
                  )}
                </Alert>
              )}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={busy}>
              Create
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </>
  );
}
