# MEDCALL — Medical Campaign Management System (Phase 1)

Administrative web application for **MEDCALL** to manage sports clubs, sports catalogs, club-sport assignments, internal administrators, and audit logs.

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Backend / Database:** Supabase (PostgreSQL 17, Supabase Auth, Row Level Security, Edge Functions)
- **Language & Layout:** Arabic default (`dir="rtl"`) with English (`dir="ltr"`) support

## Security & Configuration
1. **Environment variables** (`.env.local`):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - Never expose `SUPABASE_SERVICE_ROLE_KEY` in frontend code.
2. **Disable public registration in Supabase Auth**:
   - In Supabase Dashboard → **Authentication → Sign In / Providers**, disable **Allow new users to sign up**.
3. **Provision the first System Administrator**:
   - **Option A (Supabase Dashboard + SQL Editor):**
     1. Go to **Authentication → Users → Add user** (enable *Auto Confirm User*).
     2. Edit `scripts/bootstrap-first-admin.sql` with that email and full name, then run it in the **SQL Editor**.
   - **Option B (Server-side Node script):**
     ```bash
     SUPABASE_URL="https://xpcthwsvhiadqbutizfr.supabase.co" \
     SUPABASE_SERVICE_ROLE_KEY="<your-service-role-key>" \
     node scripts/provision-admin.mjs "Admin Name" "admin@medcall.eg" "StrongPassword123!"
     ```
4. **Deploy the `provision-admin` Edge Function** (for adding additional admins from **System Settings**):
   ```bash
   supabase link --project-ref xpcthwsvhiadqbutizfr
   supabase functions deploy provision-admin
   ```

## Local Development
```bash
npm install
npm run typecheck
npm run build
npm run dev
```
