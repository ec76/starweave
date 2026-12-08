import { Alert, Box, Container, Link, Stack, Typography } from "@mui/material";
import {
  articleLanguageLabel,
  type ArticleEditorView,
} from "../../../domain/articles";
import { ArticleBody } from "../../articles/article-body";
import { tokens } from "../../design-tokens";

/**
 * A Draft as visitors would read it, with the public article layout and the
 * shared renderer (#27). Signed-in only and never indexed: it lives under
 * /admin, whose layout sets `robots` to noindex.
 */
export function DraftPreview({ article }: { article: ArticleEditorView }) {
  return (
    <Container maxWidth="lg" sx={{ py: tokens.layout.section }}>
      <Stack spacing={tokens.layout.group}>
        <Alert
          severity="info"
          action={
            <Link
              href={`/admin/articles/${article.id}`}
              sx={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 44,
              }}
            >
              Back to the editor
            </Link>
          }
        >
          Preview — not published. Only signed-in editors can open this page.
        </Alert>
        <Box
          component="article"
          lang={article.language}
          sx={{ maxWidth: tokens.layout.reading }}
        >
          <Typography component="h1" variant="h1">
            {article.title || "Untitled article"}
          </Typography>
          {article.summary && (
            <Typography sx={{ ...tokens.article, mt: 3 }}>
              {article.summary}
            </Typography>
          )}
          <Box
            component="dl"
            lang="en"
            sx={{
              my: 3,
              "& dt": { typography: "body2", color: "text.secondary" },
              "& dd": { m: 0, mb: 2 },
            }}
          >
            <Typography component="dt">Author</Typography>
            <Typography component="dd">
              {article.authorName || "Unnamed author"}
            </Typography>
            <Typography component="dt">Language</Typography>
            <Typography component="dd">
              {articleLanguageLabel[article.language]}
            </Typography>
          </Box>
          {article.body ? (
            <ArticleBody body={article.body} />
          ) : (
            <Typography color="text.secondary" lang="en">
              No body yet.
            </Typography>
          )}
        </Box>
      </Stack>
    </Container>
  );
}
