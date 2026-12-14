import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";

export type LegalSectionContent = {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
};

export function LegalPage({
  title,
  intro,
  sections,
  otherPolicy,
}: {
  title: string;
  intro: string;
  sections: LegalSectionContent[];
  otherPolicy: { href: "/terms" | "/privacy"; label: string };
}) {
  return (
    <main className="min-h-screen bg-[#f7f8f4] font-[Montserrat,Arial,sans-serif] text-[#17322b]">
      <header className="sticky top-0 z-30 border-b border-[#d8e2dc] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link href="/" className="inline-flex items-center">
            <BrandLogo className="h-5 w-auto" />
          </Link>
          <Link href="/" className="text-xs font-bold text-[#2d8242]">
            Back to home
          </Link>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
        <div className="mt-8 grid gap-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <aside className="h-fit rounded-xl border border-[#d8e2dc] bg-white p-5 lg:sticky lg:top-24">
            <p className="text-xs font-extrabold">On this page</p>
            <nav aria-label="On this page" className="mt-3 space-y-2">
              {sections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="block text-xs leading-5 text-[#587069] hover:text-[#2d8242]"
                >
                  {section.heading}
                </a>
              ))}
            </nav>
          </aside>
          <article className="min-w-0 rounded-xl border border-[#d8e2dc] bg-white p-5 sm:p-8">
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#328c48]">
              Effective December 6, 2026
            </p>
            <h1 className="mt-3 text-3xl font-extrabold leading-tight sm:text-4xl">{title}</h1>
            <p className="mt-4 text-sm leading-6 text-[#587069]">{intro}</p>
            <div className="mt-8 space-y-8">
              {sections.map((section) => (
                <section key={section.id} id={section.id} className="scroll-mt-24">
                  <h2 className="text-lg font-extrabold">{section.heading}</h2>
                  <div className="mt-3 space-y-3 text-sm leading-6 text-[#43574d]">
                    {section.paragraphs.map((paragraph, index) => (
                      <p key={`${section.id}-${index}`}>{paragraph}</p>
                    ))}
                    {section.bullets && (
                      <ul className="list-disc space-y-2 pl-5">
                        {section.bullets.map((bullet) => (
                          <li key={bullet}>{bullet}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              ))}
            </div>
            <div className="mt-10 border-t border-[#e7ece7] pt-5 text-sm">
              <p className="text-[#587069]">
                Questions about this document? Email{" "}
                <a
                  href="mailto:hello@solarsharex.com"
                  className="font-bold text-[#2d8242] underline"
                >
                  hello@solarsharex.com
                </a>
                .
              </p>
              <Link
                href={otherPolicy.href}
                className="mt-3 inline-block font-bold text-[#2d8242] underline"
              >
                Read the {otherPolicy.label}
              </Link>
            </div>
          </article>
        </div>
      </div>
    </main>
  );
}
