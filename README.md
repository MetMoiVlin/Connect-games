# Independent Connect Words deployment

The game runs on Cloudflare Worker `connect-words-game` and D1 database `connect-words-library`. Firebase project `connect-words-b2019` provides email-link sign-in. The original ChatGPT Sites version is separate.

The Cloudflare Worker holds `OWNER_EMAIL` and `BACKUP_EDITOR_EMAIL` as secrets. Approved additional editors are in the `approved_editors` table. Only the main editor can manage that list through the dictionary page. Protect the Cloudflare and Firebase accounts with their own recovery options.

Deploy from the project root with the existing Wrangler installation:

```
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js deploy --config standalone/wrangler.jsonc
```

Back up source files and export the production D1 database regularly. The JSON files in `Backups` are one-time exports of public word edits and settings, not automatic backups or copies of approved editor accounts. Before restoring, verify the export and practice restoring it into a separate database.

Firebase Authentication's authorized domains must include the website address. If the website address changes, update Firebase and test email-link sign-in. The free Firebase plan limits sign-in emails; consult Firebase's current limits before depending on it for additional editors.
