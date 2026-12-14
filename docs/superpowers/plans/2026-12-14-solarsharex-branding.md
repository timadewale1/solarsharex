# SolarShareX Branding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply the supplied SolarShareX wordmark, favicon, and complete default social metadata consistently across the site.

**Architecture:** Copy the supplied PNGs into Next.js-served locations, render the wordmark through one shared client-safe image component, and use App Router metadata/icon conventions. Use an absolute metadata base only when the deployment URL is explicitly configured.

**Tech Stack:** Next.js 15 App Router, React, TypeScript, `next/image`, existing Vitest setup.

**Spec:** `docs/superpowers/specs/2026-12-14-solarsharex-branding-design.md`

## Global Constraints

- Preserve the root PNG originals and copy them to Next.js-served locations.
- Use a shared image treatment for actual wordmark placements on the public landing page, workspace shells, authentication, legal, and invitation screens.
- Use the favicon mark for App Router site icons and the push service-worker icon.
- Set page-wide title, description, Open Graph, and Twitter metadata. Only configure absolute metadata URLs from an existing, verified site URL; do not infer a production domain from the support email.
- Respect image transparency and contrast in dark surfaces; preserve accessible brand text.
- Follow existing styles and dependencies and leave unrelated worktree changes untouched.

## Review Focus

- Transparent wordmark on the dark landing-page footer: it must remain legible on a light backing.
- Different page titles/descriptions: Open Graph metadata must not retain an unrelated root title.
- Missing `NEXT_PUBLIC_SITE_URL`: do not emit a localhost or guessed absolute social image URL.
- Dark and light workspace/auth backgrounds: keep the mark readable at compact logo sizes.
- Browser push notifications: use the served favicon asset rather than the obsolete `/bnlogo.ico` path.

---

### Task 1: Serve and render the supplied wordmark

**Files:**
- Create: `public/solarsharex_logo.png` (copy from the supplied root image)
- Create: `components/brand-logo.tsx`
- Test: `components/brand-logo.test.tsx`
- Modify: `app/page.tsx`
- Modify: `components/app-shell.tsx`
- Modify: `components/owner-shell.tsx`
- Modify: `components/operator-shell.tsx`
- Modify: `components/booking-shell.tsx`
- Modify: `components/auth-frame.tsx`
- Modify: `components/legal-page.tsx`
- Modify: `app/invite/[token]/page.tsx`

**Interfaces:**
- Produces: `BrandLogo({ className?: string, priority?: boolean })`, an image with source `/solarsharex_logo.png` and accessible brand text.

- [x] **Step 1: Write a failing component test** asserting the rendered image uses `/solarsharex_logo.png` and has the accessible name `SolarShareX`.
- [x] **Step 2: Run the focused test** with `npx vitest run components/brand-logo.test.tsx`; expect failure because the component is not defined.
- [x] **Step 3: Copy the supplied wordmark to `public/solarsharex_logo.png` and implement `BrandLogo`** using the intrinsic dimensions 2153×241 and `next/image`.
- [x] **Step 4: Replace only actual text/icon wordmarks** in the listed files. Use a white backing for the footer's dark background; preserve route links and accessible names.
- [x] **Step 5: Run the component test and type-check** with `npx vitest run components/brand-logo.test.tsx` and `npm run typecheck`; expect both to pass.

### Task 2: Add site icons and social metadata

**Files:**
- Create: `public/solarsharex_favlogo.png` (copy from the supplied root image)
- Create: `app/icon.png` (copy from the supplied favicon mark)
- Create: `lib/site-metadata.ts`
- Test: `lib/site-metadata.test.ts`
- Modify: `app/layout.tsx`
- Modify: `app/page.tsx`
- Modify: `app/terms/page.tsx`
- Modify: `app/privacy/page.tsx`
- Modify: `app/firebase-messaging-sw.js/route.ts`

**Interfaces:**
- Consumes: `NEXT_PUBLIC_SITE_URL` when it is set to an explicit deployment URL.
- Produces: `createSiteMetadata({ title, description })`, which returns matching Open Graph/Twitter metadata and adds absolute social image URLs only when `NEXT_PUBLIC_SITE_URL` is configured.

- [x] **Step 1: Write failing helper tests** for matching Open Graph/Twitter titles and descriptions, a configured base URL, and no absolute image URL when the environment variable is absent.
- [x] **Step 2: Run `npx vitest run lib/site-metadata.test.ts`;** expect failure because the helper is not defined.
- [x] **Step 3: Implement `createSiteMetadata({ title, description })`** in `lib/site-metadata.ts`, using `NEXT_PUBLIC_SITE_URL` only when explicitly configured and never substituting localhost or a guessed domain.
- [x] **Step 4: Copy the supplied favicon to the public and App Router icon locations.** Use the helper for root metadata and matching page-specific metadata for the landing, terms, and privacy pages.
- [x] **Step 5: Change the service-worker notification icon to `/solarsharex_favlogo.png`.**
- [x] **Step 6: Run the helper test and production build** with `npx vitest run lib/site-metadata.test.ts` and `npm run build`; expect both to pass.

### Task 3: Verify the branding surfaces

**Files:**
- Test: `components/brand-logo.test.tsx`
- Test: `lib/site-metadata.test.ts`
- Verify: public image/icon routes and generated page metadata

- [x] **Step 1: Run focused branding tests** with `npx vitest run components/brand-logo.test.tsx lib/site-metadata.test.ts`.
- [x] **Step 2: Run `npm run typecheck` and `npm run build`.**
- [x] **Step 3: Inspect the landing page, an authenticated shell, a legal page, and an invitation page** for correct assets, title/description metadata, contrast, and absence of broken image URLs.
