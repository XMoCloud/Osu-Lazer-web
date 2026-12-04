# lazer-web

**[Play online](https://xmocloud.github.io/Osu-Lazer-web/)** | [Source code on GitHub](https://github.com/XMoCloud/Osu-Lazer-web)

**osu!** is a rhythm game where you click circles to the beat of songs you like. Its standard mode also includes sliders that you hold and follow, and spinners that you move around. Community-made levels, called **beatmaps**, determine the patterns and timing for each song, with different difficulties to choose from.

This project recreates **osu!standard in the browser**, with an interface inspired by **osu!lazer**. You can play real community beatmaps, download more songs in-game, and keep track of your scores.

> **lazer-web is an unofficial fan project.** It is not affiliated with or endorsed by ppy Pty Ltd. osu! and the osu! logo are trademarks of ppy Pty Ltd. If you enjoy this, please play the real game at **[osu.ppy.sh](https://osu.ppy.sh)**.

I originally built this for **Reboot01's Make Your Game project in Bahrain**. About a year later, I returned to improve it for **The Reboot Showroom**, from helping new players get started to making the menus move with the music.

The game runs on **HTML, CSS and vanilla JavaScript**, with a custom **DOM/SVG renderer**. No JavaScript framework or Canvas is used.

![The main menu with its pink osu! logo, radial music visualizer and tutorial shortcut](docs/images/showcase/main-menu.png)

**31 starter mapsets | In-game downloads | Real .osz imports | Saved local scores**

[Get started](#get-started) | [Controls](#controls) | [Under the hood](#under-the-hood) | [Credits](#credits)

## Get started

Open **[lazer-web](https://xmocloud.github.io/Osu-Lazer-web/)** and click to start. The game is hosted on **GitHub Pages**; there is nothing to install or build to play. Use a current desktop browser with Web Audio, IndexedDB, SVG and `DecompressionStream('deflate-raw')` support.

New to osu!? Click **Play the osu! tutorial** on the main menu. It opens **new beginnings**, the original tutorial map, with storyboard instructions and voice samples. The 31 starter mapsets download in the background, with the tutorial first; you can play installed maps while the rest arrive. A persistent box at the top right shows how many maps have downloaded and confirms when the full pack is ready. You can pause downloads or retry missing maps directly from this box. Existing players also receive any new default maps they haven't installed yet.

The project is available at **[XMoCloud/Osu-Lazer-web](https://github.com/XMoCloud/Osu-Lazer-web)**.

## Gameplay

Hit circles as their approach rings meet them, hold and follow sliders, and spin through spinners. Your timing determines the judgment for each hit, while consecutive successful hits build your combo.

Score, accuracy, combo and health update as you play, with hit sounds and judgments giving immediate feedback. Pause, resume, retry, breaks and fail states are all part of the game loop. Beatmap artwork and supported background videos give each song its own atmosphere.

![Gameplay showing a 431 combo, hit judgments, sliders, approach circles and live accuracy](docs/images/showcase/gameplay.png)

## Beatmap browser and imports

Open **Browse** to search by song or artist, preview the music, and download a map straight into your library. Artwork, mapper names, map status and difficulty indicators help you choose. Category filters and sorting let you explore further, and downloads show progress, support cancellation, and can be retried.

Already have maps? **Import** reads original **.osz archives** and adds their playable osu!standard difficulties. The browser extracts the map data, audio and backgrounds for you. No osu! account or separate game installation is required.

![The in-game browser showing a BABYMETAL search with artwork, previews and download buttons](docs/images/showcase/beatmap-browser.png)

Installed maps are saved in **IndexedDB**, so you don't have to import them on every visit. Ordinary starter maps skip video to reduce download time; the tutorial keeps its full archive. Browse downloads request full archives. Public mirrors supply the files, with fallbacks when a provider fails.

## Song selection

Song selection brings together cover art, coloured difficulty rows, star ratings, BPM and map statistics. Search your library, switch difficulties, or choose **Random** when you can't decide.

Arrow-key navigation keeps the selected difficulty in view, including in long mapsets. Switching songs uses short audio fades, and the music player's previous/next controls follow the map selection.

![Song selection with coloured difficulties, beatmap statistics and a saved local score](docs/images/showcase/song-selection.png)

## Results and local scores

Finish a map to see your grade, score, accuracy, maximum combo and hit breakdown on an artwork-backed results card. The accuracy ring fills according to your performance, and earlier local plays appear alongside it, ordered by score.

You can compare previous attempts, retry the map, or return to the library for another song. Scores stay in your browser between visits.

![An S-grade result for Battle Against a True Hero with an accuracy ring and hit counts](docs/images/showcase/results.png)

## Skins

Open the **skin listing** from the toolbar brush icon, or from **Settings → Skin**, to browse about 450 community osu! skins with in-game previews. Search by name or author, sort by popularity, name, author or newest, and preview any skin full size. **Download** fetches only the parts the game uses, so a 70 MB skin usually arrives as a few megabytes. **Use** switches to it straight away. You can also **Import .osk** files from your computer. The default skin is **FREEDOM DiVE (BTMC)**: it downloads in the background on your first visit and can't be deleted.

Like osu!lazer, a skin changes the gameplay elements and leaves the interface alone. That covers hit circles, approach circles, the number font, slider bodies, borders, balls and follow circles, reverse arrows, spinners (both osu! spinner styles), follow points, hit judgements, the cursor and its trail, and the skin's hitsounds. Combo colours come from the beatmap or from the skin's `skin.ini`, depending on **Settings → Gameplay → Beatmap colours**. Skins are tinted without Canvas: each texture is pre-coloured once while the map loads, so gameplay only draws cached images.

**Settings → Gameplay** also holds **Beatmap colours** (off by default, so skins keep their own colours), the background dim (85% by default), storyboard and background-video toggles (both off by default; the tutorial always shows its own), snaking sliders, and the cursor trail quality (High, Low or Off for slower devices).

## Main menu and music

The logo pulses with the music, the radial visualizer reacts to the audio, and the triangle background shifts through colours. Buttons stretch, tilt and bounce on hover, with animated transitions into song selection and gameplay.

The toolbar music player offers playback, seeking and shuffle. Scrolling on the main menu opens the master volume dial, which controls music only and defaults to 15%. Your setting is remembered for menu music, previews and gameplay tracks; hit sounds default to 30%, while menu sounds and other effects default to 30%.

**Settings ? Audio** lets you adjust music, hit sounds and other effects independently from 0?100%. Changes take effect immediately and are saved between visits. The music slider stays linked to the main-menu volume dial. **Restore defaults** returns audio to 15% music, 30% hit sounds and 30% effects, along with the other settings. Settings also save your hit keys, mouse-button preference, cursor size and sensitivity. The notification bell collects messages and running downloads, with new notifications appearing below the toolbar.

![The expanded main menu with settings, play, import, browse and exit controls around the logo](docs/images/showcase/menu-controls.png)

## Controls

| Action | Default control |
| --- | --- |
| Aim | Move the mouse or pen |
| Hit a circle / hold a slider | `Z` or `X`, or left/right mouse button |
| Spin | Hold a hit key or mouse button and move around the spinner |
| Pause / resume | `Esc` |
| Switch mapsets | Left / right arrow in song selection |
| Switch difficulties | Up / down arrow in song selection |
| Start the selected difficulty | `Enter` |
| Master volume | Scroll up / down on the main menu |

Open **Settings** from the gear button to change hit keys or disable mouse-button input. Custom cursor sensitivity uses Pointer Lock after a start click; `Esc` releases capture and pauses the game.

## Under the hood

A rhythm game makes small timing errors obvious. Music, input judgments, hit sounds and object animations need to agree on where the song is, even after a pause or retry. Gameplay timing follows the audio clock to keep those pieces aligned.

Rendering through page elements also makes performance a practical challenge. The engine keeps a moving window of active hit objects, rather than creating every object in a map at once. Sliders use SVG paths, including linear, Bezier and perfect-circle curves.

| Part | How it works |
| --- | --- |
| Gameplay rendering | DOM elements and SVG for circles, sliders, spinners and feedback; skin tints are pre-baked SVG images, slider bodies are masked SVG strokes |
| Skins | A bundled catalogue snapshot, HTTP Range downloads of only the gameplay files from each .osk, stored in IndexedDB |
| Audio | Native Web Audio for playback, gain fades, hit sounds and spectrum analysis |
| Beatmap imports | Client-side ZIP extraction and parsing of `.osu` data, music and artwork |
| Local library | IndexedDB stores maps, metadata and scores |
| Menu visualizer | An SVG path reused across five radial passes, driven by an audio analyser |
| Loading | A service worker (`sw.js`) preloads videos, music, sounds and textures in the background on the first visit, then serves them from cache; code stays network-first so deploys show up immediately |
| Navigation | Menu, loading, gameplay and results share `index.html`; the engine loads on demand |

The project supports **osu!standard**. Gameplay video depends on the archive and browser codec support; the tutorial's storyboard and voice samples are supported, while arbitrary third-party storyboards have partial support. Maps and scores are stored per browser and site origin.

## Project structure

```
index.html            single page: menus, song select, gameplay and results
styles/               base, interface, effects, song select list, gameplay, results, overlays, transitions
src/app/              session flow (menu ↔ song select ↔ gameplay), settings, volume
src/audio/            menu/preview music and the logo visualizer
src/library/          IndexedDB store, .osz unzip/parse, beatmap mirrors, starter maps, skins library
src/ui/               main menu, toolbar, overlays, song select filters, listing, results, shared effects
src/game/             gameplay engine: beatmap parser, player, input, audio, slider renderer, storyboard, HUD
assets/, sfx/, hitsounds/, music/, fonts/   images, interface sounds, hit sounds, menu music, Quicksand
tests/                regression and browser tests
data/skins.json       skin catalogue snapshot from o!rdr
```

The dependency-free regression suite runs with:

```sh
node --test tests/regressions.mjs
```

## Credits and licences

**This project would not exist without [osu!](https://osu.ppy.sh) by [ppy](https://github.com/ppy).** lazer-web is a love letter to **osu!lazer**: its look, motion and sounds are recreated from the open-source client. It's free and made for fun. Go [download the real game](https://osu.ppy.sh/home/download), support the developers with [osu!supporter](https://osu.ppy.sh/home/support), and check out [ppy/osu](https://github.com/ppy/osu) on GitHub.

- **Interface sounds and textures** (`sfx/`, `assets/lazer/`): from [ppy/osu-resources](https://github.com/ppy/osu-resources), © ppy Pty Ltd, licensed [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Used unmodified, non-commercially.
- **Animations, easings and layout values**: ported to vanilla JS from [ppy/osu](https://github.com/ppy/osu) (MIT, © ppy Pty Ltd).
- **Grade badges** (`assets/grades/`): from [ppy/osu-web](https://github.com/ppy/osu-web) (GNU AGPL v3, © ppy Pty Ltd and contributors). `GradeWhite-*` keep only the white letter shape. Licence text: [LICENSES/osu-web-AGPL-3.0.txt](LICENSES/osu-web-AGPL-3.0.txt).
- **Skin catalogue, previews and downloads**: courtesy of [o!rdr](https://ordr.issou.best). Skins belong to their authors and are downloaded on request; this repository only stores the catalogue list.
- **Some parsing, curve maths and audio foundations**: adapted from [webosu](https://github.com/111116/webosu) by 111116.
- **Some menu motion timings**: adapted from [wosu](https://github.com/Mostlime12195/wosu) (MIT, © 2015 Drew DeVault, [LICENSES/wosu-MIT.txt](LICENSES/wosu-MIT.txt)).
- **Font**: [Quicksand](https://fonts.google.com/specimen/Quicksand) (SIL OFL). Torus, lazer's font, is used only if you have it installed.
- **Beatmaps, music and backgrounds** belong to their mappers and artists and are downloaded from community mirrors; nothing is redistributed by this repository.

osu! and the osu! logo are trademarks of ppy Pty Ltd. This project is not affiliated with or endorsed by ppy.
