# The Google part

This is what receives records, lets you approve them, and puts them on the site. It runs in your own Google account. The published photographs are kept in Cloudflare R2, which is free up to 10 GB and needs a payment card.

You only set it up once. You need a computer, and your Google, GitHub and Cloudflare accounts.

## Before you start

The keys you make in step 2 let the script change this repository and the published photographs. Keep them to yourself: do not paste them into a chat, an email or a file here.

The script publishes to the branch named in `BRANCH`, which is `main` unless you say otherwise.

## 1. Make the script

1. Open [script.google.com](https://script.google.com) and choose **New project**. Name it "Last Trees".
2. Delete what is in `Code.gs` and paste in everything from [Code.gs](Code.gs).
3. Next to **Files**, choose **+**, then **HTML**. Name it `Admin`. Delete what is in it and paste in everything from [Admin.html](Admin.html).
4. Open **Project Settings** (the cog) and tick **Show "appsscript.json" manifest file in editor**. Go back to the editor, open `appsscript.json` and paste in everything from [appsscript.json](appsscript.json).
5. Save.

## 2. Make the keys, and a place for the photographs

**For GitHub**

1. On GitHub, open **Settings**, **Developer settings**, **Personal access tokens**, **Fine-grained tokens**, and choose **Generate new token**.
2. Under **Repository access**, choose **Only select repositories** and pick your own repository, such as `Last-Trees-of-Male`.
3. Under **Permissions**, set **Contents** to **Read and write**. Leave everything else alone.
4. Choose how long it lasts. When it runs out, the dashboard says so and you make a new one. Nothing is lost in between.
5. Copy the key. GitHub shows it only once.

**For the photographs**

1. In Cloudflare, open **R2** and switch it on. Make a bucket called `last-trees-photos`, and leave its public access off.
2. Open **Workers & Pages** and make a Worker called `last-trees-photos`. Replace its code with everything from [worker.js](../photos-worker/worker.js), and deploy it.
3. In the Worker's settings, add an **R2 bucket** binding called `PHOTOS` that points to the bucket.
4. Make up a long random password, for example with a password manager. Add it there as a **Secret** called `PHOTO_KEY`.
5. Under **Domains & Routes**, add a **Custom domain** for the Worker. That is the address of the photographs. Write it after `photos` in `island.json`, with no slash at the end.

## 3. Give the script its settings

In **Project Settings**, under **Script properties**, add:

| Property | Value |
| --- | --- |
| `REPO` | the name of your repository on GitHub, such as `Kenaa/Last-Trees-of-Male` |
| `GITHUB_TOKEN` | the GitHub key from step 2 |
| `PHOTO_KEY` | the password from step 2, the same as in Cloudflare |
| `BRANCH` | only if the app is not on `main`: the name of its branch |

## 4. Run it once

1. In the editor, choose `setup` in the list next to **Run**, then choose **Run**.
2. Google asks for permission. It warns that it has not checked this app, because you made it yourself. Choose **Advanced**, then **Go to Last Trees**.
3. The log at the bottom ends with the address of your new Sheet. It has tabs for **Submissions**, **Trees**, **Islands** (people who want a register for their own island), **Messages** (what people send with the contact form), **Volunteers** (people who offered to be moderators), **Moderators** and **Log**. Your photographs go to a private folder in Drive.

## 5. Put it online, twice

The same script needs two addresses: one that anyone can send records to, and one that only you can open.

**For records**

1. Choose **Deploy**, **New deployment**, and pick **Web app** with the cog.
2. Description: `records`. Execute as: **Me**. Who has access: **Anyone**.
3. Choose **Deploy** and copy the address ending in `/exec`.

**For the dashboard**

1. Choose **Deploy**, **New deployment** again, and **Web app** again.
2. Description: `dashboard`. Execute as: **Me**. Who has access: **Only myself**.
3. Choose **Deploy** and copy this address too. Open it on your phone and add it to your home screen.
4. Back in **Script properties**, add `DASHBOARD_URL` with this address. The emails about new records will then link to it.

## 6. Give the first address to the app

The site is built from what is on GitHub, so the address has to be saved there. A file that is only on your computer changes nothing.

1. On GitHub, open this repository and make sure the branch is `main`.
2. Open `.env.production` and choose the pencil. The name starts with a full stop.
3. Find the line that starts with `VITE_SUBMIT_URL=` and put the address for records after it, with no space in between.
4. Choose **Commit changes**, and commit to `main`.
5. Open the **Actions** tab and wait until **Publish the app** has a green tick. That takes a few minutes.

The address is not a secret. Until the app has it, records stay on people's phones and the app says that sending is not switched on yet.

## 7. Try it

Open the app. If it says that a new version is ready, choose **Update**. Send a record from it, then open the dashboard. Approve the record, and it should be on the site a few minutes later. To take it off again, open **Published** in the dashboard and choose **Hide**.

## Every day

- **A new record arrives.** You get an email, at most one every half hour. Turn them off by adding the property `MAIL` with the value `off`.
- **Someone sends a message.** Corrections and requests to take something down arrive in the **Messages** tab of the Sheet, not in the dashboard. You get an email, at most one every half hour. Delete the row when you have dealt with it. Each tab takes up to 20 messages an hour and 200 a day. The **Islands** tab works the same way.
- **Something in a published record is wrong.** Correct its row in the **Trees** tab, then open **Published** in the dashboard and choose **Send changes in the Sheet to the site**. If a cell has something in it that the app cannot use, the dashboard and the app name the row. That tree stays on the site as it was, and the others are published without waiting for it.
- **The dashboard says "Approved, but not on the site yet".** Your approval is safe. Read the reason under it, then choose **Send to the site**.
- **Someone sends a change to a published tree.** The review page shows what is on the site now beside what the sender wrote. When you approve it, the new status, species, street, ward and pin are published. What is empty changes nothing, and you can keep the pin where it is.
- **Somebody fills the list with nonsense.** Sign in to the app as the owner, open **To review** and choose **Reject several**.
- **A record was rejected by mistake.** Within 30 days, write `new` over `rejected` under `state` in the **Submissions** tab, then open the record in the dashboard. That takes its photographs out of Google Drive's bin.
- **Someone else should be able to approve.** Invite them as a moderator in the app, as described below. The dashboard stays yours alone.

Please do not delete rows from the **Trees** tab. Write `yes` under `hidden` instead. Numbers are never used twice, so old links keep working.

## Moderators

Moderators check records in the app. They approve, edit and reject new records and changes that people send. Only you can hide a published tree, put it back or correct it. Moderators do not see contributors' email addresses or messages, and they cannot open your Sheet, Drive or Gmail.

1. In the app, open **About** and choose **Moderator sign in**. Write the email address of the Google account that owns this script. A six-digit code arrives there. To sign in as the owner with another address, add it to the property `ADMINS`, with a comma between the two. Keep the address of the Google account there too, because the dashboard needs it. Emails about new records go to the address that is written first.
2. Choose the button with two people at the top of **To review**, then **Invite a moderator**. Write their name and email address.
3. They get an invitation, and sign in with a code sent to that address. They need no password and no Google account. A device stays signed in for 30 days.

- **People who offered to help** come from the form on the About page. They are on the same page as your moderators. An offer gives nobody any access until you choose **Invite**.
- **Removing someone** signs them out everywhere at once. What they approved stays on the site.
- **Hidden trees** are shown only to you, and so are changes that people send to them.
- **Activity** shows who approved, changed, rejected or hid what. The **Log** tab keeps all of it.
- **A code does not arrive.** One address gets up to 8 codes in six hours. A device that was signed in before has 8 of its own, so it still gets one when somebody else has asked for too many.
- The codes and invitations are sent from your Gmail, so the people who get them see that address. Google limits how many emails a free account's script can send in a day. The codes count towards that.
- The link in the invitation uses `address` in `island.json`.

If you had the script before moderators were added, follow **When Code.gs or Admin.html changes here** once. You do not need to run `setup` again: the new tabs are made when they are needed.

## Bringing across the old form's records

If records are still waiting in the old "Tree submissions" Sheet, run `importOld` from the editor in the same way as `setup`. It puts them in the dashboard for you to review. It does not change the old Sheet, and running it twice does not make copies. Paste in the newest `Code.gs` first. If you reject one of these records, its photographs go to the bin of your Drive too, and they are the only copies.

## When Code.gs or Admin.html changes here

The script reads the island's name, wards, numbers and addresses from `island.json` in your repository, so pasting a new version does not change them. That file has to be on `main` before you paste a script that reads it.

Paste the new version into the editor and save. Then choose **Deploy**, **Manage deployments**, and for each of the two choose the pencil, **New version**, **Deploy**. The addresses stay the same.

## What is kept where

| What | Where | Who can see it |
| --- | --- | --- |
| Names of contributors who gave one | The Sheet and the site | Everyone, as credit |
| Contributors' email addresses | The Sheet, the dashboard, and the app when you are signed in as the owner | Only you |
| Names and email addresses of moderators, and of people who offered to help | The Sheet and the app | You. Moderators see each other's names in the activity list, not the addresses |
| Messages from the contact form, and requests from other islands | The Sheet | Only you |
| Records and photographs that are waiting | The Sheet and your Drive folder | You, and moderators through the app |
| Photographs that were rejected | The bin of your Google Drive, which Google empties after 30 days | Only you |
| Approved records | This repository and the site | Everyone, for good: hiding a tree takes it off the site, but GitHub keeps the history |
| Approved photographs | Cloudflare R2, and your Drive folder | Everyone, until the tree is hidden. Then they are deleted from R2, and the copy in Drive stays with you. A phone that has shown one can keep it until it next loads the register |

## Limits

Google lets a free account's script run for up to 6 minutes at a time and answer 30 people at once. The script itself takes up to 120 records an hour and stops at 500 waiting for review, or when their photographs fill 2 GB of your Drive. It also stops taking photographs when those that wait and those in the bin fill 4 GB together. Empty the bin of your Drive to make room sooner. When it is full, phones keep their records and try again later. Photographs longer than 2,000 pixels are refused. The app makes them 1,600 pixels before it sends them.
