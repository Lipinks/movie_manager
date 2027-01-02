# Movie Manager

A personal, browser-only media organiser built with React. It tracks actors, the
videos filed under each one, video categories, YouTube embeds, an image gallery
and a list of websites to check for updates. All data lives in the browser's
localStorage and is backed up to your own Google Drive.

Live site: <https://lipinks.github.io/movie_manager>

## Features

- **Actors**: a photo grid of actors, in a new random order each time the site
  opens, that can be reshuffled, sorted alphabetically or filtered. Each actor
  has a page with its videos, an optional database link, and an edit dialog.
  Actors have their own genres, picked separately from the video genres.
- **Videos**: every video across all actors, in a new random order each time the
  site opens. Filterable by actor and category, sortable by creation or modified
  time, and shuffleable.
- **Favourites**: the heart beside a video's name makes it a favourite, and
  the "Favourites" button beside the title shows only those.
- **Surprise me**: opens one of the listed videos, picked at random, and
  another one each time.
- **Ticking several videos**: the circle on a video's picture ticks it, and
  after that a click anywhere on another card ticks that one too. A bar at the
  foot of the page then makes them favourites, gives them genres, moves them to
  another actor or deletes them, all together.
- **Undo**: the message shown after deleting an actor, videos, a YouTube entry or
  an Updates site has an Undo button for about ten seconds, which puts
  everything back where it was.
- **Filter by category**: beside the title of the Actors page, the Videos page
  and each actor's page. Tick one or more categories to see what has any of
  them, best matches first, or only what has all of them. An actor's page offers
  the ones its videos have.
- **Categories**: one card per genre, for video genres and actor genres alike, with a
  cover picked automatically (or pinned by hand). A category holds the videos
  with that genre and every video of the actors with that genre. Tick several to
  filter the actors and the videos by them. Videos can be added to or removed
  from a category, and a category can be deleted without deleting its videos or
  actors. "Delete genres" in the actor and video pop-ups deletes a genre for just the
  actors, or just the videos.
- **YouTube**: saved embeds. Paste any link to a YouTube video (watch,
  `youtu.be`, Shorts) or its `<iframe>` snippet.
- **Instagram** (hidden for now): a card for each account you add, with a
  picture of its latest post. `SHOW_INSTAGRAM` in `src/features.js` brings back
  its tab and search results. Needs a one-time set-up, described below.
- **Gallery**: browse, upload and delete images in a `gallery` folder (and its
  subfolders) in your Google Drive.
- **Updates**: a saved list of websites, with a button to open them all.
- **Paste buttons**: the name and link fields of the forms have a small button
  that puts in what you last copied, in place of what the field holds. The
  browser asks once whether the site may read the clipboard.
- **Link symbols**: in the actor and video pop-ups, the symbol beside a link
  field's label opens that link in a new tab, also one just typed or pasted,
  so a picture or a page can be looked at before saving. Edit Actor's name,
  which can't be changed, has a copy button in its field.
- **Check in and out**: the button beside the search checks you in when you
  start using the site, and out when you are done. While you are checked in it
  is a clock with the time since. Both can be taken back with Undo. After five
  minutes on the site without a check-in, a pop-up asks whether to check in;
  "Not now" keeps it quiet until the next check-out or the next visit. And when
  the site comes back after not running for half an hour with a visit still
  under way, it asks whether to check out at the time it was last open, for a
  check-out that was forgotten.
- **Stats**: what the collection adds up to. The totals (actors, videos,
  favourites, categories, watch time), the actors and the categories with the
  most videos, and the videos added in each of the last twelve months, as a
  chart or a table. Then the time on the site: the total, the time per day for
  the last two weeks, and every check-in, which can be changed, deleted or
  added by hand when one was forgotten.
- **Diagnostics**: "Run diagnostics", in the menu at the end of the header,
  tries the picture of every actor and every video and lists the ones that
  don't load, or have no link. Each has an Edit button to give it another
  picture; once that one loads, it leaves the list. Nothing is tried until
  the button is pressed, and what is found is kept until the page is reloaded.

## How data is stored

Everything except the Gallery is kept in localStorage and synced to Google
Drive automatically while you're signed in:

- Edits upload a few seconds after you make them, or at once when you switch
  away from the tab. Edits that haven't uploaded yet are remembered and upload
  the next time the app opens.
