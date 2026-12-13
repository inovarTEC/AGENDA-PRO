-- Etapa 2: gestão (Início, Agenda, Clientes, Resultado, checklists, backup).
alter table profiles
  add column full_day int not null default 8 check (full_day between 1 and 20),
  add column last_backup_at timestamptz;

alter table appointments
  add column arrived_at timestamp,
  add column left_at timestamp,
  add column archived boolean not null default false;

-- Item do atendimento: serviço (soma no total) ou material (gasto seu; só soma no total se for cobrado).
alter table appointment_items
  add column kind text not null default 'servico' check (kind in ('servico','material')),
  add column charge boolean not null default true;

-- Ganhos e gastos lançados à mão. Gasto parcelado vira uma linha por mês, ligadas por group_key.
create table entries (
  id bigint generated always as identity primary key,
  user_id bigint not null references users(id) on delete cascade,
  kind text not null check (kind in ('ganho','gasto')),
  description text not null,
  amount numeric(12,2) not null check (amount > 0),
  on_date date not null,
  category text not null default '',
  group_key text,
  part int not null default 1,
  parts int not null default 1
);
create index entries_user_date on entries (user_id, on_date);

create table checklists (
  id bigint generated always as identity primary key,
  user_id bigint not null references users(id) on delete cascade,
  name text not null
);
create index checklists_user on checklists (user_id);
create table checklist_items (
  id bigint generated always as identity primary key,
  checklist_id bigint not null references checklists(id) on delete cascade,
  user_id bigint not null references users(id) on delete cascade,
  text text not null,
  done boolean not null default false,
  pos int not null default 0
);
create index checklist_items_list on checklist_items (checklist_id, pos);

-- "Lembrar amanhã" e "Dispensar" dos avisos.
create table notice_snoozes (
  user_id bigint not null references users(id) on delete cascade,
  key text not null,
  until_at timestamptz not null,
  primary key (user_id, key)
);

-- Restauração de backup: o arquivo enviado (pendente) e a cópia de antes de restaurar (desfazer).
create table backup_staging (
  user_id bigint not null references users(id) on delete cascade,
  kind text not null check (kind in ('pending','undo')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, kind)
);
