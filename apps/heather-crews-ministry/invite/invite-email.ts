/** The inbox that receives speaking invitations. */
export const inviteAddress = "invite@pastoralpointers.com";

const subject = "Speaking invitation for Heather";

/** A template the organizer fills in: one field per line. */
const body = [
  "Hello Heather,",
  "",
  "We would like to invite you to speak.",
  "",
  "Date:",
  "Event:",
  "Location:",
  "Audience:",
  "",
  // mailto bodies break lines with CRLF (RFC 6068), encoded as %0D%0A.
].join("\r\n");

/** A `mailto:` link that opens an invitation email with its subject and
 * template filled in. Encoded with `encodeURIComponent` (spaces as %20, line
 * breaks as %0D%0A), which mail clients read reliably, unlike form
 * encoding's `+`. */
export function inviteMailto(): string {
  return `mailto:${inviteAddress}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
