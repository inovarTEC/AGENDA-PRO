-- Como o profissional recebe o sinal: Mercado Pago (automático), Pix da própria chave (ele confirma) ou sem sinal (paga no local).
alter table profiles
  add column deposit_mode text not null default 'mercadopago' check (deposit_mode in ('mercadopago', 'pix', 'local'));

-- Cada reserva guarda o modo em que foi feita (trocar o modo depois não muda reservas em andamento).
alter table appointments
  add column pay_mode text not null default 'mercadopago' check (pay_mode in ('mercadopago', 'pix', 'local')),
  add column pix_informed_at timestamptz;
