import type { Meta, StoryObj } from "@storybook/react-vite";
import { userEvent, within } from "storybook/test";
import { AddAuthor, type AddAuthorRequest } from "./add-author";
import { ThemeProvider } from "../../theme-provider";

// Stands in for the admin profiles API: "Jane Doe" is taken, in any case.
const add: AddAuthorRequest = async (displayName) =>
  displayName.toLowerCase() === "jane doe"
    ? {
        error: "Another author already uses this name.",
        field: "displayName",
      }
    : { profileId: "22222222-2222-4222-8222-222222222222" };

const meta = {
  title: "Called Together/Author profiles/Add author",
  component: AddAuthor,
  decorators: [
    (Story) => (
      <ThemeProvider>
        <Story />
      </ThemeProvider>
    ),
  ],
  parameters: { layout: "padded" },
  args: { onAdded: () => {}, add },
} satisfies Meta<typeof AddAuthor>;
export default meta;
type Story = StoryObj<typeof meta>;

// The dialog renders in a portal, so plays look in the whole document.
const openDialog = async (canvasElement: HTMLElement) => {
  await userEvent.click(
    within(canvasElement).getByRole("button", { name: "Add author" }),
  );
  return within(canvasElement.ownerDocument.body).getByRole("dialog");
};

/** The button beside the author picker. */
export const Closed: Story = {};

/** Opened: the Name field, focused and empty. */
export const Open: Story = {
  play: async ({ canvasElement }) => {
    await openDialog(canvasElement);
  },
};

/** Submitted with no name: the error is on the field and nothing is sent. */
export const BlankName: Story = {
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add author" }),
    );
  },
};

/** Another Author uses the name: it stays typed, with the error under it. */
export const NameTaken: Story = {
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement);
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: /^Name/ }),
      "Jane Doe{Enter}",
    );
    await within(dialog).findByText("Another author already uses this name.");
  },
};

/** The request failed: the dialog stays open to try again. */
export const Unavailable: Story = {
  args: {
    add: async () => ({ error: "Author could not be added. Try again." }),
  },
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement);
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: /^Name/ }),
      "Grace Okafor{Enter}",
    );
    await within(dialog).findByRole("alert");
  },
};
