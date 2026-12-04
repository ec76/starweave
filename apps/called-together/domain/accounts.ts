import type { AccountRole, AdminSession } from "./admin-auth.js";
export const accountRoles = ["Writer", "Approver", "Administrator"] as const;
export const accountIssuer = "urn:called-together:users";
export class AdminAccessError extends Error {
  constructor(readonly status: 401 | 403) {
    super(status === 401 ? "Authentication required." : "Access required.");
  }
}
export function rolesFrom(value: unknown): AccountRole[] {
  return Array.isArray(value)
    ? accountRoles.filter((role) => value.includes(role))
    : [];
}
export function requireAuthentication(
  session: AdminSession | null,
): AdminSession {
  if (!session) throw new AdminAccessError(401);
  return session;
}
export function requireRoles(
  session: AdminSession | null,
  allowed: readonly AccountRole[],
): AdminSession {
  const current = requireAuthentication(session);
  if (!allowed.some((role) => current.roles.includes(role)))
    throw new AdminAccessError(403);
  return current;
}
export function requireEditorialRole(
  session: AdminSession | null,
  allowed: readonly ("Writer" | "Approver")[] = ["Writer", "Approver"],
) {
  return requireRoles(session, allowed);
}
/**
 * Review decisions require Approver. Deciding on a revision one created, or on
 * content one owns, is self-approval: only an Administrator who also holds Writer
 * and Approver may do it, and the caller must record it. The database repeats
 * this check inside the decision's transaction.
 */
export function requireIndependentApprover(
  session: AdminSession | null,
  subject: { createdByActorId: string | null; ownerActorId: string | null },
) {
  const current = requireEditorialRole(session, ["Approver"]);
  const actor = current.actorId.toLowerCase();
  const selfApproval = [subject.createdByActorId, subject.ownerActorId].some(
    (id) => id?.toLowerCase() === actor,
  );
  if (
    selfApproval &&
    !(["Administrator", "Writer"] as const).every((role) =>
      current.roles.includes(role),
    )
  )
    throw new AdminAccessError(403);
  return { session: current, selfApproval };
}
export function accountEmail(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length > 254 ||
    !/^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(
      value,
    ) ||
    /[\s\x00-\x1f]/.test(value)
  )
    throw new Error("Invalid email.");
  return value.toLowerCase();
}
export function accountName(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > 200 ||
    /[\x00-\x1f]/.test(value)
  )
    throw new Error("Invalid name.");
  return value.trim();
}
export function accountId(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  )
    throw new Error("Invalid account.");
  return value;
}
export interface AccountSummary {
  id: string;
  name: string;
  email: string;
  disabled: boolean;
  activatedAt?: string | null;
  roles: AccountRole[];
}
