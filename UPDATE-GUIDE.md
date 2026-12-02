# How to publish a PRTPL update through GitHub

This kit lets you change the software on GitHub and have every installed
copy of PRTPL pick up the new version automatically.

## One-time setup

1. Create a GitHub repository called `prtpl-software` (private or public).
   Note: installed copies download updates from the repository's Releases,
   so the repository must be public, or you must use a separate download host.
2. Open `package.json` and replace `YOUR_GITHUB_USERNAME` with your GitHub
   username or organisation name (under `build.publish`).
3. Upload this whole folder to the repository:

       git init
       git add .
       git commit -m "PRTPL 1.0.0"
       git branch -M main
       git remote add origin https://github.com/YOUR_GITHUB_USERNAME/prtpl-software.git
       git push -u origin main

## Publishing a new version

1. Edit the files you want to change (for example `src/app.js`).
2. Raise the version number in `package.json`, for example `1.0.0` → `1.0.1`.
3. Add a line to `CHANGELOG.md` describing the change.
4. Commit, tag and push:

       git add .
       git commit -m "Release 1.0.1"
       git tag v1.0.1
       git push origin main --tags

5. GitHub Actions builds the Windows, macOS and Linux installers and attaches
   them to a new Release. Follow progress under the repository's **Actions** tab.
   A build takes roughly 5–10 minutes.

## What users see

- Installed copies check for updates when they start and every 4 hours.
- A new version downloads in the background.
- When it is ready, PRTPL asks the user to restart. Choosing *Later* installs
  it the next time the app closes.
- Users can also open **Help → Check for updates** at any time.

## Notes

- The version number in `package.json` must be higher than the previous one,
  or installed copies will not update.
- Never commit secrets. The workflow uses GitHub's built-in `GITHUB_TOKEN`,
  so no personal access token is needed.
- Records are stored on each user's own computer. An update replaces the
  program only; it does not delete vehicle data.
