export interface PublicOperatorProfile {
  id: string;
  fullName: string;
  location: string;
  experience?: string;
  services?: string | string[];
  verificationStatus?: string;
}

export function buildPublicOperatorProfile(
  id: string,
  profile: Record<string, unknown>,
): PublicOperatorProfile {
  const fullName =
    (typeof profile.fullName === "string" && profile.fullName.trim()) ||
    (typeof profile.displayName === "string" && profile.displayName.trim()) ||
    "Verified operator";
  const services = Array.isArray(profile.services)
    ? profile.services.filter((service): service is string => typeof service === "string")
    : typeof profile.services === "string"
      ? profile.services
      : undefined;

  return {
    id,
    fullName,
    location: "Nearby",
    ...(typeof profile.experience === "string" ? { experience: profile.experience } : {}),
    ...(services !== undefined ? { services } : {}),
    ...(typeof profile.verificationStatus === "string"
      ? { verificationStatus: profile.verificationStatus }
      : {}),
  };
}
