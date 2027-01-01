For the longest time, I built Expo apps without ever thinking about rotation. A new Expo project is locked to portrait. The screen never turns, so a whole family of problems never shows up.

![Homer Simpson's Back Fat Meme ](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/q6xw2vvveqpjlx3ixqo6.png)

Native Android developers don't get off that easily. When you rotate the device, Android by default throws the current screen away and builds it again. That's called a *configuration change*, and any state you didn't save goes with it. If you've been around Jetpack Compose, you'll also have heard of *recomposition*: Compose redrawing the UI because something it depends on changed, like the size of the screen. It's a deep topic, and how an app handles it can make or break the experience.

With Expo we have it a bit easier. An Expo app tells Android not to restart the screen when it rotates, and our state lives in JavaScript, so it survives. What doesn't survive is the layout. Everything on the screen suddenly has a new width, and that's where things get ugly.

## Why care now?

Plenty of apps are locked to portrait, and nobody minds. You turn your tablet, nothing happens, and some people actually prefer it that way.

But with all the foldables out there, and now Googlebooks, Google is getting serious about apps that work in every shape and orientation. [From April 2027](https://developer.android.com/blog/posts/google-play-adaptive-quality-standards), an app that doesn't meet the basic quality bar for foldables can't be published or updated on Google Play. That bar includes filling the screen, and keeping things like your scroll position when the device is rotated, folded or resized.

Locking your app to portrait won't get you out of it either. On large screens, Android 16 already ignores the lock for apps that target it, and [Android 17 removes the opt-out](https://developer.android.com/about/versions/17/changes/ff-restrictions-ignored).

So this is a good time to get ahead of it. And if you're here because you left it to the last minute, hopefully this saves you a few evenings.

## First, let the app rotate

This is the easy part. In `app.json`, change `orientation` from `portrait` to `default`:

```json
{
  "expo": {
    "orientation": "default",
    "ios": {
      "supportsTablet": true
    }
  }
}
```

This is a native setting, so reloading the JavaScript isn't enough. You need a new build:

```bash
npx expo prebuild --clean
npx expo run:android
```

`--clean` deletes your `android` and `ios` folders and generates them again. If you've changed anything in there by hand, edit the native projects yourself instead.

## Then, let your lists grow

Now turn the device, and you'll probably find a list that was never meant to be this wide.

On the web you'd reach for flexbox or grid, add a few breakpoints, and get more columns as the page gets wider. You can do the same here:

```tsx
const { width } = useWindowDimensions();
const columns = Math.max(2, Math.floor(width / 180));
```

That gives you the right layout before the turn and the right layout after it. The part to watch out for is what happens **in between**, while the app is still redrawing.

Rotation isn't the only thing that gets you there. Unfolding a phone, going into split screen and resizing a window all do the same. So it pays to build defensively, and make sure the app still looks decent while it catches up.

That in-between moment is what the rest of this article is about.

## What it looked like in my app

I'm building Cinq, an app for keeping track of movies and shows. On a phone it was fine. Then I let it rotate, plugged in a tablet, turned it on its side, and watched the poster grid fall apart: stretched rows, grey cards, then everything popping back in.

The stack is Expo 58, React Native 0.88 with the new architecture, and Expo Router. I tested on an Android 14 tablet with a modest 1280×800 screen.

![A slow-motion turn with the old list: the rows keep their old size, go grey, then fade in](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/r8lujlxl6i7jj5hh21jm.gif)

*Where I started, slowed down four times. This clip ran development code, so the real app was faster. The steps were the same.*

## Problem 1: the list started over

![Four frames: three posters on the left of a wide screen, then five grey cards, then the posters fading in](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/1xs8eql32z9ga6a1ndqe.png)

A `FlatList` can't change `numColumns` while it is mounted. The usual fix is to put the column count in its `key`:

```tsx
<FlatList key={`${columns}`} numColumns={columns} />
```

That works by throwing the whole list away. Every poster is mounted again, loads again and fades in again. You see it as a flash of grey.

FlashList 2 changes its columns without a new key, and the grey was gone. But with its default settings, my place in the list drifted with every turn:

![The same list at the start, after two turns and after three turns, each time showing different movies](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/6x1gyri1rffjz2fpoib0.png)

I settled on [Legend List](https://github.com/LegendApp/legend-list). It keeps the cards it already has when the number of columns changes. I still had to restore the scroll position myself: remember the title at the top, and scroll back to its row after the turn. Every row has the same height, worked out in advance, so that lands in the right place without measuring anything.

## Problem 2: Android is faster than your JavaScript

With the grey cards gone, I could see what they had been hiding:

![Three posters stretched to fill a landscape screen, then the correct grid of five](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/orukqiswbdlef86zubx7.png)

![Going upright, five tiny posters per row with large gaps between the rows](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/b6r6xw3q7jechj7mm69w.png)

Those middle frames are the old layout at the new width. When the screen turns, Android lays out the existing views again straight away. Your JavaScript only hears about it a few frames later, and then still has to render the new columns. In that gap, three columns get stretched across a landscape screen.

**No React state can fix that gap, because none of your code runs in it.** `useWindowDimensions`, `onLayout` and reanimated all find out too late.

## What didn't work: animating it

My first idea was to scale the cards smoothly from the old size to the new one.

![The grid shrinks into the top left corner for a moment, then jumps to full size](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/b882lf9ogizarabobbba.png)

The animation always began after the stretched frames had been shown. Instead of hiding the jump, I had added another one.

## What worked: hide it, using layout alone

Then I noticed what Google Keep does when you rotate it. It hides the notes for a moment, then shows them in the new layout. If Google does that, so can I.

The catch is that the cover has to be there in the very first frame, before any JavaScript runs. So it has to come from the layout engine. The trick is a view that takes up no room at the width you know, and gets some as soon as the width changes.

Getting wider is the easy one. Fill the row with the last known width, and let the cover take what is left:

```tsx
<View style={{ position: "absolute", inset: 0, flexDirection: "row", overflow: "hidden" }}>
  <View style={{ width: lastWidth + 2, flexShrink: 0 }} />
  <View style={{ flex: 1 }}>
    {/* The space left over is small, so the cover is many times wider. */}
    <View style={{ position: "absolute", top: 0, bottom: 0, right: 0, width: "5000%", backgroundColor }} />
  </View>
</View>
```

Normally the second view is 0 wide, and 5000% of nothing is nothing. Turn the tablet and it covers the list in the same frame.

Getting narrower needs a way to turn width into height. A square does that:

```tsx
<View style={{ position: "absolute", top: 0, left: 0, right: 0, height: lastWidth - 2 }}>
  <View style={{ width: "100%", aspectRatio: 1, flexShrink: 0 }} />
  <View style={{ flex: 1 }}>
    <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "5000%", backgroundColor }} />
  </View>
</View>
```

At the old width, the square fills the column and leaves nothing. When the list gets narrower, the square shrinks, space appears below it, and the cover fills the screen. The parent clips whatever sticks out.

Once JavaScript catches up, a normal view takes over, waits for the list to be in place, and fades out.

## Don't blank the whole page

Then I added a sidebar for landscape. It flickered during a turn, so I covered the whole page.

![A full page of posters, then an empty dark screen, then the page fading back in](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/rolpell93n1wx9s9u0xl.png)

*Filmed on an emulator, which is slower than the tablet.*

Technically there was no flicker. It felt worse. When everything disappears, you lose track of where you are, and half a second is suddenly very noticeable. When only the list had been hidden, the search bar and heading stayed put, and I had hardly minded.

So I made two changes:

1. **The list shows placeholder cards instead of nothing.** They sit in a wrapping row with a minimum width, so the layout engine works out the number of columns too.
2. **The sidebar moves by layout alone.** It is always mounted next to the page. The page claims the width of the upright screen first, and the sidebar gets what is left, up to its maximum.

```tsx
<View style={{ flex: 1, flexDirection: "row" }}>
  <View style={{ flexBasis: 0, flexGrow: 1000, flexShrink: 0, maxWidth: 88, overflow: "hidden" }}>
    <Sidebar />
  </View>
  <View style={{ flexBasis: shortSide + 8, flexGrow: 1, flexShrink: 1 }}>{page}</View>
</View>
```

Upright there is nothing left, so the sidebar has no width. In landscape it is there in the first frame.

## Making the wait shorter

The placeholders still stayed up for 0.35 to 0.68 seconds. The reason was off screen: every tab I had opened was rendering its new layout as well.

Expo Router can wrap hidden tabs in React's `Activity`, so they wait until the visible one is done:

```tsx
<Tabs activityEnabled>
```

That brought it down to between 0.22 and 0.33 seconds.

It has one side effect to know about. React stops the effects of a hidden tab, and a hidden list has no size. If I turned the tablet while on another tab, the movie grid was back at the top when I returned. The fix was to ignore scroll events while hidden, and restore the position when the tab opens again.

## The result

![A slow-motion turn with the new version: the header stays, placeholder cards appear, and the posters fade in](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/1qyqwy0a1d905we2wosp.gif)

*The finished version, also slowed down four times. This one runs release code.*

![Upright, then placeholders with the sidebar already in place, then the full landscape grid](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/4a21uvtbkno08eu59kuw.png)

![Landscape, then placeholders with the tab bar at the bottom, then the upright grid](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/4f5dj2a1w237t0c7grhi.png)

It isn't instant. On a slow tablet it never will be. But nothing stretches, nothing jumps, and you are still looking at the same movies.

## How I tested it: give your agent a device

I didn't do all of that filming and measuring by hand. I plugged in the tablet and pointed Claude Code at it. Any device or emulator that shows up in `adb devices` will do. It can scroll, tap, rotate, record the screen and go through the frames, and it already knew which commands to run:

```bash
# Turn off auto-rotate, then turn to landscape (0 is upright)
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1

# Fling a list, record the screen, and count slow frames
adb shell input swipe 640 600 640 200 120
adb shell screenrecord --time-limit 15 /sdcard/turn.mp4
adb shell dumpsys gfxinfo your.app.id
```

Give it a slow device if you have one. That's where the lag shows. And use one without anything important on it, because it really does tap on things.

Then ask it to benchmark. Should you use FlashList 2 or Legend List? You can go by other people's opinions, but they're probably not building what you're building. I had each list flung the same way on my tablet, three rounds each:

| List | Janky frames | When turning |
| --- | --- | --- |
| FlatList | 1–5%, then one round at 65% | Every poster went grey and reloaded |
| FlashList 2, default settings | 2–3% | My place drifted |
| Legend List, plus my own scroll fix | 2–5% | Kept its cards and my place |

If I had only looked at scrolling, I'd have picked FlashList. For this app, keeping your place mattered more. It's a small test on one tablet, so don't take my numbers as the answer either. Run your own.

That's how I plan to build from now on: don't assume, have it checked, then decide.

## What I'd tell myself at the start

- **Turn rotation on early.** It's one line in `app.json`, and it shows you which screens need work while there is still time.
- **Film it and step through the frames.** I was guessing until I recorded the screen with `adb shell screenrecord`. The worst frames are gone in a fraction of a second.
- **Test with release code.** Development mode makes everything slower and hides which problems are real. `npx expo start --no-dev --minify` is enough.
- **Know which side of the gap you are on.** Anything that must be right in the first frame has to be layout. Everything else can be React.
- **Hide as little as possible.** Keep the header and navigation still, and people keep their bearings.
- **Use a cheap device.** On a fast phone I might never have noticed.
- **Benchmark before you choose.** The smoothest list in my test wasn't the right one for this app.

## But isn't React Native dead?

If you came here to ask that, this part is for you.

It's a fair question after the last few months. In September 2026, [Shopify announced](https://shopify.engineering/back-to-native) that it's moving its apps from React Native to Swift and Kotlin. Not because React Native is slow. In their own words: "React Native apps can be fast. Ours are." What changed is that AI agents made it much cheaper for them to build every app twice.

Then in November, Discord said it's [rewriting its apps in Rust](https://www.infoq.com/news/2026/11/discord-rust-rewrite-gpui-zed/), leaving both Electron and React Native. They want faster loading and lower memory use. But look at what they're building: one shared Rust core, with native views on top for mobile and a cross-platform Rust UI framework for desktop. They swapped the engine and kept the idea. Sharing code between platforms is still worth a lot to them.

So two big companies left React Native, and they went in two different directions. That doesn't tell me the framework is dead. It tells me they had specific problems, and the people and money to solve them.

Most teams don't. A rewrite means hiring or retraining people, having them learn the old system, and rebuilding it while the current app still needs work. Small companies are still hiring for React Native, and they often want one person who can cover the web, the backend and the mobile app. If you already know React, Expo fits right into that.

Apps also live and die by the attention you give them. Even when an agent writes the code, someone still has to test it, review it and look after it. You can pay for that attention twice, or you can pay for it once.

If you're starting from scratch and need every bit of performance, going native might be the right call. My app is mostly CRUD. People want the right information, in a layout that works on their screen. If it ever runs into the kind of problems Discord has, I can move then. Until that day, Expo is a good tool for this job.

---

The code is in the [Cinq repository](https://github.com/tigawanna/cinq), and the app is entering closed testing soon. [Learn more about it here](https://cinq.tigawanna.vip).

*Movie posters and data come from [TMDB](https://www.themoviedb.org). Cinq uses the TMDB API but is not endorsed or certified by TMDB.*
