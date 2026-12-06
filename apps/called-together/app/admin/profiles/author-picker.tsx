"use client";
import { useEffect, useRef, useState, type UIEvent } from "react";
import {
  Autocomplete,
  Box,
  Chip,
  CircularProgress,
  TextField,
  Typography,
} from "@mui/material";
import type { AuthorOption, AuthorSearchPage } from "../../../domain/profiles";

export type AuthorSearch = (
  query: string,
  page: number,
) => Promise<AuthorSearchPage>;

/** One page of the admin profiles API's author search. */
export const fetchAuthors: AuthorSearch = async (query, page) => {
  const params = new URLSearchParams({ q: query, page: String(page) });
  const response = await fetch(`/api/admin/profiles?${params}`, {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Author search unavailable.");
  return (await response.json()) as AuthorSearchPage;
};

/** "(me)" is a label for the caller's own profile, not part of the name. */
export const authorLabel = (option: AuthorOption) =>
  option.own ? `${option.displayName} (me)` : option.displayName;

const debounceMs = 250;

/**
 * Finds any Author by name for an Administrator who is also a Writer (#84).
 * Matching runs on the server a page at a time: typing searches after a short
 * pause, and scrolling to the end of the list loads the next page.
 */
export function AuthorPicker({
  value,
  onChoose,
  search = fetchAuthors,
}: {
  value: AuthorOption | null;
  onChoose: (option: AuthorOption) => void;
  search?: AuthorSearch;
}) {
  const [open, setOpen] = useState(false);
  // What the user typed; the selected name shown in the box is not a query.
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<AuthorOption[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  // Only the latest request may update the list.
  const latest = useRef(0);

  const load = async (text: string, number: number) => {
    const request = ++latest.current;
    setLoading(true);
    setFailed(false);
    try {
      const result = await search(text, number);
      if (request !== latest.current) return;
      setOptions((current) =>
        number === 1 ? result.authors : [...current, ...result.authors],
      );
      setPage(number);
      setHasMore(result.hasMore);
    } catch {
      if (request === latest.current) setFailed(true);
    } finally {
      if (request === latest.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => void load(query, 1), debounceMs);
    return () => clearTimeout(timer);
    // load is recreated each render; the search reruns only for open and query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, query]);

  const onScroll = (event: UIEvent<HTMLElement>) => {
    const list = event.currentTarget;
    if (
      hasMore &&
      !loading &&
      list.scrollTop + list.clientHeight >= list.scrollHeight - 40
    )
      void load(query, page + 1);
  };

  return (
    <Autocomplete
      sx={{ maxWidth: 480 }}
      open={open}
      onOpen={() => setOpen(true)}
      onClose={() => {
        setOpen(false);
        setQuery("");
      }}
      value={value}
      options={options}
      loading={loading}
      // The server already filtered: show its results as they are.
      filterOptions={(all) => all}
      getOptionLabel={authorLabel}
      isOptionEqualToValue={(option, selected) => option.id === selected.id}
      onInputChange={(_event, text, reason) => {
        if (reason === "input") setQuery(text.trim());
      }}
      onChange={(_event, option) => {
        if (option && option.id !== value?.id) onChoose(option);
      }}
      noOptionsText={
        failed ? "Search unavailable. Try again." : "No authors found"
      }
      loadingText="Searching…"
      slotProps={{ listbox: { onScroll } }}
      renderOption={({ key, ...props }, option) => (
        <Box component="li" key={key} {...props}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 0.25 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Typography component="span">{authorLabel(option)}</Typography>
              {option.guest && <Chip size="small" label="Guest" />}
            </Box>
            {option.affiliation && (
              <Typography
                component="span"
                variant="body2"
                color="text.secondary"
              >
                {option.affiliation}
              </Typography>
            )}
          </Box>
        </Box>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          label="Find an author"
          slotProps={{
            ...params.slotProps,
            input: {
              ...params.slotProps.input,
              endAdornment: (
                <>
                  {loading && <CircularProgress color="inherit" size={20} />}
                  {params.slotProps.input.endAdornment}
                </>
              ),
            },
          }}
        />
      )}
    />
  );
}
