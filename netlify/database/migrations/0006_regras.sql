-- Etapa 4 (parte 2): prazo para cancelar/remarcar, mensagens de WhatsApp e quem cancelou.
alter table profiles
  add column cancel_hours int not null default 3 check (cancel_hours between 0 and 72),
  add column msg_confirm text not null default '',
  add column msg_remind text not null default '',
  add column msg_charge text not null default '';

alter table appointments
  add column reschedules int not null default 0,
  add column cancelled_by text check (cancelled_by in ('cliente','profissional'));
