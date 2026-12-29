# Connect Words — maintainer handover

This guide is for a person using a fresh computer, even without this chat or an AI. The GitHub repository is https://github.com/MetMoiVlin/Connect-games; the public site is https://connect-words-game.connect-words-game.workers.dev/. The repository contains the independent Cloudflare version. It is separate from any earlier ChatGPT-hosted site.

For the owner's design preferences and preferred review process, read [WORKING-STYLE.md](WORKING-STYLE.md).

The repository currently has `public/`, `routes/`, `worker.mjs`, `firebase-identity.mjs` and `wrangler.jsonc` at its root. On the original computer, these files are in `Desktop/Connect Words/standalone/`. Run the commands below **from the directory containing `wrangler.jsonc`**. After downloading the GitHub ZIP, extract it before opening a terminal there. Do not assume the original computer or its installed software is available.

## What runs where

- Cloudflare Worker: `connect-words-game`. `worker.mjs` serves the site and API. The Worker uses D1 binding `DB` for database `connect-words-library`; its ID is in `wrangler.jsonc`.
- Firebase project: `connect-words-b2019`. It supplies email-link sign-in for dictionary editors. `public/firebase-config.js` is public web configuration, not an administrative credential.
- The primary editor was requested as `plsbeams@gmail.com`. The actual main editor is determined by the Worker secret `OWNER_EMAIL`; check the deployed secret configuration with the Cloudflare account owner. `BACKUP_EDITOR_EMAIL` is an optional backup. The main editor manages further editors in the dictionary interface. Editor approvals are stored in D1 table `approved_editors`.
- `public/` contains the site, assets, built-in word data and service worker. `routes/` contains the library and authorization API. `public/rules.mjs` and `public/bot-policy.mjs` control Word Chain rules and computer selection. `public/ladder-rules.mjs` controls Ladder of Words.
- `public/dictionary.txt`, CEFR and topic files are the bundled baseline. D1 stores shared edits, word settings and editor approvals; it is **not** backed up by GitHub. Browser caches support offline use after a successful visit, but are not a substitute for server backups.

## Install tools and run locally

1. Install a supported Node.js LTS release, including npm, from https://nodejs.org/. Install Git from https://git-scm.com/ if cloning rather than downloading the ZIP. A web browser and terminal are also needed.
2. Clone the repository or extract its ZIP, then open a terminal in the repository root (`wrangler.jsonc` must be visible there).
3. Run `npm install`. This project pins Wrangler 4.92.0 in `package.json`, the version previously used to deploy it. Check Cloudflare's [Wrangler installation guide](https://developers.cloudflare.com/workers/wrangler/install-and-update/) if Node or Wrangler support has changed.
4. Run `npm run dev` and open the local address printed by Wrangler. Try Word Chain and Ladder of Words. The local D1 database is separate from production and starts empty; editor/API functions need the schema and appropriate local settings. The game can use its bundled word data when shared edits are unavailable. Do not point local tests at production data without the owner's approval.
5. Stop the local server with Ctrl+C. When changing static assets, update their version strings and `public/sw.js` cache name/assets as needed, then verify both online and cached/offline behaviour. Avoid sharing a browser profile with a production editor account when testing untrusted changes.

## Publish an approved change

The owner handles Cloudflare access. Arrange their approval and authorized access before publishing. In a terminal at the repository root:

1. Run `npx wrangler login` and complete Cloudflare's authorization in the browser, or use an appropriately scoped deployment credential configured by the owner. Never commit credentials or paste them into chat.
2. Verify the selected Cloudflare account, `wrangler.jsonc`, Worker name and D1 binding. They point to the existing production service. Back up the D1 database first; a deployment is not a database backup.
3. Test locally and obtain approval for the exact change. Run `npm run deploy` to publish. This changes the live website.
4. Open `/`, `/game` and `/ladder.html`. Play a round, check the computer's filters and the latest-link animation, and confirm the editor can sign in and save a reversible test edit, then restore it. Test an unapproved account cannot edit. Check offline behaviour after the new version is cached. Do not change editor accounts merely to test access.

