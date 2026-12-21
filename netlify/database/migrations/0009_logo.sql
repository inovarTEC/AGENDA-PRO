-- Logotipo do profissional (imagem já reduzida pelo navegador; no máximo 256 KB).
create table logos (
  user_id bigint primary key references users(id) on delete cascade,
  mime text not null check (mime in ('image/png', 'image/jpeg', 'image/webp')),
  data bytea not null check (octet_length(data) between 1 and 262144),
  updated_at timestamptz not null default now()
);
