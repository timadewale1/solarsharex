# SolarShareX Branding Design

## Intent

Apply the supplied SolarShareX wordmark and site icon consistently so visitors and signed-in users see the same recognizable brand.

## Goals

- Use the supplied wordmark in actual platform brand placements, without replacing user, equipment, or content imagery.
- Use the supplied favicon mark for browser/app icon metadata and push-notification branding.
- Complete global title, description, Open Graph, and Twitter metadata.

## Non-goals

- Redesigning pages or changing non-brand imagery.
- Guessing a canonical production domain or adding unrelated deployment configuration.

## Approaches

1. **Serve copies of the supplied assets and use a shared brand component (selected).** This preserves the user's originals, supports consistent sizing, and fits the existing Next.js App Router.
2. **Recreate the wordmark with text and icons.** This does not use the supplied logo and can drift from the intended brand.
3. **Replace only the browser icon.** This leaves the requested in-app brand placements inconsistent.

## Design and constraints

- Preserve the root PNG originals and copy them to Next.js-served locations.
- Use a shared image treatment for actual wordmark placements on the public landing page, workspace shells, authentication, legal, and invitation screens.
- Use the favicon mark for App Router site icons and the push service-worker icon.
- Set page-wide title, description, Open Graph, and Twitter metadata. Only configure absolute metadata URLs from an existing, verified site URL; do not infer a production domain from the support email.
- Respect image transparency and contrast in dark surfaces; preserve accessible brand text.
- Follow existing styles and dependencies and leave unrelated worktree changes untouched.

## Verification

- Check every actual wordmark placement and icon reference.
- Verify metadata content and run the relevant existing tests and type/build checks.
