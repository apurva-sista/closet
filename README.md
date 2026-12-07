# Closet

A personal closet app: catalog, tags, outfits, outfit builder, lookbooks and suitcase planner.
Hosted free on GitHub Pages; data synced free with Firebase (no card needed).

## 1. Put it on GitHub Pages (5 min)
1. On github.com, create a new **public** repository named `closet`.
2. **Add file → Upload files** → drag in everything from this folder (keep the `icons` folder) → **Commit**.
3. **Settings → Pages** → Source: **Deploy from a branch** → Branch: `main`, folder `/ (root)` → **Save**.
4. After a minute your app is live at `https://YOUR-USERNAME.github.io/closet/`.
   It runs in demo mode (saved on that device only) until step 2 is done.

## 2. Connect Firebase so phone and laptop sync (10 min)
1. Go to console.firebase.google.com → **Create a project** (Analytics: off). Stay on the free Spark plan.
2. **Build → Authentication → Get started** → enable **Email/Password**.
   - **Users** tab → **Add user** → your email and a password (this is your login).
   - **Settings** tab → **Authorized domains** → **Add domain** → `YOUR-USERNAME.github.io`.
3. **Build → Firestore Database → Create database** → production mode → pick a US location.
   - **Rules** tab → replace everything with the contents of `firestore.rules` → **Publish**.
4. **Project settings (gear) → General → Your apps → Web (</>)** → register an app (no hosting).
   Copy `apiKey`, `authDomain`, `projectId`, `appId`.
5. In your GitHub repo open `config.js` → pencil icon → paste those four values → **Commit**.

## 3. Install it
- **iPhone:** open the link in Safari → Share → **Add to Home Screen**.
- **Windows laptop:** open the link in Edge or Chrome → **Install** icon in the address bar.

## Notes
- Background removal runs on your device. The first time, it downloads the AI model (about 40 MB), so the first photo is slow; after that it's quick.
- Photos are compressed and stored in the database, so your Google storage isn't used.
- Settings (gear on the Closet screen) → **Download a backup** saves everything to one file.
