# Putting BBU live on Cloudflare (from zero, $0)

This guide takes you from "no Cloudflare account" to a live site with a working, locked-down Studio. Every step is
on a free plan. Set aside about 45 minutes the first time.

You'll run commands in **PowerShell** on your PC. Copy each command exactly. Lines that start with `#` are notes,
not commands.

## What you'll end up with

| Piece | What it is | Cost |
| --- | --- | --- |
| Worker `bbu` | The whole site (pages, Studio, API) running on Cloudflare | Free: 100,000 requests a day |
| D1 database `bbu` | Where Studio saves posts and video links | Free: 5 GB, 5 million row reads a day |
| Access application | The sign-in wall in front of `/admin` and `/api/admin` | Free: up to 50 people |
| Address | `https://bbu.<your-name>.workers.dev` | Free. Your own domain is optional, later |

**One thing to know before you start:** when you turn on Zero Trust (step 7), Cloudflare asks for a card even on
the Free plan. The Free plan is $0 and you aren't charged. If you'd rather not add a card, stop after step 6:
the public site works fully, and Studio stays safely locked (it refuses everyone) until Access is set up.

## Step 0. Get the launch branch

The branch to deploy is **`release/launch`**. It has everything: the site, the UI polish, the moodboard pass,
pass 1 and the new Cloudflare Studio. It already sits in its own folder on your PC:

```powershell
cd "D:\Claude Broski\.worktrees\launch"
git pull --ff-only "D:\Claude Broski\.audit\cms\launch-guide.bundle" release/launch
git log --oneline -1
npm ci
```

Before running these, save the file `launch-guide.bundle` (attached in our chat) into
`D:\Claude Broski\.audit\cms\`. The `git pull` line brings in the newest commit (this guide). `git log` should then start with
`Add a from-zero deploy guide`. `npm ci` installs the exact package versions (a few minutes). Run every command in
this guide from this folder.

> Why a separate folder: your main folder `D:\Claude Broski` has an uncommitted edit to `.env.example` with your
> old Studio password in it. This folder keeps that edit out of the way. **Never commit `.env.example` from the
> main folder.** The password sign-in no longer exists, so that edit isn't needed any more.

## Step 1. Create a Cloudflare account

1. Go to <https://dash.cloudflare.com/sign-up>, sign up with your email and verify it.
2. Turn on two-factor authentication: click the person icon (top right) > **Profile** > **Authentication**.
3. You don't need to add a domain or pick a plan. Skip any "add a site" prompts.

## Step 2. Connect your PC to Cloudflare

```powershell
npx wrangler login
```

A browser tab opens. Click **Allow**. Back in PowerShell you'll see "Successfully logged in". Check it with:

```powershell
npx wrangler whoami
```

## Step 3. Create the database

```powershell
npx wrangler d1 create bbu
```

It prints a block that includes a line like `"database_id": "1a2b3c4d-...."`. Copy that id.

Open `wrangler.jsonc` in this folder (Notepad or VS Code), find
`"database_id": "00000000-0000-0000-0000-000000000000"` and replace the zeros with your id. Save.

If it asks "Would you like Wrangler to add it on your behalf?", answer **No**, since you're pasting it yourself.
The id isn't a secret. It only works with your logged-in account.

## Step 4. Create the tables and copy in your posts

```powershell
npm run db:migrate:remote
```

Type `y` when it asks to apply `0001_posts_and_videos.sql`. You should see a ✅ next to it.

Then copy the existing Markdown posts from `content/` into the live database (safe to run more than once; it
never overwrites):

```powershell
npm run db:import:remote
```

## Step 5. Put the launch branch on GitHub and merge it into main

Cloudflare will build the site from GitHub (step 6), so `main` on GitHub needs the new code first. Still in
`D:\Claude Broski\.worktrees\launch`:

```powershell
git status --short
# wrangler.jsonc should be listed. Add only that file:
git add wrangler.jsonc
git commit -m "Point wrangler at the live D1 database"
git push -u origin release/launch
```

`git status` must not list any `.env` file. Git ignores them; if one ever shows up, stop and don't commit it.

Then on GitHub:

1. Open the repo. A yellow bar offers **Compare & pull request** for `release/launch`. Click it.
2. Check base is `main` and compare is `release/launch`. Click **Create pull request**, then
   **Merge pull request** > **Confirm merge**.

## Step 6. Let Cloudflare build and deploy it

> Why not build on your PC: the Cloudflare build tool (OpenNext) needs to create symlinks, which Windows blocks
> by default. It was tried on your PC and stopped with `EPERM: operation not permitted, symlink`. Cloudflare's
> own build servers run Linux, are free (3,000 build minutes a month, a build takes about 3 to 5) and redeploy
> by themselves every time `main` changes.

1. Dashboard > **Workers & Pages** > **Create application** > **Import a repository** (or **Connect to Git**).
2. Pick **GitHub**, authorise Cloudflare, and allow it access to `Onkarbytes/build-break-understand`.
3. Select that repo. Fill in:
   - Project / Worker name: `bbu` (it must match `"name"` in `wrangler.jsonc`)
   - Production branch: `main`
   - Build command: `npx opennextjs-cloudflare build`
   - Deploy command: `npx opennextjs-cloudflare deploy`
4. If there's a toggle for builds on other branches (non-production / preview builds), turn it **off**. Preview
   copies of the site would sit outside your Access rules.
5. Click **Create and deploy** (or **Save and deploy**). Watch the build log. When it finishes, the Worker's page
   shows its address, like `https://bbu.<your-name>.workers.dev`. Open it: the site should load.

