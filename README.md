# Cantinho da Ingrid

Site de manicure e pedicure com cadastro e login por nome de usuário e senha.

## Executar localmente

O login precisa do servidor Node.js e de um banco PostgreSQL. Não abra o site pelo Live Server ou diretamente como arquivo HTML: essas opções não executam o servidor de autenticação.

1. Instale o Node.js 20 ou mais recente e o PostgreSQL.
2. Crie um banco chamado `cantinho_ingrid`.
3. Copie `.env.example` para `.env` e ajuste `DATABASE_URL` para a conexão do seu PostgreSQL. Não publique nem compartilhe o arquivo `.env`.
4. No terminal, na pasta do projeto, execute:

   ```text
   npm install
   npm run dev
   ```

5. Acesse `http://localhost:3000`. As tabelas de usuários, sessões, agendamentos e recompensas são criadas automaticamente na primeira inicialização.

## Publicar

O projeto precisa ser publicado em uma hospedagem que execute Node.js; hospedagem somente estática, como GitHub Pages, não consegue validar sessões nem proteger as páginas.

Um caminho possível é usar um provedor PostgreSQL, como Neon, e um serviço Node.js, como Render. Confira os planos e condições atuais antes de criar serviços.

1. Crie um banco PostgreSQL no provedor escolhido e copie a URL privada de conexão.
2. No Render, crie um **Web Service** conectado a este repositório.
3. Configure o comando de instalação como `npm install` e o comando de inicialização como `npm start`.
4. No painel do serviço, configure estas variáveis:
   - `DATABASE_URL`: URL privada de conexão com o banco PostgreSQL.
   - `NODE_ENV`: `production`.
   - `ADMIN_USERNAME`: nome da conta da Ingrid que pode acessar a administração (`ingrid_01`).
   - `PORT`: normalmente fornecido automaticamente pela hospedagem.
5. Publique com HTTPS. O mesmo serviço serve as páginas do site e a API de autenticação; as tabelas são criadas automaticamente na primeira inicialização.

Se o site estiver no GitHub Pages, substitua essa publicação pela hospedagem Node.js: a versão estática não consegue exigir login.

## Contas

- Nome de usuário: 3 a 30 letras, números, pontos, hífens ou sublinhados.
- Senha: 12 a 128 caracteres; é armazenada como hash usando scrypt, nunca em texto puro.
- As sessões usam cookies `HttpOnly`, `SameSite=Strict` e, em produção, `Secure`.
- Como o cadastro não pede e-mail nem telefone, não há recuperação de senha. Se a pessoa esquecer, o administrador precisará excluir a conta antiga no banco para que ela possa criar outra.

## Agendamentos e recompensas

- Ao clicar para agendar pelo WhatsApp, uma solicitação sem dia, horário ou serviço escolhido fica salva como pendente antes de abrir a conversa.
- A conta configurada em `ADMIN_USERNAME` acessa `admin.html`, consulta as datas de cadastro, acompanha as solicitações feitas pelo WhatsApp, confirma atendimentos ou cancela pedidos e acompanha o progresso das clientes.
- Crie primeiro a conta da Ingrid no site e só depois configure `ADMIN_USERNAME` com esse nome no Render.
- Cada atendimento marcado como concluído soma um ponto, e a administração também pode adicionar pontos manualmente a qualquer conta. Os dois tipos de ponto contam para a mesma meta: ao completar 10, a cliente recebe uma cortesia de mão e pé.
- Um atendimento realizado usando a cortesia não soma ponto. A administração pode cancelar pedidos pendentes ou concluir um agendamento de mão e pé usando uma cortesia disponível.
- As clientes acompanham os pontos e o histórico em `recompensas.html`.
- Clientes conectadas podem enviar uma avaliação de 1 a 5 estrelas com comentário em `avaliacao.html`. Cada conta pode manter uma avaliação, que pode ser atualizada; a administração consulta as avaliações em `admin.html`.
