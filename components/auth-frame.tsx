import Link from "next/link";

export function AuthFrame({
  children,
  mode = "signup",
}: Readonly<{
  children: React.ReactNode;
  mode?: "signup" | "signin" | "onboarding" | "verification";
}>) {
  const copy =
    mode === "signin"
      ? ["Welcome back", "Pick up where your farm left off."]
      : mode === "verification"
        ? ["Verify your email", "One final step before setting up your account."]
        : mode === "onboarding"
          ? ["Make it yours", "Tell us how you’ll use the network."]
          : [
              "Create your SolarShareX account",
              "Access reliable services and keep every job moving.",
            ];
  return (
    <main className="min-h-screen bg-[#e9eee9] px-4 py-5 font-[Montserrat,Arial,sans-serif] sm:px-8 sm:py-10">
      <div className="mx-auto grid min-h-[680px] max-w-6xl overflow-hidden rounded-[26px] bg-[#f7f2e9] shadow-[0_25px_70px_rgba(16,37,29,.14)] lg:grid-cols-[.92fr_1.08fr]">
        <section className="flex flex-col px-7 py-8 sm:px-12 sm:py-10 lg:px-14">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm font-extrabold tracking-tight text-[#173c2b]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#173c2b] text-white">
              S
            </span>
            SolarShare<span className="text-[#43a153]">X</span>
          </Link>
          <div className="my-auto max-w-md py-12">
            <p className="text-xs font-bold uppercase tracking-[.2em] text-[#43a153]">
              Solar-powered farm services
            </p>
            <h1 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight text-[#182821] sm:text-4xl">
              {copy[0]}
            </h1>
            <p className="mt-3 text-sm leading-6 text-[#6b786f]">{copy[1]}</p>
            {children}
          </div>
          <p className="text-xs text-[#7a867d]">
            © 2026 SolarShareX ·{" "}
            <Link
              href={mode === "onboarding" || mode === "verification" ? "/auth/signin" : "/"}
              className="underline"
            >
              {mode === "onboarding" || mode === "verification"
                ? "Back to sign in"
                : "Back to home"}
            </Link>
          </p>
        </section>
        <aside className="relative hidden min-h-[680px] overflow-hidden bg-[#254d39] lg:block">
          <img
            src="https://images.unsplash.com/photo-1500076656116-558758c991c1?auto=format&fit=crop&w=1200&q=90"
            alt="Farmer walking through a green field"
            className="absolute inset-0 h-full w-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0e2d20]/90 via-[#173c2b]/10 to-[#173c2b]/30" />
          <div className="absolute right-8 top-8 rounded-2xl border border-white/20 bg-white/15 px-4 py-3 text-white backdrop-blur-md">
            <p className="text-lg font-extrabold">8K+</p>
            <p className="text-[10px] text-white/75">farmers reached</p>
          </div>
          <div className="absolute bottom-10 left-9 right-9 text-white">
            <p className="max-w-md text-2xl font-extrabold leading-tight">
              “The right service, at the right time, changes what a season can do.”
            </p>
            <p className="mt-5 text-xs font-semibold text-white/75">
              SolarShareX community · built for the people doing the work
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}
