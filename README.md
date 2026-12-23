# DiagMan

DiagMan is an integrated app for managing diagnostic centers. Staff can manage patient records, create and print invoices and reports, track report status, and send notifications to patients.

DiagMan automatically adds up test charges, applies discounts, and calculates the balance due after advance payments. The finance dashboard shows monthly revenue, discounts, weekly sales trends, and revenue by test.

Making it easy to use and navigate by non-technical personnel was one of the biggest objectives of this app. The feedback from users suggests this has been a successful endeavor in that regard.

## Table of contents

- [Features and demos](#features-and-demos)
  - [Patient registration and billing](#patient-registration-and-billing)
  - [Case search and delivery tracking](#case-search-and-delivery-tracking)
  - [Report writing and approval](#report-writing-and-approval)
  - [Finances](#finances)
- [Run locally](#run-locally)
- [Architecture](#architecture)

## Features and demos

### Patient registration and billing

Choose the case type and DiagMan suggests the next ID for that type and year. Record the specimen, referring clinician, collection and receiving dates, and expected delivery date. Add tests and prices, apply a discount, and record any advance payment. Staff can print an invoice as soon as they save the case.

https://github.com/user-attachments/assets/3c77f9b4-1353-4d75-a475-580b08d94eee

### Case search and delivery tracking

Filter the patient list by histopathology or cytopathology, then search within the results. Sort by delivery date to see which reports are due next. Delivered reports stay out of the active list until staff select **Show delivered reports**, which makes it easy to look up a past collection.

https://github.com/user-attachments/assets/10afa3fd-f866-4105-b0a6-8028b2499ee2

### Report writing and approval

Start with a blank report or reuse a template from a previous case. Search templates by anatomical source or diagnosis and mark frequently used ones as favorites. The editor shows fields suited to the specimen type, such as gross description for histopathology or aspiration notes for cytopathology. Staff can save a draft, approve and lock the finished report, then print it and record delivery.

https://github.com/user-attachments/assets/c26a77e4-6b64-4d2a-bc18-e2f847227fde

### Finances

Choose a month to see revenue and discounts alongside the previous month and the monthly average. The weekly chart separates histopathology from cytopathology, while the breakdown by test shows which services contributed most to revenue.

https://github.com/user-attachments/assets/c439db0c-c844-46c6-a95f-b5b68988592b

## Run locally

**Terminal 1 — Start libSQL**

```sh
mkdir -p "$HOME/.local/share/diagman"
sqld --http-listen-addr 127.0.0.1:8080 --db-path "$HOME/.local/share/diagman/diagman.sqld"
```

**Terminal 2 — Set up a fresh checkout**

```sh
pnpm install
cp .env.example .env
cd worker
pnpm install
echo 'TURSO_DB_URL="http://127.0.0.1:8080"' > .dev.vars
pnpm db:push
node cli/local-reports.js
pnpm cli user add  # Choose Admin
cd ..
```

**Start the app**

```sh
pnpm start
```

Open [localhost:1420](http://localhost:1420).

## Architecture

- **Client** — [Vue 3 and TypeScript](src/) power both the browser app and the [Tauri desktop shell](src-tauri/). Vue Router handles navigation, Pinia holds session state, Quill edits reports, and D3 renders the finance charts.
- **API** — A [Cloudflare Worker](worker/src/worker.ts) routes HTTP requests through [itty-router](worker/src/router.ts). The Worker checks sessions and roles, validates form data with Zod, and runs the case, report, and billing logic.
- **Storage** — The [libSQL client](worker/src/db/conn.ts) connects the Worker to Turso or a local libSQL server. The client app can queue patient and test changes in browser storage and [retry them on startup](src/helpers/offline.ts).
