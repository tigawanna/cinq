import { credits, site } from "@/content/site";

export type LegalDocument = {
  title: string;
  description: string;
  updated: string;
  intro: string;
  /** A string is a paragraph and an array is a list. `[label](address)` is a link. */
  sections: { id: string; heading: string; body: (string | string[])[] }[];
};

const email = `[${site.contactEmail}](mailto:${site.contactEmail})`;
const updated = "31 December 2026";

/** Google Play needs this page, in Play Console and linked in the app. It must match the Data safety form. */
export const privacy: LegalDocument = {
  title: "Privacy policy",
  description: "What Cinq keeps on your phone, what leaves it, and who receives it.",
  updated,
  intro:
    "Cinq keeps your lists and what you watched on your phone. There is no Cinq account. A small Cinq server fetches movie and show data for the app, and keeps nothing about you. This page says what does leave your phone, and why.",
  sections: [
    {
      id: "who",
      heading: "Who this is from",
      body: [
        `This policy is for the Android app Cinq (${site.packageName}) and this website. Cinq is made by an independent developer, [tigawanna](https://github.com/tigawanna). “We” means that developer. For any question about your data, write to ${email}.`,
      ],
    },
    {
      id: "on-your-phone",
      heading: "What stays on your phone",
      body: [
        "This is saved in the app's own storage. We never receive it:",
        [
          "your lists and the movies and shows in them",
          "the episodes and movies you marked as watched, and when",
          "your settings, filters and release alerts",
          "your Trakt sign-in, and your TMDB key if you added one, in the phone's secure storage",
        ],
        "Alerts are planned on the phone itself. If backup is on in your phone's settings, Android may keep a copy of the app's data in your own Google account. The secure storage is not part of that copy. An export file goes only where you choose to save it.",
      ],
    },
    {
      id: "leaves-your-phone",
      heading: "What leaves your phone",
      body: [
        "Every service below also sees your IP address, as with any connection to the internet.",
        [
          "The Cinq server, for movie and show data. Cinq sends what you search for and which titles it needs, and our server asks TMDB for them. We don't log or store these requests. Your IP address is only used for a moment, to limit how many requests one connection can make. The server runs on Cloudflare. See [Cloudflare's privacy policy](https://www.cloudflare.com/privacypolicy/).",
          "TMDB, for images. If you turn off “Use the Cinq server” in Settings, the movie and show data also comes straight from TMDB: Cinq then sends it your TMDB key, what you search for, and which titles it needs. See [TMDB's privacy policy](https://www.themoviedb.org/privacy-policy).",
          "Trakt, only if you connect your account. Cinq reads your lists and history when you import them. If you turn on “Keep in sync”, it also sends what you mark as watched or not watched. See [Trakt's privacy policy](https://trakt.tv/privacy).",
          "Google Firebase Crashlytics, for crash reports: what went wrong in the code, your phone model, Android version, app version, and a random ID for this installation. We use them to fix crashes.",
          "Google Analytics for Firebase, for how the app is used: which screens are opened, phone model, app version, language, country, and a random ID for this installation. The address of a screen contains the number of the title or list that is open. We use it to see what is worth improving, not for ads. See [Google's privacy policy](https://policies.google.com/privacy).",
          "Expo, to check for updates of the app: app version, Android version, and a random ID for this installation. See [Expo's privacy policy](https://expo.dev/privacy).",
        ],
        "All of these connections are encrypted (HTTPS).",
      ],
    },
    {
      id: "never",
      heading: "What we don't do",
      body: [
        "Cinq has no ads. We don't sell your data, and we don't share it with anyone other than the services above. Cinq doesn't ask for your location, contacts, camera or microphone.",
      ],
    },
    {
      id: "website",
      heading: "This website and the beta",
      body: [
        "This website has no analytics and sets no cookies. If you switch between dark and light, only your own browser remembers it. The website is hosted on Google Firebase, which keeps a short log with IP addresses to run and protect the service.",
        "If you ask us to add you to the beta, we get your email address and when you asked. We use it only to invite you to test Cinq and to tell you when it is released. It is kept with Google (in our Firebase project or our mailbox).",
        "If you join the tester group on Google Groups, we can see the email address you join with. Depending on the group's settings, other members may see it too. You can leave the group at any time.",
      ],
    },
    {
      id: "how-long",
      heading: "How long data is kept",
      body: [
        [
          "On your phone: until you remove it, clear the app's data or uninstall Cinq.",
          "Crash reports: Google deletes them after 90 days.",
          "Usage data: Google deletes it after at most 14 months.",
          "Beta requests: until you ask us to remove you, or until three months after Cinq is released to everyone.",
          "Trakt: what was sent there stays in your Trakt account until you delete it there.",
        ],
        "[How to delete your data](/data-deletion)",
      ],
    },
    {
      id: "rights",
      heading: "Your choices",
      body: [
        `You can use Cinq without Trakt, turn alerts off, and export or delete everything in the app yourself. You can ask us for a copy of what we have about you, to correct it, or to delete it: write to ${email}. We answer within 30 days. Crash and usage data have no name or email address in them, so we usually can't tell which are yours.`,
      ],
    },
    {
      id: "children",
      heading: "Children",
      body: [
        `Cinq is not made for children under 13, and we don't knowingly collect data about them. If you think a child gave us their email address, write to ${email} and we will delete it.`,
      ],
    },
    {
      id: "changes",
      heading: "Changes",
      body: [
        "When Cinq starts to handle data in another way, we change this page and its date before that version is released.",
      ],
    },
  ],
};