The game currently treats the selected CEFR setting as a maximum for the **computer**, not the player. Players may use allowed words in their selected topics and types regardless of level. The computer favours familiar words on lower levels and gives higher-level choices and difficult endings more weight at advanced settings. The bundled labelled data was checked and contains A1–B2 labels, not C1/C2; don't imply those labels are complete. Capital cities are not CEFR graded. `All levels` uses a smaller familiar computer list, subject to editor settings. Dictionary/editor changes can alter these outcomes. The player wins when the computer has no eligible reply.

## Back up and recover

**Do this before an emergency.** Protect both Cloudflare and Firebase account recovery separately. Have the owner maintain recovery methods and authorized administrators in those services. GitHub source, Firebase configuration and a database export do not by themselves recover account access, deployment secrets or the Firebase identity project.

1. Back up the GitHub repository, including `public/`, `routes/` and root files. Confirm it is current before making changes. The repository is public: never commit passwords, API tokens, service-account keys, `.dev.vars`, local Wrangler state, or private database exports. See `.gitignore`.
2. With the owner's Cloudflare authorization, export the **full schema and data** from production to a secure location **outside the repository**. For example, in the repository root, with a suitable private destination substituted:

   ```sh
   npx wrangler d1 export connect-words-library --remote --output=../connect-words-private-backup.sql
   ```

   This export may include editor email addresses. Restrict access, record its date, verify it is nonempty, and keep secure copies separately from the source. Existing historical `Backups` on the original computer are partial one-time exports, not a verified full backup. No current backup is guaranteed by this repository.
3. Practise restoration into a **new, separate D1 database**, never production. Create a test database in Cloudflare, then use the returned test database name in the following command (replace the path with the actual protected backup):

   ```sh
   npx wrangler d1 execute TEST_DATABASE_NAME --remote --file=../connect-words-private-backup.sql
   ```

   Importing SQL changes the target database. Check the name and account carefully. Use a separate test Worker/configuration and Firebase test setup to verify the restored schema, word edits, settings and editor approvals. Consult Cloudflare's [D1 export/import guide](https://developers.cloudflare.com/d1/best-practices/import-export-data/) for current syntax and limits.
4. For a real recovery, first confirm whether Cloudflare's point-in-time recovery can restore the existing D1 database; review its effect and take another export if possible. If replacement is necessary, create a new D1 database, restore a verified full export, update the D1 database ID in `wrangler.jsonc`, and deploy **only after the owner verifies the target**. Reconfigure required Worker secrets through Cloudflare; secret values cannot be reconstructed from this repository. If using a new Worker or domain, configure Firebase's authorized domains and email-link sign-in, then verify the owner and intended backup editor can sign in and edit. Document the new IDs and URL without publishing secrets.
5. The original schema has not been independently packaged or restore-tested in this repository. Without a complete verified database export (including schema), full recovery of edits and editor approvals cannot be promised. The baseline game word files in `public/` remain available, but are not a replacement for the production database.

## Avoid confusing generated files with source

The source entry point is root `worker.mjs`, and its assets are in root `public/`. Any `build-preview/`, nested `standalone/build-preview/`, `.wrangler/`, `node_modules/`, `.next/`, `dist/`, `server-build/` and source maps from generated builds are disposable artifacts, not the source of truth. They may appear in older GitHub snapshots; review before deleting, and do not deploy them instead of the root Worker. If they remain in GitHub, remove them in an intentional repository change. Avoid committing new generated files.

## Content and licensing

Retain `public/dictionary-license.txt` and the data attributions already displayed in the game. Check the terms of each source before distributing or adding dictionaries and levels. Don't scrape a commercial dictionary or assume its CEFR data is freely redistributable.
