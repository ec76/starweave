"use client";

import NextLink from "next/link";
import { Button, type ButtonProps } from "@mui/material";

export type ButtonLinkProps = Omit<ButtonProps<typeof NextLink>, "component">;

/** A button-styled link to a page of the site, usable from Server
 * Components (which cannot pass NextLink through MUI's client boundary). */
export function ButtonLink(props: ButtonLinkProps) {
  return <Button component={NextLink} {...props} />;
}
