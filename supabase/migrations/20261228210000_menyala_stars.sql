-- «Меняла»: продажа звёзд за USDT (TON). Всё лежит в своей схеме и наружу через API базы не отдаётся:
-- читает и пишет только функция menyala.
create schema if not exists menyala;
revoke all on schema menyala from public;

create table menyala.settings (
  id boolean primary key default true check (id),
  star_usd numeric(10,6) not null default 0.018 check (star_usd > 0),
  wallet text not null default '',
  operator boolean not null default false,
  minutes integer not null default 15 check (minutes between 5 and 120)
);
insert into menyala.settings default values;

create table menyala.orders (
  id uuid primary key default gen_random_uuid(), -- он же секретная ссылка клиента на заявку
  no bigint generated always as identity (start with 1048) unique,
  username text not null check (username ~ '^[A-Za-z][A-Za-z0-9_]{4,31}$'),
  stars integer not null check (stars between 50 and 999999),
  star_usd numeric(10,6) not null,
  amount numeric(14,4) not null check (amount > 0),
  wallet text not null,
  status text not null default 'wait' check (status in ('wait','check','payout','done','closed','dispute','refund')),
  source text not null default '',
  created_at timestamptz not null default now(),
  deadline timestamptz not null,
  updated_at timestamptz not null default now()
);
-- Две живые заявки не могут ждать одинаковую сумму: по сумме оператор узнаёт платёж.
create unique index orders_live_amount on menyala.orders (amount) where status in ('wait','check','dispute');
create index orders_status on menyala.orders (status, created_at desc);
create index orders_source on menyala.orders (source, created_at desc);

create table menyala.events (
  id bigint generated always as identity primary key,
  order_id uuid not null references menyala.orders (id),
  at timestamptz not null default now(),
  who text not null check (who in ('client','operator','server')),
  was text,
  became text not null,
  note text not null default ''
);
create index events_order on menyala.events (order_id, at);

create table menyala.bad_logins (source text not null, at timestamptz not null default now());
create index bad_logins_source on menyala.bad_logins (source, at);

-- Второй замок на случай, если схему когда-нибудь откроют через API: без правил доступа никто ничего не видит.
alter table menyala.settings enable row level security;
alter table menyala.orders enable row level security;
alter table menyala.events enable row level security;
alter table menyala.bad_logins enable row level security;
