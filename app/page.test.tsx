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

  it("presents image-led services and climate action without the removed caveats", () => {
    const markup = renderToStaticMarkup(<Home />);
    const document = new DOMParser().parseFromString(markup, "text/html");
    const services = document.querySelector("#services");
    const impact = document.querySelector("#impact");
    const hero = document.querySelector("main > section");

    expect(hero?.textContent).not.toContain("Farm services, connected");
    expect(hero?.textContent).not.toContain("Requests and job updates have a shared place");
    expect(services?.querySelectorAll("article img")).toHaveLength(4);
    expect(services?.querySelectorAll('img[alt]:not([alt=""])')).toHaveLength(4);
    expect(impact?.textContent?.toLowerCase()).toContain("climate action");
    expect(impact?.textContent).toContain("solar-powered");
    expect(impact?.textContent).not.toContain("Environmental impact depends on the equipment");
    expect(impact?.textContent).not.toContain("Impact depends on what changes");
  });
});
