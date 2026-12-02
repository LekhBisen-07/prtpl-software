# PRTPL — Vehicle Database (Desktop)

Electron desktop application for PRTPL fleet records: vehicle register,
Excel/CSV bulk import, column management and an audit log. All data is
stored on the computer itself (browser local storage inside the app).

## Run it during development

Requirements: Node.js 18 or newer.

    npm install
    npm start

## Build an installer

    npm run dist

Installers are written to the `dist/` folder:

- Windows: `PRTPL Setup 1.0.0.exe`
- macOS: `PRTPL-1.0.0.dmg`
- Linux: `PRTPL-1.0.0.AppImage`

## Project layout

    main.js            Electron main process (window, menu, auto-update)
    src/index.html     App screens
    src/styles.css     Base theme (PRTPL colours, glass panels, background)
    src/app.css        Database screens, forms, tables, PRTPL header logo
    src/script.js      Intro animation, header brand, theme settings
    src/app.js         Vehicle data, Excel import, log
    src/vendor/        Bundled xlsx library (works offline)
    src/assets/logo.svg  PRTPL logo mark
    build/             App icons (icon.ico, icon.png, icon.svg)

## Updating the software

See `UPDATE-GUIDE.md` in the GitHub kit for how to publish a new version
through GitHub Releases. Installed copies check for updates automatically
and offer to restart when an update has downloaded.
