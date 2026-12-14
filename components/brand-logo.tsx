import React from "react";
import Image from "next/image";

export function BrandLogo({
  className,
  priority = false,
}: {
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src="/solarsharex_logo.png"
      alt="SolarShareX"
      width={2153}
      height={241}
      priority={priority || undefined}
      className={className}
    />
  );
}
