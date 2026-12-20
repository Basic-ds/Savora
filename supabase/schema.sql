-- Jalankan di Supabase: SQL Editor > New query > paste > Run
create table user_state (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now());
create table transactions (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  data jsonb not null,
  deleted boolean not null default false,
  updated_at timestamptz not null default now());
create index on transactions (user_id, updated_at);

alter table user_state enable row level security;
alter table transactions enable row level security;

create policy own_state on user_state for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy own_tx on transactions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Hak akses Data API. Wajib kalau opsi "Grant API access to new tables automatically" dimatikan (disarankan),
-- dan aman kalau dinyalakan. RLS di atas tetap membatasi setiap baris ke pemiliknya.
revoke all on table user_state, transactions from anon, authenticated, service_role;
grant select, insert, update, delete on table user_state, transactions to authenticated;
grant select, insert, update, delete on table user_state, transactions to service_role;

-- Sudah pernah menjalankan versi lama? Tabel profiles tidak dipakai lagi dan boleh dihapus:
-- drop table if exists profiles;
