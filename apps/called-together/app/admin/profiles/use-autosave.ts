"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RowVersion } from "../../../domain/editorial";
import type { ProfileContent } from "../../../domain/profiles";
import { sendProfileAction } from "./profile-actions";

export type AutosaveState =
  | "idle"
  | "saving"
  | "saved"
  | "error"
  | "conflict"
  /** Refused for a field's value (a taken name): nothing saved until it changes. */
  | "invalid";
export const autosaveDelay = 1000;

/**
 * Saves the draft shortly after typing stops (app ADR 0002). One request runs at
 * a time and always sends the latest content with the token it last received,
 * so a stale tab is refused (409 → "conflict") instead of overwriting newer work.
 * A field error (a taken name) saves nothing and keeps the token; the edits stay
 * pending and the next edit sends them again.
 */
export function useAutosave(initial: {
  profileId: string | null;
  rowVersion: RowVersion | null;
  /** Called after the server confirms each save. */
  onSaved?: () => void;
}) {
  const onSaved = useRef(initial.onSaved);
  useEffect(() => {
    onSaved.current = initial.onSaved;
  });
  const id = useRef(initial.profileId);
  const token = useRef(initial.rowVersion);
  const pending = useRef<ProfileContent | null>(null);
  const running = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopped = useRef(false);
  // The pending content was refused for a field (a taken name): it is not
  // sent again until an edit changes it.
  const refused = useRef(false);
  const [state, setState] = useState<AutosaveState>("idle");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ displayName?: string }>({});
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const run = useCallback((): Promise<void> => {
    if (running.current) return running.current;
    running.current = (async () => {
      while (pending.current && !stopped.current) {
        const content = pending.current;
        pending.current = null;
        setState("saving");
        const fields: Record<string, string> = {
          action: "autosave",
          ...content,
        };
        if (id.current) fields.profileId = id.current;
        if (token.current) fields.expectedRowVersion = token.current;
        const result = await sendProfileAction(
          fields,
          "Not saved. Your edits are kept; try again.",
        );
        if ("error" in result) {
          // Keep the newest edits for a retry; nothing typed is dropped.
          const newer = pending.current !== null;
          pending.current ??= content;
          if (result.field) {
            setError("");
            setFieldErrors({ [result.field]: result.error });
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
          } else setState("error");
          return;
        }
        id.current = String(result.body.profileId);
        token.current = result.body.rowVersion as RowVersion;
        setError("");
        setFieldErrors({});
        setSavedAt(new Date().toISOString());
        onSaved.current?.();
        if (!pending.current) setState("saved");
      }
    })().finally(() => {
      running.current = null;
    });
    return running.current;
  }, []);

  /** Queue the latest content; it is sent after a short pause. */
  const schedule = useCallback(
    (content: ProfileContent) => {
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
    if (pending.current && !stopped.current && !refused.current) await run();
    return !pending.current && !stopped.current;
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
      if (pending.current || running.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", guard);
    return () => {
      window.removeEventListener("beforeunload", guard);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  /** Take the token from another write (submit, Copy into draft). */
  const adopt = useCallback(
    (write: { profileId: string; rowVersion: RowVersion }) => {
      id.current = write.profileId;
      token.current = write.rowVersion;
    },
    [],
  );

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
    /** The profile id and token after the latest successful write. */
    current: () => ({ profileId: id.current, rowVersion: token.current }),
  };
}
