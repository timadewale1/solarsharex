import { afterEach, describe, expect, it, vi } from "vitest";
import { createSiteMetadata } from "./site-metadata";

describe("createSiteMetadata", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("uses the supplied page title and description for social metadata", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://solarsharex.example");

    const metadata = createSiteMetadata({
      title: "SolarShareX | Farm services",
      description: "Coordinate farm services and solar equipment.",
    });

    expect(metadata.metadataBase?.href).toBe("https://solarsharex.example/");
    expect(metadata.openGraph).toMatchObject({
      type: "website",
      siteName: "SolarShareX",
      title: "SolarShareX | Farm services",
      description: "Coordinate farm services and solar equipment.",
      images: [{ url: "/solarsharex_logo.png", alt: "SolarShareX" }],
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary_large_image",
      title: "SolarShareX | Farm services",
      description: "Coordinate farm services and solar equipment.",
      images: ["/solarsharex_logo.png"],
    });
  });

  it("does not invent an absolute social URL when no site URL is configured", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");

    const metadata = createSiteMetadata({
      title: "Terms and Conditions | SolarShareX",
      description: "Terms for using SolarShareX.",
    });

    expect(metadata.metadataBase).toBeUndefined();
    expect(metadata.openGraph).not.toHaveProperty("images");
    expect(metadata.twitter).not.toHaveProperty("images");
  });
});
