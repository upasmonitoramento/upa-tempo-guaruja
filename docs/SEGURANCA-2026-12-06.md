# Revisão de segurança — 6 de dezembro de 2026

Escopo: código do portal, APIs e pacote móvel, testes locais com dados fictícios, consulta de metadados de configuração e permissões. Não é garantia de invulnerabilidade nem um teste de invasão completo da infraestrutura. Não houve cobrança, email ou alteração de conta real para simular ataques. Bases temporárias de QA foram removidas ao final.

## Os 14 cenários

| Cenário | Resultado e controle |
| --- | --- |
| 1. Digitar `/admin` | Endereço conhecido não concede permissão. As APIs administrativas exigem sessão válida e papel atual no banco; ausência de sessão é rejeitada. |
| 2. Trocar ID na URL | Perfil usa o ID autenticado, parceiro só acessa campanhas vinculadas à própria conta e funcionário só atualiza unidades permitidas. IDs e permissões são verificados no servidor. |
| 3. Chave de API no navegador | Asaas, Mongo, R2 e assinatura de sessão usam variáveis privadas do servidor. Gitleaks não encontrou segredos reconhecidos nos arquivos distribuídos. URLs públicas de imagens não são chaves privadas. |
| 4. Mudar preço no navegador | Proposta e cobrança exigem administrador. O Pix usa o valor da proposta armazenada; campos falsos de pagamento/cortesia não são aceitos como autoridade. |
| 5. Comprar quantidade negativa | Não há carrinho nem quantidade de itens. Os valores monetários existentes exigem centavos inteiros, positivos e dentro dos limites; valores negativos, texto, fração e excesso foram testados. |
| 6. Fingir Pix pago | Webhook exige segredo próprio. O servidor consulta o Asaas e confere identidade da cobrança, cliente, referência, valor, modalidade e estado recebido. O status enviado no corpo pelo cliente não libera anúncio. Cobrança real continua dependente das configurações de ativação. |
| 7. Cupom repetido | Não existe recurso de cupom; não foi inventado um controle para uma função ausente. Uma implementação futura exigirá limites atômicos de resgate no servidor. |
| 8. Plano sem pagar | Consulta pública é gratuita. Campanha comercial exige pagamento elegível ou cortesia concedida por administrador, além de revisão/publicação. Cortesia autorizada não é um Pix fictício. |
| 9. Admin no cadastro | Cadastro comum define `tipo: usuario`, ignora ID/papel/estado privilegiados enviados pelo navegador e não transfere a proteção da conta proprietária por coincidência de email. |
| 10. Adivinhar códigos/senhas | Links usam aleatoriedade criptográfica, hash, validade e consumo único. Limites persistentes por IP/email complementam limites locais. Parceiro mantém bloqueio após três senhas erradas. |
| 11. Mandar IA ignorar regras | Não há agente de IA com acesso ao banco ou poderes administrativos no produto atual. A ajuda é um catálogo de tutoriais. Uma eventual IA precisará de avaliação própria antes de receber ferramentas. |
| 12. Script em nome/campo | Nomes, documentos inválidos e prévias antigas do painel agora escapam conteúdo e validam URLs. Um teste de navegador reproduziu o ponto antigo e verificou ausência de execução depois da correção. Não foi demonstrado caminho sem autenticação para gravar naquele anúncio. |
| 13. Senhas no GitHub | Histórico e arquivos distribuídos passaram pelo Gitleaks; arquivos de ambiente, chaves e certificados privados estão excluídos de Git/deploy. Um scanner sem achados não prova ausência de todo tipo de segredo. |
| 14. Abrir o banco diretamente | O navegador não recebe a conexão Mongo. A credencial configurada exige autenticação, mas foi identificado papel excessivo `atlasAdmin`. Falta substituir por usuário exclusivo e restrito, e conferir a lista de rede no Atlas após reconectar o conector. Este item não está totalmente concluído. |

## Correções aplicadas

