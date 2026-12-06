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
export interface ReviewSubject {
  ownerActorId: string | null;
  /**
   * Everyone who authored what is under review: the submitter and every
   * contributor to the submitted draft (app ADR 0002).
   */
  authorActorIds: readonly (string | null)[];
}
/**
 * Deciding on work one authored, or on content one owns, is self-approval:
 * only an Administrator who also holds Writer and Approver may do it, and it is
 * always recorded. Pages use this result to explain the rule; services enforce it
 * with `requireIndependentApprover`, and the database repeats it atomically.
 */
export function reviewIndependence(
  session: Pick<AdminSession, "actorId" | "roles">,
  subject: ReviewSubject,
) {
  const actor = session.actorId.toLowerCase();
  const selfApproval = [subject.ownerActorId, ...subject.authorActorIds].some(
    (id) => id?.toLowerCase() === actor,
  );
  const allowed =
    session.roles.includes("Approver") &&
    (!selfApproval ||
      (["Administrator", "Writer"] as const).every((role) =>
        session.roles.includes(role),
      ));
  return { selfApproval, allowed };
}
/** Review decisions require Approver and pass `reviewIndependence`. */
export function requireIndependentApprover(
  session: AdminSession | null,
  subject: ReviewSubject,
) {
  const current = requireEditorialRole(session, ["Approver"]);
  const { selfApproval, allowed } = reviewIndependence(current, subject);
  if (!allowed) throw new AdminAccessError(403);
  return { session: current, selfApproval };
}
export function accountEmail(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length > 254 ||
    !/^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(
      value,
    ) ||
    /[\s\x00-\x1f\x7f-\x9f]/.test(value)
  )
    throw new Error("Invalid email.");
  return value.toLowerCase();
}
export function accountName(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > 200 ||
    /[\x00-\x1f\x7f-\x9f]/.test(value)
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
