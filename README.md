# 🚀 Job Application Tracker & Session Timer Chrome Extension

A feature-rich Chrome Extension (Manifest V3) designed to track job application counts, job roles, company names, career dashboard links, search session timers, and auto-sync entries directly into a **Google Sheet**.

---

## ✨ Key Features

1. **⏱ Live Session Timer**:
   - Track active time spent job hunting with start, pause, and reset controls.
   - Timer state persists in background service worker even when the popup is closed.

2. **📊 Real-time Application Metrics**:
   - Tracks **Today's Applied Count** and **Total Applications** counter.
   - Displays real-time badge on extension icon showing today's count.

3. **🤖 Automatic Tab Detection**:
   - 1-Click "Auto-detect Tab" extracts company name, job role, and career dashboard link from active job site pages (LinkedIn, Indeed, Greenhouse, Lever, Workday, etc.).

4. **🟢 Direct Google Sheets Integration**:
   - Syncs every logged job directly into your Google Sheet via a free Google Apps Script Webhook.
   - Fallback offline storage: Saves applications locally and supports **Sync Unsent Jobs** or **Export to CSV**.

---

## 📥 How to Install in Chrome

1. Open Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** (toggle in the top-right corner).
3. Click **Load unpacked** (top-left).
4. Select this directory: `C:\Users\niyaz\Documents\projects\jobtracking`.
5. Pin the **Job Application Tracker** extension to your browser toolbar!

---

## 📊 Setting up Google Sheets Integration (Free & Easy)

1. Open a new [Google Sheet](https://sheets.new).
2. Click **Extensions** &rarr; **Apps Script**.
3. Replace the code in `Code.gs` with the content from [`google-apps-script.js`](./google-apps-script.js) (or click "Copy Apps Script Code" in extension settings).
4. Click **Deploy** &rarr; **New deployment**.
5. Select type: **Web app**.
6. Set:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
7. Click **Deploy**, authorize permissions when prompted.
8. Copy the generated **Web App URL**.
9. In the Chrome Extension, open **⚡ Settings**, paste the URL into **Google Apps Script Webhook URL**, and click **Save Settings**.

Done! Any job logged in the extension will now instantly populate as a new row in your Google Sheet!

---

## 📁 File Structure

- `manifest.json` - Chrome Extension Manifest V3 configuration
- `background/background.js` - Service Worker for timer tracking, storage, and background sync
- `popup/popup.html` - HTML Interface (Timer, Job Form, History, Settings)
- `popup/popup.css` - Custom styling & layout
- `popup/popup.js` - Popup logic, timer controls, auto-fill script, CSV export
- `content/content.js` - Content script for extracting job info from web pages
- `google-apps-script.js` - Webhook script template for Google Sheets
- `icons/` - Extension icons (16px, 48px, 128px)
