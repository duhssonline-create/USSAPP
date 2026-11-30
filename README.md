# USS Daily Training — Class 7

A school desk for the Upper Secondary Scholarship. Students answer a daily multiple-choice paper in Malayalam or English. Teachers write both language versions of a question, crop a diagram, and publish. Administrators enrol the school, schedule the paper, and read the marks.

## How the school uses it

1. Open the **Administrator** entrance and create the first administrator (full name, username, password).
2. Enrol teachers and students. Each person signs in with that username and password.
3. Assign subjects to each teacher. Malayalam BT is separate from Malayalam AT. Arabic, Sanskrit and Urdu are first languages.
4. Teachers write questions in both languages, mark the correct option, and publish (or send them for approval).
5. The administrator builds a daily paper: date, duration, opening and closing time, and the published questions.
6. Students open the paper, switch medium if they want, and submit. Marks are calculated on the server.

Correct answers stay on the server. Students see them only when that paper’s reveal setting allows it (after the window, immediately after submit, or never).

## Stack

The app is a TanStack Start (React, TypeScript) site with Tailwind. It deploys to Vercel. Accounts use email-and-password sessions; a school username is stored as `<username>@uss.school` so children do not need a personal email. Data lives in Postgres (Neon when published, a local database in the live preview). Schema changes are SQL files in `migrations/`.

Secrets are injected when the app is published. Do not commit passwords or a database URL.

## Publish

Publishing from the project provisions the database, applies `migrations/`, and hosts the site. After publish:

1. Open the administrator entrance on the live site.
2. Create the first administrator.
3. Enrol the staff and students.

To keep a copy in GitHub: create an empty repository, push this project, and do not add a `.env` file. The host injects `DATABASE_URL` and the auth secrets.

## Marking and backups

Marks per correct answer and an optional negative mark are under **Settings**. The hosted database has point-in-time recovery. Use **Reports → Export Excel** for a spreadsheet, or **Print / PDF** for a paper copy.
