"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RowVersion } from "../../domain/editorial";

export type AutosaveState =
  | "idle"
  | "saving"
  | "saved"
  | "error"
  | "conflict"
  /** Refused for a field's value (a taken name): nothing saved until it changes. */
  | "invalid";
export const autosaveDelay = 1000;
/** A busy server (503, the save lock) is retried this often, then left to Retry. */
export const busyRetryDelays = [1000, 3000, 9000];

/** What one autosave request returned. */
export type AutosaveResult<Field extends string> =
  | { error: string; status?: number; field?: Field }
  | {
      saved: {
        id: string;
        rowVersion: RowVersion;
        body: Record<string, unknown>;
      };
    };

/**
 * Saves a draft shortly after typing stops (app ADR 0002). One request runs at
 * a time and always sends the latest content with the token it last received,
 * so a stale tab is refused (409 → "conflict") instead of overwriting newer work.
 * A field error (a taken name) saves nothing and keeps the token; the edits stay
 * pending and the next edit sends them again.
 */
export function useDraftAutosave<
  Content,
  Field extends string = never,
>(initial: {
  id: string | null;
  rowVersion: RowVersion | null;
  /** Posts one autosave of the whole content with the current id and token. */
  send: (
    content: Content,
    id: string | null,
    rowVersion: RowVersion | null,
  ) => Promise<AutosaveResult<Field>>;
  /** Called with the response after the server confirms each save. */
  onSaved?: (body: Record<string, unknown>) => void;
}) {
  const onSaved = useRef(initial.onSaved);
  const send = useRef(initial.send);
  useEffect(() => {
    onSaved.current = initial.onSaved;
    send.current = initial.send;
  });
  const id = useRef(initial.id);
  const token = useRef(initial.rowVersion);
  const pending = useRef<Content | null>(null);
  const running = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopped = useRef(false);
  const busyRetries = useRef(0);
  // The pending content was refused for a field (a taken name): it is not
  // sent again until an edit changes it.
  const refused = useRef(false);
  const [state, setState] = useState<AutosaveState>("idle");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<Field, string>>
  >({});
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const run = useCallback((): Promise<void> => {
    if (running.current) return running.current;
    running.current = (async () => {
      while (pending.current !== null && !stopped.current) {
        const content = pending.current;
        pending.current = null;
        setState("saving");
        const result = await send.current(content, id.current, token.current);
        if ("error" in result) {
          // Keep the newest edits for a retry; nothing typed is dropped.
          const newer = pending.current !== null;
          pending.current ??= content;
          if (result.field) {
            setError("");
            setFieldErrors({ [result.field]: result.error } as Partial<
              Record<Field, string>
            >);
            setState("invalid");
            // An edit made during the refused request (perhaps the corrected
            // name) is sent now rather than waiting for another edit.
            if (newer) continue;
            refused.current = true;
            return;
          }
          // The field error belonged to earlier content.
          setFieldErrors({});
          setError(result.error);
          if (result.status === 409) {
            stopped.current = true;
            setState("conflict");
          } else if (
            result.status === 503 &&
            busyRetries.current < busyRetryDelays.length
          ) {
            // Saves queue briefly behind others (database/article-drafts.md);
            // try again by itself before asking the writer to.
            const delay = busyRetryDelays[busyRetries.current++]!;
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => void run(), delay);
          } else setState("error");
          return;
        }
        busyRetries.current = 0;
        id.current = result.saved.id;
        token.current = result.saved.rowVersion;
        setError("");
        setFieldErrors({});
        setSavedAt(new Date().toISOString());
        onSaved.current?.(result.saved.body);
        if (pending.current === null) setState("saved");
      }
    })().finally(() => {
      running.current = null;
    });
    return running.current;
  }, []);

  /** Queue the latest content; it is sent after a short pause. */
  const schedule = useCallback(
    (content: Content) => {
      if (stopped.current) return;
      pending.current = content;
      refused.current = false;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void run(), autosaveDelay);
    },
    [run],
  );

  /** Save anything pending now; resolves true when everything is saved. */
  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (running.current) await running.current;
    if (pending.current !== null && !stopped.current && !refused.current)
      await run();
    return pending.current === null && !stopped.current;
  }, [run]);

  /**
   * Drop refused content (a taken name) after another write, such as Copy into
   * draft, replaced it. Does nothing unless the content was refused.
   */
  const discardRefused = useCallback(() => {
    if (!refused.current) return;
    pending.current = null;
    refused.current = false;
    setFieldErrors({});
    setState("idle");
  }, []);

  useEffect(() => {
    // Leaving with an edit not yet saved asks first; nothing is lost silently.
    const guard = (event: BeforeUnloadEvent) => {
      if (pending.current !== null || running.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", guard);
    return () => {
      window.removeEventListener("beforeunload", guard);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  /** Take the token from another write (submit, Copy into draft). */
  const adopt = useCallback((write: { id: string; rowVersion: RowVersion }) => {
    id.current = write.id;
    token.current = write.rowVersion;
  }, []);

  /** Another write (submit, copy) found the draft stale: stop and ask for a reload. */
  const stop = useCallback((message: string) => {
    stopped.current = true;
    if (timer.current) clearTimeout(timer.current);
    setError(message);
    setState("conflict");
  }, []);

  return {
    state,
    error,
    /** Errors that belong on a form field rather than the indicator. */
    fieldErrors,
    savedAt,
    schedule,
    flush,
    retry: run,
    /** Whether the pending edits were refused for a field (a taken name). */
    refused: () => refused.current,
    discardRefused,
    adopt,
    stop,
    /** The draft's id and token after the latest successful write. */
    current: () => ({ id: id.current, rowVersion: token.current }),
  };
}
