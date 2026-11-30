# Bolo Bill — Voice-First Business Management (Manisha Electricals)

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-WAL-003B57?logo=sqlite&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

**Speak. Bill. Manage.**

Bolo Bill is a voice-first business management application built to simplify billing, quotations, inventory management, WhatsApp bill sharing, customer credit/debit tracking, and payment reminders for small retail shops in India.

Built initially for **Manisha Electricals (Nirmal, Telangana)** for the **Scaler × Wispr Flow "India Runs on Voice" Hackathon**, Bolo Bill lets shop owners and counter workers run everyday operations by speaking in **English, Telugu (`తెలుగు`), Hindi (`हिन्दी`), or mixed shop language**—and switch the entire website UI between English, Telugu, and Hindi.

---

## 1. The Problem

Small retail businesses—especially electrical, hardware, and construction supply counters—still rely on handwritten bills, memory, and paper *khata* notebooks:

- Preparing multi-item customer quotations manually while buyers wait is slow and error-prone.
- Counter workers who are uncomfortable with typing struggle with traditional desktop billing software.
- Searching physical credit notebooks by customer name or pending amount takes too long.
- Shop owners lack an easy way to enforce catalogue prices with workers while keeping discount/finalization control for themselves.
- Tracking who owes money, who paid, and following up on promised payment dates is easy to miss without reminders.

## 2. Our Solution

Bolo Bill puts **voice first** on top of a fast, persistent SQLite ledger:

- Workers **speak or dictate items** (e.g., *"Two bundles of Havells 1.5 mm wire, three Crompton ceiling fans, twenty LED bulbs of 9 watts"*) and Bolo Bill pulls exact rates from the SQLite product catalogue.
- Owners can toggle **Owner Mode** (optionally protected by an Owner PIN) to edit item rates, apply flat (`₹`), percentage (`%`), or final-price discounts, and send the bill directly to the customer's **WhatsApp** or export a **PDF quotation**.
- New inventory items can be added by **voice / mic** (Wispr Flow API, Wispr Flow dictation extension, or Browser Speech Recognition).
- Customers can be searched by **voice**, tracked with explicit **Credit (Has to Pay)** and **Debit (Paid to Us)** entries, and scheduled with **payment reminders & calendar alerts** (`.ICS` download, Google Calendar, and in-app due notifications).

---

## 3. Key Features

### Voice-Based Billing & Quotations
- Convert spoken multi-item commands (English, Telugu, Hindi, or mixed) into structured estimate rows.
- Interactive disambiguation cards when a spoken phrase matches multiple brands or specifications (never guesses prices).
- Voice edits (*"Add one more fan"*, *"Change wire quantity to three"*, *"Remove LED bulbs"*), plus manual add/edit fallback.
- **Worker Mode vs. Owner Mode**: lock catalogue prices for counter workers, or unlock Owner Mode to override rates, apply `₹` / `%` / `Final ₹` discounts, and finalize saved estimates.
- Export branded **jsPDF** quotations or send itemized bills directly to the customer's mobile number on **WhatsApp**.

### Inventory & Voice Add-Item
- Full product catalogue with category tabs, brand filters, low-stock highlights, and CSV bulk import.
- **Add New Item by Voice**: speak item details (*"Add new item Havells 4 mm wire 2200 rupees per bundle stock 15"*) to auto-fill product name, brand, category, specification, unit, price, and stock.
- Voice search across product names, brands, and specifications.

### Customer Directory & Voice Search
- **Voice Search**: tap the mic button next to the search bar or say *"Search customer Ramesh"* to filter by name, phone, or area.
- **Credit / Debit Ledger**: record **Credit (Has to Pay)** sales and **Debit (Paid to Us)** payments (Cash, UPI, Bank Transfer, Cheque) with full per-customer transaction history.

### Pending Dues, Collections & Reminders / Calendar
- Filter pending dues by **All Pending**, **Today's Collection**, or **Above ₹10,000**, with voice queries (*"Who owes us money?"*, *"Ramesh pending entha?"*).
- Duplicate-submission idempotency protection and over-payment prevention when recording payments.
- **Reminders & Calendar**: set follow-up intervals (`+3`, `+7`, `+15`, `+30` days or custom date/time), view scheduled dates, export `.ICS` calendar events (with 30-minute `VALARM`), open **Google Calendar**, send **WhatsApp reminders**, or enable desktop alerts.

### Multi-Language UI & Voice
- Switch the website interface between **English**, **Telugu (`తెలుగు`)**, and **Hindi (`हिन्दी`)** from the top bar at any time.

