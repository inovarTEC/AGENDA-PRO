-- Remover cliente: só o contato some (nome, telefone e e-mail); atendimentos e pagamentos continuam no histórico e nas somas.
alter table clients add column removed_at timestamptz;

-- Nome padrão neutro, para qualquer profissão.
alter table profiles alter column business set default 'Meu negócio';
update profiles set business = 'Meu negócio' where business = 'Minha barbearia';

-- Clientes já anonimizados pela limpeza automática também saem da lista de Clientes.
update clients set removed_at = now() where name = 'Cliente removido' and phone = '' and email = '' and removed_at is null;
