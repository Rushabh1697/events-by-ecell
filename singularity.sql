create table if not exists public.singularity_teams (
 name text primary key,
 original jsonb not null check(jsonb_typeof(original)='array' and jsonb_array_length(original) between 2 and 4),
 code_hash text not null unique,
 response jsonb,
 revision integer not null default 0,
 updated_at timestamptz,
 check(response is null or (jsonb_typeof(response->'members')='array' and jsonb_array_length(response->'members') between 2 and jsonb_array_length(original)))
);
alter table public.singularity_teams enable row level security;
revoke all on public.singularity_teams from public, anon, authenticated;
create table if not exists public.singularity_payments(
 id text primary key, team text not null references public.singularity_teams(name),
 state text not null default 'Pending' check(state in ('Pending','Confirmed','Failed','Review')),
 amount integer not null check(amount=1000), payment_id text unique, created timestamptz default now()
);
create unique index if not exists singularity_active on public.singularity_payments(team) where state in ('Pending','Confirmed');
alter table public.singularity_payments enable row level security;
revoke all on public.singularity_payments from public,anon,authenticated;
alter table public.singularity_teams
 add column if not exists failed_codes integer not null default 0,
 add column if not exists retry_after timestamptz;
