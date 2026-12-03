# Changelog

## 1.1.0
- Vehicle records are stored in PostgreSQL (database `prtpl`, table `vehicle_details`).
- Adding columns creates real database columns; modify, delete and Excel import write to the database.
- Activity log is stored in the database (table `activity_log`).
- Settings are read from `prtpl-db.json` in the app data folder. The password is not stored in the code.

## 1.0.0
- First desktop release of PRTPL Vehicle Database (Electron).
- New PRTPL brand header and logo mark.
- Vehicle records: search, modify, delete, add custom columns.
- Excel / CSV bulk import keyed on Vehicle No.
- Activity log with timestamps.
- Automatic update checks through GitHub Releases.
