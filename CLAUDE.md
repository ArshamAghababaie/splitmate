# Expense Splitter

A mobile-first expense-splitting and simple debt-tracking web app for a small private friend group (~10-30 users). Think Splitwise but simpler. Single currency: Iranian Toman, integer amounts only (no decimals).

## Tech Stack

- **Framework:** Next.js (App Router) with TypeScript (strict mode)
- **Styling:** Tailwind CSS
- **Backend:** Supabase (Postgres + Auth with Google sign-in) — not wired up yet
- **Deployment:** Vercel

## Folder Structure

- `app/` — Next.js App Router routes and layouts
- `components/` — Shared, reusable UI components
- `lib/` — Utility functions and service clients (e.g., Supabase client)
- `types/` — Shared TypeScript type definitions
- `public/` — Static assets

## Commands

- `npm run dev` — Start dev server
- `npm run build` — Production build
- `npm run lint` — Run ESLint

## Database Schema

10 tables: `profiles`, `groups`, `group_members`, `categories`, `expenses`, `expense_splits`, `settlements`, `pending_members`, `group_pending_members`, `invitations`. Full schema in `supabase/schema.sql`; pending-member tables in `supabase/migrations/001_pending_members.sql`; category hierarchy in `supabase/migrations/005_category_hierarchy.sql`.

- All monetary amounts are integers (Iranian Toman, no decimals)
- `categories` is two-level: parent group rows (`parent_id is null`) and leaf subcategory rows (`parent_id` set, self-referencing FK). `expenses.category_id` always points at a leaf row. Ordinary users may only insert leaf rows (RLS `parent_id is not null` check) — groups are curated reference data.
- `expenses.group_id` is nullable — null means a quick loan between two people
- Security hardening (RPC caller checks, execute grants, membership policies) in `supabase/migrations/006_security_hardening.sql`. The repo's SQL files do not fully mirror the live DB; snapshot it with `supabase/inspect_live_db.sql` before changing functions or policies.
- Profile privacy (migrations 009/010): `profiles` and `pending_members` are readable only for connected people (`can_see_profile` / `can_see_pending_member`). Look up anyone else by exact email via the `find_profile_by_email` RPC; get-or-create pending rows via `ensure_pending_member` — never query those tables by email directly.
- RLS enabled on every table. Policies use a `SECURITY DEFINER` function `is_group_member(group_id, user_id)` to check group membership without infinite recursion on `group_members`
- A trigger on `auth.users` auto-creates a `profiles` row on sign-up
- Supabase clients: `lib/supabase/client.ts` (browser), `lib/supabase/server.ts` (server)

## Authentication

- Auth is handled by Supabase Auth + Google OAuth
- Callback route: `app/auth/callback/route.ts` exchanges the OAuth code for a session
- `middleware.ts` protects all routes — unauthenticated users are redirected to `/login`
- Session is cookie-based (Supabase SSR pattern via `lib/supabase/middleware.ts`)
- User profile data lives in the `profiles` table (auto-created by trigger on sign-up); display metadata also available via `session.user.user_metadata`

## API Routes

- `GET  /api/groups` — list groups the current user belongs to (with member count)
- `POST /api/groups` — create a group (body: `{ name }`)
- `GET  /api/groups/[id]` — group details + members with profiles
- `POST /api/groups/[id]/members` — add a member by email (body: `{ email }`); also makes them the caller's friend (pending friend if not signed up)
- `POST /api/groups/[id]/pending-members/[pendingId]/invite` — fresh/reused group invite text for a pending member (any group member)
- `GET  /api/groups/[id]/expenses` — list group expenses with splits, category, payer
- `GET  /api/groups/[id]/balances` — calculated balances and simplified debts for a group
- `POST /api/expenses` — create expense with splits atomically (body: `{ groupId, paidBy, categoryId, amountToman, description, expenseDate, splits }`)
- `GET  /api/expenses/[id]` — single expense with splits, category, payer
- `POST /api/settlements` — record a settlement (body: `{ groupId, fromUser, toUser, amountToman }`)
- `GET  /api/categories` — list parent category groups, each with a nested `subcategories` array
- `GET  /api/invitations/[token]` — public (no auth); returns `{ groupName, invitedByName, email }` or 404/410 (`groupName` is null for a friend invite)
- `GET  /api/friends` — registered friends, then pending friends (`is_pending: true`, `id` = pending_members id)
- `POST /api/friends` — body `{ email }`; unknown email → pending friend + `{ inviteUrl, inviteText }`
- `DELETE /api/friends/[id]` — profile id or pending_members id
- `POST /api/friends/[id]/invite` — fresh/reused invite text for a pending friend

## Business Logic

- `lib/balance.ts` — pure functions for balance calculation (`calculateBalances`, `simplifyDebts`, `calculateGroupDebts`) and splitting (`splitEqually`, `splitByPercentage`). Zero side effects, tested with node:test.
- `lib/expense-service.ts` — `createExpenseWithSplits()` handles atomic expense + splits insertion with manual rollback on failure.

## Design System

Neubrutalist visual language: hard ink borders (`2px solid #0D0D0D`), offset box-shadows (`4px 4px 0px #0D0D0D`), press-effect on hover/active, rounded-lg corners.

