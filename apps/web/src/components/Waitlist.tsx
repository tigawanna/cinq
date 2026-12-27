import { BackdropGlasses } from "@/components/Glasses";
import { site, testing } from "@/content/site";
import { joinWaitlist } from "@/lib/waitlist";
import { Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";

const mailto = `mailto:${site.contactEmail}?subject=${encodeURIComponent("Cinq beta")}&body=${encodeURIComponent("I'd like to test Cinq. The Google account on my Android phone is: ")}`;

function PrivacyNote() {
  return (
    <p className="text-sm">
      We only use your address to invite you and to tell you when Cinq is released.{" "}
      <Link to="/privacy" hash="website">
        Privacy policy
      </Link>
    </p>
  );
}

function WaitlistForm({ project }: { project: string }) {
  const [state, setState] = useState<"idle" | "sending" | "joined" | "failed">("idle");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    // People don't see this field, but bots fill it in.
    if (data.get("website")) return setState("joined");
    setState("sending");
    try {
      await joinWaitlist(project, data.get("email") as string);
      setState("joined");
    } catch {
      setState("failed");
    }
  }

  if (state === "joined") {
    return (
      <p role="status" className="display text-2xl md:text-3xl">
        You're on the list. We'll write when there is a place for you.
      </p>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <label htmlFor="email" className="block font-semibold">
        The Google account on your Android phone
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          id="email"
          name="email"
          type="email"
          required
          maxLength={254}
          pattern="[^@\s]+@[^@\s]+\.[^@\s]+"
          title="An email address, such as you@gmail.com"
          autoComplete="email"
          placeholder="you@gmail.com"
          className="field"
        />
        <input
          name="website"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          className="hidden"
        />
        <button type="submit" disabled={state === "sending"} className="button button-dark">
          {state === "sending" ? "Joining…" : "Join the Android beta"}
        </button>
      </div>
      {state === "failed" ? (
        <p role="alert" className="font-semibold">
          That didn't work, and you're not on the list yet. Try again, or{" "}
          <a href={mailto}>send us an email</a>.
        </p>
      ) : null}
      <PrivacyNote />
    </form>
  );
}

/** Google Play only lets members of the group into the test. A website can't add them, so they join it themselves. */
function JoinGroup({ groupUrl }: { groupUrl: string }) {
  return (
    <div>
      <a href={groupUrl} className="button button-dark">
        Join the Android beta
      </a>
      <div className="mt-9 space-y-4 border-t border-white/35 pt-6">
        <h3 className="font-bold">How it works</h3>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            The button opens our Google Group. Sign in with the Google account on your Android
            phone, and choose “Join group”.
          </li>
          <li>
            {testing.optInUrl ? (
              <>
                <a href={testing.optInUrl}>Become a tester on Google Play</a>, and install Cinq.
              </>
            ) : (
              "When the beta opens, we send the Google Play link to the group."
            )}
          </li>
          <li>Cinq helps you make a free TMDB key, which it needs to show you movies and shows.</li>
        </ol>
        <p className="text-sm">
          Can't join? <a href={mailto}>Send us an email</a>. We see the address you join with.{" "}
          <Link to="/privacy" hash="website">
            Privacy policy
          </Link>
        </p>
      </div>
    </div>
  );
}

function AskByEmail() {
  return (
    <div className="space-y-4">
      <a href={mailto} className="button button-dark">
        Ask for an invite by email
      </a>
      <p>
        Tell us which Google account is on your Android phone. Google Play needs it to let you in.
      </p>
      <PrivacyNote />
    </div>
  );
}

export function Waitlist() {
  const { playStoreUrl, waitlistProject, groupUrl } = testing;
  return (
    <section
      id="waitlist"
      className="relative isolate scroll-mt-0 overflow-hidden bg-red text-white"
    >
      <BackdropGlasses className="beta-backdrop" />
      <div className="wrap grid items-center gap-x-16 gap-y-10 py-24 md:grid-cols-[1.35fr_1fr] md:py-40">
        <div>
          <h2 className="display scene-title">
            {playStoreUrl ? "Cinq is on Google Play" : "Help shape Cinq before it launches"}
          </h2>
          {playStoreUrl ? null : (
            <p className="mt-6 max-w-[44ch] text-lg">
              Be among the first to use Cinq on Android. Try it for two weeks, then tell us what
              works, what doesn't, and what you'd love to see next.
            </p>
          )}
        </div>
        <div>
          {playStoreUrl ? (
            <a href={playStoreUrl} className="button button-dark">
              Open Google Play
            </a>
          ) : waitlistProject ? (
            <div className="space-y-10">
              <WaitlistForm project={waitlistProject} />
              {groupUrl ? <JoinGroup groupUrl={groupUrl} /> : null}
            </div>
          ) : groupUrl ? (
            <JoinGroup groupUrl={groupUrl} />
          ) : (
            <AskByEmail />
          )}
        </div>
      </div>
    </section>
  );
}
