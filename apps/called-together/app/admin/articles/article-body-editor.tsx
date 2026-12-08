"use client";
import { useEffect, useId, useState, type ReactNode } from "react";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import FormatBoldIcon from "@mui/icons-material/FormatBold";
import FormatItalicIcon from "@mui/icons-material/FormatItalic";
import FormatUnderlinedIcon from "@mui/icons-material/FormatUnderlined";
import StrikethroughSIcon from "@mui/icons-material/StrikethroughS";
import LinkIcon from "@mui/icons-material/Link";
import FormatListBulletedIcon from "@mui/icons-material/FormatListBulleted";
import FormatListNumberedIcon from "@mui/icons-material/FormatListNumbered";
import FormatQuoteIcon from "@mui/icons-material/FormatQuote";
import HorizontalRuleIcon from "@mui/icons-material/HorizontalRule";
import ImageIcon from "@mui/icons-material/Image";
import {
  EditorContent,
  Node,
  mergeAttributes,
  useEditor,
  useEditorState,
  type Editor,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  articleAltMaxLength,
  articleLinkSchemes,
  articleUrlMaxLength,
} from "../../../domain/article-body";
import type { ArticleBodyV1 } from "../../../domain/editorial";
import { tokens } from "../../design-tokens";

/** The address schemes a link or an image may use (app ADR 0001). */
function allowedUrl(value: string, schemes: readonly string[]) {
  if (value.length > articleUrlMaxLength) return false;
  try {
    return schemes.includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

/**
 * An image by HTTPS address with required alt text and an optional caption,
 * the version 1 `image` element. Pasted images without both, or with longer
 * text than the server keeps, are dropped.
 */
const ArticleImage = Node.create({
  name: "image",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      src: { default: null },
      alt: { default: "" },
      caption: { default: null },
    };
  },
  parseHTML() {
    const image = (element: Element | null, caption?: string) => {
      const src = element?.getAttribute("src") ?? "";
      const alt = element?.getAttribute("alt")?.trim() ?? "";
      const text = caption?.trim() || null;
      return allowedUrl(src, ["https:"]) &&
        alt &&
        alt.length <= articleAltMaxLength &&
        (text?.length ?? 0) <= articleAltMaxLength
        ? { src, alt, caption: text }
        : false;
    };
    return [
      {
        tag: "figure",
        getAttrs: (element) =>
          image(
            element.querySelector("img"),
            element.querySelector("figcaption")?.textContent ?? undefined,
          ),
      },
      { tag: "img[src]", getAttrs: (element) => image(element) },
    ];
  },
  renderHTML({ node, HTMLAttributes }) {
    const { caption, ...attributes } = HTMLAttributes;
    const img = ["img", mergeAttributes(attributes, { loading: "lazy" })];
    return node.attrs.caption
      ? ["figure", {}, img, ["figcaption", {}, String(caption)]]
      : ["figure", {}, img];
  },
});

/**
 * Only the version 1 elements: anything else cannot be typed, and pasted HTML
 * outside them is dropped. The server still checks every save (limits such as
 * nesting depth), and a refused body shows its reason under the editor.
 */
export const articleEditorExtensions = [
  StarterKit.configure({
    heading: { levels: [2, 3, 4] },
    code: false,
    codeBlock: false,
    hardBreak: false,
    link: {
      openOnClick: false,
      autolink: true,
      defaultProtocol: "https",
      isAllowedUri: (url) => allowedUrl(url, articleLinkSchemes),
    },
  }),
  ArticleImage,
];

const envelope = (editor: Editor): ArticleBodyV1 | null =>
  editor.isEmpty
    ? null
    : {
        version: 1,
        format: "called-together.rich-text",
        content: editor.getJSON() as unknown as ArticleBodyV1["content"],
      };

function ToolButton({
  label,
  pressed,
  disabled,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Tooltip title={label}>
      <span>
        <IconButton
          aria-label={label}
          aria-pressed={pressed}
          disabled={disabled}
          // Keep the selection in the text while using the toolbar.
          onMouseDown={(event) => event.preventDefault()}
          onClick={onClick}
          color={pressed ? "primary" : "default"}
          sx={{
            minWidth: 44,
            minHeight: 44,
            borderRadius: tokens.radius.control,
            bgcolor: pressed ? "secondary.light" : undefined,
            // Not colour alone: a pressed button is also outlined.
            outline: pressed ? 2 : 0,
            outlineColor: "primary.main",
            outlineOffset: -2,
          }}
        >
          {children}
        </IconButton>
      </span>
    </Tooltip>
  );
}

