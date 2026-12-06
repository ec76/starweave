// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useAutosave } from "./use-autosave";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const content = (biography: string) => ({
  displayName: "Name",
  biography,
  photoUrl: "",
  photoAlt: "",
  affiliation: "",
});
const stubServer = (answers: (() => Promise<Response>)[]) => {
  const posts: FormData[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, options?: RequestInit) => {
      if (options?.method !== "POST")
        return Response.json({ csrfToken: "a".repeat(43) });
      posts.push(options.body as FormData);
      return answers[posts.length - 1]!();
    }),
  );
  return posts;
};
const ok = (n: number) => async () =>
  Response.json({ profileId: "p", rowVersion: `0x000000000000000${n}` });

it("sends one request at a time and only the newest content after it", async () => {
  let release!: () => void;
  const first = new Promise<void>((resolve) => (release = resolve));
  const posts = stubServer([async () => (await first, ok(1)()), ok(2)]);
  const { result } = renderHook(() =>
    useAutosave({ profileId: "p", rowVersion: "0x0000000000000000" }),
  );
  let flushed!: Promise<boolean>;
  act(() => {
    result.current.schedule(content("a"));
    flushed = result.current.flush();
  });
  await vi.waitFor(() => expect(posts).toHaveLength(1));
  act(() => {
    result.current.schedule(content("ab"));
    result.current.schedule(content("abc"));
  });
  release();
  await act(async () => {
    await flushed;
    expect(await result.current.flush()).toBe(true);
  });
  expect(posts.map((form) => form.get("biography"))).toEqual(["a", "abc"]);
  // The second request carries the token the first one returned.
  expect(posts[1]!.get("expectedRowVersion")).toBe("0x0000000000000001");
  expect(result.current.state).toBe("saved");
});

it("keeps unsaved content after a failure and resends it on retry", async () => {
  const posts = stubServer([
    async () => Response.json({ error: "Down" }, { status: 503 }),
    ok(1),
  ]);
  const { result } = renderHook(() =>
    useAutosave({ profileId: "p", rowVersion: "0x0000000000000000" }),
  );
  act(() => result.current.schedule(content("kept")));
  await act(async () => {
    expect(await result.current.flush()).toBe(false);
  });
  expect(result.current.state).toBe("error");
  await act(() => result.current.retry());
  expect(posts.map((form) => form.get("biography"))).toEqual(["kept", "kept"]);
  expect(result.current.state).toBe("saved");
});