If Cloudflare asks you to pick a `workers.dev` subdomain, choose something short, like `onkie` or `bbu-lab`. It
becomes part of your address.

**Tell the site its own address.** The RSS feed and link previews need it.

1. Worker `bbu` > **Settings** > **Builds** > **Variables and secrets** (build variables) > **Add**.
2. Name `NEXT_PUBLIC_SITE_URL`, value your address with no slash at the end, e.g.
   `https://bbu.<your-name>.workers.dev`. Save.
3. **Deployments** (or the Builds list) > latest build > **Retry build**.

The public site is now fully live. Studio at `/admin` shows "Studio is locked", which is expected until steps 7
and 8.

## Step 7. Put the sign-in wall in front of Studio (Cloudflare Access)

**7a. Turn on Zero Trust (once)**

1. In the dashboard sidebar, click **Zero Trust**.
2. Pick a **team name** (for example `bbu`). Your team domain becomes `https://bbu.cloudflareaccess.com`.
   Write it down.
3. Choose the **Free** plan and finish the checkout. It shows $0.

**7b. Create the Access application**

1. Zero Trust > **Access controls** > **Applications** > **Create new application** > **Self-hosted and private**.
2. Name: `BBU Studio`.
3. Click **Add public hostname**. Fill in:
   - Subdomain: `bbu`
   - Domain: `<your-name>.workers.dev`. If it isn't in the dropdown, click **Switch to custom input** and type
     the whole host, `bbu.<your-name>.workers.dev`.
   - Path: `admin`
4. Click **Add public hostname** again and fill in the same, but Path: `api/admin`.
   (One application with both paths means one sign-in and one AUD tag.)
5. Under **Access policies**, create a policy: Name `Only me`, Action **Allow**, Include > **Emails** > your email.
6. Login method: keep **Cloudflare** (you sign in with your Cloudflare account) and, if you like, also tick
   **One-time PIN** (Cloudflare emails you a code). Either way, the email must be the one in your policy.
7. Save the application.
8. Open the application again and copy its **Application Audience (AUD) Tag**, a 64-character code.

> Don't use the Worker's own **Access** tab ("Protect this Worker behind Access"). That would put the sign-in wall
> in front of the whole public site.

## Step 8. Give the Worker its three admin settings

These are stored encrypted on Cloudflare, never in the repo. Run them from the launch folder on your PC (this
part works fine on Windows). Each command asks for a value: paste it and press Enter.

```powershell
npx wrangler secret put CF_ACCESS_TEAM_DOMAIN
# paste: https://<team>.cloudflareaccess.com   (no slash at the end)

npx wrangler secret put CF_ACCESS_AUD
# paste: the 64-character AUD tag from step 7b

npx wrangler secret put ADMIN_EMAILS
# paste: your email (the same one as the Access policy)
```

They apply straight away, no rebuild needed. (You can also add them in the dashboard: Worker `bbu` >
**Settings** > **Variables and secrets** > **Add** > type **Secret**.)

## Step 9. Check it