/** Play Console asks for this address in the Data safety form. It is required once the app offers accounts. */
export const dataDeletion: LegalDocument = {
  title: "Delete your data",
  description: "How to delete what Cinq keeps on your phone, and what we or others have about you.",
  updated,
  intro:
    "Cinq has no accounts, so there is no account to delete. Nearly everything is on your phone, and you can delete it there yourself.",
  sections: [
    {
      id: "phone",
      heading: "On your phone",
      body: [
        "Uninstall Cinq, or open Android's Settings, Apps, Cinq, Storage, and choose “Clear data”. This deletes your lists, what you watched, your settings, your Trakt sign-in and any TMDB key you added. It can't be undone, so export your lists first in Cinq's Settings if you may want them back.",
        "Do you use Android backup? Then a copy may also be in your Google account. You can delete it in the Google Drive app, under Backups.",
      ],
    },
    {
      id: "ask-us",
      heading: "What we have",
      body: [
        `Write to ${email} with the subject “Delete my data”, from the address you want removed. We delete your beta request and remove you from the tester group within 30 days, and tell you when it is done. You don't need the app for this.`,
        "Crash reports are deleted after 90 days and usage data after at most 14 months. They have no name or email address in them. Uninstalling Cinq stops both.",
      ],
    },
    {
      id: "trakt",
      heading: "On Trakt",
      body: [
        "Did you keep Cinq in sync with Trakt? What was sent is in your Trakt account. Disconnect Cinq in its Settings under Trakt, and delete your history on [trakt.tv](https://trakt.tv) if you want that gone too.",
      ],
    },
  ],
};

export const terms: LegalDocument = {
  title: "Terms of use",
  description: "The terms for using Cinq and testing it before its release.",
  updated,
  intro: "By installing Cinq or joining the beta you agree to these terms.",
  sections: [
    {
      id: "app",
      heading: "What Cinq is",
      body: [
        "Cinq helps you keep track of movies and shows. It doesn't stream or download them. You may use it for yourself, for free. Features can change or disappear.",
      ],
    },
    {
      id: "testing",
      heading: "Test versions",
      body: [
        "Asking to join the beta doesn't guarantee an invitation. Test versions are unfinished: they can crash or lose data. Export your lists now and then, because the copy on your phone may be the only one.",
      ],
    },
    {
      id: "others",
      heading: "TMDB and Trakt",
      body: [
        `${credits.tmdb} ${credits.trakt}`,
        "Their own terms apply when you use your own TMDB key or your Trakt account in Cinq. Posters, images and titles belong to their owners.",
      ],
    },
    {
      id: "fair-use",
      heading: "What you may not do",
      body: [
        "Don't use Cinq to break the law, to overload TMDB, Trakt or our server, or to get at data that isn't yours.",
      ],
    },
    {
      id: "no-warranty",
      heading: "No guarantee",
      body: [
        "Cinq comes as it is. Release dates come from TMDB and can be wrong, and alerts can arrive late. As far as the law allows, we are not liable for damage that comes from using Cinq. Rights that the law gives you as a consumer stay as they are.",
      ],
    },
    {
      id: "contact",
      heading: "Changes and contact",
      body: [`When these terms change, the date at the top changes too. Questions: ${email}.`],
    },
  ],
};
