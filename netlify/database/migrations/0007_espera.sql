-- Tempo que o horário fica preso aguardando o sinal e aviso por e-mail ao cliente.
alter table profiles
  add column hold_minutes int not null default 10 check (hold_minutes in (5, 10, 15, 30)),
  add column email_hold boolean not null default true;