---

## 4. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite |
| Styling | Tailwind CSS v4, Lucide React |
| Backend | Node.js 22, Express.js, TypeScript (`tsx`) |
| Database | SQLite (`better-sqlite3`, WAL mode, integer paise currency storage) |
| Voice Recognition | Wispr Flow REST API adapter + Browser Web Speech Recognition fallback |
| AI Enhancement | Optional Google Gemini API (`@google/genai`) |
| PDF Generation | jsPDF |
| Containerization | Docker, Docker Compose, Nginx |

---

## 5. System Architecture

```text
                       USER (Shop Owner / Counter Worker)
                                      |
                                      v
                        React + TypeScript Frontend
                     (English / Telugu / Hindi UI + Voice)
                                      |
          +---------------------------+---------------------------+
          |                                                       |
          v                                                       v
 Browser Speech Recognition /                       REST API (/api/*)
 Wispr Flow Dictation / Audio                       (Nginx proxy in Docker)
          |                                                       |
          +--------------------------->---------------------------+
                                      |
                                      v
                            Express.js Backend
                     - Deterministic Multilingual Parser
                     - Optional Wispr Flow & Gemini Adapters
                                      |
                                      v
                           SQLite Database (WAL)
             Products | Customers | Estimates | Credit | Payments | Reminders
```

External AI and speech APIs are strictly optional enhancements. Core billing, voice parsing, inventory, credit/debit tracking, WhatsApp sharing, PDF export, and reminders work **without** any external API keys.

---

## 6. Project Structure

```text
bolo-bill---manisha-electricals/
├── backend/
│   ├── Dockerfile
│   └── src/
│       ├── config/database.ts
│       ├── controllers/
│       │   ├── customerController.ts
│       │   ├── dashboardController.ts
│       │   ├── estimateController.ts
│       │   ├── paymentController.ts
│       │   ├── productController.ts
│       │   ├── reminderController.ts
│       │   └── voiceController.ts
│       ├── middleware/errorHandler.ts
│       ├── routes/
│       ├── services/
│       │   ├── geminiService.ts
│       │   ├── parserService.ts
│       │   ├── voiceService.ts
│       │   └── wisprService.ts
│       ├── utils/currency.ts
│       ├── app.ts
│       └── server.ts
├── database/
│   ├── schema.sql
│   └── seed.ts
├── frontend/
│   ├── Dockerfile
│   └── nginx.conf
├── public/
│   └── logo.svg
├── src/
│   ├── components/
│   ├── hooks/useVoiceAssistant.ts
│   ├── i18n/
│   │   ├── LanguageContext.tsx
│   │   └── translations.ts
│   ├── pages/
│   │   ├── Collections.tsx
│   │   ├── Customers.tsx
│   │   ├── Dashboard.tsx
│   │   ├── Estimates.tsx
│   │   ├── Inventory.tsx
│   │   ├── PendingDues.tsx
│   │   ├── Reminders.tsx
│   │   └── Reports.tsx
│   ├── services/
│   ├── types/index.ts
│   ├── utils/
│   │   ├── calendar.ts
│   │   ├── formatters.ts
│   │   └── whatsapp.ts
│   ├── App.tsx
│   └── main.tsx
├── tests/
│   └── parser.test.ts
├── .dockerignore
├── .env.example
├── .gitignore
├── docker-compose.yml
├── package.json
├── server.ts
└── README.md
```

---

## 7. Getting Started (How to Run)

### Prerequisites
- **Option A (Docker — Recommended for 1-command startup):** Docker Desktop
- **Option B (Local Node.js):** Node.js 22+ (LTS) and npm

> **No `.env` file or secret API keys are required.** The app auto-creates and seeds its SQLite database on first startup and opens directly on port `3000`.

---

### Option A: Run with Docker (One Command)

Make sure Docker Desktop is running, then from the project root:

```bash
docker compose up --build
```

Open your browser at:

```text
http://localhost:3000
```

To stop the containers:

```bash
docker compose down
```

- `frontend` serves the production React build via Nginx on port `3000` and proxies `/api/*` requests to `backend:4000`.
- `backend` stores persistent SQLite data inside the named Docker volume `bolobill_sqlite_data` (`/app/data/bolobill.sqlite`).

---

### Option B: Run Locally (Without Docker)

1. Clone the repository and enter the folder:

```bash
git clone https://github.com/Adithi-Garipelly/FlowForge-BoloBill.git
cd FlowForge-BoloBill
```

2. Install dependencies:

