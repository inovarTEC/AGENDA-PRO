# Agenda Pro (Next.js + banco da Netlify + Brevo + Mercado Pago)

**Etapa 1:** cadastro com confirmação de e-mail (Brevo), página pública `/p/seu-nome`, reserva com sinal pelo Mercado Pago (cada profissional conecta a própria conta), horário preso por 30 minutos e confirmação automática pelo webhook.
**Etapa 2:** gestão (Início, Agenda em Lista/Semana/Mês, atendimentos, Clientes, Resultado, Checklists, Backup).
**Etapa 4 (parte 1):** cobrar o restante na tela do atendimento (Pix da chave do profissional com QR Code, link do Mercado Pago para Pix ou cartão, ou dinheiro), página do cliente com pagamentos, WhatsApp e opção de pagar o restante online.
**Etapa 4 (parte 2):** o cliente cancela ou remarca pelo link da reserva dentro do prazo (padrão 3h antes), indicadores de cancelamentos e faltas, mensagens de WhatsApp editáveis e limpeza diária de dados antigos.
**Etapa 3:** teste grátis de 7 dias, plano grátis com limites, assinatura mensal e anual, modelos de serviços por profissão, Termos de uso e Política de privacidade, excluir conta e registro de erros.

## Passo a passo

1. **Brevo:** valide o e-mail remetente (Senders) e crie uma chave de API.
2. **Mercado Pago Developers:** crie uma aplicação (Checkout Pro). Em *Credenciais*, copie o Client ID, o Client Secret e o **Access Token de produção da sua conta** (ele cobra a assinatura dos profissionais).
   - *Redirect URL:* `https://SEU-SITE/api/mp/callback`
   - *Webhooks:* `https://SEU-SITE/api/webhooks/mercadopago`, com os eventos **Pagamentos** e **Planos e assinaturas** (assinatura e pagamento autorizado). Copie a **chave secreta** da assinatura.
3. **GitHub:** suba esta pasta para um repositório.
4. **Netlify:** importe o repositório e cadastre as variáveis do arquivo `.env.exemplo`:
   `APP_URL`, `BREVO_API_KEY`, `EMAIL_FROM`, `TOKEN_ENC_KEY` (texto aleatório de 32+ caracteres), `MP_CLIENT_ID`, `MP_CLIENT_SECRET`, `MP_WEBHOOK_SECRET`, `MP_ACCESS_TOKEN`, `COMPANY_NAME`, `SUPPORT_EMAIL`, `ADMIN_EMAIL` e `CRON_SECRET` (texto aleatório de 16+ caracteres, para a limpeza diária). Não cadastre `DATABASE_URL`.
5. Publique. O banco da Netlify é criado sozinho e as migrações da pasta `netlify/database/migrations` rodam no deploy.
6. **Teste:** crie a conta (marque o aceite dos termos), confirme o e-mail, conecte o Mercado Pago em *Ajustes* (conta de teste), use *Serviços > Usar o modelo da minha profissão*, abra o link da sua página em janela anônima, reserve e pague o sinal. Para a assinatura, abra *Ajustes > Plano e assinatura*.

## Como receber o sinal

Em *Ajustes > Como receber o sinal* o profissional escolhe um dos três modos:

- **Mercado Pago (automático):** precisa conectar a conta; a reserva se confirma sozinha.
- **Pix da minha chave:** não precisa de Mercado Pago. O cliente paga pelo QR Code da página da reserva e toca em "Já paguei"; o profissional confere no banco e confirma. Depois do "Já paguei", o horário espera até 2 horas pela confirmação.
- **Sem sinal (pagar no local):** a reserva é confirmada na hora; cada cliente pode ter no máximo 2 reservas futuras ao mesmo tempo (por telefone ou e-mail).

## Cobrar o restante

- Em *Ajustes > Receber o restante*, cadastre sua chave Pix (telefone, CPF/CNPJ, e-mail ou aleatória) e a cidade. A tela do atendimento passa a gerar o QR Code do Pix com o valor exato. Esse Pix **não passa pelo Mercado Pago**: confira no seu banco e toque em *Recebi o Pix*.
- O link do Mercado Pago (Pix ou cartão) confirma sozinho, com a tarifa do Mercado Pago.
- A opção *Deixar o cliente pagar o restante online* vem desligada.

## Regras de cancelamento e limpeza

- O prazo é definido em *Ajustes > Sinal e atraso* (0 a 72 horas). Dentro do prazo, o cliente cancela ou remarca (uma vez) pelo link da reserva; fora dele, o sinal fica com o profissional.
- A limpeza roda todo dia (função agendada `netlify/functions/limpeza.mjs`, só no site publicado): apaga reservas expiradas ou canceladas sem pagamento após 90 dias e retira nome, telefone e e-mail de clientes sem atendimento há mais de 2 anos.

## Onde mudar valores e textos

- **Preços, dias de teste e limites do plano grátis:** `src/server/planos.js` (no topo do arquivo). Preços valem para novas assinaturas.
- **Modelos de serviços por profissão:** `src/server/modelos.js`.
- **Termos e privacidade:** `src/app/(publico)/termos/page.js` e `privacidade/page.js`. O nome e o e-mail que aparecem vêm de `COMPANY_NAME` e `SUPPORT_EMAIL`. Se mudar o texto de forma relevante, mude `TERMS_VERSION` em `src/lib/empresa.js`. **Peça a um advogado para revisar os dois textos antes de vender.**
- **Erros do servidor:** entre com o e-mail definido em `ADMIN_EMAIL` e abra `/admin/erros`.

## Pontos para confirmar no primeiro teste real

- Se o Pix de qualquer banco é aceito na conta conectada, e se o aplicativo precisa de aprovação do Mercado Pago para receber contas de outros profissionais.
- Se os avisos (webhooks) chegam: aparecem nos logs das funções da Netlify. Sem o aviso, a página de retorno do cliente, o botão *Verificar pagamento* e o botão *Verificar assinatura* confirmam do mesmo jeito.
- A assinatura usa a API de assinaturas (preapproval) da sua conta do Mercado Pago, com o e-mail de uma conta Mercado Pago de quem paga.

## Mudanças no banco

Crie sempre um novo arquivo (`0005_nome.sql`). Não edite uma migração já aplicada.
