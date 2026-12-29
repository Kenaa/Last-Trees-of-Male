# Last Trees of Male’ City

A public register of the trees still standing in Male’ City, and the ones that are gone.

**Open the app: <https://kenaa.github.io/Last-Trees-of-Male/>**

A tree that disappears from a street corner leaves almost no trace. This is an attempt to write some of it down first: what is still here, and what has already been cut down.

![The app in light: the map, a tree that was cut down, the list of trees and the form](docs/light.jpg)

![The same pages in dark](docs/dark.jpg)

## The Dhivehi version is on its way

The app is in English for now. The Dhivehi version is already built. It is switched off until we run our checks and the missing tree names are written in Thaana.

If you can help with either, please use the contact form on the app's About page.

## What it does

- **Map and list.** Every recorded tree, with search by tree, street or number.
- **Add a tree.** Record a tree that is standing, cut back or cut down, with up to five photographs. No account is needed.
- **Blur faces.** People can be blurred on the phone before a photograph is sent. The original never leaves the phone.
- **Works without a signal.** The app installs from the browser. A record made offline is kept on the phone and sent later.
- **Checked before it is published.** A moderator looks at every new record. Nothing a stranger sends goes straight onto the site.
- **Private by default.** The app does not track anyone. Email addresses are never published.

## How trees are numbered

| Number | Where the tree is |
| --- | --- |
| `MLE-0001` | Male’ |
| `HML-0001` | Hulhumale’ |
| `VIL-0001` | Villingili |

Each place counts from 1. A number is never given to a second tree, even if the first one is taken off the site.

## How it is built

It is a [React](https://react.dev) app written in TypeScript and built with Vite. It is a progressive web app, so it installs from the browser and works offline. The map is drawn with MapLibre from street data kept inside the app.

Records go to a Google script, which keeps them in a private Sheet and Drive folder until they are approved. An approved tree is saved to this repository, its photographs go to Cloudflare R2, and the site rebuilds itself.

```
phone → Google script → private Sheet and Drive → a moderator approves → this repository and the photo store → the site
```

| Folder | What is in it |
| --- | --- |
| `src/pages`, `src/components` | The pages, and the parts they share |
| `src/lib` | The register, the form's rules, photographs, and records waiting to be sent |
| `src/i18n` | Every word, in English and Dhivehi |
| `public/data/trees.json` | The register itself. The Google script writes it, so please don't edit it by hand. |
| `public/map` | The street map |
| `photos-worker` | The small Cloudflare Worker that keeps and shows the photographs |
| `google` | The script and dashboard, and [how to set them up](google/README.md) |
| `tests` | The unit and browser tests |

## Run it

You need Node 22 or newer.

```sh
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run typecheck` | Checks the types |
| `npm test` | Tests the rules, the sending and the Google script |
| `npm run e2e` | Tests every page in a real browser |
| `npm run build` | Makes the finished site in `dist/` |

Every change on `main` goes live by itself. The settings and the rules for the look are in [DEVELOPMENT.md](DEVELOPMENT.md).

## Take part

- **Add a tree:** use the app. Old, dated photographs of trees that are now gone are especially valuable.
- **Correct a record, or ask for something to be taken down:** use the contact form on the About page. Messages are private.
- **Help check records:** offer to be a moderator, also on the About page.
- **Start a register for another island:** get in touch through the About page, and we can build it together.

## Licences

- **Code:** [MIT](LICENSE)
- **Tree data** (places, species, notes): [CC0](https://creativecommons.org/publicdomain/zero/1.0/), free for any use
- **Photographs:** [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Credit the person named beside each one, and share alike.
- **Map and fonts:** the street map is © OpenStreetMap contributors, under the Open Database License, supplied by Overture Maps. The fonts keep [their own terms](src/fonts).
