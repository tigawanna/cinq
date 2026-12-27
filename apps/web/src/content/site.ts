export const site = {
  name: "Cinq",
  url: __SITE_URL__,
  title: "Cinq: what to watch next, in focus",
  description:
    "Stop losing track of your shows. Cinq keeps your cinema queued: it remembers where you left off and shows you what's coming next. For Android, with no account and no subscription.",
  /** The store app. Preview and development builds have a suffix and are never listed. */
  packageName: "com.tigawanna.cinq",
  contactEmail: "denniskinuthiawaweru@gmail.com",
} as const;

/**
 * How people get into the test. Each step shows up on the site once its value is filled in.
 * All of these are public, so they can be in the code.
 */
export const testing: {
  /**
   * The Firebase project that keeps the waitlist. Turn Firestore on and deploy `firestore.rules` first.
   * While this is null the site sends people to the tester group, or asks for an email if there is no group.
   */
  waitlistProject: string | null;
  /**
   * The tester group, which has to let anyone on the web see it and join it. This is its About page, because the main page
   * tells people who aren't members yet that they have no permission.
   */
  groupUrl: string | null;
  /** From Play Console, Testing, Closed testing, Testers. It exists once the first test release is published. */
  optInUrl: string | null;
  /** Set this when the app is open to everyone: it replaces the waitlist. */
  playStoreUrl: string | null;
} = {
  waitlistProject: null,
  groupUrl: "https://groups.google.com/g/apptetsers/about",
  optInUrl: null,
  playStoreUrl: null,
};

/** TMDB and Trakt both ask for their sentence, word for word. */
export const credits = {
  tmdb: "This application uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.",
  trakt: "Cinq uses Trakt but is not endorsed or certified by Trakt.",
} as const;
