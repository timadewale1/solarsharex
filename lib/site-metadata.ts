import type { Metadata } from "next";

export function createSiteMetadata({
  title,
  description,
}: {
  title: string;
  description: string;
}): Metadata {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const metadataBase = siteUrl ? new URL(siteUrl) : undefined;
  const socialImages = metadataBase
    ? [{ url: "/solarsharex_logo.png", alt: "SolarShareX" }]
    : undefined;

  return {
    ...(metadataBase ? { metadataBase } : {}),
    title,
    description,
    openGraph: {
      type: "website",
      siteName: "SolarShareX",
      title,
      description,
      ...(socialImages ? { images: socialImages } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(socialImages ? { images: ["/solarsharex_logo.png"] } : {}),
    },
  };
}
