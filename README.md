# forfriendsake.com

The website for [ForFriendSake](https://apps.apple.com/app/id6757169962), an iPhone app for friend groups: make a squad, pin a real place, check in when you get there, and climb the leaderboard.

![Singapore at night, drawn in dots of light, with a circle around Maxwell Food Centre. Text: Points for showing up.](assets/og.png)

It's plain HTML, CSS and JavaScript, served by Cloudflare Pages from `main` (project `forfriendsake`). There is no build step and no library, so **a push to `main` is live within a minute or two**. Pushes to other branches get a preview address of their own.

```bash
python3 -m http.server 8000   # then open localhost:8000
```

## The idea

The home page is central Singapore at night, drawn from its real streets and buildings. It tells the story of one hangout, from Tuesday to Friday, and anyone can tap the city to move the plan. Two rules hold on every page:

1. **A light is somebody who is there. An outline is somebody who said they would come.** Jo is an outline until the very end, on the home page and in the row of pictures.
2. **Colour belongs to people.** Everything else is black and white.

Words never lie on the bare city. Anything written over it goes inside `.plain`, which brings a patch of plain page along (`site.css`).

The 250 metre circle is drawn to scale, because that is how far check-in reaches in the app. The site never promises points for a check-in: they are worked out after the hangout ends.

## Where things are

| Path | What it is |
|---|---|
| `index.html`, `city.js` | The home page, and the city behind it |
| `join/` | What an invite link opens: `/join/?code=ABCD2345` shows the code and the way to the app |
| `organisers.html`, `turnout.js` | For teams and clubs, with the map of who turned up |
| `founding-squad.html` | Joining the Founding Squad. With the link from the welcome email, it's the page for sending ideas |
| `confirm.html`, `unsubscribe.html` | The other pages the emails link to |
| `confirmed.html` | Where people land after confirming their email for the app. Firebase Hosting sends them here (`hosting` in the app repo's `firebase.json`) |
| `community.js` | Calls the Founding Squad Cloud Functions. Their source is in the app repo, in `functions/community/` |
| `support.html`, `privacy.html`, `404.html` | Help, the privacy policy, and the page for wrong addresses |
| `site.css`, `site.js`, `theme.js` | Shared styles, the header and theme switch, and the theme before anything is drawn |
| `assets/city.bin` | The streets, shoreline and towers (see below) |
| `assets/city-dark.webp`, `assets/city-light.webp` | Still pictures for browsers without WebGL or JavaScript |
| `assets/walk/` | The App Store screenshots for iPhone, 690 × 1500. They are one panorama of Marina Bay cut into eight, so they stand side by side without a gap. The full size is in the app repo, in `docs/aso/appstore/` |
| `privacy/`, `support/` | Redirects from old addresses |
| `.well-known/apple-app-site-association` | Lets iOS open invite links straight in the app, from the first version that asks for them (`feature/core-loop` in the app repo) |

Browsers ask for a newer file on every visit, so a change shows up at once. The `?v=5` on `site.css`, `site.js` and `community.js` is from the time on GitHub Pages and does no harm.

## Addresses

The site is `www.forfriendsake.com`, a CNAME at Porkbun to `forfriendsake.pages.dev`. Cloudflare sends `/support.html` on to `/support`, so old links and the ones in emails keep working.

`forfriendsake.com` without `www` goes to Firebase Hosting (project `forfriendsake-6b5d0`), which sends it on to `www` with the rest of the address kept. It has done that since 27 December 2026. Before, it was GitHub Pages.

GitHub Pages no longer answers for either address, and `CNAME` is a leftover from then. `threat-brief`, `shell-street` and `vocabrawl` are on GitHub Pages in repos of their own and have nothing to do with this one.

## Keeping it safe

- Every page has a Content-Security-Policy that names exactly what it may load. Most pages can only use their own files. Only `founding-squad.html` may load anything from another company (Cloudflare Turnstile, the spam check).
- `_headers` holds what only works as a header: always HTTPS (HSTS), no framing by other sites, and no guessing of file types.
- No scripts or styles are written into the pages, and no script turns text into HTML. If a change needs either, change the design and not the policy.
- The consent sentence on the signup form must match `CONSENT_VERSION` in `functions/community/core.js`. Change both together.
- To report a security problem, see [`security.txt`](https://www.forfriendsake.com/.well-known/security.txt).

## The city

`assets/city.bin` holds 5,800 street lines, 1,750 towers and 620 street names as varints: a count, then zigzag steps in metres from the point before. `readCity` in `city.js` reads it. The middle of the map is 1.2868° N, 103.8520° E.

It is made from [OpenStreetMap](https://www.openstreetmap.org/copyright) data, © OpenStreetMap contributors, by way of [OpenFreeMap](https://openfreemap.org) and [OpenMapTiles](https://www.openmaptiles.org). `assets/city.bin` is available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).

The lettering is [National Park](https://github.com/benhoepner/National-Park), under the SIL Open Font License (`assets/fonts/OFL.txt`).

Contact: support@forfriendsake.com · © 2026 Gurumanie Singh Dhiman
