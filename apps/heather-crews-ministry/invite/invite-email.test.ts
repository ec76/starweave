import { describe, expect, it } from "vitest";
import { inviteMailto } from "./invite-email";

/** Reads a `mailto:` link the way a mail client does. */
function openMailto(href: string) {
  const url = new URL(href);
  const field = (name: string) =>
    decodeURIComponent(
      url.search
        .slice(1)
        .split("&")
        .find((pair) => pair.startsWith(`${name}=`))
        ?.slice(name.length + 1) ?? "",
    );
  return {
    protocol: url.protocol,
    to: decodeURIComponent(url.pathname),
    subject: field("subject"),
    body: field("body"),
  };
}

describe("the invitation email", () => {
  it("is addressed to the invitations inbox with a subject", () => {
    const email = openMailto(inviteMailto());

    expect(email.protocol).toBe("mailto:");
    expect(email.to).toBe("invite@pastoralpointers.com");
    expect(email.subject).toBe("Speaking invitation for Heather");
  });

  it("asks for the date, Event, location and audience, each on its own line", () => {
    const lines = openMailto(inviteMailto()).body.split("\r\n");

    for (const field of ["Date:", "Event:", "Location:", "Audience:"]) {
      expect(lines).toContain(field);
    }
  });

  it("breaks lines as %0D%0A, as mailto links require (RFC 6068)", () => {
    const query = inviteMailto().split("?")[1] ?? "";

    expect(query).toContain("%0D%0A");
    expect(query.replaceAll("%0D%0A", "")).not.toMatch(/%0A|%0D/);
  });

  it("encodes spaces as %20, not +, so every mail client reads them", () => {
    expect(inviteMailto()).not.toContain("+");
  });
});
