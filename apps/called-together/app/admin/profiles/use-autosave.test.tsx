// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { autosaveDelay, useAutosave } from "./use-autosave";
import { busyRetryDelays } from "../use-autosave";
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
    async () => Response.json({ error: "Down" }, { status: 500 }),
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

it("saves nothing while the name is taken, then saves everything with the same token once it changes", async () => {
  const taken = async () =>
    Response.json(
      { error: "Another author already uses this name.", field: "displayName" },
      { status: 400 },
    );
  const posts = stubServer([taken, ok(1)]);
  const { result } = renderHook(() =>
    useAutosave({ profileId: "p", rowVersion: "0x0000000000000000" }),
  );
  act(() => result.current.schedule(content("kept")));
  await act(async () => {
    expect(await result.current.flush()).toBe(false);
  });
  expect(result.current.state).toBe("invalid");
  expect(result.current.fieldErrors).toEqual({
    displayName: "Another author already uses this name.",
  });
  act(() =>
    result.current.schedule({ ...content("kept"), displayName: "New name" }),
  );
  await act(async () => {
    expect(await result.current.flush()).toBe(true);
  });
  expect(posts.map((form) => form.get("displayName"))).toEqual([
    "Name",
    "New name",
  ]);
  // Nothing was written, so the refused save left the token as it was.
  expect(posts[1]!.get("expectedRowVersion")).toBe("0x0000000000000000");
  expect(result.current.state).toBe("saved");
  expect(result.current.fieldErrors).toEqual({});
});

it("sends a name corrected while a refused save was in flight", async () => {
  let release!: () => void;
  const first = new Promise<void>((resolve) => (release = resolve));
  const posts = stubServer([
    async () => (
      await first,
      Response.json(
        {
          error: "Another author already uses this name.",
          field: "displayName",
        },
        { status: 400 },
      )
    ),
    ok(1),
  ]);
  const { result } = renderHook(() =>
    useAutosave({ profileId: "p", rowVersion: "0x0000000000000000" }),
  );
  let flushed!: Promise<boolean>;
  act(() => {
    result.current.schedule(content("a"));
    flushed = result.current.flush();
  });
  await vi.waitFor(() => expect(posts).toHaveLength(1));
  act(() =>
    result.current.schedule({ ...content("a"), displayName: "Free name" }),
  );
  // The debounce fires while the refused save is still in flight.
  await new Promise((resolve) => setTimeout(resolve, autosaveDelay + 100));
  release();
  await act(() => flushed);
  // No further edit or blur: the corrected name is sent on its own.
  await vi.waitFor(() => expect(posts).toHaveLength(2));
  await vi.waitFor(() => expect(result.current.state).toBe("saved"));
  expect(posts.map((form) => form.get("displayName"))).toEqual([
    "Name",
    "Free name",
  ]);
  expect(result.current.state).toBe("saved");
  expect(result.current.fieldErrors).toEqual({});
});

const nameTaken = async () =>
  Response.json(
    { error: "Another author already uses this name.", field: "displayName" },
    { status: 400 },
  );

it("does not resend a refused name until the content changes", async () => {
  const posts = stubServer([nameTaken, ok(1)]);
  const { result } = renderHook(() =>
    useAutosave({ profileId: "p", rowVersion: "0x0000000000000000" }),
  );
  act(() => result.current.schedule(content("a")));
  await act(async () => {
    expect(await result.current.flush()).toBe(false);
    // Leaving more fields without typing sends nothing new.
    expect(await result.current.flush()).toBe(false);
    expect(await result.current.flush()).toBe(false);
  });
  expect(posts).toHaveLength(1);
  expect(result.current.state).toBe("invalid");
});

it("drops the name error when a later save fails for another reason", async () => {
  stubServer([
    nameTaken,
    async () => Response.json({ error: "Down" }, { status: 500 }),
  ]);
  const { result } = renderHook(() =>
    useAutosave({ profileId: "p", rowVersion: "0x0000000000000000" }),
  );
  act(() => result.current.schedule(content("a")));
  await act(() => result.current.flush());
  act(() =>
    result.current.schedule({ ...content("a"), displayName: "Free name" }),
  );
  await act(() => result.current.flush());
  expect(result.current.state).toBe("error");
  expect(result.current.fieldErrors).toEqual({});
});

it("retries by itself while the server is busy, then saves", async () => {
  const busy = async () =>
    Response.json({ error: "Busy. Try again." }, { status: 503 });
  const posts = stubServer([busy, ok(1)]);
  const { result } = renderHook(() =>
    useAutosave({ profileId: "p", rowVersion: "0x0000000000000000" }),
  );
  act(() => result.current.schedule(content("queued")));
  await act(() => result.current.flush());
  // Still saving, not an error the writer must act on.
  expect(result.current.state).toBe("saving");
  await vi.waitFor(() => expect(posts).toHaveLength(2), {
    timeout: busyRetryDelays[0]! + 1000,
  });
  await vi.waitFor(() => expect(result.current.state).toBe("saved"));
  expect(posts.map((form) => form.get("biography"))).toEqual([
    "queued",
    "queued",
  ]);
});
