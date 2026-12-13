import Link from "next/link";

const imageBase = "https://images.unsplash.com";
const services = [
  {
    name: "Irrigation",
    description: "Arrange water-pumping equipment for your field and growing season.",
    image: `${imageBase}/photo-1464226184884-fa280b87c399?auto=format&fit=crop&w=900&q=85`,
    alt: "Rows of crops growing in a farm field",
  },
  {
    name: "Threshing",
    description: "Find equipment and an operator for separating grain after harvest.",
    image: `${imageBase}/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=900&q=85`,
    alt: "Farm fields ready for harvest",
  },
  {
    name: "Milling",
    description: "Arrange local grain processing to suit the work you need done.",
    image: `${imageBase}/photo-1536633790111-7c0d4ae3b5d2?auto=format&fit=crop&w=900&q=85`,
    alt: "Grain prepared for processing",
  },
  {
    name: "Haulage",
    description: "Find transport for moving farm produce and materials.",
    image: `${imageBase}/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=900&q=85`,
    alt: "Farm produce being moved after harvest",
  },
];

const audiences = [
  {
    name: "Farmers",
    description: "Tell a booking agent what service you need and where the work will take place.",
  },
  {
    name: "Booking agents",
    description: "Create farmer records, submit service requests, and follow booking updates.",
  },
  {
    name: "Asset owners",
    description: "Register equipment, set its availability, and choose who will operate it.",
  },
  {
    name: "Operators",
    description: "Complete onboarding, manage equipment invitations, and follow assigned jobs.",
  },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-[#f7f8f4] font-[Montserrat,Arial,sans-serif] text-[#10251d]">
      <header className="sticky top-0 z-50 border-b border-[#dce6dc] bg-white/95 shadow-sm backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3 sm:px-8 lg:px-12">
          <Link href="/" className="flex shrink-0 items-center gap-2 text-sm font-extrabold">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#193b2b] text-xs text-white">
              S
            </span>
            SolarShare<span className="text-[#39a956]">X</span>
          </Link>
          <nav
            aria-label="Public navigation"
            className="hidden items-center gap-6 text-[10px] font-bold uppercase tracking-wide md:flex"
          >
            <a href="#services" className="hover:text-[#328c48]">
              Services
            </a>
            <a href="#how-it-works" className="hover:text-[#328c48]">
              How it works
            </a>
            <a href="#who-its-for" className="hover:text-[#328c48]">
              Who it’s for
            </a>
          </nav>
          <Link
            href="/auth/signup"
            className="shrink-0 rounded-full bg-[#2d8242] px-4 py-2.5 text-[11px] font-extrabold text-white"
          >
            Create an account <span className="ml-1">↗</span>
          </Link>
        </div>
      </header>

      <section className="relative isolate overflow-hidden bg-[#143d2c] text-white">
        <img
          src={`${imageBase}/photo-1530507629858-e4977d30e9e0?auto=format&fit=crop&w=2200&q=90`}
          alt="Aerial view of green farm fields"
          className="absolute inset-0 -z-20 h-full w-full object-cover opacity-65"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#061d13]/80 via-[#061d13]/45 to-[#061d13]/20" />
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-24 lg:px-12 lg:py-28">
          <div className="max-w-3xl">
            <p className="text-[11px] font-bold uppercase tracking-[.22em] text-[#d0f4bd]">
              Farm services for every season
            </p>
            <h1 className="mt-4 text-4xl font-extrabold leading-[1.05] tracking-[-.035em] sm:text-6xl">
              Find the farm service your season needs.
            </h1>
            <p className="mt-5 max-w-2xl text-sm leading-6 text-white/90 sm:text-base">
              SolarShareX connects farmers and booking agents with equipment owners and operators
              for irrigation, threshing, milling, and haulage.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/auth/signup"
                className="rounded-full bg-[#45b95b] px-5 py-3 text-center text-xs font-extrabold text-white"
              >
                Create your account <span className="ml-2">↗</span>
              </Link>
              <a
                href="#services"
                className="rounded-full border border-white/60 bg-black/10 px-5 py-3 text-center text-xs font-bold text-white"
              >
                Explore services
              </a>
            </div>
          </div>
        </div>
      </section>

      <section id="services" className="scroll-mt-20 px-5 py-14 sm:px-8 lg:px-12 lg:py-16">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[.2em] text-[#328c48]">
              Farm work
            </p>
            <h2 className="mt-2 text-2xl font-extrabold leading-tight sm:text-3xl">
              Services for the field and harvest.
            </h2>
            <p className="mt-3 text-sm leading-6 text-[#627269]">
              Booking agents can submit requests for these services and follow their progress.
            </p>
          </div>
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {services.map((service) => (
              <article
                key={service.name}
                className="overflow-hidden rounded-xl border border-[#dbe4dc] bg-white"
              >
                <img src={service.image} alt={service.alt} className="h-40 w-full object-cover" />
                <div className="p-4">
                  <h3 className="text-base font-extrabold">{service.name}</h3>
                  <p className="mt-2 text-xs leading-5 text-[#627269]">{service.description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        id="how-it-works"
        className="scroll-mt-20 bg-[#e8f0e7] px-5 py-14 sm:px-8 lg:px-12 lg:py-16"
      >
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[.2em] text-[#328c48]">
              How it works
            </p>
            <h2 className="mt-2 text-2xl font-extrabold leading-tight sm:text-3xl">
              From a service request to completed work.
            </h2>
          </div>
          <ol className="mt-7 grid gap-4 md:grid-cols-3">
            {[
              {
                number: "01",
                title: "Share the farm’s need",
                description:
                  "A farmer shares the service, field location, and preferred date with a booking agent.",
              },
              {
                number: "02",
                title: "Submit and arrange the job",
                description:
                  "The booking agent submits the request. An equipment owner can review it and choose suitable equipment.",
              },
              {
                number: "03",
                title: "Keep up with progress",
                description:
                  "The owner, operator, and booking agent can follow job details and updates in SolarShareX.",
              },
            ].map((step) => (
              <li key={step.number} className="rounded-xl border border-[#c9ddcc] bg-white p-5">
                <span className="text-xs font-extrabold text-[#328c48]">{step.number}</span>
                <h3 className="mt-3 text-base font-extrabold">{step.title}</h3>
                <p className="mt-2 text-xs leading-5 text-[#627269]">{step.description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section
        id="who-its-for"
        className="scroll-mt-20 mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:px-12 lg:py-16"
      >
        <div className="max-w-2xl">
          <p className="text-[11px] font-bold uppercase tracking-[.2em] text-[#328c48]">
            Who it’s for
          </p>
          <h2 className="mt-2 text-2xl font-extrabold leading-tight sm:text-3xl">
            One platform, with a clear role for each person.
          </h2>
        </div>
        <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {audiences.map((audience, index) => (
            <article
              key={audience.name}
              className="rounded-xl border border-[#dbe4dc] bg-white p-5"
            >
              <span className="text-sm font-extrabold text-[#43a153]">0{index + 1}</span>
              <h3 className="mt-3 text-base font-extrabold">{audience.name}</h3>
              <p className="mt-2 text-xs leading-5 text-[#627269]">{audience.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-[#163d2d] px-5 py-12 text-white sm:px-8 lg:px-12">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[.2em] text-[#b8e9a4]">
              Join SolarShareX
            </p>
            <h2 className="mt-2 max-w-xl text-2xl font-extrabold leading-tight sm:text-3xl">
              Bring your farm work and equipment into one place.
            </h2>
          </div>
          <Link
            href="/auth/signup"
            className="shrink-0 rounded-full bg-[#45b95b] px-5 py-3 text-xs font-extrabold text-white"
          >
            Create your account <span className="ml-2">↗</span>
          </Link>
        </div>
      </section>

      <footer className="bg-[#10281e] px-5 py-9 text-xs text-white/70 sm:px-8 lg:px-12">
        <div className="mx-auto grid max-w-7xl gap-7 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <p className="text-base font-extrabold text-white">
              SolarShare<span className="text-[#45b95b]">X</span>
            </p>
            <p className="mt-2 max-w-xs leading-5">
              Farm services, equipment, and people connected around the work.
            </p>
          </div>
          <div>
            <p className="font-bold uppercase tracking-wider text-white">Explore</p>
            <div className="mt-3 space-y-2">
              <a className="block hover:text-white" href="#services">
                Services
              </a>
              <a className="block hover:text-white" href="#how-it-works">
                How it works
              </a>
              <a className="block hover:text-white" href="#who-its-for">
                Who it’s for
              </a>
            </div>
          </div>
          <div>
            <p className="font-bold uppercase tracking-wider text-white">Account</p>
            <div className="mt-3 space-y-2">
              <Link className="block hover:text-white" href="/auth/signup">
                Create an account
              </Link>
              <Link className="block hover:text-white" href="/auth/signin">
                Sign in
              </Link>
            </div>
          </div>
          <div>
            <p className="font-bold uppercase tracking-wider text-white">Questions?</p>
            <a className="mt-3 block text-[#b8e9a4]" href="mailto:hello@solarsharex.com">
              hello@solarsharex.com
            </a>
            <div className="mt-3 space-y-2">
              <Link className="block hover:text-white" href="/terms">
                Terms and Conditions
              </Link>
              <Link className="block hover:text-white" href="/privacy">
                Privacy Policy
              </Link>
            </div>
          </div>
        </div>
        <div className="mx-auto mt-7 flex max-w-7xl flex-col justify-between gap-2 border-t border-white/10 pt-4 sm:flex-row">
          <span>© 2026 SolarShareX</span>
          <span>For the people who grow, prepare, and move food.</span>
        </div>
      </footer>
    </main>
  );
}
