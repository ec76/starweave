"use client";
import { useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Box, Stack } from "@mui/material";
import { authorOption, type ProfileHistory } from "../../../domain/profiles";
import { AddAuthor } from "./add-author";
import { AuthorPicker } from "./author-picker";
import { ProfileEditor } from "./profile-editor";

/**
 * The profile editor wired to the router: after a submit or Copy into draft,
 * server data refreshes around the editor without remounting it, so the draft
 * being typed is never reset. An Administrator who is also a Writer also gets
 * the author picker, which opens the chosen profile by `?profile=`, and Add
 * author, which opens the new Guest Author's profile the same way.
 */
export function ProfileWorkspace({
  profile,
  actorId = "",
  canPickAuthor = false,
}: {
  profile: ProfileHistory | null;
  /** The signed-in account's editorial actor, to mark its own profile. */
  actorId?: string;
  canPickAuthor?: boolean;
}) {
  const router = useRouter();
  const selected = useSearchParams().get("profile");
  const [, startTransition] = useTransition();
  const openProfile = (id: string) =>
    router.push(`/admin/profiles?profile=${encodeURIComponent(id)}`);
  return (
    <ProfileEditor
      profile={profile}
      onRefresh={() => startTransition(() => router.refresh())}
      picker={
        canPickAuthor && (
          <Stack
            direction="row"
            sx={{ flexWrap: "wrap", alignItems: "center", gap: 2 }}
          >
            <Box sx={{ flex: "1 1 280px", maxWidth: 480 }}>
              <AuthorPicker
                value={profile ? authorOption(profile, actorId) : null}
                // Choosing writes ?profile, even for the profile already open
                // from a link without it; the same URL is not pushed again.
                onChoose={(option) => {
                  if (selected?.toLowerCase() !== option.id.toLowerCase())
                    openProfile(option.id);
                }}
              />
            </Box>
            {/* A new Guest Author opens straight away, ready to fill in. */}
            <AddAuthor onAdded={openProfile} />
          </Stack>
        )
      }
    />
  );
}
