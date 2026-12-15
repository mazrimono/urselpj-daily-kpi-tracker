# URSELPJ Daily Sales & KPI Capture System (9 Outlets)

A mobile-first Daily Sales, Walk-In, and End-of-Day (EOD) KPI Tracking web application built for all 9 **Unifi Retail Selangor & Petaling Jaya (URSELPJ)** outlets using **React**, **TypeScript**, **Tailwind CSS**, and **Firebase Firestore**.

## Features

- **4-Digit PIN Access Control**: Strict 9-outlet selector with per-outlet PINs (`1001`–`1009`) and Regional State Head master PIN (`5445`).
- **Tab 1 — Outlet Live Tracker**:
  - One-click **Copy Yesterday's Target** & toggleable **Target Setup Mode**.
  - Mobile-friendly `+1` / `-1` quick-tap steppers + direct numeric inputs across the exact 4-section KPI template (`CONSUMER`, `SME`, `SMART DEVICES / SMART HOME`, `SUMMARY & CONVERSION`).
  - `UNI5G 39 & 69` and `SIM Contract (30%)` breakdown sub-rows under `UM Consumer` (excluded from Total Sales sum to prevent double-counting, with live combined `%` badge).
  - Timestamped **Live Audit Trail** with optional Staff Name tag.
  - **EOD Declaration Lock** (`IN PROGRESS` → `EOD DECLARED` with timestamp and manager unlock option).
- **Tab 2 — URSELPJ Regional Master Dashboard**:
  - Live 9-outlet **Submission Tracker** (Declared / In Progress / No Data).
  - Real-time consolidated 9-outlet KPI spreadsheet summing Target, Actual, Achievement %, Walk-In, and Sales Conversion %.
- **One-Click EOD Exports (Both Tabs)**:
  - **Official Report Card (PNG)** (2x high-resolution image matching the official green/yellow/blue KPI table layout + live preview modal).
  - **Copy WhatsApp Report** (formatted text with status emojis).
  - **Export CSV / Excel** (all 9 outlets + Regional Consolidated Total).

## Default Outlet PINs

| Outlet | Default PIN |
| :--- | :---: |
| Unifi Store Shah Alam | `1001` |
| Unifi Store Setapak | `1002` |
| Unifi Store Kepong | `1003` |
| Unifi Store Bukit Raja | `1004` |
| Unifi Store Kajang | `1005` |
| Unifi Store Damansara Utama | `1006` |
| Unifi Store Kuala Selangor | `1007` |
| Unifi Store Kuala Kubu Bharu | `1008` |
| Unifi Store Banting | `1009` |
| **Regional Admin / State Head (All 9 Outlets)** | **`5445`** |

## Local Development

```bash
npm install
npm run dev
```

## Connecting Firebase Firestore (Real-Time Multi-Device Sync)

1. Create a Firebase project at [console.firebase.google.com](https://console.firebase.google.com) and enable **Cloud Firestore**.
2. Register a Web App in Firebase Project Settings to get your config values.
3. Either:
   - **Option A (Recommended for Deployment)**: Copy `.env.example` to `.env` (or add these variables in Vercel Project Settings → Environment Variables):
     ```env
     VITE_FIREBASE_API_KEY=your_api_key
     VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
     VITE_FIREBASE_PROJECT_ID=your_project_id
     VITE_FIREBASE_STORAGE_BUCKET=your_project.firebasestorage.app
     VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
     VITE_FIREBASE_APP_ID=your_app_id
     ```
   - **Option B (In-App Quick Connect)**: Click the **Local Sync** button in the top-right header of the app and paste your Firebase credentials directly.
4. Deploy the included Firestore rules:
   ```bash
   firebase deploy --only firestore:rules
   ```

## Deployment

### Option 1: Vercel (Fastest)
1. Import this GitHub repository at [vercel.com/new](https://vercel.com/new).
2. Add the `VITE_FIREBASE_*` environment variables (optional — works immediately in Local Sync mode even without them).
3. Click **Deploy** (`vercel.json` is pre-configured).

### Option 2: Firebase Hosting
```bash
npm install -g firebase-tools
firebase login
firebase use --add   # select your Firebase project
npm run build
firebase deploy
```
