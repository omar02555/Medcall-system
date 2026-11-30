# MEDCALL System Architecture & Phase 2+ Scalability Blueprint

## 1. Phase 1 Implemented Foundation

### Database Layer (PostgreSQL + RLS)
All tables live in `public` with strict Row Level Security enabled (`rls_enabled = true`), minimal role grants (`anon` has zero table privileges; `authenticated` has zero `DELETE` on historical core tables), and a non-exposed `private.is_active_admin()` helper (`SECURITY DEFINER`, `SET search_path = ''`):

- `public.admin_profiles`: Individual `ADMIN` accounts linked `1:1` to `auth.users(id)`. Public registration never creates rows here.
- `public.clubs`: Partner clubs (`HELIOPOLIS`, `ZED`, unlimited future clubs) using status deactivation (`ACTIVE` / `INACTIVE`) rather than destructive deletion.
- `public.sports`: Bilingual (`sport_name_ar`, `sport_name_en`) normalized sports catalog with case-insensitive uniqueness constraints.
- `public.club_sports`: Normalized N:M mapping between `clubs` and `sports` with `UNIQUE (club_id, sport_id)` and `ON DELETE RESTRICT` foreign keys.
- `public.audit_logs`: Append-only administrative activity log populated automatically via PostgreSQL `AFTER` triggers inside the same transaction as every mutation.

### Frontend Layer (React + TypeScript + Tailwind CSS)
- Feature-sliced layout under `src/features/*` (`auth`, `dashboard`, `clubs`, `sports`, `settings`) with shared UI primitives in `src/components/ui/*`.
- Arabic (`ar`) default with `dir="rtl"` and logical CSS spacing utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`), with typed English (`en`) dictionary readiness.

---

## 2. Planned Phase 2+ Extensions (Zero Breaking Rebuilds Required)

The Phase 1 schema is designed so future modules attach cleanly via foreign keys:

1. **Campaign Management (`campaigns`, `campaign_sessions`)**
   - `campaigns`: `club_id -> clubs(id)`, `title`, `start_date`, `end_date`, `status`. Supports single-day, multi-day, week, and month spans.
   - `campaign_sessions`: `campaign_id -> campaigns(id)`, `session_date`, `sport_id -> sports(id)` (validated against `club_sports`), `start_time`, `end_time`, `slot_duration_minutes`, `default_slot_capacity`.

2. **Concurrency-Safe Appointment Slots (`appointment_slots`)**
   - `appointment_slots`: `session_id -> campaign_sessions(id)`, `slot_start`, `slot_end`, `max_capacity INTEGER NOT NULL CHECK (max_capacity BETWEEN 1 AND 40)`, `confirmed_bookings_count INTEGER NOT NULL DEFAULT 0 CHECK (confirmed_bookings_count <= max_capacity)`.
   - **Concurrency Rule (Max 40 Bookings):** Public bookings will execute through an atomic PostgreSQL RPC (`book_appointment_slot`) that locks the target slot row with `SELECT ... FOR UPDATE`, verifies `confirmed_bookings_count < max_capacity` (never exceeding 40), inserts the `bookings` row, and increments `confirmed_bookings_count` in a single transaction—eliminating race conditions under simultaneous booking attempts.

3. **Persistent Players & Separate Medical Questionnaires (`players`, `bookings`, `medical_questionnaires`)**
   - `players`: Persistent player profile (identity/contact/club) linked across multiple campaigns and seasons via `bookings(player_id)`.
   - `medical_questionnaires`: Stored in a separate table linked `1:1` to `bookings(id)` with strict RLS policies isolated from basic public registration lookup.

4. **Forms, PDF Center & Excel Reports**
   - Two-page PDF generation (Page 1: Medical Fitness Certificate, Page 2: Medical Questionnaire) named using player name and booking ID, supporting single downloads, bulk printing, and ZIP export.
   - Normalized relational joins support Daily Booking Excel, Historical Club Excel, Unique Players, and Booking History reports.