- Drive is checked when the app opens and when you come back to the tab. Only
  files another device changed are downloaded.
- The indicator in the header shows the state (Synced, Pending, Syncing, Sync
  failed, Sync paused). Click it to retry after a failure, or to resume after
  your Google session expires. That uploads the edits that are waiting, not
  everything.
- The first time a browser syncs, nothing is overwritten unless that's safe.
  An empty browser takes Drive's copy, all of it or, while a file can't be
  downloaded, none. If this browser's data and Drive's copy differ, auto-sync
  waits for you to press Fetch or Sync once.
- There's no conflict detection: if two devices edit before syncing, the
  latest upload wins.
- Two tabs of the site follow each other's changes.
- Signing out uploads the edits that are waiting, then removes the data from
  the browser, so that the next person to sign in there doesn't find it. If an
  edit can't be uploaded, you are asked first, and the data stays.

The two header buttons still force a full transfer:

- **Sync** uploads every document to Drive, overwriting the copies there.
- **Fetch** downloads them and replaces the local copies. A document that does
  not exist on Drive yet keeps its local copy, which is then uploaded. If a
  file can't be downloaded, Fetch says which one; it is downloaded at the next
  check.

The documents are JSON files in your Drive: `star.json`, `favorites.json`,
`tags.json`, `youtube.json`, `categoryThumbnails.json`, `updates.json`,
`instagram.json` and `checkins.json`. `tags.json` lists the genres made for
videos; an actor's genres are
saved with it in `star.json`. The app marks these files as its own (with
Drive's `appProperties`) and uses a marked file before any other of that name,
so another program's `tags.json` in the same Drive is left alone.

Sign-in uses Google Identity Services with the full `drive` scope, which the
Gallery needs to show a folder and pictures that were put into Drive by hand.
Access tokens last about an hour and are renewed silently while your Google
session is alive; if renewal needs you, the app returns to the login screen.
A refusal that isn't about the sign-in (a full Drive, too many requests) is
shown as an error and leaves you signed in.

## Instagram login

Instagram only lets a site read posts through a Meta app, so the page needs one
of your own. It is free, stays in development mode, and has no secret to keep.
The Instagram page shows these steps too, with the address to copy:

1. On [Meta for Developers](https://developers.facebook.com/apps/), create an
   app of the type **Business** (under **Other**).
2. Add the products **Instagram** ("API setup with Facebook login") and
   **Facebook Login for Business**.
3. In **Facebook Login for Business → Settings**, add the site's address to
   "Valid OAuth Redirect URIs": `https://lipinks.github.io/movie_manager/`.
4. Press **Log in to Instagram** on the Instagram page and paste the App ID.

- The login window is Facebook's: you log in with the Facebook account whose
  Page is linked to your Instagram account. That Instagram account has to be a
  Creator or Business account. The window can change it and link it for you.
- Only Creator and Business accounts can be shown. Instagram doesn't share the
  posts of personal ones.
- The login lasts about 60 days and stays in the browser it was made in. The
  list of accounts and the App ID sync to your other devices.
- Each account is looked up at most once an hour, unless you press refresh.

## Run locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Optional: to use your own Google OAuth client instead of the default one in
   `src/App.js`, create a `.env.local` file:

   ```
   REACT_APP_GOOGLE_CLIENT_ID=your_client_id_here
   ```

   The OAuth client must list the origin you run on (for example
   `http://localhost:3000`) as an authorised JavaScript origin.

3. Start the dev server, which opens <http://localhost:3000>:

   ```bash
   npm start
   ```

## Scripts

| Command          | What it does                                                    |
| ---------------- | --------------------------------------------------------------- |
| `npm start`      | Dev server with hot reload                                      |
| `npm test`       | Jest tests in watch mode                                        |
| `npm run build`  | Production build into `build/`                                  |
| `npm run deploy` | Builds, then publishes `build/` to the `gh-pages` branch        |

## Project layout

- `src/services/`: data access. Each store has one service, and components never
  read or write localStorage directly.
- `src/utils/`: the localStorage cache, URL validation, and date and name helpers.
- `src/components/`: one folder per page, plus `common/` for shared dialogs and
  controls.
- `src/styles/`: the design system. Theme tokens (light and dark), and the page,
  control, card and pop-up styles every screen is built from.
