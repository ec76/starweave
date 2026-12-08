"use client";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Link,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import {
  articleLanguageLabel,
  articleSearchQueryMaxLength,
  type ArticleSearchPage,
} from "../../../domain/articles";
import { ActivityTime } from "../activity-time";
import { statusColor, statusLabel } from "../save-indicator";
import { tokens } from "../../design-tokens";

export type ArticleSearch = (
  query: string,
  page: number,
) => Promise<ArticleSearchPage>;

/** One page of the admin articles API's search. */
export const fetchArticles: ArticleSearch = async (query, page) => {
  const params = new URLSearchParams({ q: query, page: String(page) });
  const response = await fetch(`/api/admin/articles?${params}`, {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Article search unavailable.");
  return (await response.json()) as ArticleSearchPage;
};

const debounceMs = 250;

/**
 * The articles the signed-in Writer may edit (all of them for an Administrator
 * who is also a Writer), most recently edited first. Searching matches Draft and
 * published titles, addresses and Author names on the server.
 */
export function ArticleList({
  initial,
  search = fetchArticles,
}: {
  initial: ArticleSearchPage;
  search?: ArticleSearch;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(initial);
  const [page, setPage] = useState(1);
  // The search behind the shown results, which Load more continues.
  const [shown, setShown] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // Only the newest request may update the list.
  const latest = useRef(0);
  const searched = useRef(false);

  const load = async (text: string, next: number) => {
    const request = ++latest.current;
    setLoading(true);
    setError("");
    try {
      const found = await search(text.trim(), next);
      if (request !== latest.current) return;
      setResults((current) =>
        next === 1
          ? found
          : {
              articles: [...current.articles, ...found.articles],
              hasMore: found.hasMore,
            },
      );
      setPage(next);
      setShown(text);
    } catch {
      if (request === latest.current)
        setError("Article search unavailable. Try again.");
    } finally {
      if (request === latest.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (!searched.current) return;
    const timer = setTimeout(() => void load(query, 1), debounceMs);
    return () => clearTimeout(timer);
    // Searching again only when the query changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return (
    <Stack spacing={2}>
      <TextField
        type="search"
        label="Find an article"
        helperText="Title, address or author name"
        value={query}
        sx={{ maxWidth: 480 }}
        slotProps={{ htmlInput: { maxLength: articleSearchQueryMaxLength } }}
        onChange={(event) => {
          searched.current = true;
          setQuery(event.target.value);
        }}
      />
      <Box role="status" sx={{ minHeight: "1.5em" }}>
        {loading ? (
          <Typography variant="body2">Searching…</Typography>
        ) : results.articles.length === 0 ? (
          <Typography>
            {query.trim()
              ? "No articles match this search."
              : "No articles yet. Create one to start writing."}
          </Typography>
        ) : null}
      </Box>
      {error && <Alert severity="error">{error}</Alert>}
      {results.articles.length > 0 && (
        <Stack
          component="ul"
          spacing={1.5}
          sx={{ listStyle: "none", m: 0, p: 0 }}
        >
          {results.articles.map((article) => (
            <Box
              component="li"
              key={article.id}
              sx={{
                p: tokens.layout.card,
                border: 1,
                borderColor: "divider",
                borderRadius: tokens.radius.surface,
                bgcolor: "background.paper",
              }}
            >
              <Link
                href={`/admin/articles/${article.id}`}
                sx={{ typography: "h3", fontSize: "1.25rem" }}
              >
                {article.title || article.publishedTitle || "Untitled article"}
              </Link>
              <Stack
                direction="row"
                sx={{ mt: 1, flexWrap: "wrap", alignItems: "center", gap: 1 }}
              >
                <Chip
                  size="small"
                  color={statusColor[article.status]}
                  label={statusLabel[article.status]}
                />
                {article.publishedAt && (
                  <Chip size="small" variant="outlined" label="Published" />
                )}
                <Typography variant="body2" color="text.secondary">
                  {article.authorName || "Unnamed author"}
                  {article.guestAuthor ? " (guest)" : ""} ·{" "}
                  {articleLanguageLabel[article.language]} · Edited{" "}
                  <ActivityTime instant={article.updatedAt} />
                </Typography>
              </Stack>
            </Box>
          ))}
        </Stack>
      )}
      {results.hasMore && (
        <Button
          variant="outlined"
          disabled={loading}
          sx={{ alignSelf: "flex-start", minHeight: 44 }}
          onClick={() => void load(shown, page + 1)}
        >
          Load more
        </Button>
      )}
    </Stack>
  );
}
