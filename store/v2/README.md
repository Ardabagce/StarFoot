# StarFoot store v2: screenshots and App Preview

These are new store visuals for review. **Nothing has been uploaded or committed.**
Every screen inside the frames is a real capture of the current game (`oyna-r8k4tq.html` in Playwright/Chromium with WebGL). The captures were not edited. Only the background, headline, short subline, small feature chips and frame were added around them.
Where a crop is used (the 3D venue tiles, and the panels in shots 3 and 9), it is a crop of the same real capture.

Quick review: `overview/<lang>.png`. Each sheet shows the App Store set (10) on top and the Google Play set (8) below.

## What is here

| Folder | Content | Size | Count |
|---|---|---|---|
| `asc/iphone-6.9/` | App Store iPhone 6.9" (`APP_IPHONE_67`) | 1290×2796 PNG, RGB, no alpha | 10 per language |
| `asc/iphone-6.1/` | App Store iPhone 6.1"/6.3" (`APP_IPHONE_61`) | 1206×2622 PNG | 10 per language |
| `play/shots/` | Google Play phone screenshots (2:1, the same format as `store/play/shots`) | 1290×2580 PNG | 8 per language (Play maximum) |
| `preview/` | App Store App Preview `preview-tr.mp4`, `preview-en.mp4` | 886×1920, 30 fps, H.264 High yuv420p, AAC 48 kHz stereo, ~23.8 s | 2 |
| `overview/` | One contact sheet per language | PNG | 11 |
| `src/` | Scripts used to make everything (see "Regenerate") | | |

Languages: `tr en de es fr it pt id ar ja zh`. These are all 11 in-game languages, and each language uses its own in-game UI.
File names follow the existing pipeline: `<lang>-NN-<scene>.png` for ASC, with a zero-padded number so the sorted glob keeps 01…10 in order, and `<lang>-N.png` for Play, as `play.py` expects.

## Order (the first 3 decide installs)

| # | Scene | EN headline / TR headline | In-game source |
|---|---|---|---|
| 01 | 3D city life | BE A STAR OFF THE PITCH / SAHA DIŞINDA DA YILDIZ OL | 3D Yacht club + tiles: Nightclub, Car dealership, Concert hall |
| 02 | Key moments | YOU TAKE THE SHOT / GOLÜ SEN AT | Live "Attacking chance" shot mini-game |
| 03 | Career journey | FROM THE STREET TO LEGEND / MAHALLEDEN EFSANELİĞE | Street match → transfer offers → Golden Star ceremony |
| 04 | 3D home | YOUR DREAM MANSION / HAYALİNDEKİ MALİKÂNE | Home3D, Mansion 650 m² (Star Life house tier) |
| 05 | Star Life + Star Tokens | LEVEL UP YOUR STAR LIFE / YILDIZ HAYATINI YÜKSELT | Star Life app, level 35 "Icon", weekly challenges |
| 06 | Phone / StarFeed | A WHOLE LIFE IN YOUR PHONE / KOCA BİR HAYAT TELEFONUNDA | Phone home screen + StarFeed profile |
| 07 | Transfers | NEGOTIATE YOUR CONTRACT / SÖZLEŞMENİ SEN PAZARLA | Contract negotiation with the sporting director |
| 08 | Trophies | LIFT EVERY TROPHY / TÜM KUPALARI KALDIR | Championship celebration |
| 09 | Customisation | YOUR LOOK, YOUR RULES / TARZ SENDEN SORULUR | 3D Barber, Tattoo studio, Tailor |
| 10 | City map | EXPLORE THE CITY / ŞEHRİ KEŞFET | Map app + Concert hall, Gala, Golf club |

Google Play uses 01–08.
All captions, for every language, are in `src/captions.js`. In-game terms match the game's own translations, for example Star Life / Star Token / Golden Star, Vida Estrella, スターライフ, 明星生活.
Headlines shrink automatically to fit, and every language was rendered and checked on the contact sheets.

### Claims check (all come from game data)

