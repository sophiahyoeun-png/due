# Due

A private accountability website for 2 or more friends.
Plan to-dos each morning, prove each one with photos, and the friend before you in the circle checks it.

Built with React + TypeScript + Vite, Firebase Auth and Firestore (free Spark plan). No Firebase Storage: photos are shrunk in the browser and saved as text, one Firestore document per photo.

---

## Part 1 — Firebase setup (only you can do this, in the browser)

Open https://console.firebase.google.com and pick the project **due-app-f82f6**.

1. **Turn on login**
   *Authentication* → *Sign-in method* → *Google* → turn on → pick your support email → *Save* (for the Continue with Google button).

   **Email login:**
   Left menu → *Build* → *Authentication* → *Get started* → *Sign-in method* → *Email/Password* → turn on the first switch → *Save*.

2. **Create the database**
   Left menu → *Build* → *Firestore Database* → *Create database*.
   Location: pick one near you (for Korea: `asia-northeast3 (Seoul)`). You cannot change it later.
   Choose **production mode**.

3. **Security rules** (they keep each group's data private, and let in only people who confirmed their email)
   *Firestore Database* → *Rules* tab → delete what is there → paste everything from the file `firestore.rules` in this repo → *Publish*.
   Do this again only if `firestore.rules` changes.

4. **Find your web config** (needed in Part 2)
   Gear icon ⚙ → *Project settings* → scroll to *Your apps*. If there is no web app yet, click the `</>` icon, name it `Due`, click *Register app*.
   You will see `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`.
   (These are not passwords: every Firebase website sends them to the browser. The security rules protect the data.)

5. **Allow login from GitHub's address**
   *Authentication* → *Settings* → *Authorized domains* → *Add domain* → `YOUR-GITHUB-NAME.github.io`

---

## Part 2 — Put it online with GitHub Pages (free)

In this repo on github.com:

1. **Turn on Pages:** *Settings* → *Pages* → *Source*: **GitHub Actions**.
2. **Add the web config (one copy-paste):**
   - In Firebase: ⚙ → *Project settings* → *Your apps* → under *SDK setup and configuration* pick **Config**. Copy the whole block that starts with `const firebaseConfig = {` and ends with `};`.
   - In GitHub: *Settings* → *Secrets and variables* → *Actions* → **Variables** tab → *New repository variable*.
     Name: `FIREBASE_CONFIG`. Value: paste the whole block. Click *Add variable*.

3. **Build it:** *Actions* tab → *Website* → *Run workflow*. After about 2 minutes it turns green.
4. Your address is **https://YOUR-GITHUB-NAME.github.io/REPO-NAME/**. Anyone can open it and sign up.
   To invite friends, start a group and tap **Share invite link**: the link opens Due with your code already filled in.
   **iPhone:** open it in Safari → Share → *Add to Home Screen*.

After that, every change pushed to `main` updates the website by itself.

### Show up in Google search

Google finds new sites by itself, but it can take a few weeks. To speed it up:
https://search.google.com/search-console → *Add property* → *URL prefix* → paste your address → verify with the *HTML tag* option
(send me the tag and I will add it), then *URL inspection* → paste your address → *Request indexing*.

---

## Optional — run it only on your laptop (for testing changes)

Copy `.env.example` to `.env`, fill in the values from the Firebase config page, then in Command Prompt inside the folder:

```bat
npm install
```

```bat
npm run dev
```

Open http://localhost:5173.

---

## Using your own address (optional, costs about $10–15 a year)

Buy a domain (for example at Cloudflare or Porkbun). Then in the repo: *Settings* → *Pages* → *Custom domain* → type it → *Save*, and add the DNS records GitHub shows at the site where you bought it.
Also add the domain in Firebase → *Authentication* → *Settings* → *Authorized domains*.
With your own domain the site sits at the root, so also add a repository variable `BASE_PATH` with the value `/`, then run the *Website* workflow again.

---

## How it works

| Rule | Where it is enforced |
| --- | --- |
| Circle: each person is checked by the one before (`order[(i-1+n)%n]`) | `verifierFor()` + security rules check `verifierOf` |
| Daily proof by midnight, long-term by its own day | `outcome()` + rules use the server clock |
| Plan today's to-dos before the agreed hour (default 10:00), tomorrow any time | `canPlanFor()` (in the app) |
| Reject → one resubmit within 6 hours | `outcome()` + rules |
| No answer in 24 hours → approved | `outcome()` (computed, nothing needs to run on a server) |
| Missed/failed → penalty in the ledger; another member marks it paid | `computeLedger()` + `settlements` |
| Rules signed by everyone, then locked when the group starts | rules: only while `status == 'forming'` |
| Photos ≤ 700,000 characters, about 1000px, JPEG 0.6 | `src/photo.ts` + rules |
| Report photo, delete my account | `reports` collection, *Me* tab |

Rules logic lives in `src/logic/rules.ts` (pure functions) with tests in `src/logic/rules.test.ts`.

**Reported photos:** read them in the Firebase console → *Firestore Database* → `reports`.
Each report has the group, to-do and photo id. Delete the photo document there if needed.

### Commands

| Command | What it does |
| --- | --- |
| push to `main` | GitHub builds and updates the website |
| `publish.bat` | Other way: put it on Firebase Hosting instead (https://due-app-f82f6.web.app) |
| `npm run dev` | Run on your laptop |
| `npm test` | Test the rules logic |
| `npm run build` | Make the files to put online |
| `npm run test:rules` | Test the security rules (needs Java 21+ installed; optional) |

### Good to know

- Times follow each phone's own clock and time zone (all friends in one time zone works best).
- The free plan allows 50,000 reads a day. A small group uses far less, but each photo opened is one read.
- If someone deletes their account, the circle closes up without them. Their old to-dos leave the ledger.
- Streaks are counted (shown on the Group and Me tabs).

## An address without "github" in it (optional, free)

The same site can also live at `https://due-app-f82f6.web.app` (Firebase Hosting).

1. Firebase console → ⚙ *Project settings* → *Service accounts* → **Generate new private key**. A `.json` file downloads.
2. GitHub repo → *Settings* → *Secrets and variables* → *Actions* → **New repository secret**.
   Name: `FIREBASE_SERVICE_ACCOUNT`. Value: open the `.json` file in Notepad, copy everything, paste. Save. Then delete the file.
3. *Actions* → *Website* → **Run workflow**. When it is green, the site is at `https://due-app-f82f6.web.app`.
4. Nicer name (optional): Firebase → *Hosting* → **Add another site** (e.g. `due-friends`), then add a repository **variable**
   `FIREBASE_SITE` = `due-friends` and run the workflow again → `https://due-friends.web.app`.
