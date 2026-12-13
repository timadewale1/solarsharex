import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { AnchorHTMLAttributes } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: LinkProps) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import Home from "./page";

describe("homepage navigation", () => {
  beforeEach(() => vi.stubGlobal("React", React));
  afterEach(() => vi.unstubAllGlobals());

  it("shows sign-in and account creation links in the public header", () => {
    const markup = renderToStaticMarkup(<Home />);
    const document = new DOMParser().parseFromString(markup, "text/html");
    const header = document.querySelector("header");
    const signInLink = header?.querySelector('a[href="/auth/signin"]');
    const signupLink = header?.querySelector('a[href="/auth/signup"]');

    expect(signInLink).not.toBeNull();
    expect(signInLink?.textContent).toContain("Sign in");
    expect(signupLink).not.toBeNull();
    expect(signupLink?.textContent).toContain("Create an account");
  });
});
