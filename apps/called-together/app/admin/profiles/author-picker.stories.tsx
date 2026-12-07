import type { Meta, StoryObj } from "@storybook/react-vite";
import { userEvent, within } from "storybook/test";
import { AuthorPicker, type AuthorSearch } from "./author-picker";
import { ThemeProvider } from "../../theme-provider";
import type { AuthorOption } from "../../../domain/profiles";

const authors: AuthorOption[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    displayName: "Elena Rivera",
    guest: false,
    own: true,
    affiliation: "Called Together",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    displayName: "Grace Okafor",
    guest: true,
    own: false,
    affiliation: "St. Brigid's Parish",
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    displayName: "Marcus Lee",
    guest: false,
    own: false,
    affiliation: "",
  },
];
// Stands in for the admin profiles API: "contains", ignoring case.
const search: AuthorSearch = async (query) => ({
  authors: authors.filter((author) =>
    author.displayName.toLowerCase().includes(query.toLowerCase()),
  ),
  hasMore: false,
});

const meta = {
  title: "Called Together/Author profiles/Author picker",
  component: AuthorPicker,
  decorators: [
    (Story) => (
      <ThemeProvider>
        <Story />
      </ThemeProvider>
    ),
  ],
  parameters: { layout: "padded" },
  args: { value: authors[0]!, onChoose: () => {}, search },
} satisfies Meta<typeof AuthorPicker>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The caller's own profile is open: its name carries "(me)". */
export const OwnProfileOpen: Story = {};

/** Opened with no text: the first page, with Guest and "(me)" options. */
export const GuestAndOwnOptions: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole("combobox", { name: "Find an author" }),
    );
  },
};

/** A Guest Author is open. */
export const GuestProfileOpen: Story = {
  args: { value: authors[1]! },
};
