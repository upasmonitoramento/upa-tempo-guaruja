# Gestão de cidades e administração — 01/12/2026

## Uso do painel

Conta → Administração abre o espaço único de gestão. O atalho Publicidade abre a área correspondente no mesmo espaço.

- Visão geral: cidades publicadas, unidades ativas 24h e unidades sem dados de atendimento. Usa os contadores do catálogo, sem baixar todas as fichas no navegador.
- Cidades e unidades: criar cidade em preparação → cadastrar UPA ou pronto-socorro 24h → conferir nome, endereço, fonte oficial, telefone e coordenadas → publicar a cidade. Unidades podem ficar inativas sem apagar histórico. O identificador da cidade é imutável.
- Publicidade: campanhas, parcerias/empresas, cortesias e ferramentas manuais no mesmo painel. Campanhas podem selecionar até três cidades publicadas. O filtro de cidade limita acompanhamento e revisões; a cidade escolhida na campanha define a exibição pública.
- Equipe e acesso: permissões e vínculos de funcionários por cidade/unidade. Sem vínculo novo, funcionários antigos continuam limitados a Guarujá; selecionar zero cidades bloqueia atualizações. Funcionário não ganha acesso a publicidade ou cadastro estrutural.
- Avisos: comunicação opcional ao público, geral ou direcionada à cidade selecionada. Esta versão mantém um aviso do portal configurado por vez; um novo aviso substitui a configuração anterior. O visitante pode fechar; também fecha após sete segundos.
- Histórico: consulta das ações já registradas. Cadastro de cidade e unidade ainda não tem trilha completa de todas as versões; não confundir com integração externa implantada.

No computador: navegação lateral e conteúdo amplo. No celular: três destinos compactos (Resumo, Unidades e Publicidade), menu Mais para equipe/avisos/histórico, fichas em uma coluna e retorno contextual. As áreas antigas são reutilizadas sem abrir outro painel. Somente os dados da área usada são carregados. Formulários de cidade/unidade e comercial protegem alterações não salvas.

## Santos

Três UPAs municipais confirmadas no diretório oficial: Central, Zona Noroeste e Zona Leste. As três entram publicadas com cadastro/contato, mas sem informações operacionais: espera, fila, médicos e plantão não são inventados. Não foram copiadas fotos de Guarujá. Diretório inicial versionado funciona sem criar dados no Mongo por uma consulta pública; edições administrativas persistem e sobrepõem a ficha inicial pelo ID estável.

Endereços atuais da Prefeitura foram priorizados. Divergências com CNES estão no documento SANTOS-UNIDADES-24H-2026-12-01.md. Não publicar coordenadas imprecisas: rotas usam nome/endereço e o mapa informa ausência de pontos confirmados. Nova Cintra foi excluída por não funcionar 24h todos os dias. Nenhum hospital, UBS ou posto de vacinação foi acrescentado por aproximação.

## Como escala

Cada unidade pertence a uma cidade por identificador estável. A interface limpa a cidade anterior e cancela respostas antigas na troca. Favoritos conservam IDs por unidade; nenhum ponto desconhecido vira latitude/longitude zero. O aplicativo nativo nunca usa o diretório offline de Guarujá como se fosse Santos.

Publicidade paga e cortesia usam a mesma campanha, arte, período, cidade e revisão; a origem da liberação muda. Peças antigas sem campanha continuam restritas a Guarujá. Os espaços por finalidade são reaproveitados por cidade, sem atribuir o anúncio antigo da C7 a Santos. Calendário de início leva em conta os municípios selecionados, com feriados nacionais/SP e municipais conhecidos de Guarujá/Santos. Para futuras cidades, o calendário municipal precisará ser configurado antes de prometer início automático com feriados locais.

Uma futura integração com a unidade deve escrever somente dados de atendimento da unidade correta, nunca criar outra unidade ou sobrescrever endereço/foto/permissões. Essa integração não foi implantada. O bot do WhatsApp, entrega real de convites por email, catálogo automático de pacotes/renovação e sincronização oficial de filas ainda dependem de implementação/configuração próprias. O sistema não se tornou autônomo por cadastrar outra cidade.

## Validação

- Backend: catálogo publicado/preparação, CRUD, 24h obrigatório, coordenadas em par, vínculos, limites de funcionário, isolamento de cidades e anúncios legados.
- Integração HTTP/Mongo em banco QA gerado e removido: Santos com cortesia, envio de arte, revisão, aprovação, filtro e exibição; sem pagamento/email/R2 reais.
- Interface em 390 e 1440 px: navegação única, criação de cidade, cadastro de unidade, proteção de rascunho, editor comercial integrado e vínculo de funcionário. Interface pública e build nativo testados em 320/375/390/844/1440 px.
- Coordenadas, fotos oficiais e homologação presencial/integração com as unidades continuam pendentes. Dados de produção existentes de Guarujá e C7 não foram migrados nem substituídos.

Fontes: diretório https://www.santos.sp.gov.br/?q=servico/enderecos-das-unidades ; calendário municipal https://egov.santos.sp.gov.br/legis/documents/11769 ; referências de navegação https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns e https://developer.apple.com/design/human-interface-guidelines/sidebars .
