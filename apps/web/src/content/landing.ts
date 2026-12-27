/** Only what the app does today. Store rules also apply here: no "best", "free" or "new" as a claim. */
export const features = {
  progress: {
    title: "Never lose your place again",
    text: "Cinq remembers where you left off in every show. Mark an episode as watched right from your watchlist, see how many are left, and catch up on any you skipped.",
    screen: {
      src: "/screens/list.webp",
      alt: "A list in Cinq, with the next episode of each show",
    },
  },
  calendar: {
    title: "Know what's coming before it arrives",
    text: "The seasons and movies on your watchlists, in one calendar. Get a reminder on the day it's out, and mute the titles you're less excited about.",
    screen: {
      src: "/screens/calendar.webp",
      alt: "Cinq's calendar of upcoming seasons and movies",
    },
  },
  discover: {
    title: "Find your next favourite thing",
    text: "Browse movies and shows by genre and year, or look up an actor to see their movies and shows. Need something for tonight? Show only movies you can already watch at home.",
    screen: { src: "/screens/discover.webp", alt: "Discover in Cinq, a grid of movie posters" },
    second: {
      src: "/screens/details.webp",
      alt: "A show in Cinq, with its rating, the next episode and its seasons",
    },
  },
} as const;

export const questions = [
  {
    question: "What do I need to get started?",
    answer:
      "An Android phone, a Google account to join the beta, and a free TMDB key. TMDB is where Cinq gets its movies and shows from. Never made a key before? Cinq walks you through it.",
  },
  {
    question: "Do I need a Cinq account?",
    answer: "No, there aren't any. Install Cinq and start your watchlist.",
  },
  {
    question: "Can I bring over my Trakt history?",
    answer:
      "Yes. Connect Trakt to import your lists and viewing history, or import the file you can download from Trakt. Cinq can also keep your viewing history in sync from then on.",
  },
  {
    question: "What if I change phones?",
    answer:
      "Export your watchlists and viewing history to a file, and import it on the new phone. If you sync with Trakt, your viewing history also comes back from there.",
  },
  {
    question: "Is there an iPhone version?",
    answer: "Not yet. Android comes first.",
  },
] as const;
