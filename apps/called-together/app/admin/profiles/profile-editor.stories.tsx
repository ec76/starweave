import type { Meta, StoryObj } from "@storybook/react-vite";
import { ProfileEditor } from "./profile-editor";
import { ProfileHistoryDialog } from "./profile-history-dialog";
import { ThemeProvider } from "../../theme-provider";
import type { ApprovedVersion, ProfileHistory } from "../../../domain/profiles";
const meta = {
  title: "Called Together/Author profiles",
  component: ProfileEditor,
  decorators: [
    (Story) => (
      <ThemeProvider>
        <Story />
      </ThemeProvider>
    ),
  ],
  parameters: { layout: "padded" },
  // The page's ProfileWorkspace refreshes server data; stories show fixed states.
  args: { onRefresh: () => {} },
} satisfies Meta<typeof ProfileEditor>;
export default meta;
type Story = StoryObj<typeof meta>;

const actor = "33333333-3333-4333-8333-333333333333";
const versions: ApprovedVersion[] = [2, 1].map((number) => ({
  id: `revision-${number}`,
  number,
  displayName: "Elena Rivera",
  biography:
    number === 2
      ? "Writing about community, service, and shared faith."
      : "Writing about community.",
  affiliation: number === 2 ? "Called Together" : "",
  photoUrl: "",
  photoAlt: "",
  savedAt: `2026-11-1${number}T14:00:00.000Z`,
  savedBy: "Elena Rivera",
  actorId: actor,
  approvedBy: "Marcus Lee",
  approvedAt: `2026-11-1${number}T16:00:00.000Z`,
}));
const profile = (
  status: "editing" | "submitted" | "changes_requested",
  overrides: Partial<ProfileHistory> = {},
): ProfileHistory => ({
  id: "11111111-1111-4111-8111-111111111111",
  approvedRevisionId: "revision-2",
  openSubmissionId: status === "submitted" ? "submission-3" : null,
  ownerActorId: actor,
  draft: {
    ...versions[0]!,
    biography:
      "Writing about community, service, shared faith, and the people who hold a parish together.",
    status,
    rowVersion: "0x00000000000007d1",
    updatedAt: "2026-12-02T10:00:00.000Z",
  },
  approvedVersions: versions,
  submissions: [],
  contributorActorIds: [],
  submittedRevisions: [],
  ...overrides,
});

export const NewProfile: Story = { args: { profile: null } };
export const Editing: Story = { args: { profile: profile("editing") } };
export const SubmittedForReview: Story = {
  args: { profile: profile("submitted") },
};
export const ChangesRequested: Story = {
  args: {
    profile: profile("changes_requested", {
      submissions: [
        {
          id: "submission-3",
          revisionId: "revision-3",
          submittedByActorId: actor,
          submittedBy: "Elena Rivera",
          submittedAt: "2026-12-02T11:00:00.000Z",
          decision: {
            outcome: "changes_requested",
            feedback: "Please shorten the biography to two sentences.",
            reviewedBy: "Marcus Lee",
            decidedAt: "2026-12-02T12:00:00.000Z",
            selfReview: false,
          },
          withdrawnAt: null,
        },
      ],
    }),
  },
};

/** The approved-versions dialog with the newest version selected. */
export const HistoryDialog: StoryObj<typeof ProfileHistoryDialog> = {
  render: (args) => <ProfileHistoryDialog {...args} />,
  args: {
    open: true,
    versions,
    publicId: "revision-2",
    submitted: true,
    busy: false,
    error: "",
    onCopy: () => {},
    onClose: () => {},
  },
};
