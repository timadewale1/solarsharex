import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({ default: "img" }));

import { BrandLogo } from "./brand-logo";

describe("BrandLogo", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  });

  afterEach(() => vi.unstubAllGlobals());

  it("renders the supplied wordmark with accessible brand text", async () => {
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => root.render(<BrandLogo className="h-5 w-auto" />));

    const image = container.querySelector("img");
    expect(image?.getAttribute("src")).toBe("/solarsharex_logo.png");
    expect(image?.getAttribute("alt")).toBe("SolarShareX");

    await act(async () => root.unmount());
  });

  it("serves the current root wordmark asset from public", () => {
    const rootLogo = readFileSync(join(process.cwd(), "solarsharex_logo.png"));
    const publicLogo = readFileSync(join(process.cwd(), "public", "solarsharex_logo.png"));

    const rootHash = createHash("sha256").update(rootLogo).digest("hex");
    const publicHash = createHash("sha256").update(publicLogo).digest("hex");

    expect(publicHash).toBe(rootHash);
  });
});
