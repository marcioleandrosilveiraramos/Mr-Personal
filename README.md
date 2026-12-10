# Mr Personal

Aplicativo web estático do Mr Personal. A estrutura é intencionalmente simples: os arquivos públicos (incluindo `index.html`, manifest, service worker e ícones) ficam na raiz do repositório.

## Publicar no Cloudflare Workers

O projeto usa Wrangler com assets estáticos servidos diretamente da raiz; não precisa de etapa de build nem de `package.json`.

- **Diretório raiz:** `/`
- **Comando de build:** deixar vazio
- **Comando de deploy:** `npx wrangler deploy`
- **Configuração Wrangler:** `wrangler.jsonc`

O nome do Worker está definido como `mrpersonal`. Faça o deploy a partir da branch `main`. O arquivo `.assetsignore` impede que código-fonte do Supabase, arquivos do GitHub e documentação sejam publicados como arquivos públicos do site.

> A publicação no Cloudflare exige que a conta tenha o repositório conectado e as permissões/configurações do Worker corretas. Este repositório não contém segredos nem credenciais; mantenha-os configurados no painel do Cloudflare.

## Backend

O app utiliza Supabase. As Edge Functions e migrações ficam em `supabase/` e são administradas separadamente do deploy dos arquivos estáticos do Worker.

<!-- Trigger Cloudflare Workers Builds -->
