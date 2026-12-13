-- Dados do profissional e da página pública (um perfil por conta).
create table profiles (
  user_id bigint primary key references users(id) on delete cascade,
  business text not null default 'Minha barbearia',
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 40),
  phone text not null default '',
  address text not null default '',
  tz text not null default 'America/Sao_Paulo',
  open_min int not null default 540 check (open_min between 0 and 1439),
  close_min int not null default 1080 check (close_min between 1 and 1440),
  days int[] not null default '{1,2,3,4,5,6}',
  step_min int not null default 30 check (step_min in (15, 30, 60)),
  deposit_pct int not null default 50 check (deposit_pct between 10 and 100),
  tolerance_min int not null default 15 check (tolerance_min between 0 and 60),
  check (close_min > open_min)
);

-- Conta do Mercado Pago de cada profissional (tokens criptografados pelo servidor).
create table mp_accounts (
  user_id bigint primary key references users(id) on delete cascade,
  mp_user_id text not null,
  access_enc text not null,
  refresh_enc text not null default '',
  expires_at timestamptz not null,
  connected_at timestamptz not null default now()
);

create table services (
  id bigint generated always as identity primary key,
  user_id bigint not null references users(id) on delete cascade,
  name text not null,
  price numeric(12,2) not null check (price between 1 and 5000),
  duration_min int not null check (duration_min between 5 and 480),
  buffer_min int not null default 10 check (buffer_min between 0 and 120),
  active boolean not null default true
);
create index services_user on services (user_id);

create table clients (
  id bigint generated always as identity primary key,
  user_id bigint not null references users(id) on delete cascade,
  name text not null,
  phone text not null default '',
  email text not null default ''
);
create index clients_user on clients (user_id);

-- Reserva = atendimento. starts_at e ends_at são o horário de parede do profissional (sem fuso).
-- ends_at já inclui a folga depois do atendimento.
create table appointments (
  id bigint generated always as identity primary key,
  user_id bigint not null references users(id) on delete cascade,
  client_id bigint not null references clients(id) on delete cascade,
  starts_at timestamp not null,
  ends_at timestamp not null,
  amount numeric(12,2) not null check (amount >= 0),
  status text not null default 'agendado' check (status in ('aguardando','agendado','andamento','atendido','nao','cancelado','expirado','conflito')),
  paid_on date,
  code text not null unique,
  deposit_pct int not null,
  deposit_amount numeric(12,2) not null check (deposit_amount >= 0),
  hold_expires_at timestamptz,
  mp_pref_id text,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index appointments_agenda on appointments (user_id, starts_at);

create table appointment_items (
  id bigint generated always as identity primary key,
  user_id bigint not null references users(id) on delete cascade,
  appointment_id bigint not null references appointments(id) on delete cascade,
  description text not null,
  amount numeric(12,2) not null check (amount >= 0)
);
create index appointment_items_appt on appointment_items (appointment_id);

-- Cada pagamento recebido: sinal (Mercado Pago) e restante (no local).
create table payments (
  id bigint generated always as identity primary key,
  user_id bigint not null references users(id) on delete cascade,
  appointment_id bigint not null references appointments(id) on delete cascade,
  kind text not null check (kind in ('sinal','restante')),
  amount numeric(12,2) not null check (amount > 0),
  method text not null default 'mercadopago',
  mp_payment_id text unique,
  status text not null default 'aprovado' check (status in ('aprovado','devolvido')),
  paid_at timestamptz not null default now()
);
create index payments_appt on payments (appointment_id);