- Contadores de acesso no Mongo com identificadores HMAC, incremento atômico e janelas de tempo; expiração não depende de a limpeza TTL já ter ocorrido. Somente o novo índice TTL é provisionado, mantendo `autoIndex:false` para o restante do banco. Se o controle estiver indisponível, o acesso falha fechado com 503.
- Hash de senha excluído por padrão das consultas e da serialização. Logout autenticado incrementa a versão da sessão; tokens copiados deixam de funcionar após encerramento confirmado no servidor. Sair offline limpa o aparelho e informa que a revogação no servidor não foi confirmada.
- Mensagens internas de banco/parser não são retornadas ao cliente. Busca administrativa é literal e limitada; corpo JSON tem limite de tamanho.
- A consulta pública de espaços publicitários não inicializa nem altera a configuração do banco. Inicialização permanece restrita ao painel autenticado.
- Política de conteúdo e cabeçalhos de proteção adicionados aos arquivos publicados pela Vercel, incluindo bloqueio de enquadramento, objetos e base externa. O código legado ainda exige scripts inline: a política não substitui o tratamento de XSS nem é uma CSP estrita com nonces.
- Chave de assinatura de sessões substituída por valor aleatório criptográfico, mantida como segredo de produção e fora do Git. Isso exige novo login e não altera senhas. Nenhum segredo é reproduzido neste relatório.

## Evidências de teste

- `npm test`: 30 aprovados, nenhuma falha e uma integração opcional ignorada na execução padrão.
- Integração opcional do parceiro executada separadamente: aprovada com Mongo QA temporário e Asaas/email/R2 simulados, incluindo isolamento, artes, revisão, publicação, estorno e bloqueio.
- Teste adicional de concorrência no Mongo QA com `autoIndex:false`: oito chamadas por duas instâncias/diferentes IPs para o mesmo email resultaram em cinco permitidas e três bloqueadas conforme a regra; uma nova janela liberou acesso mesmo mantendo registros antigos. Índice TTL criado e base QA removida.
- `mobile/tools/smoke-xss.cjs`: conteúdo malicioso permanece texto, sem execução de eventos injetados; URLs perigosas ou com credenciais são rejeitadas nos controles testados.
- Navegação web e nativa em 320/375/390/844/1440 px; web testada com a política de conteúdo de produção. Fluxos de cidadão, mapa, favoritos, funcionário, administrador e parceiro passaram. Aprovação de campanhas paga/cortesia em duas etapas preservada.
- `npm audit --omit=dev`: zero vulnerabilidades conhecidas reportadas pelo registro nesta data, para as dependências auditadas.
- Gitleaks 8.30.1, binário oficial com SHA-256 conferido: 69 commits com alterações examinados por `git --all`, mais arquivos web e móveis gerados; nenhum segredo reconhecido detectado. Relatórios redigidos ficam no diretório temporário de QA, fora do repositório.

## Pendências de operação

1. Reconectar MongoDB Atlas, identificar a base efetivamente usada em produção, criar usuário exclusivo com os privilégios mínimos necessários e atualizar `MONGO_URI` sem interromper o portal. A aplicação precisa de leitura/escrita na própria base e criação do índice do contador; não precisa administrar o cluster ou outras bases. Validar antes de revogar a credencial antiga.
2. Conferir IPs/rede e usuários liberados no Atlas. Não remover regras de rede sem assegurar conectividade da hospedagem; isso pode derrubar o serviço.
3. Conferir autenticação em dois fatores e recuperação nas contas GitHub, Vercel, MongoDB e Cloudflare. A autenticação da própria conta administrativa do portal ainda não tem segundo fator implementado. Phishing, senha comprometida e aparelho comprometido não são resolvidos apenas por validação de papel.
4. Manter atualização de dependências, revisão de permissões, backups com teste de restauração e acompanhamento de incidentes. Antes de grandes contratos ou ampliação de automações, realizar avaliação independente com escopo e ambiente definidos.

## Referências

[OWASP — autorização](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [OWASP — autenticação](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [Asaas — recebimento de webhooks](https://docs.asaas.com/docs/receive-asaas-events-at-your-webhook-endpoint), [MongoDB Atlas — lista de acesso de rede](https://www.mongodb.com/docs/atlas/security/ip-access-list/) e [Gitleaks — versão utilizada](https://github.com/gitleaks/gitleaks/releases/tag/v8.30.1).
