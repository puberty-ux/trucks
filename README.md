# Tractor Parts · پرزه‌جات تراکتور

An offline shop app for selling tractor parts, in **Dari and English**. It runs on a Windows computer as a normal program, and on Android phones and tablets as an installed app. It needs no internet and no server: everything is saved on the device.

## Try it

Open on any phone or computer, no install needed (after GitHub Pages is turned on, see *Phone app* below):

| Link | |
|---|---|
| **[Example in Dari](https://puberty-ux.github.io/trucks/?demo)** | Starts with 70 example tractor parts. |
| **[Example in English](https://puberty-ux.github.io/trucks/?demo&lang=en)** | The same, in English. |
| [The real app](https://puberty-ux.github.io/trucks/) | Starts with the 3-step setup. |

## Download

- **Windows:** open [Releases](../../releases/latest) and download
  - `Tractor-Parts-Setup-….exe` to install it with a desktop shortcut (Windows 10/11, 64-bit or 32-bit), or
  - `Tractor-Parts-Portable-….exe` to run it without installing.
- **Android:** download `Tractor-Parts.apk` from the same page, open it, and allow installing from your browser or file manager when asked. Installing a newer APK over the old one keeps your data.

Every push to `main` builds new Windows and Android downloads automatically (GitHub Actions → *Build apps*).

## What it does

| Screen | |
|---|---|
| **Home** · خانه | Six big buttons for the daily jobs (new sale, find a part, add a part, stock arrived, take a payment, reports), today's sales and profit, what's running low, latest bills. |
| **Sell** · فروش | Search by name (Dari or English), part number, OEM number, brand, tractor model or shelf; or tap a part group. Tap **+** to add. Change quantity or price on the bill, discount, cash or credit (قرض) with part paid now. Print or send the bill (WhatsApp, etc.). |
| **Parts** · پرزه‌جات | Every part in 23 groups: engine, fuel, filters, cooling, gaskets & seals, clutch, gearbox, PTO, axles, hydraulics, hitch & 3-point linkage, brakes, steering, electrical, lights & gauges, bearings, belts & hoses, tyres, body/cab/seat, oils, bolts, tools, other. Green / orange / red stock badges. Add stock, take out, count, and see each part's stock history. |
| **Bills** · بل‌ها | Every sale by day, search by bill number, part or customer, reprint, take parts back, or cancel a bill (stock goes back). |
| **Customers** · مشتریان | Name, phone, village, their tractor, what they owe, old debt from the notebook, payments, a dated account history and a printable statement. |
| **Stock in** · آمد جنس | Record a delivery (parts, quantity, price paid, supplier); the buy price updates. A list of what to order, which can be sent to a supplier. Suppliers. |
| **Reports** · گزارش | Day, month or year (Solar Hijri or Gregorian): sales, profit, bills, pieces sold, cash in, credit given, debts collected, stock bought, best-selling parts, sales by group, stock value. Excel (CSV) export. |
| **Settings** · تنظیمات | Language, dark steel or light look, calendar, Persian or Western digits, bill paper (58 mm, 80 mm or A4), shop details, backups and restore, Excel files, delete the example parts. |

## Your data

Data lives only on the device where it was entered. The Windows and Android apps save a backup every day by themselves and keep the last 30; you can also choose the backup folder (another drive, a flash drive, an SD card) and restore from any backup.

- Windows: `Documents › Tractor Parts › Backups` (Excel files in `Exports`)
- Android: `Documents › TractorParts › Backups` (Excel files in `Exports`)

## Phone app without the APK

The **Publish phone app** workflow puts the app on GitHub Pages. One-time setup: repo **Settings › Pages › Source: GitHub Actions**. Then open the address in Chrome on the phone and tap ⋮ → **Install app**; after the first open it works offline.

## Code

Plain HTML, CSS and JavaScript in `app/` (no build step). `app/js/core.js` holds the shop's rules and is tested with `npm test`. Windows wraps it with Electron (`electron/`); Android with Capacitor (`mobile/`).
