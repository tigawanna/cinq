# Cinq on Google Play

What Play Console asks for, and where it is. Rules checked on 26 December 2026.

| Play Console asks for                                | Answer                                                                                                    |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Privacy policy                                       | `/privacy` on the website. Also linked in the app, in Settings, About |
| Data deletion (in the Data safety form)              | `/data-deletion`. Required once the app offers accounts, good to have now                                 |
| Icon, 512 x 512                                      | [icon-512.png](icon-512.png)                                                                              |
| Feature graphic, 1024 x 500, no alpha                | [feature-graphic.png](feature-graphic.png)                                                                |
| Phone screenshots, 2 to 8. At least 4 to be promoted | `phone-*.png`, 1080 x 1920                                                                                |
| Tablet and Chromebook screenshots, at least 4        | `tablet-*.png`, 1920 x 1080 |
| Foldable screenshots, 3 to 8                         | `foldable-*.png`: 1 and 5 are 1:1, 2 and 4 are 4:3, 3 and 6 are 10:16. Google wants one of each |
| Ads                                                  | No                                                                                                        |
| Sign-in details for the reviewer                     | None: no account, and movies and shows come from our server                                                |
| Target audience                                      | 13 and older                                                                                              |
| Content rating                                       | A form in Play Console                                                                                    |

Terms of use (`/terms`) are not required.

The icon, feature graphic and phone images come from the project "cinq" in Assets Toolbox, Screenshot Studio. Change them
there and export again. The tablet and foldable ones are plain screenshots of the emulators Resizable and Pixel 9 Pro
Fold, in the dark theme and the Cinq colour, with `adb shell wm size` for the exact shape. Google asks for no "best",
"new", "free" or "install now" in them.

The tablet and foldable images with titles are in [designed](designed/): six for tablets and Chromebooks, 1920 x 1080, and
two for each foldable shape. They come from the same Assets Toolbox project, which has a strip for each size.

## Data safety form

Must say the same as the privacy policy.

| Data                     | Collected                       | Why                | Service               |
| ------------------------ | ------------------------------- | ------------------ | --------------------- |
| App interactions         | yes                             | Analytics          | Firebase Analytics    |
| Crash logs, diagnostics  | yes                             | Analytics (fixing) | Firebase Crashlytics  |
| Device or other IDs      | yes                             | Analytics          | Firebase installation |
| In-app search history    | to our server and TMDB, not kept| App functionality  | Cloudflare, TMDB      |
| Lists, watched, settings | no: they stay on the phone      |                    |                       |
| What was watched         | to Trakt, if the person asks it | App functionality  | Trakt                 |

- Encrypted on the way: yes. People can ask for deletion: yes.
- Advertising ID: **no**. Firebase Analytics adds the permissions, and `app.config.ts` takes them out again.

## Store text

**Short description** (80 characters at most)

> Your shows and movies in lists, the next episode, and what comes out when.

**Full description**

> Cinq keeps your shows and movies in lists, remembers the episode you're on, and tells you when the next one is out.
>
> • See the next episode of every show, and how many are left
> • Tick episodes off from the list
> • A calendar of upcoming seasons and movies, month by month
> • Release alerts, with a mute for each title
> • Discover by genre, year, actor and release, and see what is in theatres or out on digital
> • Import your lists and history from Trakt, and keep what you watched in sync
>
> There is no account to make. Your lists are on your phone, work offline, and can be exported to a file.
>
> Movies and shows come from TMDB. You need no key, but you can use your own in Settings.
>
> This application uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB. Cinq uses Trakt but is not endorsed or certified by Trakt.

## Letting testers in

1. In the settings of the tester group (groups.google.com/g/apptetsers), let anyone on the web see the group and join it,
   and let only managers see the members. Google has no way to add people to such a group from a website, so testers join
   it themselves. Its address is the invite link.
2. In Play Console, Testing, Closed testing, Testers: choose Google Groups and fill in the address of the group.
3. Once the first test release is published, put the link from Play Console in `testing.optInUrl` in
   [site.ts](../../apps/web/src/content/site.ts). The site then shows both steps.

A personal developer account made after 13 November 2023 needs 12 testers who stay in for 14 days before the app can go to
production.

### The waitlist form

It is off, and the site links to the tester group instead. To turn the form on:

1. In the Firebase console of `cinq-8ecc6`, create the Firestore database.
2. `firebase deploy --only firestore:rules`
3. Set `testing.waitlistProject` to `"cinq-8ecc6"` in site.ts, and deploy the site.

The addresses are then in the collection `waitlist` in the console. The [rules](../../firestore.rules) let anyone add an
address once, and nobody read them.

Sources: [images](https://support.google.com/googleplay/android-developer/answer/9866151),
[privacy policy](https://support.google.com/googleplay/android-developer/answer/10144311),
[deletion](https://support.google.com/googleplay/android-developer/answer/13327111),
[app content](https://support.google.com/googleplay/android-developer/answer/9859455),
[testing](https://support.google.com/googleplay/android-developer/answer/9845334),
[12 testers](https://support.google.com/googleplay/android-developer/answer/14151465).
