# Working on the app

What the app is, and how to take part, is in the [README](README.md). This page is for people who change its code.

## Run it

You need Node 22 or newer.

```sh
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app while you work on it |
| `npm run typecheck` | Checks the types |
| `npm test` | Checks the rules, the sending and the Google script |
| `npm run e2e` | Checks every page in a real browser: both looks, offline, the dashboard and the moderators' pages. It also builds the app with Dhivehi switched on and checks that. |
| `npm run build` | Makes the finished site in `dist/` |

## One app, many islands

Everything that belongs to one island is in three places, and the rest of the code is the same for all of them:

- `island.json`: its name, the words that introduce it, its repository and address, the map, the letters in front of its numbers, and its wards.
- `public/map` and `public/data`: its map and its trees.
- `.env.production`: the address of its Google script, and its bank account if it takes donations. A copy for another island has to start with these empty.

| In `island.json` | What it is |
| --- | --- |
| `name`, `about` | The island's name, and the first paragraph on the About page |
| `repository`, `address` | Where the code of its site is on GitHub, and the full address of the site, with a slash at the end |
| `photos` | The address of the photographs, with no slash at the end. The app and the Google script both read it here. |
| `map.edges`, `map.opensOn`, `map.cut` | How far the map can be moved, what it opens on, and the part `tools/build-map.py` cuts out. Each is west, south, east, north. |
| `map.centre` | Where the pin of a new record starts |
| `code` | The three letters in front of a tree's number |
| `otherCodes` | Parts of the island that count on their own, by ward, or by where the pin is when nobody chose a ward. Usually empty: `[]` |
| `wards` | The wards people use. With an empty list, `[]`, nobody is asked for a ward. |

The Google script reads `island.json` from GitHub and looks again every hour.

### Another island's app

[kit](kit/README.md) is what another island's team starts from: a small repository with only its settings, map and trees. When it publishes, it takes the shared app from here, at the branch or tag called `islands`, and `tools/use-island.mjs` checks the settings and puts them in. That also empties this island's script address and bank account, so a copy never carries them. Move `islands` to a new version only after that version has run here for a while:

```sh
git push origin main:islands
```

To try an island on a computer, put its files in a folder next to this one, in a copy of the app that you can throw away, because this replaces Male's own files there:

```sh
node tools/use-island.mjs ../island
npm run dev
```

### The map of the atolls

`/atolls` shows every atoll, with the north and south halves of one together (`WHOLE` in `src/lib/directory.ts`), then the islands in it, and leads to the apps of the islands that have joined.

- `public/data/islands.json` is the list of islands that have joined. Every app reads the one on this site (`DIRECTORY` in `src/config.ts`), and uses its own copy when it can't. To add an island, add a line: `at` is the atoll's code and the island's name as they are in `public/map/atolls.json`, `codes` are its letters, and `address` is its site. To remove one, take its line out.
- The number of trees comes from the island's own `data/trees.json`. The app may only read other sites on `github.io` (see the `Content-Security-Policy` in `index.html`). An island at another address still opens, without its number of trees.
- `public/map/atolls.json` has the 20 atolls, where their 184 islands are, and the shapes of the reefs. The shapes and most positions come from OpenStreetMap through Overture Maps. The islands of Addu that share land or a causeway are placed by hand. The list follows Table P5 of the 2022 census, except that two communities on one island have one entry: Isdhoo-Kalaidhoo in Laamu, and Hulhumeedhoo (Hulhudhoo and Meedhoo) and Maradhoo (with Maradhoo-Feydhoo) in Addu. Kalhaidhoo in Laamu has a similar name but nobody has lived there since the tsunami of 2004, so it is not in the list.

Settings for a build:

| Name | What it is |
| --- | --- |
| `VITE_SUBMIT_URL` | The address of the Google script that receives records. Put it in `.env.production` in this folder and commit that file, because the site is built from what is on GitHub. Without it the app keeps records on the phone and says that sending is not switched on. |
| `VITE_PHOTO_URL` | Only for tests: another address for the photographs than the one in `island.json`. |
| `VITE_DHIVEHI` | `on` shows the Dhivehi version and the button for it. It is `off` in `.env.production`. While it is off, Dhivehi links open the same page in English. |
| `VITE_DONATE_BANK`, `VITE_DONATE_NAME`, `VITE_DONATE_ACCOUNT` | The bank account that receives donations. All three are needed before the account shows. |
| `VITE_DONATE_NAME_SHOWN` | How the bank shortens the account name, so people recognise it when they send. |
| `VITE_DONATE_LINK` | An `https://` page that takes donations online. While there is no account or page, the app has no Donate page. |
| `BASE_PATH` | Where the site lives, if not where `island.json` says. Use `/` for a domain of its own. |
| `SITE_URL` | The start of the address, for the site map and shared links, if not the one in `island.json`. |

