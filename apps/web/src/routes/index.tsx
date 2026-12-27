import { BackdropGlasses } from "@/components/Glasses";
import { Screen } from "@/components/Screen";
import { SiteFooter, SiteHeader } from "@/components/SiteFrame";
import { Waitlist } from "@/components/Waitlist";
import { features, questions } from "@/content/landing";
import { site, testing } from "@/content/site";
import { pageHead } from "@/lib/head";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => pageHead({ path: "/", title: site.title, description: site.description }),
  component: LandingPage,
});

function LandingPage() {
  return (
    <>
      <Hero />
      <main id="main">
        <Features />
        <WatchTogether />
        <Waitlist />
        <Questions />
      </main>
      <SiteFooter />
    </>
  );
}

function Hero() {
  return (
    <div className="stage relative isolate overflow-hidden">
      <SiteHeader />
      <div className="wrap hero-grid">
        <div className="hero-words">
          <h1 className="display hero-title">What to watch next, in focus</h1>
          <p className="mt-7 max-w-[42ch] text-lg text-pretty md:text-xl">
            Stop losing track of your shows. Cinq keeps your cinema queued: it remembers where you
            left off and shows you what's coming next. No account, no subscription.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
            <a href={testing.playStoreUrl ?? "#waitlist"} className="button">
              {testing.playStoreUrl ? "Open Google Play" : "Join the Android beta"}
            </a>
          </div>
        </div>
        <div className="hero-phone">
          <BackdropGlasses className="hero-backdrop" />
          <Screen eager src="/screens/hero.webp" alt="Discover in Cinq, a grid of movie posters" />
        </div>
      </div>
    </div>
  );
}

function Features() {
  const { progress, calendar, discover } = features;
  return (
    <>
      <section className="wrap scene-progress">
        <h2 className="display scene-title">{progress.title}</h2>
        <p className="scene-text text-mist">{progress.text}</p>
        <Screen {...progress.screen} />
      </section>

      <section className="stage overflow-hidden">
        <div className="wrap scene-calendar">
          <Screen {...calendar.screen} />
          <div>
            <h2 className="display scene-title">{calendar.title}</h2>
            <p className="scene-text">{calendar.text}</p>
          </div>
        </div>
      </section>

      <section className="overflow-hidden">
        <div className="wrap scene-discover">
          <div>
            <h2 className="display scene-title">{discover.title}</h2>
            <p className="scene-text text-mist">{discover.text}</p>
          </div>
          <div className="pair">
            <Screen {...discover.screen} />
            <Screen {...discover.second} />
          </div>
        </div>
      </section>
    </>
  );
}

const COMPANY = [
  {
    who: "On your own",
    what: "Watchlists, episodes, the calendar and reminders. No subscription, and no account to make.",
  },
  {
    who: "With friends",
    what: "Coming later: share a watchlist, and fill it with what to watch together.",
  },
  {
    who: "With Trakt",
    what: "Already use it? Bring your lists along, and keep your viewing history in sync.",
  },
];

function WatchTogether() {
  return (
    <section className="stage">
      <div className="wrap py-24 md:py-36">
        <h2 className="display scene-title">Watch alone or together</h2>
        <dl className="mt-14 grid gap-x-12 gap-y-10 md:mt-20 md:grid-cols-3">
          {COMPANY.map(({ who, what }) => (
            <div key={who} className="border-t-4 border-logo pt-5">
              <dt className="display text-2xl">{who}</dt>
              <dd className="mt-3 max-w-[38ch] text-lg text-pretty text-mist">{what}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Questions() {
  return (
    <section className="wrap grid gap-x-16 gap-y-10 py-24 md:grid-cols-2 md:py-32">
      <h2 className="display text-3xl md:text-5xl">Frequently asked questions</h2>
      <div className="divide-y divide-line border-y border-line">
        {questions.map(({ question, answer }) => (
          <details key={question} className="group">
            <summary>{question}</summary>
            <p className="max-w-[60ch] pb-6 text-mist">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