function LinkDialog({
  open,
  initial,
  onSave,
  onRemove,
  onClose,
}: {
  open: boolean;
  initial: string;
  onSave: (href: string) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [href, setHref] = useState(initial);
  const [error, setError] = useState("");
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <Box
        component="form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const value = href.trim();
          if (!allowedUrl(value, articleLinkSchemes))
            return setError(
              "Use a full address starting with https://, http:// or mailto:.",
            );
          onSave(value);
        }}
      >
        <DialogTitle>Link</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            margin="dense"
            label="Address"
            value={href}
            slotProps={{ htmlInput: { maxLength: articleUrlMaxLength } }}
            error={!!error}
            helperText={error || "For example https://example.org"}
            onChange={(event) => {
              setHref(event.target.value);
              setError("");
            }}
          />
        </DialogContent>
        <DialogActions>
          {initial && (
            <Button color="error" onClick={onRemove}>
              Remove link
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained">
            Save link
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

function ImageDialog({
  open,
  onInsert,
  onClose,
}: {
  open: boolean;
  onInsert: (image: { src: string; alt: string; caption: string }) => void;
  onClose: () => void;
}) {
  const [image, setImage] = useState({ src: "", alt: "", caption: "" });
  const [errors, setErrors] = useState<{ src?: string; alt?: string }>({});
  const set = (key: keyof typeof image, value: string) => {
    setImage({ ...image, [key]: value });
    setErrors({});
  };
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <Box
        component="form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const next = {
            src: image.src.trim(),
            alt: image.alt.trim(),
            caption: image.caption.trim(),
          };
          const problems = {
            ...(!allowedUrl(next.src, ["https:"]) && {
              src: "Use a full address starting with https://.",
            }),
            ...(!next.alt && {
              alt: "Describe the image for people who cannot see it.",
            }),
          };
          if (problems.src || problems.alt) return setErrors(problems);
          onInsert(next);
        }}
      >
        <DialogTitle>Image</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              autoFocus
              required
              label="Image address (HTTPS)"
              value={image.src}
              error={!!errors.src}
              helperText={errors.src}
              slotProps={{ htmlInput: { maxLength: articleUrlMaxLength } }}
              onChange={(event) => set("src", event.target.value)}
            />
            <TextField
              required
              label="Image description"
              value={image.alt}
              error={!!errors.alt}
              helperText={errors.alt ?? "Read aloud in place of the image."}
              slotProps={{ htmlInput: { maxLength: articleAltMaxLength } }}
              onChange={(event) => set("alt", event.target.value)}
            />
            <TextField
              label="Caption (optional)"
              value={image.caption}
              slotProps={{ htmlInput: { maxLength: articleAltMaxLength } }}
              onChange={(event) => set("caption", event.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained">
            Insert image
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

const blockStyles = [
  ["Text", null],
  ["Heading 2", 2],
  ["Heading 3", 3],
  ["Heading 4", 4],
] as const;

/**
 * The article body as Tiptap rich text (app ADR 0001). It holds only the
 * version 1 elements and reports the whole body envelope after each change,
 * or null when the body is empty.
 */
export function ArticleBodyEditor({
  label,
  lang,
  value,
  disabled = false,
  error,
  onChange,
  onBlur,
}: {
  label: string;
  /** The article's language, for spelling and pronunciation. */
  lang?: string;
  value: ArticleBodyV1 | null;
  disabled?: boolean;
  /** Why the server refused the body; shown under it. */
  error?: string;
  onChange: (body: ArticleBodyV1 | null) => void;
  onBlur: () => void;
}) {
  const labelId = useId();
  const errorId = useId();
  const [dialog, setDialog] = useState<"link" | "image" | null>(null);
  const editor = useEditor({
    extensions: articleEditorExtensions,
    content: (value?.content as object | undefined) ?? "",
    editable: !disabled,
    immediatelyRender: false,
    onUpdate: ({ editor }) => onChange(envelope(editor)),
    onBlur: () => onBlur(),
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": labelId,
        ...(lang ? { lang } : {}),
        ...(error
          ? { "aria-describedby": errorId, "aria-invalid": "true" }
          : {}),
      },
    },
  });
  useEffect(() => {
    editor?.setEditable(!disabled, false);
  }, [editor, disabled]);
  const active = useEditorState({
    editor,
    selector: ({ editor }) =>
      editor
        ? {
            block: editor.isActive("heading", { level: 2 })
              ? 2
              : editor.isActive("heading", { level: 3 })
                ? 3
                : editor.isActive("heading", { level: 4 })
                  ? 4
                  : null,
            bold: editor.isActive("bold"),
            italic: editor.isActive("italic"),
            underline: editor.isActive("underline"),
            strike: editor.isActive("strike"),
            link: editor.isActive("link"),
            href: String(editor.getAttributes("link").href ?? ""),
            bulletList: editor.isActive("bulletList"),
            orderedList: editor.isActive("orderedList"),
            blockquote: editor.isActive("blockquote"),
          }
        : null,
  });
  const off = disabled || !editor;
  const chain = () => editor!.chain().focus();
  return (
    <Stack spacing={1}>
      <Typography id={labelId} component="span" variant="subtitle1">
        {label}
      </Typography>
      <Box
        sx={{
          border: 1,
          borderColor: error ? "error.main" : "divider",
          borderRadius: tokens.radius.control,
          bgcolor: "background.paper",
          "&:focus-within": { borderColor: "primary.main" },
        }}
      >
        <Stack
          role="toolbar"
          aria-label={`${label} formatting`}
          direction="row"
          sx={{
            flexWrap: "wrap",
            alignItems: "center",
            gap: 0.5,
            p: 0.5,
            borderBottom: 1,
            borderColor: "divider",
          }}
        >
          {blockStyles.map(([name, level]) => (
            <Button
              key={name}
              size="small"
              aria-pressed={active ? active.block === level : undefined}
              disabled={off}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() =>
                level
                  ? chain().setHeading({ level }).run()
                  : chain().setParagraph().run()
              }
              variant={active?.block === level ? "contained" : "text"}
              sx={{ minHeight: 44, minWidth: 44 }}
            >
              {name}
            </Button>
          ))}
          <Divider orientation="vertical" flexItem />
          <ToolButton
            label="Bold"
            pressed={active?.bold}
            disabled={off}
            onClick={() => chain().toggleBold().run()}
          >
            <FormatBoldIcon />
          </ToolButton>
          <ToolButton
            label="Italic"
            pressed={active?.italic}
            disabled={off}
            onClick={() => chain().toggleItalic().run()}
          >
            <FormatItalicIcon />
          </ToolButton>
          <ToolButton
            label="Underline"
            pressed={active?.underline}
            disabled={off}
            onClick={() => chain().toggleUnderline().run()}
          >
            <FormatUnderlinedIcon />
          </ToolButton>
          <ToolButton
            label="Strikethrough"
            pressed={active?.strike}
            disabled={off}
            onClick={() => chain().toggleStrike().run()}
          >
            <StrikethroughSIcon />
          </ToolButton>
          <ToolButton
            label="Link"
            pressed={active?.link}
            disabled={off}
            onClick={() => setDialog("link")}
          >
            <LinkIcon />
          </ToolButton>
          <Divider orientation="vertical" flexItem />
          <ToolButton
            label="Bulleted list"
            pressed={active?.bulletList}
            disabled={off}
            onClick={() => chain().toggleBulletList().run()}
          >
            <FormatListBulletedIcon />
          </ToolButton>
          <ToolButton
            label="Numbered list"
            pressed={active?.orderedList}
            disabled={off}
            onClick={() => chain().toggleOrderedList().run()}
          >
            <FormatListNumberedIcon />
          </ToolButton>
          <ToolButton
            label="Quote"
            pressed={active?.blockquote}
            disabled={off}
            onClick={() => chain().toggleBlockquote().run()}
          >
            <FormatQuoteIcon />
          </ToolButton>
          <ToolButton
            label="Divider"
            disabled={off}
            onClick={() => chain().setHorizontalRule().run()}
          >
            <HorizontalRuleIcon />
          </ToolButton>
          <ToolButton
            label="Image"
            disabled={off}
            onClick={() => setDialog("image")}
          >
            <ImageIcon />
          </ToolButton>
        </Stack>
        <Box
          sx={{
            ...tokens.article,
            maxWidth: "none",
            px: 2,
            "& .tiptap": { minHeight: "16rem", outline: "none", py: 1 },
            "& .tiptap > :first-of-type": { mt: 1 },
            "& h2, & h3, & h4": { fontWeight: 600, lineHeight: 1.2 },
            "& blockquote": {
              ml: 0,
              pl: 3,
              borderLeft: 4,
              borderColor: "primary.main",
            },
            "& img": { maxWidth: "100%", height: "auto", display: "block" },
            "& figure": { mx: 0 },
            "& figcaption": { typography: "body2", color: "text.secondary" },
            "& .ProseMirror-selectednode": {
              outline: 2,
              outlineColor: "primary.main",
              outlineStyle: "solid",
            },
            "& a": { color: "primary.main" },
          }}
        >
          <EditorContent editor={editor} />
        </Box>
      </Box>
      {error && (
        <Typography id={errorId} variant="body2" color="error">
          {error}
        </Typography>
      )}
      {dialog === "link" && (
        <LinkDialog
          open
          initial={active?.href ?? ""}
          onClose={() => setDialog(null)}
          onRemove={() => {
            chain().extendMarkRange("link").unsetLink().run();
            setDialog(null);
          }}
          onSave={(href) => {
            chain().extendMarkRange("link").setLink({ href }).run();
            setDialog(null);
          }}
        />
      )}
      {dialog === "image" && (
        <ImageDialog
          open
          onClose={() => setDialog(null)}
          onInsert={({ src, alt, caption }) => {
            chain()
              .insertContent({
                type: "image",
                attrs: { src, alt, caption: caption || null },
              })
              .run();
            setDialog(null);
          }}
        />
      )}
    </Stack>
  );
}
