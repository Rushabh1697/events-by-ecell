-- Initial reporting tables for an empty Supabase project.
create table public.events (
 id text primary key,
 name text not null,
 club text not null,
 date date not null,
 capacity integer not null check (capacity >= 0)
);
create table public.tickets (
 id text primary key,
 event_id text not null references public.events(id),
 issued date not null default (now() at time zone 'Asia/Kolkata')::date,
 amount integer not null check (amount >= 0),
 status text not null default 'Valid' check (status in ('Valid', 'Checked in', 'Refunded'))
);
alter table public.events enable row level security;
alter table public.tickets enable row level security;
revoke all on public.events, public.tickets from anon, authenticated;
grant select on public.events, public.tickets to service_role;

-- Run from here when upgrading the original reporting schema.
create table public.clubs (name text primary key, description text not null default '');
insert into public.clubs(name) select distinct club from public.events;
insert into public.clubs(name) values ('E-Cell') on conflict do nothing;
create table public.managers (email text, club text references public.clubs(name), primary key(email,club));
alter table public.events
 add foreign key (club) references public.clubs(name),
 add price integer not null default 0 check(price>=0),
 add venue text not null default '',
 add starts text not null default '18:00',
 add description text not null default '',
 add artwork integer not null default 0,
 add questions jsonb not null default '[]',
 add published boolean not null default false;
create table public.orders (
 id text primary key, event_id text not null references public.events(id),
 email text not null, attendee text not null, phone text not null, answers jsonb not null,
 amount integer not null check(amount>=0), created timestamptz not null default now(),
 state text not null check(state in ('Pending','Confirmed','Failed','Review')),
 payment_id text unique
);
create index orders_event on public.orders(event_id,email);
alter table public.tickets add order_id text unique references public.orders(id);
create index ticket_event on public.tickets(event_id);
alter table public.orders enable row level security;
alter table public.clubs enable row level security;
alter table public.managers enable row level security;
revoke all on public.orders,public.clubs,public.managers from anon,authenticated;
