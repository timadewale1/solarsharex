import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  ClipboardList,
  Cog,
  Droplets,
  Leaf,
  MapPin,
  Sprout,
  Sun,
  Truck,
  Wheat,
} from "lucide-react";

export const metadata: Metadata = {
  title: "SolarShareX | Farm services, equipment and operators",
  description:
    "Connect farmers and booking agents with equipment owners and operators for irrigation, threshing, milling and haulage.",
};

const services = [
  {
    name: "Irrigation",
    description: "Arrange pumping services for the field that needs water.",
    icon: Droplets,
  },
  {
    name: "Threshing",
    description: "Coordinate equipment and operators when grain is ready.",
    icon: Wheat,
  },
  {
    name: "Milling",
    description: "Keep processing plans and the people involved in view.",
    icon: Cog,
  },
  {
    name: "Haulage",
    description: "Organize transport for produce and farm materials.",
    icon: Truck,
  },
];

const roles = [
  {
    name: "Farmers",
    title: "Arrange the work your field needs.",
    description:
      "Share the service, field location and preferred date with a booking agent. Your request carries the details needed to find suitable equipment.",
    icon: Sprout,
  },
  {
    name: "Booking agents",
    title: "Keep farmer needs and jobs organized.",
    description:
      "Manage farmer records, submit service requests and follow progress. See the final estimated price once an owner claims the job, before work begins.",
    icon: ClipboardList,
  },
  {
    name: "Asset owners",
    title: "Put nearby equipment to work.",
    description:
      "Review requests near your equipment, choose a suitable asset and coordinate the operator assigned to the job.",
    icon: Building2,
  },
  {
    name: "Operators",
    title: "Know what the assigned job needs.",
    description:
      "Review equipment invitations and assigned jobs, then update work status when the job is complete.",
    icon: Cog,
  },
];

