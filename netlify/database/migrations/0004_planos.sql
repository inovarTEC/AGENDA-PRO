-- Etapa 3: teste grátis, assinatura, aceite dos termos, registro de erros.
alter table users
  add column trial_ends_at timestamptz,
  add column terms_accepted_at timestamptz,
  add column terms_version text;

-- Contas que já existiam ganham o teste de 7 dias a partir de agora.
update users set trial_ends_at = now() + interval '7 days' where confirmed_at is not null;

-- Um teste por pessoa: guarda só o resumo (hash) do e-mail, não o e-mail.
create table trial_used (
  email_hash text primary key,
  used_at timestamptz not null default now()
);

create table subscriptions (
  user_id bigint primary key references users(id) on delete cascade,
  cycle text not null check (cycle in ('mensal','anual')),
  mp_id text not null unique,
  status text not null,
  paid_until timestamptz,
  updated_at timestamptz not null default now()
);

-- Erros do servidor (sem dados pessoais), guardados por 30 dias.
create table error_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  place text not null default '',
  message text not null,
  stack text not null default ''
);
create index error_log_at on error_log (at desc);
