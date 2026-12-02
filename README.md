# Majlis audio library

A proof of concept for listening to community lessons and managing scholars, collections, recordings, and scoped administrators. React and TypeScript provide the listener site and separate `/admin` interface; FastAPI provides the API.

## Local setup

1. Create a Python environment and install `backend/requirements.txt`.
2. Create `backend/.env` using `backend/.env.example` as a guide. Set `APP_SECRET` to a unique random value of at least 32 characters and `BOOTSTRAP_PIN` to a private six-digit PIN. The first startup creates a primary admin. Keep `APP_SECRET` stable: changing it invalidates PIN lookup for existing admins.
3. From `backend`, run `../.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000`.
4. From `frontend`, run `npm install` and `npm run dev`. Open the URL printed by Vite; append `/admin` to sign in.

Without Cloudinary credentials, MP3 uploads are stored locally under `backend/media`; this is for local demonstrations only. Configure `CLOUDINARY_URL` in the backend environment to upload to Cloudinary instead. Uploads pass through the backend and are limited to 50 MB. Only upload recordings you have permission to publish.

## Online demo

For a persistent online demo, configure a hosted PostgreSQL `DATABASE_URL`, a stable unique `APP_SECRET`, a private initial `BOOTSTRAP_PIN`, and `CLOUDINARY_URL` on the backend. Set `ALLOWED_ORIGINS` to the exact frontend HTTPS origin and `COOKIE_SECURE=true`; set the frontend build variable `VITE_API_URL` to the backend HTTPS URL. Configure a static-site rewrite to `/index.html` for `/admin`. The API expects a single server instance for its in-memory login rate limit.

Render's free web-service filesystem is temporary: SQLite and local audio will be lost on restart, redeploy, or spin-down. Use hosted storage for an online demo and keep independent backups. Cross-site cookies can be blocked by browser privacy settings; a same-site deployment is preferable. Check free-tier limits and billing settings before deployment.

## Important limitations

- This is a POC, not production-ready authentication. Six-digit PINs have limited entropy; the in-memory global rate limit resets on restart and does not coordinate across instances. Keep the admin interface private and review security before broader access.
- Audio stored locally or on Cloudinary uses public URLs, even while a recording is a draft. The publication and download controls govern the library interface, not access to a known audio URL. Do not upload private recordings.
- Cloudinary uploads, account setup, real long recordings, hosted PostgreSQL, and deployed browser behavior require testing with your own accounts. Keep original recordings and back up the database.

## Checks

Run `../.venv/bin/python -m pytest -q` from `backend`, and `npm run build` from `frontend`.