## Publish it

`.github/workflows/publish.yml` builds the app and puts it online each time something changes on `main`, apart from the guides, the Google script and the photo worker. The photo worker is put online in Cloudflare. Approving a tree in the dashboard does that too. It needs one setting on GitHub: **Settings**, **Pages**, **Source**, **GitHub Actions**.

## How it fits together

```
phone → google/Code.gs → private Sheet and Drive → you or a moderator approve → a commit to public/data, and photographs to Cloudflare R2 → the site
```

| Folder | What is in it |
| --- | --- |
| `src/pages` | One file for each page |
| `src/components` | The parts the pages share |
| `src/lib` | The register, the form's rules, the photographs and the records waiting to be sent |
| `src/i18n` | Every word, in English and Dhivehi |
| `public/data/trees.json` | The register. The Google script writes it, so please correct records in the Sheet and not here. |
| `public/map` | The street map, cut from open data so that it works offline. `tools/build-map.py` makes it. |
| `photos-worker` | The Cloudflare Worker that keeps and shows the photographs |
| `google` | The script and dashboard that run in Google, and [how to set them up](google/README.md) |

## Numbers

A tree's number starts with the place it is in: `MLE` for Male’, `HML` for Hulhumale’, `VIL` for Villingili and `MDV` for an island outside the city. The ward decides, and the pin when nobody chose a ward. The airport's island counts with Male’. Each place counts from 1. The Google script gives the numbers (`prefix_` in `google/Code.gs`) from the letters in `island.json`, a number never changes, and none is used twice.

## The look

- Simple, in lagoon blue. Green is for trees, and red is for ones that were cut down.
- A list of kinds of tree leads with the Dhivehi name in Latin letters, because more people here know it, with the English name under it. Use the English name most people know, and put others in `also` in `species.json`, so a search still finds them.
- In the dark, all words are white and buttons are white with dark words.
- Everything starts and ends on the same two lines, 16 pixels from the edges.
- A button is as wide as its words. The one that ends a form is larger and in the middle, and in the add form it stays in view. Only two or three buttons that share a row fill it. An icon at the start of a button sits 4 pixels nearer the edge than words do.
- An icon is a thin line with its shade falling to the lower right. Arrows, crosses and ticks have no shade. There are three sizes, 20, 24 and 28 pixels, and every line is 1.8 pixels thick. Each state of a tree has its own sign, in a circle: green while the tree lives, red once it is gone.
- A white button on the page has a line around it. A tinted one, on white, has none. A button that is only words is bold and underlined.
- Faruma is the only font used for Dhivehi. It has no bold, so headings are larger and not heavier.

The browser tests check the white text, the font and the bottom bar, so a change that breaks them does not get through.

## Before Dhivehi is switched on

- Have a native speaker read `src/i18n/dv.ts`.
- Decide whether the install steps in `src/lib/guide.ts` should be in Dhivehi too. They are only in English.
- Write the species names that are missing in Thaana, in `src/data/species.json`.
- Set `VITE_DHIVEHI=on` in `.env.production` and commit it.

## Credits

Photographs are made smaller with MozJPEG, packaged as [@jsquash/jpeg](https://github.com/jamsinclair/jSquash) (Apache 2.0). The map uses © OpenStreetMap contributors, supplied by Overture Maps. English is set in Wix Madefor (SIL Open Font Licence).
