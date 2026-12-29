/** The words on the moderators' pages. These pages are only in English, so the words are not in en.ts and dv.ts. */

export const REJECTIONS = [
  ['repeat', 'Already recorded'],
  ['not-tree', 'Not a tree'],
  ['photo', 'Photograph not clear'],
  ['place', 'Wrong or missing place'],
  ['private', 'Shows a person or private detail'],
  ['other', 'Something else'],
] as const

const ERRORS: Record<string, string> = {
  off: 'Moderating is not switched on yet.',
  'no-answer': 'There was no answer. Check your signal and try again.',
  'try-again': 'Something went wrong. Try again in a minute.',
  signin: 'You are signed out. Sign in again.',
  email: 'Write a name and a full email address.',
  code: 'That code is not right, or it has run out. Check it, or ask for another one.',
  'too-many': 'Too many codes were asked for. Try again later today.',
  gone: 'This is no longer in the register.',
  'no-tree': 'The tree this change is about is no longer in the register. Reject the change.',
  decided: 'Another moderator has already approved or rejected this record.',
  date: 'Write the date as 2026, 2026-07 or 2026-07-08.',
  why: 'Choose a reason.',
  already: 'That person is already a moderator.',
  'not-allowed': 'Only the owner can do that.',
}
export const explain = (code: string) => ERRORS[code] ?? ERRORS['try-again']!
