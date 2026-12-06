"use client";
import { useEffect, useState } from "react";
import { csrfToken as sharedCsrfToken, subscribeCsrf } from "./csrf-token";
import { AuthActionForm, AccountManagement } from "./admin-views";
import type { AccountSummary } from "../../domain/accounts";
import { AccountOperationFeedback } from "./account-feedback";
/** The page's shared CSRF token (see `csrf-token.ts`); updates when refreshed. */
export function useCsrf() {
  const [csrfToken, setToken] = useState(""),
    [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeCsrf((token) => {
      if (!active) return;
      // null: the token expired and renewal is still retrying; disable forms.
      setToken(token ?? "");
      setError(false);
    });
    sharedCsrfToken()
      .then((token) => {
        if (active) setToken(token);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  return { csrfToken, error, pending: !csrfToken && !error };
}
export function AuthControls({
  action,
  returnTo,
}: {
  action: "login" | "logout" | "setup" | "reset";
  returnTo?: string;
}) {
  return <AuthActionForm action={action} returnTo={returnTo} {...useCsrf()} />;
}
export function AccountControls({
  accounts,
  signedInUserId,
  listDescription,
}: {
  accounts: readonly AccountSummary[];
  signedInUserId?: string;
  listDescription?: string;
}) {
  const csrf = useCsrf();
  return (
    <>
      <AccountOperationFeedback />
      {csrf.error && (
        <p role="status">
          Account controls are unavailable. Refresh to try again.
        </p>
      )}
      <AccountManagement
        accounts={accounts}
        signedInUserId={signedInUserId}
        csrfToken={csrf.csrfToken}
        listDescription={listDescription}
      />
    </>
  );
}
