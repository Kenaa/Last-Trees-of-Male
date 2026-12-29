# Last Trees: starter kit for an island

This is a register of the trees on one island: a map, a form for sending trees from a phone, and pages where moderators check what people send. Your island runs its own, on its own accounts. The app itself is shared, so new versions reach you by themselves.

You need a computer for the setup. After that, everything can be done on a phone.

## Before you start

- A Google account made for the register, not somebody's personal one. Sign-in codes are sent from it, so moderators see its address.
- A GitHub account, and a Cloudflare account with a payment card for the photographs. Both have free plans.
- Two people who can get into these accounts, and at least two moderators.
- Three letters for your tree numbers, agreed with the people who keep the [list of islands](https://kenaa.github.io/Last-Trees-of-Male/atolls). They can't change after the first tree is published.

## 1. Make your copy

1. On this page, choose **Use this template**, then **Create a new repository**.
2. Name it after your island, such as `last-trees-of-dharavandhoo`, and make it **Public**.
3. In your copy, open **Settings**, **Pages**, and set **Source** to **GitHub Actions**.

## 2. Describe your island

Open `island.json` and choose the pencil. Fill in:

| Line | What to write |
| --- | --- |
| `name` | The island's name after `en`, as people there write it. `dv` is for later, when the app has Dhivehi. |
| `about` | One or two sentences that open the About page |
| `repository` | Your account and the name of your copy: `account/last-trees-of-dharavandhoo` |
| `address` | `https://account.github.io/last-trees-of-dharavandhoo/`, with the slash at the end |
| `photos` | Where the photographs will be. You get this address in step 4. |
| `map` | Four boxes and a point, explained below |
| `code` | Your three letters |
| `otherCodes` | Leave it as `[]` |
| `wards` | The wards people use, such as `[{ "id": "north", "en": "North ward" }]`. Leave it as `[]` if there are none. |

Each box in `map` is four numbers: west, south, east, north. On [openstreetmap.org](https://www.openstreetmap.org), move the map to your island and choose **Export**, and it shows the four numbers of what you see.

- `opensOn`: just the island. This is what the map opens on.
- `cut`: a little more than the island, with its harbour and reef. The map is made for this part.
- `edges`: a little more again. The map can't be moved past it.
- `centre`: a point in the middle of the island. `lat` is the number near 0 to 7, and `lng` the one near 73.

## 3. Make the map

1. Open **Actions**, **Make the map**, **Run workflow**.
2. If it stops with a red cross, open it. It says in plain words which line of `island.json` to put right.

Streets that are missing are best added to OpenStreetMap. They reach your map the next time you make it.

## 4. Set up the photographs and the Google script

Follow [the Google guide](https://github.com/Kenaa/Last-Trees-of-Male/blob/main/google/README.md). Wherever it says `Last-Trees-of-Male`, use the name of your own copy. The two addresses it gives you go in:

- `island.json`, after `photos`
- `.env.production`, after `VITE_SUBMIT_URL=`

## 5. Publish it

Open **Actions**, **Publish the app**, **Run workflow**. A few minutes later your site is at your address. From then on it publishes by itself: when you approve a tree, when you change something here, and once a week to take new versions of the app.

GitHub switches the weekly run off when nothing has changed for 60 days. Approving trees still publishes, and **Actions** has a button to switch it on again.

## 6. Try it

1. Send one real tree from a phone on the island, with a photograph and a pin.
2. Approve it. Check its number, its place on the map, and its link.
3. Hide it, and check that it leaves the site. Then put it back.
4. Turn off the phone's signal. The map should still open, and a new tree should wait to be sent.

## 7. Join the map of the islands

Record five to ten trees first, so that visitors don't find an empty map. Then ask to be added through [Trees on your island](https://kenaa.github.io/Last-Trees-of-Male/islands). Your island then appears on the map in every island's app.

## What everyone agrees to

- Photographs are CC BY-SA 4.0, and tree data is CC0.
- No one can be identified in a photograph.
- Ask before going onto private land, and tick the private land box for those trees.
- Approve only what you can recognise from the photograph and the place.