- **Fonts:** Space Grotesk (display/headings/amounts), Inter (body) — loaded via Google Fonts in `globals.css`
- **Colors:** warm off-white bg (`#FFFDF7`), yellow primary (`#FFD600`), green positive (`#00C566`), red negative (`#FF3B3B`), ink (`#0D0D0D`) — defined as CSS vars via `@theme inline` in `globals.css`
- **Icons:** `lucide-react` — category icons mapped in `lib/category-icons.ts`
- **Avatars:** deterministic color from user ID hash — `lib/avatar-colors.ts`
- **Amounts:** Latin numerals with comma formatting, currency label "تومان" — `lib/format.ts`

### Component Library (`components/`)

- `ui/` — Button (primary/secondary/ghost/danger), Card, Input, Drawer (bottom sheet), Avatar, Badge, AmountDisplay, EmptyState, SkeletonCard
- `layout/` — BottomNav (4 tabs), PageHeader (sticky top bar), FAB (floating action button)
- `shared/` — CategoryPicker, SplitTypeSelector

### App Routes (under `(app)/` route group with BottomNav)

- `/dashboard` — overview: net balance, group list, recent debts, FAB → add expense
- `/groups` — group list with create drawer
- `/groups/[id]` — group detail with tabs (expenses, balances, members)
- `/balances` — all debts across groups with settle-up flow
- `/profile` — user info + sign out

## Mobile & PWA

- The app is a PWA: manifest at `public/manifest.json`, icons at `public/icons/`
- Service worker at `public/sw.js` (hand-written, network-first for navigation with offline fallback, cache-first for Google Fonts)
- Service worker is registered only in production via `components/ServiceWorkerRegistrar.tsx`
- Bottom navigation (`components/layout/BottomNav.tsx`) for mobile (`md:hidden`); desktop nav unchanged
- Pull-to-refresh component at `components/ui/PullToRefresh.tsx`
- Haptic feedback utilities in `lib/haptics.ts` — called on expense/settlement success/error and bottom nav tab changes
- Install banner in `components/ui/InstallBanner.tsx` — handles both Android (`beforeinstallprompt`) and iOS (static instructions)
- Safe area insets handled via CSS `env()` variables in `globals.css`
- Offline fallback at `/offline`
- Viewport includes `viewport-fit=cover` for iPhone safe areas
- `touch-action: manipulation` on buttons/links to eliminate 300ms tap delay
- Form inputs use `font-size: 16px` minimum to prevent iOS auto-zoom
- Icon generation script: `node scripts/generate-icons.mjs` (uses `sharp`)

## Pending Members

Migration file: `supabase/migrations/001_pending_members.sql` (run once in Supabase SQL Editor).

### New tables

- **`pending_members`** — one row per uninvited email (`id`, `email` UNIQUE, `invited_by`, `created_at`). Deleted automatically on promotion.
- **`group_pending_members`** — join table linking a group to its pending members (`group_id`, `pending_member_id`, `invited_by`, `invited_at`). Deleted on promotion.
- **`invitations`** — one invitation token per (email, group) pair (`id`, `token` UNIQUE, `email`, `group_id`, `pending_member_id`, `invited_by`, `expires_at` 7 days, `accepted_at`).

### `expense_splits` changes

The old composite PK `(expense_id, user_id)` was replaced by a surrogate UUID PK (`id`). `user_id` is now nullable. A new `pending_member_id UUID` column (FK → `pending_members`) was added. A CHECK constraint enforces `num_nonnulls(user_id, pending_member_id) = 1` — exactly one must be set.

### Auto-promotion flow

A trigger on `auth.users` INSERT (`handle_new_user`) auto-creates the `profiles` row **and** checks for a matching `pending_members.email`. If found it:
1. Inserts real `group_members` rows for every group the pending member belonged to
2. Updates `expense_splits` to point to the new profile (`user_id = NEW.id, pending_member_id = NULL`)
3. Marks related `invitations` as accepted
4. Deletes the `group_pending_members` and `pending_members` rows

### Invite flow

`POST /api/groups/[id]/members` returns one of:
- `{ status: 'added', member }` (201) — email already registered; added directly
- `{ status: 'pending', pendingMember, inviteUrl, inviteText }` (200) — email unknown; pending member created and invite text generated

Invite URL pattern: `/invite/[token]` — public page, no auth required. **No email is sent**; the inviter copies and shares the text manually.

The `/invite/[token]` page renders a server component that fetches invitation details directly via the Supabase server client. It shows a "Continue with Google" button that starts the standard OAuth flow.

## Pending Friends

Migration `supabase/migrations/007_pending_friends.sql`. `pending_friendships (user_id, pending_member_id)` reuses `pending_members`, so one pending email can be both someone's pending friend and a pending group member. Friend invitations are `invitations` rows with `group_id = null`. `handle_new_user` turns pending friendships into `friendships` on sign-up. Friendships are mutual (migration 008): rows stay directional, but the `friendships_mutual` trigger mirrors every insert/delete, so the API only ever writes the caller's own side. `pending_member_is_linked()` counts both group links and pending friendships, so a pending member is only deletable once nothing references it.

## Environment Variables

Copy `.env.local.example` to `.env.local` and fill in values. Never commit `.env.local`.