- **"30+ places in 3D":** `Places.keys` has 38 venues.
- **"650 m² mansion":** the Mansion tier in `starlife-lv.js`.
- **"50 levels":** `MAXLV = 50`.
- **Star Tokens:** free tier, weekly tokens in `tokens.js`.

The screens show the **free** state: no Premium, no paid packs, and "3 token" in the HUD.

The following were left out on purpose:

- prices and discounts
- "download" calls to action
- Manager mode, which is a paid pack
- the Starpedia page, which shows a Premium banner

Clubs and players are fictional:

- The player's club is shown as "Yıldızkent SK" (navy/gold), and starred roster names were regenerated. This is the same approach as `store/premium/capture2.js`.
- Transfer clubs are shown as "Aurora FC", "Valmont Rovers" and "Ostara United", instead of generated names like "Barcelona Wings" or "Madrid Compass" that echo real clubs.

## App Preview video (~24 s, real gameplay only)

The video has a caption on each segment and no device frame, hands, prices or call to action. It ends on a card with the icon, the name and the tagline, the same as the previous preview.

1. 3D yacht club: the player walks to the "Yacht party" activity
2. Penalty: aim, strike, GOAL, then the celebration (the replay is cut)
3. City map zooming out
4. 3D mansion, switching between rooms
5. Star Life level-up popup (real level 30 → 31)
6. StarFeed followers growing (1.2 M → 12.4 M)
7. Championship trophy celebration
8. End card

The video is recorded frame by frame on a virtual clock, so it is smooth even with software WebGL.
The audio is synthesized and royalty-free (ambience, whooshes, crowd, chime), the same approach as the existing `store/social/preview.js`.
The poster frame used by `asc.py` (`00:00:02:00`) lands on the yacht club with the caption.

## How to upload later (existing tooling, nothing changed)

### App Store screenshots

`tools/asc/asc.py` reads fixed folders (`SCREENS`) and uploads **every** `<prefix>-*.png` in them. The old files must therefore be replaced, not added to: the limit is 10 per set.

```bash
git rm -q store/premium/ios/*.png store/premium/ios-1206x2622/*.png
mkdir -p store/premium/ios store/premium/ios-1206x2622
cp store/v2/asc/iphone-6.9/*.png store/premium/ios/
cp store/v2/asc/iphone-6.1/*.png store/premium/ios-1206x2622/
```

