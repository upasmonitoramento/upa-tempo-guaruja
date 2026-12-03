# Política e suporte do Conecta Saúde

## Páginas atuais

A fonte dos textos do portal e do aplicativo é o diretório `frontend/`. A versão de 03/12/2026 identifica Ian Salustiano Rodrigues e o contato público confirmado `upasmonitoramento@gmail.com`, sem publicar CPF ou endereço residencial.

- Privacidade: https://upa-tempo-guaruja.vercel.app/privacidade.html
- Suporte e contato: https://upa-tempo-guaruja.vercel.app/contato.html
- Termos: https://upa-tempo-guaruja.vercel.app/termos.html
- Acessibilidade: https://upa-tempo-guaruja.vercel.app/acessibilidade.html
- Sobre o projeto: https://upa-tempo-guaruja.vercel.app/sobre.html

Conferir a publicação dessas URLs em HTTPS, sem login, antes de usá-las em um build de envio. As páginas também são copiadas por `mobile/build.cjs`. A política descreve consulta sem conta, contas do portal, perfil, parceiros, cobrança quando habilitada, mídia, mapa, publicidade contextual, registros técnicos, direitos e limites das integrações. Não declarar “nenhum dado coletado” por existir modo visitante.

## Conferência antes das lojas

1. Com o binário final, inventariar dados, finalidades, bases legais, provedores, transferências, retenção e segurança. O aviso público não substitui esse inventário e não comprova conformidade integral.
2. Auditar autenticação, perfil, recuperação, sessão, permissões, mapa/tiles, rotas, arquivos e anúncios, diagnósticos, links, cache e favoritos. Conferir também o portal do parceiro, convites e funções administrativas; não descrever o app inteiro como sem criação de conta apenas porque o autocadastro comum foi retirado da tela nativa.
3. Se qualquer fluxo acessível permitir criar conta, implementar e testar a exclusão aplicável antes do envio: [Apple](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/) · [Google Play](https://support.google.com/googleplay/android-developer/answer/13327111). Sair do app e limpar dados locais não excluem registros do servidor. O canal de email atual recebe solicitações; não é exclusão automática.
4. Confirmar o contato público, revisar as declarações das lojas contra o binário, testar leitor de tela, links e permissões. Não prometer suporte 24 horas, SLA, certificação ou automações não configuradas.
5. Somente preencher `MOBILE_PRIVACY_URL`, `MOBILE_SUPPORT_URL` e usar `MOBILE_RELEASE=1` após conferir os textos e as URLs da versão final. Esse bloqueio técnico permanece obrigatório; a compilação não representa aprovação das lojas.

## Modelos legados

`privacidade-app.template.html` e `suporte-app.template.html` são modelos alternativos de trabalho. Preferir as páginas atuais acima para evitar políticas divergentes. Não substituir a versão pública pela saída do gerador sem revisar conteúdo, identidade, domínio e diferenças reais do binário.

O gerador legado exige `revisaoConcluida: true` e todos os campos preenchidos em um JSON local, fora do Git. O exemplo traz o contato confirmado; os campos operacionais continuam vazios porque dependem da revisão efetiva. `node prepare.cjs <caminho-do-config>` grava em `mobile/release/out/site/`; gerar esses arquivos não confirma as declarações nem autoriza sua publicação.

Fontes: [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm), [Google Play — Segurança dos dados](https://support.google.com/googleplay/android-developer/answer/10787469), [Apple — privacidade](https://developer.apple.com/app-store/app-privacy-details/).
