# Taking part

## Add a tree

Use the [app](https://kenaa.github.io/Last-Trees-of-Male/add). You need no account. A photograph and a street name are enough.

The most valuable thing you can send is **an old, dated photograph of a tree that is now gone**. That evidence exists almost nowhere else.

Please make sure that nobody can be identified in your photographs. The app has a tool to blur faces.

## Correct something

Use the [contact form](https://kenaa.github.io/Last-Trees-of-Male/contact). What you write is private. Please don't put corrections to trees in a pull request: `public/data/trees.json` is written by the Google script, so a change made here would be lost.

## Check records

Offer to be a [moderator](https://kenaa.github.io/Last-Trees-of-Male/moderators). Three rules keep the register worth trusting:

- **Never mark a tree as verified to make the register look better.** It is verified when someone has stood in front of it, or has checked it against a dated photograph or a named source.
- **Record losses with care.** Write the date, the reason and the source. "Not known" is an honest reason.
- **Count moved trees apart.** Large trees often die after a move.

## Change the app

[DEVELOPMENT.md](DEVELOPMENT.md) says how to run it and what the rules are for its look. Before you open a pull request:

- Run `npm run typecheck`, `npm test` and `npm run e2e`.
- Put every new word in both `src/i18n/en.ts` and `src/i18n/dv.ts`.
- Use layout that works in both directions, such as `margin-inline`, and not left or right.
- Check that it works with a keyboard and a screen reader.
