-- Cobrança do restante: chave Pix do profissional, opção de pagar o restante online e o último link gerado.
alter table profiles
  add column pix_key text not null default '',
  add column pix_type text not null default '' check (pix_type in ('', 'telefone', 'cpfcnpj', 'email', 'aleatoria')),
  add column city text not null default '',
  add column allow_rest_online boolean not null default false;

alter table appointments
  add column rest_link text,
  add column rest_link_at timestamptz;
