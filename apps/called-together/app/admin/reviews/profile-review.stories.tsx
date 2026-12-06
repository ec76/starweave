import type { Meta, StoryObj } from "@storybook/react-vite";
import { ProfileReview } from "./profile-review";
import { ThemeProvider } from "../../theme-provider";
const meta = {
  title: "Called Together/Profile reviews",
  component: ProfileReview,
  decorators: [
    (Story) => (
      <ThemeProvider>
        <Story />
      </ThemeProvider>
    ),
  ],
  parameters: { layout: "padded" },
} satisfies Meta<typeof ProfileReview>;
export default meta;
type Story = StoryObj<typeof meta>;
const actor = "33333333-3333-4333-8333-333333333333";
const revisions = [2, 1].map((number) => ({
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
  savedAt: "2026-11-13T14:00:00.000Z",
  savedBy: "Elena Rivera",
  actorId: actor,
}));
export const AwaitingDecision: Story = {
  args: {
    selfReview: false,
    canDecide: true,
    profile: {
      id: "11111111-1111-4111-8111-111111111111",
      approvedRevisionId: "revision-1",
      openSubmissionId: "submission-2",
      ownerActorId: actor,
      draft: null,
      approvedVersions: [
        {
          ...revisions[1]!,
          approvedBy: "Marcus Lee",
          approvedAt: "2026-11-13T14:30:00.000Z",
        },
      ],
      submissions: [
        {
          id: "submission-2",
          revisionId: "revision-2",
          submittedByActorId: actor,
          submittedBy: "Elena Rivera",
          submittedAt: "2026-11-13T15:00:00.000Z",
          decision: null,
          withdrawnAt: null,
        },
      ],
      contributorActorIds: [actor],
      submittedRevisions: [revisions[0]!],
    },
  },
};
export const OwnProfile: Story = {
  args: { ...AwaitingDecision.args, selfReview: true, canDecide: false },
};