`SHOT_PREFIX` in `tools/asc/asc.py` currently maps only `tr`, `es-ES`/`es-MX` and `de-DE`; every other locale gets `en`. To also use the localized fr/pt/ja/zh sets, extend it with this one-line code change:
`{'tr':'tr','es-ES':'es','es-MX':'es','de-DE':'de','fr-FR':'fr','pt-BR':'pt','pt-PT':'pt','ja':'ja','zh-Hans':'zh'}`.
The it/id/ar sets are ready for when those locales are added to `store/asc/metadata.json`.
`store/premium/ipad` (iPad 13") is not touched, so the old iPad set stays.

Then run **GitHub Actions → "App Store bilgileri" (`.github/workflows/asc-metadata.yml`) → Run workflow** with these inputs:

- `version` = the editable version
- `screens` = true
- `replace_screens` = **true**
- `previews` = true (see the video section below)
- `dry_run` = **true** first, then false

You can run the same thing locally:

```bash
ASC_KEY_P8=... ASC_KEY_ID=... ASC_ISSUER_ID=... python3 tools/asc/asc.py --version <x.y.z> --replace-screens --previews --dry-run
```

Note: this command also pushes the text metadata from `store/asc/metadata.json`, as it always does.

### App Preview video

```bash
cp store/v2/preview/preview-tr.mp4 store/v2/preview/preview-en.mp4 store/asc/preview/
```

Then run the same workflow with `previews: true`.
`upload_preview` puts `preview-tr.mp4` on `tr` and `preview-en.mp4` on every other locale, in both the IPHONE_67 and IPHONE_61 sets, and replaces any existing preview.

### Optional: A/B test first (Product Page Optimization)

You can test the new screenshots against the current ones before replacing them, using the existing `--ppo shots` path:

1. Remove the old `tr-*`/`en-*` files from `store/premium/ios-story` and `store/premium/ios-story-1206x2622`.
2. Copy the v2 `tr-*`/`en-*` files into those folders.
3. Run the workflow with `ppo` = `list` first, then `shots`, with `dry_run` first.

The test runs at 50% traffic for `tr`, `en-US` and `en-GB`. Only one test can be open at a time.

### Google Play

```bash
cp store/v2/play/shots/{tr,en,es}-[1-8].png store/play/shots/
```

- **Only 6 screenshots unless you change one line.** `tools/play/play.py` `listing()` uploads `range(1, 7)`, so only screenshots 1–6 go up. To publish all 8, change it to `range(1, 9)`.
- **More localized sets (optional).** `store/play/listing.json` uses `img` = tr / en / es, and every other language falls back to en. To use more localized sets, point it at them: de-DE→`de`, fr-FR→`fr`, pt-BR/pt-PT→`pt`, ja-JP→`ja`, zh-CN→`zh`. Then copy those prefixes into `store/play/shots/` too.

Then run **Actions → "Play" (`.github/workflows/play.yml`)** with `action` = `listing`. Set `confirm_review_reset` = `yes` only if no Play review is pending, because it cancels a pending review.
This action also re-uploads the icon, the feature graphic (unchanged) and the listing texts.

## Things to fix in the game first (seen while capturing)

Some Turkish strings are not translated in any language, and a few of them are visible in these screenshots:

- "SEVİYE" on the Star Life level badge, and the "Bilgi" tab
- "Unvan:", "Ev dekoru:", "Ev kademesi:" and "Gece mavisi" in the Star Life rewards. "Yükselen yrsdız" also has a typo.
- "Riskli" on activity cards. It is visible small on the EN yacht club, shot 01.
- "Ev & Aile" and "Futbol" chips on the map
- "Evin:" on the Star Life home tab
- "Sv" on the 3D level chip. That chip is hidden in these captures.
- "Gala salonu", "Piyano dinle" and "5 token gerekli…"
- Weekly mission texts "Kendine bak: …" and "Şık bir gün: …". These missions were avoided by setting other weekly missions.
- "Sit down with your agent" stays English in DE/ES/FR/IT/PT/ID/AR/JA
- In EN, follower counts under 1 M show "B" (Turkish "bin")
- pt "Bahçeli villa" is translated as "Mansão com jardim"

If these are fixed, re-running the scripts gives fully clean screens.

## Not done

- **iPad 13" set.** It needs tablet-layout captures and its own layout. The old `store/premium/ipad` set stays valid.
- **Feature graphic.** Not requested; `store/play/feature-*.png` is unchanged.
- **App Preview in languages other than TR/EN.** The pipeline only supports TR (`tr`) and EN (all other locales). Run `vid.js <lang>` and `vidmake.js <lang>` to make more.

## Regenerate (`src/`)

Requirements: Playwright Chromium (software WebGL: `--use-gl=angle --use-angle=swiftshader`), ffmpeg and ImageMagick. For ja/zh/ar in-game text, the system needs Noto Sans JP, SC and Arabic fonts (in `~/.local/share/fonts`).
`src/gf/` is a local copy of the Google Fonts the game loads, served through Playwright `route`, because no web server or network is used.

```bash
cd store/v2/src          # outputs raw/ and work/ next to the scripts: keep them out of git
node cap.js en           # raw in-game captures → raw/en/*.png (390×844 @3x); ./runall.sh does all 11 languages
node compose.js tr,en all  # → ../asc/iphone-6.9, ../asc/iphone-6.1, ../play/shots
./overview.sh            # → ../overview/<lang>.png
node vid.js en && node vidmake.js en   # → ../preview/preview-en.mp4
```

`vidmake.js` keeps the penalty segment's frame ranges per recording. The replay is cut. Check them if `vid.js` is re-run with another seed.