Open a **private/incognito** window:

| Open | You should see |
| --- | --- |
| `https://bbu.<your-name>.workers.dev/` | The site, no sign-in |
| `https://bbu.<your-name>.workers.dev/journal` | Your imported posts |
| `https://bbu.<your-name>.workers.dev/admin` | **Cloudflare's sign-in page** (not the site) |
| Sign in with your email | Studio's dashboard with your posts |
| `https://bbu.<your-name>.workers.dev/api/admin/posts` in a fresh private window | Cloudflare's sign-in page |

Then write a test draft in Studio, save it, publish it, check it appears on the site, and delete it.

If `/admin` shows the site's own "Studio is locked" page **without** a Cloudflare sign-in first, the Access
application isn't covering that path yet: recheck the hostnames in step 7b. Nothing is exposed in the meantime.
If you sign in and still see "Studio is locked", one of the three settings in step 8 doesn't match (most often a
typo in the email or the AUD tag).

## Step 10. Tidy the branches

GitHub has `main` plus `improve/pass-1`, `improve/inspo-pass`, `improve/ui-polish` and now `release/launch`.
Everything in them is in `main` after step 5.

1. Repo > **Branches** (`github.com/Onkarbytes/build-break-understand/branches`).
2. Click the bin icon next to `improve/pass-1`, `improve/inspo-pass`, `improve/ui-polish` and `release/launch`.
   (GitHub shows a **Restore** button for a while if you change your mind.)

That leaves only `main`, which Cloudflare deploys from. On your PC:

```powershell
cd "D:\Claude Broski"
git fetch --prune
```

Your PC also has some older local-only branches (`feature/posting`, `feature/studio`, `feature/studio-auth`,
`improve/pass-1-fixes`, `feature/cms-cloudflare`) and a few extra worktree folders. Leave them for now. I'll check
that nothing in them is missing from `main` before anything is deleted, and switch your main folder to `main`
without catching the `.env.example` edit.

## Day to day

- **Writing posts:** go to `/admin` on the live site and sign in. Saves go straight into D1 and show up on the
  site immediately.
- **Changing code:** work locally with `npm run dev` (Studio is unlocked on your PC only, with a local practice
  database), then commit and push to `main`. Cloudflare rebuilds and deploys in a few minutes.
- **Changing the database shape:** add a new numbered file with `npx wrangler d1 migrations create bbu <name>`,
  then `npm run db:migrate:remote`. Never edit a migration that has already run.
- **Backups:** `npx wrangler d1 export bbu --remote --output backup.sql.local` saves everything to one file (git
  ignores `*.sql.local`). D1 also keeps 7 days of history on the free plan, which you can restore with `npx wrangler d1 time-travel`.

## Adding your own domain later (optional, costs the domain)

Buy or move a domain into Cloudflare, then Worker `bbu` > **Settings** > **Domains & Routes** > **Add** >
**Custom domain**. Add `yourdomain.com/admin` and `yourdomain.com/api/admin` to the same Access application as two
more public hostnames, change the `NEXT_PUBLIC_SITE_URL` build variable to the new address and retry the build. You can then set
`"workers_dev": false` in `wrangler.jsonc`.

## If something goes wrong

| You see | Do this |
| --- | --- |
| `Authentication error` from wrangler | `npx wrangler login` again |
| `Couldn't find a D1 DB with the name or binding 'bbu'` | The id in `wrangler.jsonc` doesn't match step 3. Run `npx wrangler d1 list` and paste the right id |
| `no such table: posts` on the site | Step 4 didn't run against the live database: `npm run db:migrate:remote` |
| Build log says the Worker is too big (over 3 MB) | Tell me. It's about 2.4 MB now, so something new pulled in a large package |
| Build log says `Worker name mismatch` or similar | The Worker must be named `bbu`, the same as `"name"` in `wrangler.jsonc` |
| You want to build on your PC anyway | Turn on Windows **Developer Mode** (Settings > System > For developers), then `npm run deploy`. OpenNext still calls Windows "not fully supported", so the GitHub route is the reliable one |
| Studio says "Studio is locked" after signing in | Recheck the three values in step 8, then reload |
| Feed links point to `localhost` | Step 6: the `NEXT_PUBLIC_SITE_URL` build variable is missing or misspelt. Fix it and retry the build |
