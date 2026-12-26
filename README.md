# Vaishnavi Kanna Gym — Full-Stack App

- **Frontend**: React.js + TypeScript + **Tailwind CSS v4** (Vite)
- **Backend**: **FastAPI** (Python 3.11, `psycopg` v3 connection pool, Pydantic v2, `BackgroundTasks` for WhatsApp & notification triggers)
- **Database**: **PostgreSQL 18** (optimized relational schema for **100,000+ / 1 lakh+** members)
- **Authentication**: **JWT (Access + Refresh tokens)** with rotation, PostgreSQL revocation, separate Owner & Staff logins (**no view switch button**)

## Project Structure
```
kanna-gym/
├── backend/
│   ├── requirements.txt
│   ├── .env
│   └── app/
│       ├── main.py              # FastAPI app + CORS + /docs Swagger UI
│       ├── core/                # config.py, database.py (psycopg pool), security.py (JWT + bcrypt)
│       ├── db/                  # schema.sql (100k+ optimized + refresh_tokens), migrate.py, seed.py
│       ├── schemas/             # Pydantic request/response models
│       ├── dependencies/        # auth.py (access token verify, live can_use_app check, RBAC)
│       ├── services/            # auth, dashboard, member, account, request, staff, notification_service
│       └── routers/             # auth, dashboard, members, accounts, requests, staff
└── frontend/                    # React.js + Tailwind CSS v4 mobile-first app
```

## 1. Setup PostgreSQL 18 (`Kanna Gym`)
1. Open [backend/.env](backend/.env) and set your real `DB_PASSWORD` (confirm `DB_NAME=Kanna Gym` matches pgAdmin).
2. Run migration + seed:
   ```powershell
   cd backend
   .venv\Scripts\python.exe -m app.db.migrate
   .venv\Scripts\python.exe -m app.db.seed
   ```

## 2. Run Locally
```powershell
# Terminal 1 — FastAPI Backend (http://localhost:4000/api | Docs: http://localhost:4000/docs)
cd backend
.venv\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 4000 --reload

# Terminal 2 — React + Tailwind Frontend (http://localhost:5173)
cd frontend
npm run dev
```

## 3. Separate Login Flows (No Switch Button)
- **Owner Login** (`/admin/login`): Phone `9848000001` (or `owner@kannagym.com`) / Password `admin123`
- **Staff Login** (`/staff/login`):
  - `Ramesh Goud` (Active): Phone `9848012345` / PIN `1234`
  - `Padma Rao` (Active): Phone `9848067890` / PIN `1234`
  - `Srinu Yadav` (Active): Phone `9848024680` / PIN `1234`
  - `Bhaskar Naidu` (Disabled): Phone `9848013579` / PIN `1234`

## 4. Background Notification & WhatsApp Triggers
See [backend/app/services/notification_service.py](backend/app/services/notification_service.py) — FastAPI `BackgroundTasks` hooks fire automatically on member creation, fee payment, staff request creation, and admin approval/rejection.

## 5. Moving to Cloud PostgreSQL Later
Set `DATABASE_URL` and `DB_SSL=true` in `backend/.env` — zero code changes required.
