# PRTPL — Vehicle Database (Desktop)

Electron desktop application for PRTPL fleet records: vehicle register,
Excel/CSV bulk import, column management and an audit log. All data is
stored on the computer itself (browser local storage inside the app).

## Run it during development

Requirements: Node.js 18 or newer.

    npm install
    npm start

## Database setup (PostgreSQL)

1. Install PostgreSQL on the office PC (postgresql.org). Note the `postgres` admin password.
2. In pgAdmin, open the Query Tool on the `postgres` database and run
   `database/01-create-database.sql` (change the password in it first).
3. Open the Query Tool on the `prtpl` database and run `database/02-create-tables.sql`.
4. Create the settings file `prtpl-db.json` in the PRTPL app data folder
   (`%APPDATA%\PRTPL\` on Windows). Copy `database/prtpl-db.example.json` and fill in the
   password you set in step 2. If the path is wrong, the app shows the exact path it expects.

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
    src/app.js         Vehicle screens, Excel import, log (uses the database)
    db.js              PostgreSQL access (main process only)
    preload.js         Safe bridge between the page and db.js
    database/          SQL setup scripts and settings example
    src/vendor/        Bundled xlsx library (works offline)
    src/assets/logo.svg  PRTPL logo mark
    build/             App icons (icon.ico, icon.png, icon.svg)

## Updating the software

See `UPDATE-GUIDE.md` in the GitHub kit for how to publish a new version
through GitHub Releases. Installed copies check for updates automatically
and offer to restart when an update has downloaded.
