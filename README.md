# lazer! web

![lazer! web, a browser rhythm game](docs/images/showcase/banner.jpg)

**[Play online](https://xmocloud.github.io/Osu-Lazer-web/)** | [Source code on GitHub](https://github.com/XMoCloud/Osu-Lazer-web)

**lazer! web** is a fan-made recreation of **osu!standard** that runs in the browser, with an interface modelled on **osu!lazer**. You play real community beatmaps, download more songs in-game, change skins and keep your scores, all without installing anything. It works on desktop and on phones and tablets.

> [!IMPORTANT]
> **This is an unofficial project. It is not related to, affiliated with or endorsed by osu! or ppy Pty Ltd.** osu! and the osu! logo are trademarks of ppy Pty Ltd. lazer! web is free, non-commercial and made as a tribute, not a replacement.

## Play the real osu!

If you enjoy this, the real game is far better: it's free, with a huge library of beatmaps, online rankings, multiplayer and four game modes.

- **[Download osu!](https://osu.ppy.sh/home/download)** for desktop and mobile
- **[Support osu!](https://osu.ppy.sh/home/support)** with osu!supporter to help the developers keep it running
- Visit **[osu.ppy.sh](https://osu.ppy.sh)** and see the open-source client at **[ppy/osu](https://github.com/ppy/osu)**

## About the project

lazer! web started as a **learning project for Reboot01 in Bahrain**, built for the *make-your-game* assignment. The brief was to make a game in the browser with **HTML, CSS and vanilla JavaScript only**: no frameworks and no Canvas. Everything you see, including gameplay, is drawn with **DOM elements and SVG**. I later came back to it to polish it for **The Reboot Showroom**, and kept going.

**31 starter mapsets | In-game beatmap and skin downloads | .osz and .osk imports | Touch controls | Saved local scores**

[Get started](#get-started) | [What's new](#whats-new) | [Phones and tablets](#phones-and-tablets) | [Controls](#controls) | [Under the hood](#under-the-hood) | [Credits](#credits-and-licences)

![The main menu with the lazer! logo, the menu buttons and a beatmap background](docs/images/showcase/main-menu.jpg)

## Get started

Open **[lazer! web](https://xmocloud.github.io/Osu-Lazer-web/)** and click (or tap) anywhere to start. The game is hosted on **GitHub Pages**, so there is nothing to install or build. Use a current browser with Web Audio, IndexedDB, SVG and `DecompressionStream('deflate-raw')` support.

New to osu!? Choose **Play the osu! tutorial** on the main menu. It opens **new beginnings**, the original tutorial map, with its storyboard instructions and voice samples. The 31 starter mapsets download in the background, tutorial first, and you can play installed maps while the rest arrive. A notification shows the download progress and lets you pause or retry missing maps.

## What's new

- **lazer! branding.** A new logo in lazer's style, with a matching favicon and icons.
- **Triangles intro and outro.** The *welcome to lazer!* intro is rebuilt in HTML, CSS and SVG instead of a video, and stays in sync with the intro music. Exiting plays the *see ya* outro.
- **Toolbar.** Ruleset tabs, a clock that switches between modes when clicked, a volume bar on the music button and the player card, laid out like lazer's toolbar.
- **Settings.** A lazer-style settings panel with a section sidebar, search and a skin preview.
- **Mouse parallax.** The main menu and song selection backgrounds drift slightly against the cursor, including while side panels are open.
- **Smooth scrolling** in song selection, settings, notifications and the listings.
- **Skinned HUD.** Skins now change the score, accuracy and combo numbers, the health bar and the key overlay. The key overlay can be turned off in settings.
- **Touch support.** Tap circles, hold sliders, spin spinners with your finger and pause with a *hold for menu* button. See [Phones and tablets](#phones-and-tablets).
- **Safari support** for hit sounds, which now ship as `.wav` as well as `.ogg`.

## Gameplay

Hit circles as their approach rings close in, hold and follow sliders, and spin spinners. Your timing decides each judgement, and consecutive hits build your combo. Score, accuracy, combo and health update as you play, with hit sounds and judgements for feedback. Breaks, pausing, retrying and failing all work as in osu!, and beatmap backgrounds, videos and storyboards give each song its atmosphere.

![Gameplay with approach circles, a slider and a 489 combo](docs/images/showcase/gameplay.jpg)

Press `Esc` (or hold the button in the bottom-right corner on touch screens) to pause. The pause menu shows your retry count, song progress and accuracy.

## Song selection

Song selection shows the cover art, coloured difficulty rows, star ratings, BPM and map statistics, with your local scores on the left. Search your library, filter by star rating, sort by artist, title, date and more, or press **Random** when you can't decide. The arrow keys move between songs and difficulties.

![Song selection with a mapset's difficulties expanded and a saved local score](docs/images/showcase/song-selection.jpg)

## Beatmap listing and imports

Open the **beatmap listing** from the toolbar or the **Browse** menu to search for songs, preview them and download them straight into your library. Filters cover map status and whether to include video, and downloads show their progress and can be cancelled or retried. Public mirrors supply the files, with fallbacks when one fails.

Already have maps? **Import** reads **.osz** archives and adds their osu!standard difficulties. Installed maps are saved in **IndexedDB**, so they are still there on your next visit.

![The beatmap listing showing search results for Camellia](docs/images/showcase/beatmap-listing.jpg)

## Skins

The **skin listing** has about 450 community osu! skins with previews. Search by name or author, sort by popularity, name, author or newest, and download one with a click. Only the gameplay files are fetched, so a 70 MB skin usually arrives as a few megabytes. You can also **import .osk** files. The default skin is **FREEDOM DiVE (BTMC)**.

As in osu!lazer, a skin changes gameplay and leaves the interface alone. That covers hit circles, approach circles, numbers, sliders, spinners, follow points, judgements, the cursor and its trail, the HUD (score, accuracy, combo, health bar and key overlay) and the skin's hit sounds. Combo colours come from the beatmap or from the skin, depending on **Settings → Gameplay → Beatmap colours**.

![The skin listing with previews of community skins](docs/images/showcase/skin-listing.jpg)

## Settings

Settings are grouped into **Input**, **Cursor**, **Gameplay**, **Skin** and **Audio**, with a search box at the top. You can change your hit keys, disable mouse buttons, adjust cursor size, sensitivity and trail, set background dim, toggle storyboards, video, snaking sliders and the key overlay, and pick or import skins.

**Settings → Audio** sets music, hit sounds and other effects separately from 0 to 100%. Music defaults to 15%, hit sounds and effects to 30%. **Restore defaults** resets everything.

## Results and local scores

Finishing a map shows your grade, score, accuracy, maximum combo and hit breakdown on a results card, and the accuracy ring fills in as it appears. Earlier plays are listed by score, and every score stays in your browser between visits.

## Phones and tablets

lazer! web plays on touch screens. The touch controls follow osu!lazer's own:

- **Tap** a circle to hit it.
- **Hold** a slider and follow the ball with your finger.
- **Spin** by holding anywhere and moving your finger around the spinner.
- **Two-finger tapping**: once your first finger has moved, it keeps control of the cursor, and taps with a second finger count as alternate hits without moving it.
- **Hold for menu**: hold the round button in the bottom-right corner to pause.

The game plays in **landscape**. On a phone held upright it asks you to rotate the device, and the interface scales down so the full layout fits a phone screen. For a fullscreen, landscape-locked experience, use **Add to Home screen** (or **Install app**) from your browser's menu.

## Controls

| Action | Mouse and keyboard | Touch |
| --- | --- | --- |
| Aim | Move the mouse or pen | Touch the screen |
| Hit a circle / hold a slider | `Z` or `X`, or left/right mouse button | Tap / hold |
| Spin | Hold a hit key or mouse button and move around the spinner | Hold and move your finger around |
| Pause / resume | `Esc` | Hold the button in the bottom-right corner |
| Switch mapsets | Left / right arrow in song selection | Tap a mapset |
| Switch difficulties | Up / down arrow in song selection | Tap a difficulty |
| Start the selected difficulty | `Enter` | Tap the selected difficulty again, or **Play** |
| Master volume | Scroll up / down on the main menu | **Settings → Audio** |

Hit keys and mouse-button input can be changed in **Settings → Input**. Custom cursor sensitivity uses Pointer Lock after a start click; `Esc` releases it and pauses the game.

## Under the hood

A rhythm game makes small timing errors obvious. Music, input, hit sounds and animations all need to agree on where the song is, even after a pause or retry, so gameplay timing follows the audio clock.

Drawing with page elements instead of Canvas also makes performance a real challenge. The engine keeps only a moving window of hit objects on the page rather than creating a whole map at once, and sliders are SVG paths covering linear, Bézier and perfect-circle curves.

| Part | How it works |
| --- | --- |
| Gameplay rendering | DOM elements and SVG for circles, sliders, spinners and feedback; skin tints are pre-baked once while a map loads, and slider bodies are masked SVG strokes |
| Intro | The triangles intro is DOM and SVG animation timed against the intro track, with audio latency compensation |
| Skins | A bundled catalogue snapshot and HTTP Range downloads of only the gameplay files from each .osk, stored in IndexedDB |
| Audio | Web Audio for playback, fades, hit sounds and the spectrum analyser behind the menu visualizer |
| Beatmap imports | Client-side ZIP extraction and parsing of `.osu` data, music and artwork |
| Local library | IndexedDB stores maps, metadata and scores |
| Touch input | Pointer events mapped the way osu!lazer's touch input mapper does it, with a position-tracking finger and extra fingers for alternate hits |
| Loading | A service worker (`sw.js`) caches videos, music, sounds and textures after the first visit; code stays network-first so updates show up immediately |
| Navigation | The menus, loading screen, gameplay and results all live in `index.html`, and the engine loads on demand |

Only **osu!standard** is playable; the other ruleset tabs are part of the recreated toolbar. Video playback depends on the archive and your browser's codecs. The tutorial's storyboard is fully supported, other storyboards partly. Maps and scores are stored per browser.

## Project structure

```
index.html            single page: menus, song select, gameplay and results
manifest.webmanifest  home-screen install: fullscreen, landscape
styles/               base, interface, effects, song select, settings, toolbar, gameplay, results, overlays, intro, transitions
src/app/              session flow, settings, volume, device scaling and touch detection
src/audio/            menu and preview music, the logo visualizer
src/library/          IndexedDB store, .osz unzip and parsing, beatmap mirrors, starter maps, skins library
src/ui/               intro, main menu, toolbar, overlays, song select filters, listings, results, parallax, smooth scroll
src/game/             gameplay engine: beatmap parser, player, input, audio, slider renderer, storyboard, HUD, pause menus
assets/, sfx/, hitsounds/, music/, fonts/   images, interface sounds, hit sounds, menu music, Quicksand
tests/                regression and browser tests
data/skins.json       skin catalogue snapshot from o!rdr
```

The dependency-free regression suite runs with:

```sh
node --test tests/regressions.mjs
```

## Credits and licences

**This project would not exist without [osu!](https://osu.ppy.sh) by [ppy](https://github.com/ppy).** lazer! web is a love letter to **osu!lazer**: its look, motion and sounds are recreated from the open-source client. It's free and made for fun, so please [download the real game](https://osu.ppy.sh/home/download) and [support the developers](https://osu.ppy.sh/home/support).

- **Interface sounds and textures** (`sfx/`, `assets/lazer/`, `assets/legacy/`): from [ppy/osu-resources](https://github.com/ppy/osu-resources), © ppy Pty Ltd, licensed [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Used unmodified, non-commercially.
- **Animations, easings, layout values and touch input logic**: ported to vanilla JS from [ppy/osu](https://github.com/ppy/osu) (MIT, © ppy Pty Ltd).
- **Grade badges** (`assets/grades/`): from [ppy/osu-web](https://github.com/ppy/osu-web) (GNU AGPL v3, © ppy Pty Ltd and contributors). `GradeWhite-*` keep only the white letter shape. Licence text: [LICENSES/osu-web-AGPL-3.0.txt](LICENSES/osu-web-AGPL-3.0.txt).
- **Skin catalogue, previews and downloads**: courtesy of [o!rdr](https://ordr.issou.best). Skins belong to their authors and are downloaded on request; this repository only stores the catalogue list.
- **Some parsing, curve maths and audio foundations**: adapted from [webosu](https://github.com/111116/webosu) by 111116.
- **Some menu motion timings**: adapted from [wosu](https://github.com/Mostlime12195/wosu) (MIT, © 2015 Drew DeVault, [LICENSES/wosu-MIT.txt](LICENSES/wosu-MIT.txt)).
- **Font**: [Quicksand](https://fonts.google.com/specimen/Quicksand) (SIL OFL). Torus, lazer's font, is used only if it's installed on your device; it is not included here.
- **Beatmaps, music and backgrounds** belong to their mappers and artists and are downloaded from community mirrors; nothing is redistributed by this repository.

osu! and the osu! logo are trademarks of ppy Pty Ltd. lazer! web is an unofficial fan project, made as a Reboot01 learning project, and is not affiliated with or endorsed by ppy.
