import { Glasses } from "@/components/Glasses";
import { credits, site, testing } from "@/content/site";
import { Link, useRouterState } from "@tanstack/react-router";
import { TigawannaCredit } from "@tigawanna/credit";
import { creditProfile } from "@tigawanna/credit/html";

/** See lib/lights.ts. */
function LightsToggle() {
  return (
    <button
      type="button"
      data-lights
      className="lights"
      aria-label="Switch between dark and light"
      title="Dark or light"
    >
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" />
      </svg>
    </button>
  );
}

export function SiteHeader() {
  return (
    <header className="wrap flex items-center justify-between py-5">
      <Link to="/" className="flex items-center gap-3 no-underline">
        <Glasses className="w-10 text-logo" />
        <span className="display text-xl">{site.name}</span>
      </Link>
      <div className="flex items-center gap-4 sm:gap-7">
        <LightsToggle />
        {testing.playStoreUrl ? (
          <a href={testing.playStoreUrl} className="font-semibold">
            Google Play
          </a>
        ) : (
          <Link to="/" hash="waitlist" className="font-semibold">
            Join the beta
          </Link>
        )}
      </div>
    </header>
  );
}

/** 404.html has no scripts (see routes/__root.tsx), so the badge could not open there. It gets a link. */
function MadeBy() {
  const isStatic = useRouterState({ select: (state) => state.location.pathname === "/404" });
  if (!isStatic) return <TigawannaCredit position="inline" />;
  return (
    <a href={creditProfile.links.website} className="text-sm">
      Built with ❤️ by {creditProfile.brand}
    </a>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-ground">
      {/* Where the name comes from: the bright letters spell it. */}
      <p className="wrap display queued">
        <span className="sr-only">Cinq: cinema, queued</span>
        <span aria-hidden="true">
          <b>Cin</b>ema, <b>q</b>ueued
        </span>
      </p>
      <div className="wrap grid gap-10 py-12 md:grid-cols-[1fr_auto]">
        <div className="max-w-[60ch] space-y-3 text-sm text-mist">
          <p>{credits.tmdb}</p>
          <p>{credits.trakt}</p>
          <p>Google Play is a trademark of Google LLC.</p>
        </div>
        <nav aria-label="Legal and contact" className="flex flex-col gap-2 text-sm">
          <Link to="/privacy">Privacy policy</Link>
          <Link to="/terms">Terms of use</Link>
          <Link to="/data-deletion">Delete your data</Link>
          <a href={`mailto:${site.contactEmail}`}>Contact</a>
        </nav>
      </div>
      <div className="wrap flex justify-center pb-10">
        <MadeBy />
      </div>
    </footer>
  );
}
