# osu!lazer reference implementation

The supplied main-menu, beatmap-listing, and song-selection screenshots are the
visual targets. References were collected before implementation and refreshed on 2026-10-28.
The browser UI is implemented in vanilla JavaScript, CSS, DOM and SVG.

* [BeatmapListingOverlay](https://github.com/ppy/osu/blob/master/osu.Game/Overlays/BeatmapListingOverlay.cs): dark blue overlay, padded three-column card layout, cancellable searches.
* [BeatmapListingSearchControl](https://github.com/ppy/osu/blob/master/osu.Game/Overlays/BeatmapListing/BeatmapListingSearchControl.cs): wide search field, labelled filter rows, faint artwork under filters.
* [BeatmapCardNormal](https://github.com/ppy/osu/blob/master/osu.Game/Beatmaps/Drawables/Cards/BeatmapCardNormal.cs): artwork thumbnail, darker artwork-backed text panel, status and difficulty indicators; OutQuint transitions.
* [BeatmapCard](https://github.com/ppy/osu/blob/master/osu.Game/Beatmaps/Drawables/Cards/BeatmapCard.cs): 360 ms card transitions.
* [OsuLogo](https://github.com/ppy/osu/blob/master/osu.Game/Screens/Menu/OsuLogo.cs): separate hover, beat and amplitude scales; expanding ripple.
* [LogoVisualisation](https://github.com/ppy/osu/blob/master/osu.Game/Screens/Menu/LogoVisualisation.cs): 200 bars, five overlapping rounds, amplitude updates every 50 ms, index offset of five, decay of 0.0024 per ms, stronger kiai response. The SVG renderer adapts these ideas without the native renderer.
* [BeatSyncedContainer](https://github.com/ppy/osu/blob/master/osu.Game/Graphics/Containers/BeatSyncedContainer.cs): timing-point based music synchronization.

The screenshot's listing uses a charcoal-blue header and filter panel, roughly
50 px horizontal content padding at desktop size, compact cover-backed cards,
lime ranked badges and small coloured difficulty bars. Song selection uses a
left information/ranking column and a right carousel with a white selected-set
edge, indented coloured difficulties, and a magenta Back button. The menu tip
panel is adapted into the requested tutorial action.

Only supported filters and actual local rankings are shown. Account, global
ranking, multiplayer and unsupported ruleset controls are not decorative fakes.
Existing logo/background assets are retained. Typography uses the bundled clean
Quicksand font. The old Torus **demo** replaces punctuation with a DEMO glyph and
is no longer loaded. These adaptations do not claim pixel identity with
the native client at every viewport size.

## Menu refinement references

The supplied screenshots were compared against the [published lazer menu image](https://dl.flathub.org/media/sh/ppy/osu/104ad1ea73a73ec2950fdf780b17cb81/screenshots/image-1_orig.png)
and a [native volume overlay capture](https://user-images.githubusercontent.com/111712756/191397842-6158559e-a476-4baa-b30d-4b913b220220.jpg).
The matching implementation details came from upstream source:

* [ButtonSystem](https://github.com/ppy/osu/blob/master/osu.Game/Screens/Menu/ButtonSystem.cs), [ButtonArea](https://github.com/ppy/osu/blob/master/osu.Game/Screens/Menu/ButtonArea.cs) and [MainMenuButton](https://github.com/ppy/osu/blob/master/osu.Game/Screens/Menu/MainMenuButton.cs): purple `#6644cc`, amber `#eeaa00`, lime `#a5cc00`, pink `#ee3399`, compact buttons and overlapping edge shadows. At 1920 x 1080 the row is 134 px high and buttons are 187 px wide.
* [OsuColour](https://github.com/ppy/osu/blob/master/osu.Game/Graphics/OsuColour.cs): continuous difficulty colour anchors, shared between listing pips, selection edges and star badges.
* [PanelBeatmap](https://github.com/ppy/osu/blob/master/osu.Game/Screens/Select/PanelBeatmap.cs): dark difficulty-tinted rows with bright edges. Rows are 59 px high at full HD; selecting extends a row 95 px left. Song cards overlap by 2 px.
* [BassAmplitudeProcessor](https://github.com/ppy/osu-framework/blob/master/osu.Framework/Audio/BassAmplitudeProcessor.cs): FFT512 linear magnitudes. Browser FFT output needs display gain, while preserving sharp peaks; compressed dB values produced the old uniform ring. One path is reused across five radial passes.
* Logo compression starts 60 ms before the beat and reaches its minimum on the beat. An analytic recovery follows the actual audio clock and uninherited timing points. The bundled Triangles track uses offset 15 ms, beat length 375 ms (160 BPM).

The toolbar music icon opens an artwork-backed transport panel with shuffle,
previous/play/next, song position and a library shortcut. Wheel input on the main
menu opens the master volume dial; volume is saved for music, previews, UI sounds
and gameplay. Song-list and online-browser scrolling remain independent.

## Settings, notifications and score cards

The user's supplied settings, notification sidebar, current song-selection and
results screenshots remain the layout targets. An older 2022 leaderboard image
found during research is not used as the layout target.

* [NotificationOverlay](https://github.com/ppy/osu/blob/master/osu.Game/Overlays/NotificationOverlay.cs), [Notification](https://github.com/ppy/osu/blob/master/osu.Game/Overlays/Notifications/Notification.cs) and [toast tray](https://github.com/ppy/osu/blob/master/osu.Game/Overlays/NotificationOverlayToastTray.cs): right sidebar, purple panels, icon-led notification cards, unread lights, separate running tasks, and toasts entering under the toolbar at the top right. A [2026 client capture](https://osu.ppy.sh/community/forums/topics/2192615) was also inspected.
* [ScorePanel](https://github.com/ppy/osu/blob/master/osu.Game/Screens/Ranking/ScorePanel.cs), [AccuracyCircle](https://github.com/ppy/osu/blob/master/osu.Game/Screens/Ranking/Expanded/Accuracy/AccuracyCircle.cs), [RankText](https://github.com/ppy/osu/blob/master/osu.Game/Screens/Ranking/Expanded/Accuracy/RankText.cs): expanded current score, compact neighbouring scores, white numeric grade letters and a cyan-to-lime accuracy ring.
* [DrawableRank](https://github.com/ppy/osu/blob/master/osu.Game/Online/Leaderboards/DrawableRank.cs): wide numeric letter shapes and compact textured rank badges. The actual [official SVG badges](https://github.com/ppy/osu-web/tree/master/public/images/badges/score-ranks-v2019) are bundled; the large white grades preserve their letter outlines. Attribution, source SVGs and the upstream licence are included. No commercial numeric font is distributed.

Saved settings cover physical hit keys, mouse buttons, cursor size and cursor
sensitivity. Custom sensitivity uses browser pointer capture after an explicit
start click; Esc releases capture and pauses. Notification history survives
same-tab navigation. Result cards show local plays of the same difficulty in
descending score order. Earlier scores that did not save hit counts display
an em dash for those counts. PP and online/global rankings are not fabricated.

## Map providers

Metadata and search: `https://osu.direct/api/v2/search` and
`https://osu.direct/api/v2/s/{id}`, with Mino metadata/search fallback.
Full archives (including video/storyboard):
`https://dl.sayobot.cn/beatmaps/download/full/{id}` with osu.direct fallback.
No private osu! API credentials are shipped. Downloads use CORS, normal HTTPS,
bounded timeouts and a deduplicated queue. Provider failures remain retryable.

The supplied tutorial (1011011 / 2116202) contains an `.osb` storyboard and voice
samples, not a video. Both storyboard playback and video events need support.