```bash
npm install
```

3. Start the unified Express + Vite development server:

```bash
npm run dev
```

4. Open your browser at:

```text
http://localhost:3000
```

Other useful local commands:

```bash
# Type-check TypeScript across frontend and backend
npm run lint

# Run unit and SQLite integration tests
npm test

# Build production frontend bundle into dist/
npm run build

# Start production server (after npm run build)
npm start

# Manually initialize/seed the SQLite database
npm run seed
```

---

## 8. Environment Variables & Optional API Keys

The app starts and runs all core features **without a `.env` file or any API keys**.

If you want to enable live **Wispr Flow API** transcription or **Gemini AI** fallback parsing, copy `.env.example` to `.env` and add your keys:

```bash
cp .env.example .env
```

Edit `.env` and fill in your optional keys:

```env
# Optional: Wispr Flow API key for server-side speech-to-text transcription
# Leave empty to use Browser Web Speech Recognition automatically
WISPR_API_KEY=

# Optional: Google Gemini API key for enhanced multilingual NLU fallback
# Leave empty to use the built-in deterministic multilingual parser
GEMINI_API_KEY=

# Persistent SQLite database file path
SQLITE_DB_PATH=./data/bolobill.sqlite

# Server port (used by local unified server `npm run dev`)
PORT=3000

# Public URL of the running application
APP_URL=http://localhost:3000
```

When using **Docker**, `docker compose up --build` automatically passes `WISPR_API_KEY` and `GEMINI_API_KEY` from your shell environment or `.env` file if present (defaulting cleanly to empty strings if unset).

> **Security note:** Never commit `.env` or real API keys to GitHub. `.gitignore` and `.dockerignore` already exclude `.env*` while keeping `.env.example`.

---

## 9. Example Voice Commands

| Command | Expected Action |
|---|---|
| `"Two bundles of Havells 1.5 mm wire, three Crompton ceiling fans, twenty LED bulbs of 9 watts"` | Adds matched items with catalogue prices to the estimate |
| `"Add one more fan"` / `"Change wire quantity to three"` / `"Remove LED bulbs"` | Modifies items in the active quotation |
| `"Rendu bundles wire add cheyyi"` (Telugu-English) | Parses Telugu quantity and prompts brand clarification |
| `"Teen fan add karo"` (Hindi-English) | Parses Hindi quantity and prompts brand clarification |
| `"Add new item Havells 4 mm wire 2200 rupees per bundle stock 15"` | Pre-fills the Add Product form with parsed details |
| `"Search customer Ramesh"` | Filters customer directory for Ramesh |
| `"Ramesh purchased items worth 14,500 rupees. He will pay next week."` | Opens Credit (Has to Pay) confirmation & schedules reminder |
| `"Ramesh paid 5,000 rupees"` | Opens Debit (Paid to Us) payment confirmation |
| `"Who owes us money?"` / `"Ramesh pending entha?"` / `"Show customers owing more than 10,000"` | Queries SQLite dues and reads out the answer |

*Note: Live microphone capture depends on browser microphone permissions and `SpeechRecognition` support (or `WISPR_API_KEY` when configured). Every voice bar also accepts typed/dictated text (compatible with the Wispr Flow desktop/browser dictation extension) and clickable example chips.*

---

## 10. Dependencies, Reliability & Prototype Scope

- **Zero external lock-in for core workflows**: All catalogue prices, estimates, credit/debit balances, payments, and reminders are stored locally in SQLite and parsed deterministically in [parserService.ts](backend/src/services/parserService.ts).
- **Graceful voice & AI degradation**: If `WISPR_API_KEY` is unset or unreachable, the app falls back to Browser Web Speech Recognition and manual/typed input. If `GEMINI_API_KEY` is unset or rate-limited, the deterministic multilingual parser handles commands locally.
- **Prototype limitations**:
  - Single-shop counter workspace without user accounts/login (includes an optional Owner PIN in *Reports & Settings* for locking estimate rates and discounts).
  - Seeded catalogue prices for Manisha Electricals are sample rates editable from *Inventory*.
  - Shop Settings includes an optional GSTIN profile field; full GST tax-slab invoicing is planned for future production releases.

---

## 11. Project Information

- **Project:** Bolo Bill
- **Initial Business:** Manisha Electricals, Nirmal, Telangana, India
- **Hackathon:** Scaler × Wispr Flow — *India Runs on Voice*
- **Pitch Deck & Demo Video:** *(Add your YouTube demo link and Pitch Deck PDF link here before submitting)*
