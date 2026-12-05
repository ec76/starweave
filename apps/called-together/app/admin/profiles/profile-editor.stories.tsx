import type { Meta, StoryObj } from "@storybook/react-vite";
import { ProfileEditor } from "./profile-editor";
import { ProfileNotice } from "./profile-workspace";
import { ThemeProvider } from "../../theme-provider";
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
  args: { onSaved: () => {}, onSubmitted: () => {}, onEdit: () => {} },
} satisfies Meta<typeof ProfileEditor>;
export default meta;
type Story = StoryObj<typeof meta>;
export const NewProfile: Story = { args: { profile: null } };
export const RetainedHistory: Story = {
  args: {
    profile: {
      id: "11111111-1111-4111-8111-111111111111",
      latestRevisionId: "revision-2",
      approvedRevisionId: "revision-1",
      openSubmissionId: null,
      ownerActorId: "33333333-3333-4333-8333-333333333333",
      submissions: [],
      revisions: [2, 1].map((number) => ({
        id: `revision-${number}`,
        number,
        displayName: number === 2 ? "Elena Rivera" : "Elena",
        biography:
          number === 2
            ? "Writing about community, service, and shared faith.\nThis replacement remains private until approved."
            : "Writing about community.",
        affiliation: "Called Together",
        photoUrl: "",
        photoAlt: "",
        savedAt: "2026-11-13T14:00:00.000Z",
        savedBy: "Elena Rivera",
        actorId: "33333333-3333-4333-8333-333333333333",
      })),
    },
  },
};
export const ChangesRequested: Story = {
  args: {
    profile: {
      ...RetainedHistory.args.profile!,
      submissions: [
        {
          id: "submission-2",
          revisionId: "revision-2",
          submittedBy: "Elena Rivera",
          submittedAt: "2026-11-13T15:00:00.000Z",
          decision: {
            outcome: "changes_requested",
            feedback: "Please add your affiliation's full name.",
            reviewedBy: "Marcus Lee",
            decidedAt: "2026-11-14T09:00:00.000Z",
            selfReview: false,
          },
        },
      ],
    },
  },
};
/** After Save, once the refreshed history has arrived. */
export const Saved: Story = {
  args: {
    profile: RetainedHistory.args.profile,
    notice: <ProfileNotice kind="saved" revisionNumber={2} />,
  },
};
/** After Submit, once the refreshed review status has arrived. */
export const Submitted: Story = {
  args: {
    profile: {
      ...RetainedHistory.args.profile!,
      openSubmissionId: "submission-2",
      submissions: [
        {
          id: "submission-2",
          revisionId: "revision-2",
          submittedBy: "Elena Rivera",
          submittedAt: "2026-11-13T15:00:00.000Z",
          decision: null,
        },
      ],
    },
    notice: <ProfileNotice kind="submitted" revisionNumber={2} />,
  },
};