const steps = [
  {
    number: "01",
    title: "Start with the farm's need",
    description:
      "A booking agent records the service, field location, preferred date and other job details.",
  },
  {
    number: "02",
    title: "Choose suitable equipment",
    description:
      "Owners review eligible nearby requests and claim the work with the right equipment. The booking agent sees the job total before the operator arrives.",
  },
  {
    number: "03",
    title: "Complete the work together",
    description:
      "The operator updates the job when work is done. The booking agent can review completion before proceeding with payment.",
  },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-[#f7f6ef] text-[#17352a]">
      <header className="sticky top-0 z-50 border-b border-[#e1e4d8] bg-[#fbfaf5]/95 backdrop-blur">
        <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-8 lg:px-12">
          <Link
            href="/"
            aria-label="SolarShareX home"
            className="flex shrink-0 items-center gap-2.5"
          >
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#153c30] text-[#d3eb91]">
              <Sun aria-hidden="true" size={20} strokeWidth={1.8} />
            </span>
            <span className="text-[15px] font-extrabold tracking-[-0.04em] text-[#17352a] sm:text-base">
              SolarShare<span className="text-[#4d8b50]">X</span>
            </span>
          </Link>

          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-7 text-[13px] font-semibold text-[#55675d] lg:flex"
          >
            <a className="transition-colors hover:text-[#17352a]" href="#services">
              Services
            </a>
            <a className="transition-colors hover:text-[#17352a]" href="#roles">
              For your role
            </a>
            <a className="transition-colors hover:text-[#17352a]" href="#impact">
              Sustainability
            </a>
            <a className="transition-colors hover:text-[#17352a]" href="#how-it-works">
              How it works
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <Link
              href="/auth/signin"
              className="inline-flex min-h-11 items-center rounded-full px-3 py-2.5 text-xs font-bold text-[#264b3a] transition-colors hover:bg-[#edf0e5] sm:px-4 sm:text-sm"
            >
              Sign in
            </Link>
            <Link
              href="/auth/signup"
              aria-label="Create an account"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#1d533c] px-3.5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#286b49] sm:px-5 sm:text-sm"
            >
              <span className="sm:hidden">Join</span>
              <span className="hidden sm:inline">Create an account</span>
              <ArrowUpRight aria-hidden="true" size={15} strokeWidth={2.2} />
            </Link>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden bg-[#edf0e4]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-36 -top-40 h-[28rem] w-[28rem] rounded-full border border-[#d6deca]"
        />
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:px-12 lg:py-[76px]">
          <div className="relative z-10">
            <p className="inline-flex items-center gap-2 rounded-full border border-[#cbd8c3] bg-white/70 px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#376346] sm:text-[11px]">
              <span className="h-2 w-2 rounded-full bg-[#85a94b]" />
              Farm services, connected
            </p>
            <h1 className="mt-6 max-w-2xl text-[2.65rem] font-semibold leading-[1.06] tracking-[-0.055em] text-[#15372b] sm:text-6xl lg:text-[4.35rem]">
              Keep farm work moving with the right people and equipment.
            </h1>
            <p className="mt-6 max-w-xl text-[15px] leading-7 text-[#52675a] sm:text-base sm:leading-8">
              SolarShareX connects farmers and booking agents with equipment owners and operators
              for irrigation, threshing, milling and haulage. Requests and job updates have a shared
              place from the first need through completed work.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href="/auth/signup"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1d533c] px-6 py-3.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(29,83,60,0.18)] transition-all hover:-translate-y-0.5 hover:bg-[#286b49] motion-reduce:transform-none motion-reduce:transition-none"
              >
                Create an account
                <ArrowRight aria-hidden="true" size={17} />
              </Link>
              <Link
                href="/auth/signin"
                className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-3.5 text-sm font-bold text-[#315844] transition-colors hover:bg-white/70"
              >
                Already with us? Sign in
                <ArrowUpRight aria-hidden="true" size={15} />
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#d7dfd0] pt-5 text-xs font-semibold text-[#617166]">
              <span className="inline-flex items-center gap-1.5">
                <MapPin aria-hidden="true" size={14} className="text-[#64834e]" />
                Built around local farm needs
              </span>
              <span className="hidden h-1 w-1 rounded-full bg-[#aab7a4] sm:block" />
              <span>Irrigation · threshing · milling · haulage</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[560px] lg:max-w-none">
            <div
              aria-hidden="true"
              className="absolute -right-4 -top-4 h-24 w-24 rounded-full bg-[#d6e5ad] sm:-right-6 sm:-top-6 sm:h-32 sm:w-32"
            />
            <div className="relative min-h-[330px] overflow-hidden rounded-[1.75rem] bg-[#8c9f79] shadow-[0_24px_70px_rgba(23,53,42,0.18)] sm:min-h-[420px] sm:rounded-[2rem]">
              <img
                src="https://images.unsplash.com/photo-1530507629858-e4977d30e9e0?auto=format&fit=crop&w=1400&q=88"
                alt="A farmer working among green crops"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#102c21]/75 via-[#102c21]/5 to-[#102c21]/10" />
              <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full border border-white/40 bg-white/90 px-3.5 py-2 text-[11px] font-bold text-[#214634] shadow-lg backdrop-blur sm:left-7 sm:top-7">
                <Sun aria-hidden="true" size={15} className="text-[#9a8b3e]" />A network for the
                whole season
              </div>
              <div className="absolute inset-x-4 bottom-4 rounded-2xl border border-white/40 bg-[#fbfaf4]/95 p-4 shadow-xl backdrop-blur sm:inset-x-7 sm:bottom-7 sm:p-5">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#78866d]">
                  One shared service network
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {["Farmers", "Booking agents", "Asset owners", "Operators"].map((name) => (
                    <span
                      key={name}
                      className="rounded-lg bg-[#edf1e6] px-2.5 py-2 text-center text-[10px] font-bold text-[#34523f] sm:text-[11px]"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="services" className="scroll-mt-24 px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.19em] text-[#66814d] sm:text-[11px]">
                Services for the season
              </p>
              <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.04em] text-[#17382b] sm:text-4xl">
                From getting water to moving harvest.
              </h2>
            </div>
            <p className="max-w-md text-sm leading-6 text-[#657368]">
              Bring the service, equipment and people needed for each job into one coordinated
              request.
            </p>
          </div>

          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {services.map((service) => {
              const Icon = service.icon;
              return (
                <article
                  key={service.name}
                  className="group rounded-2xl border border-[#e2e5d9] bg-white p-5 transition-all hover:-translate-y-1 hover:border-[#c7d4be] hover:shadow-[0_14px_38px_rgba(23,53,42,0.08)] motion-reduce:transform-none motion-reduce:transition-none sm:p-6"
                >
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#edf2e8] text-[#35634a] transition-colors group-hover:bg-[#dfeacc]">
                    <Icon aria-hidden="true" size={21} strokeWidth={1.8} />
                  </span>
                  <h3 className="mt-5 text-base font-bold tracking-[-0.02em] text-[#203e30]">
                    {service.name}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[#68766b]">{service.description}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section id="roles" className="scroll-mt-24 bg-white px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.19em] text-[#66814d] sm:text-[11px]">
              Made for the people behind the work
            </p>
            <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.04em] text-[#17382b] sm:text-4xl">
              Everyone has a clear part to play.
            </h2>
            <p className="mt-4 text-sm leading-6 text-[#657368] sm:text-base">
              Each role gets the information it needs to move a farm service forward.
            </p>
          </div>

          <div className="mt-9 grid gap-4 md:grid-cols-2">
            {roles.map((role, index) => {
              const Icon = role.icon;
              return (
                <article
                  key={role.name}
                  className="relative overflow-hidden rounded-2xl border border-[#e5e8de] bg-[#fbfaf6] p-6 sm:p-7"
                >
                  <span
                    aria-hidden="true"
                    className="absolute right-5 top-4 text-5xl font-semibold tracking-[-0.06em] text-[#edf0e8]"
                  >
                    0{index + 1}
                  </span>
                  <div className="relative">
                    <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#e6eddd] text-[#35634a]">
                      <Icon aria-hidden="true" size={21} strokeWidth={1.8} />
                    </span>
                    <p className="mt-5 text-[10px] font-extrabold uppercase tracking-[0.17em] text-[#738367]">
                      {role.name}
                    </p>
                    <h3 className="mt-2 max-w-md text-xl font-bold leading-snug tracking-[-0.035em] text-[#1d3c2d]">
                      {role.title}
                    </h3>
                    <p className="mt-3 max-w-xl text-sm leading-6 text-[#66746a]">
                      {role.description}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section
        id="impact"
        className="scroll-mt-24 bg-[#153b2f] px-5 py-16 text-white sm:px-8 sm:py-20 lg:px-12"
      >
        <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-16">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-[0.17em] text-[#d3e6ab] sm:text-[11px]">
              <Leaf aria-hidden="true" size={14} />
              Sustainability in practice
            </p>
            <h2 className="mt-5 max-w-xl text-3xl font-semibold leading-tight tracking-[-0.045em] sm:text-4xl">
              Give shared solar equipment more chances to serve.
            </h2>
            <p className="mt-5 max-w-xl text-sm leading-7 text-white/75 sm:text-base">
              SolarShareX helps connect farm-service demand with equipment owners and operators.
              Shared access can help existing assets serve more farms. Where solar-powered equipment
              replaces diesel-powered work, it can also reduce on-site fuel use.
            </p>
            <p className="mt-4 max-w-xl text-xs leading-6 text-white/55">
              Environmental impact depends on the equipment, the job and the energy source it
              replaces.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <article className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 sm:p-6">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#dceab7] text-[#244b35]">
                <Sun aria-hidden="true" size={21} strokeWidth={1.8} />
              </span>
              <h3 className="mt-5 text-base font-bold text-white">Solar where it fits</h3>
              <p className="mt-2 text-sm leading-6 text-white/65">
                Help farms find services that use solar-powered equipment when it is available.
              </p>
            </article>
            <article className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 sm:col-span-1 sm:mt-8 sm:p-6">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#dceab7] text-[#244b35]">
                <Leaf aria-hidden="true" size={21} strokeWidth={1.8} />
              </span>
              <h3 className="mt-5 text-base font-bold text-white">More value from shared assets</h3>
              <p className="mt-2 text-sm leading-6 text-white/65">
                Connect equipment owners with nearby requests so existing machines can serve
                multiple farms.
              </p>
            </article>
            <div className="rounded-2xl border border-[#d3e6ab]/20 bg-[#d3e6ab]/10 p-5 sm:col-span-2 sm:p-6">
              <p className="text-sm font-bold text-[#e2efc5]">Impact depends on what changes</p>
              <p className="mt-2 text-sm leading-6 text-white/65">
                The environmental benefit depends on which equipment and energy source each job
                replaces.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-24 px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.19em] text-[#66814d] sm:text-[11px]">
              A shared route from request to completion
            </p>
            <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.04em] text-[#17382b] sm:text-4xl">
              Everyone can see what needs to happen next.
            </h2>
          </div>
          <ol className="mt-9 grid gap-4 md:grid-cols-3">
            {steps.map((step) => (
              <li
                key={step.number}
                className="rounded-2xl border border-[#e1e5d9] bg-white p-6 sm:p-7"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#e8efdf] text-xs font-extrabold text-[#416849]">
                  {step.number}
                </span>
                <h3 className="mt-5 text-lg font-bold tracking-[-0.025em] text-[#1d3c2d]">
                  {step.title}
                </h3>
                <p className="mt-3 text-sm leading-6 text-[#66746a]">{step.description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="px-5 pb-16 sm:px-8 sm:pb-20 lg:px-12">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 overflow-hidden rounded-[1.75rem] bg-[#e7edda] p-7 sm:p-10 lg:flex-row lg:items-center lg:justify-between lg:p-12">
          <div className="max-w-2xl">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#66814d] sm:text-[11px]">
              Bring your part of the network
            </p>
            <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.045em] text-[#17382b] sm:text-4xl">
              Put the next farm service in motion.
            </h2>
            <p className="mt-3 text-sm leading-6 text-[#5f7063]">
              Create an account to connect with the people and equipment behind the work.
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
            <Link
              href="/auth/signup"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1d533c] px-6 py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#286b49]"
            >
              Create an account
              <ArrowRight aria-hidden="true" size={17} />
            </Link>
            <Link
              href="/auth/signin"
              className="inline-flex items-center justify-center rounded-full border border-[#b8c8b1] bg-white/65 px-6 py-3.5 text-sm font-bold text-[#315844] transition-colors hover:bg-white"
            >
              Sign in
            </Link>
          </div>
        </div>
      </section>

      <footer className="bg-[#102c22] px-5 py-9 text-white/65 sm:px-8 lg:px-12">
        <div className="mx-auto grid max-w-7xl gap-8 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-base font-extrabold text-white"
            >
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/10 text-[#d3eb91]">
                <Sun aria-hidden="true" size={17} />
              </span>
              SolarShare<span className="text-[#c6e18f]">X</span>
            </Link>
            <p className="mt-3 max-w-xs text-xs leading-5">
              Farm services, equipment and people connected around the work.
            </p>
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-white">
              Explore
            </p>
            <div className="mt-3 space-y-2 text-xs">
              <a className="block transition-colors hover:text-white" href="#services">
                Services
              </a>
              <a className="block transition-colors hover:text-white" href="#roles">
                Who it is for
              </a>
              <a className="block transition-colors hover:text-white" href="#impact">
                Sustainability
              </a>
            </div>
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-white">
              Account
            </p>
            <div className="mt-3 space-y-2 text-xs">
              <Link className="block transition-colors hover:text-white" href="/auth/signup">
                Create an account
              </Link>
              <Link className="block transition-colors hover:text-white" href="/auth/signin">
                Sign in
              </Link>
            </div>
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-white">
              Legal
            </p>
            <div className="mt-3 space-y-2 text-xs">
              <Link className="block transition-colors hover:text-white" href="/terms">
                Terms and Conditions
              </Link>
              <Link className="block transition-colors hover:text-white" href="/privacy">
                Privacy Policy
              </Link>
            </div>
          </div>
        </div>
        <div className="mx-auto mt-8 flex max-w-7xl flex-col justify-between gap-2 border-t border-white/10 pt-4 text-[11px] sm:flex-row">
          <span>© 2026 SolarShareX</span>
          <span>For the people who grow, equip and operate.</span>
        </div>
      </footer>
    </main>
  );
}
