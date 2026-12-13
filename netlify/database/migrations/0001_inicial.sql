create table users (
  id bigint generated always as identity primary key,
  email text not null unique,
  password_hash text,
  confirmed_at timestamptz,
  failed_logins int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
create table confirmations (
  token_hash text primary key,
  user_id bigint not null references users(id) on delete cascade,
  password_hash text not null,
  created_at timestamptz not null default now()
);
create table sessions (
  token_hash text primary key,
  user_id bigint not null references users(id) on delete cascade,
  expires_at timestamptz not null
);
create table password_resets (
  token_hash text primary key,
  user_id bigint not null references users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table attempts (
  id bigint generated always as identity primary key,
  kind text not null,
  key_hash text not null,
  created_at timestamptz not null default now()
);
create index attempts_lookup on attempts (kind, key_hash, created_at);
