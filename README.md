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

5. Acesse `http://localhost:3000`. As tabelas de usuários e sessões são criadas automaticamente na primeira inicialização.

## Publicar

O projeto precisa ser publicado em uma hospedagem que execute Node.js; hospedagem somente estática, como GitHub Pages, não consegue validar sessões nem proteger as páginas.

Um caminho possível é usar um provedor PostgreSQL, como Neon, e um serviço Node.js, como Render. Confira os planos e condições atuais antes de criar serviços.

1. Crie um banco PostgreSQL no provedor escolhido e copie a URL privada de conexão.
2. No Render, crie um **Web Service** conectado a este repositório.
3. Configure o comando de instalação como `npm install` e o comando de inicialização como `npm start`.
4. No painel do serviço, configure estas variáveis:
   - `DATABASE_URL`: URL privada de conexão com o banco PostgreSQL.
   - `NODE_ENV`: `production`.
   - `PORT`: normalmente fornecido automaticamente pela hospedagem.
5. Publique com HTTPS. O mesmo serviço serve as páginas do site e a API de autenticação; as tabelas são criadas automaticamente na primeira inicialização.

Se o site estiver no GitHub Pages, substitua essa publicação pela hospedagem Node.js: a versão estática não consegue exigir login.

## Contas

- Nome de usuário: 3 a 30 letras, números, pontos, hífens ou sublinhados.
- Senha: 12 a 128 caracteres; é armazenada como hash usando scrypt, nunca em texto puro.
- As sessões usam cookies `HttpOnly`, `SameSite=Strict` e, em produção, `Secure`.
- Como o cadastro não pede e-mail nem telefone, não há recuperação de senha. Se a pessoa esquecer, o administrador precisará excluir a conta antiga no banco para que ela possa criar outra.
