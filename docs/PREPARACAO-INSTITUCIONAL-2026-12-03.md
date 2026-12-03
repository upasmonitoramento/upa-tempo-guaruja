# Preparação institucional — Conecta Saúde

Revisão de 03/12/2026. Este documento registra entregas e decisões pendentes. Não constitui certificado de conformidade, parecer jurídico, homologação municipal ou garantia de contratação.

## O que pode ser demonstrado agora

| Entrega | Evidência no projeto | Limite real |
| --- | --- | --- |
| Identificação e transparência | Páginas públicas Sobre, Privacidade, Termos, Acessibilidade e Contato; responsável confirmado: Ian Salustiano Rodrigues; canal público: upasmonitoramento@gmail.com | O contato abre o aplicativo de email. O atendimento depende de uma pessoa; não há prazo de suporte contratado. CPF e endereço residencial não foram publicados. |
| Ajuda do administrador | Administração → Ajuda; catálogo em `backend/data/admin-help.json`, entregue por `/admin/ajuda` com sessão e papel administrativo válidos | Pesquisa de tutoriais, sem chatbot. O catálogo não fica nos arquivos públicos nem é liberado para funcionários/parceiros. |
| Menos dados no aparelho | `salvarUsuarioLocal` grava somente o resumo permitido da conta e remove CPF do registro local antigo | CPF continua no cadastro existente no servidor e pode ser consultado no perfil autenticado. Isso não elimina a obrigação de justificar sua coleta. |
| Novas imagens sem metadados embutidos | `uploadSeguro.js` valida o conteúdo, aplica orientação e reconverte imagens estáticas para WebP sem EXIF/GPS | Não altera arquivos antigos já armazenados. Vídeos seguem seu fluxo próprio; a remoção de metadados de vídeo não foi implementada. |
| Consulta por cidade | Diretório e permissões por cidade; dados de demonstração/indisponibilidade identificados | Cadastro de uma cidade não ativa integração oficial de fila. Coordenadas/fotos de Santos ainda exigem conferência indicada na documentação de unidades. |
| Acabamento e acesso | Mesma identidade azul/verde, efeitos curtos, redução de movimento, páginas responsivas, rótulos e atalhos por teclado | Testes automáticos e visuais cobrem cenários definidos, não todos os critérios nem todos os aparelhos/tecnologias assistivas. |

O portal continua independente. Não anunciar vínculo oficial com prefeitura, uso de brasão autorizado, previsão médica confiável ou sincronização automática com unidades antes de formalizar e validar esses itens. O projeto consulta informações institucionais e não foi projetado para prontuários ou identificação de pacientes.

## Antes de assumir um contrato municipal

A [Lei 14.133/2021](https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm), especialmente arts. 62–70, trata da habilitação jurídica, técnica, fiscal/social/trabalhista e econômico-financeira. A documentação concreta depende da contratação e do edital. Não há um selo visual de site que substitua essa análise; ISO, cadastro em sistema específico e disponibilidade de 99,99% não são exigências universais para todo caso.

Preparar uma proposta com:

- identidade e forma de contratação do fornecedor, documentos e regularidade exigidos; verificar a formalização empresarial com profissional competente, sem pressupor CNPJ já aberto ou enquadramento MEI adequado;
- escopo por cidade/unidade, funcionalidades contratadas, entregáveis, critérios de aceite e indicadores verificáveis;
- origem autorizada dos dados, responsável por cada atualização, frequência, validade, contingência e procedimento para correção;
- responsabilidades sobre dados pessoais, acessos, prestadores, hospedagem e transferências internacionais;
- suporte, horários, manutenção, resposta a falhas, cópias de segurança, continuidade e encerramento/exportação;
- propriedade/licença do software, uso de marca e autorização para divulgação do vínculo;
- decisão expressa sobre publicidade privada: se será permitida no serviço contratado, quais categorias/espaços, quem aprova, como se distingue de comunicação oficial e como se evita conflito com o interesse público.

Não prometer integração antes de identificar o sistema de cada unidade, obter autorização e homologar sua interface. Paciente, profissional identificado e contagem agregada precisam de avaliações diferentes.

## Inventário de privacidade a concluir

A [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm) exige finalidade, necessidade, fundamento e proteção para os tratamentos aplicáveis. Não receber prontuários não elimina as obrigações relativas a contas, contatos e profissionais. Aceite de termos não funciona como consentimento genérico para qualquer uso.

O responsável deve aprovar uma ficha por tratamento com: dados, finalidade, base legal específica, destinatários, local de armazenamento, pessoas autorizadas, prazo e evento inicial da conservação, forma de eliminação e exceções justificadas. A tabela abaixo é uma fila de decisões, não uma política de retenção já executada.

| Grupo atual | Decisão necessária |
| --- | --- |
| `User`: nome, email, CPF, foto, senha protegida, papel e estado | Reavaliar a necessidade de CPF para visitante cadastrado; definir conservação após encerramento. Remoção administrativa não equivale a exclusão física integral. Não retirar campo/índice sem migração planejada. |
| `PartnerAccount` e tokens | Distinguir conta, comprovação de verificação/aceite e links temporários. Tokens possuem expiração no modelo, mas a exclusão pelo índice TTL do Mongo é assíncrona e precisa ser conferida. |
| `CommercialPartnership` e anúncios | Separar cadastro fiscal/contratual, evidências de pagamento/revisão e artes publicadas. Definir conservação com apoio contábil/jurídico. Final da campanha não deve apagar indiscriminadamente evidências de cobrança. |
| Arquivos do R2 | Definir exclusão de versões substituídas e arquivos sem referência com rotina segura e período de recuperação. Não presumir que apagar a ficha já remove todos os objetos e caches. |
| Logs administrativos, infraestrutura e suporte | Definir finalidade, acesso e prazo de cada registro. Os logs administrativos atuais não demonstram expiração automática. Evitar documentos, senhas e dados clínicos em campos livres e logs. |
| Profissionais das unidades | Registrar fonte/autorização, finalidade pública, atualidade e regra para retirada/correção. Não coletar dados privados do profissional. |

Revisar contratos e condições efetivos de Vercel, MongoDB Atlas, Cloudflare R2 e dos serviços que vierem a ser ativados. Registrar regiões, subprocessadores e mecanismos aplicáveis de transferência; não afirmar que todos os dados ficam no Brasil sem comprovação.

O enquadramento de pequeno porte e eventual dispensa de encarregado dependem das condições da [Resolução CD/ANPD 2/2022](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022). A dispensa, quando aplicável, não elimina o canal para titulares nem as demais obrigações.

## Procedimento proposto para pedidos de privacidade

1. Ian acompanha o email público e registra protocolo, data, pedido e responsável. Não copiar dados pessoais para issues públicas ou este repositório.
2. Confirmar recebimento e verificar a identidade de forma proporcional ao risco, preferindo o canal já vinculado à conta. Não pedir senha nem CPF completo no primeiro contato.
3. Identificar registros e prestadores envolvidos; preservar somente o que tiver fundamento para conservação.
4. Executar a correção/entrega/eliminação autorizada em ambiente controlado; revisar anexos e destinatário antes de responder.
5. Registrar conclusão, fundamentos de eventual restrição e próximos passos. Controlar os prazos legais por tipo de pedido e enquadramento, sem confundi-los com prazo comercial de suporte.

A [ANPD explica os direitos dos titulares e suas condições](https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados/direito-dos-titulares). Este fluxo ainda requer rotina humana e registro operacional; publicar o email não cria atendimento automático.

## Incidentes e recuperação — procedimento a operacionalizar

Nomear titular e substituto para receber alertas. Em suspeita de incidente: registrar horário/fatos, conter acessos comprometidos, preservar evidências sem divulgar dados, delimitar sistemas/titulares afetados e avaliar risco e obrigações de comunicação. Consultar a regra vigente e a [orientação de comunicação à ANPD](https://www.gov.br/anpd/pt-br/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis); não esperar resolver tudo para avaliar um prazo aplicável. Registrar decisões, comunicações e correções.

Antes de prometer recuperação: inventariar banco, objetos e configuração; conferir as cópias disponíveis no plano contratado; restringir e proteger exportações; definir perda de dados e tempo de recuperação aceitáveis; restaurar em ambiente isolado, conferir integridade e permissões e registrar o resultado. Código no GitHub/bundle não é cópia dos registros do Mongo ou arquivos do R2. Não há restauração completa de produção comprovada por este documento.

## Acessibilidade e validação contínua

A [Lei Brasileira de Inclusão, art. 63](https://planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13146.htm), trata da acessibilidade de sites no seu âmbito. Usar [WCAG 2.2](https://www.w3.org/TR/WCAG22/) como referência técnica e [eMAG](https://www.gov.br/governodigital/pt-br/acessibilidade-e-usuario/acessibilidade-digital/modelo-de-acessibilidade) na interlocução governamental. Confirmar também requisitos específicos do contrato e normas aplicáveis. Um símbolo de acessibilidade não prova conformidade.

Manter evidências de testes por versão: teclado, foco, leitor de tela, zoom/refluxo, contraste, mensagens de erro, movimento reduzido e fluxos completos de cidadão, funcionário, parceiro e administrador. Incluir aparelhos reais e pessoas com deficiência antes de declarar atendimento integral. Corrigir barreiras sem retirar informação importante ou reduzir controles de segurança.

## Limites da automação atual

O código contém portal do parceiro, revisão, cortesia e integração de pagamentos condicionada a configuração e travas. A presença de código não comprova cobrança real habilitada. Convites/desbloqueios exigem serviço de email configurado; bot do WhatsApp, lembretes e integração oficial de filas ainda não devem ser apresentados como operacionais. Ativação de serviços pagos e testes reais exigem conferir as condições da conta, configuração e resultado antes de vender essa capacidade.

Para a evidência final desta versão, registrar o commit publicado e os resultados efetivamente concluídos dos testes. Não converter este roteiro em uma lista de itens “concluídos” sem comprovação.

## Verificações desta revisão

Em 03/12/2026, antes da publicação:

- `npm test`: 19 testes aprovados e um teste de integração opcional ignorado; nenhum erro. O teste opcional foi executado separadamente com `PARTNER_INTEGRATION_LOCAL=1` e aprovado em uma base QA temporária removida ao final, com Asaas, email e R2 simulados.
- `mobile/tools/smoke-modern.cjs`: web e pacote nativo em 320, 375, 390, 844 e 1440 px; consulta, detalhes, favoritos, mapa, conta e permissões verificadas.
- `mobile/tools/smoke-admin-hub.cjs`: 390 e 1440 px; cadastros por cidade, saída de ficha não salva, publicidade incorporada e vínculos de acesso.
- `mobile/tools/smoke-partner.cjs`: portal web em 320, 390 e 1440 px e pacote em 390 px; artes, revisão, conta e convite. Aprovação em duas etapas conferida para campanha paga e cortesia nas larguras 390 e 1440 px.
- `mobile/tools/smoke-professional.cjs`: cinco páginas institucionais, entrada, início de Santos e ajuda administrativa em 390 e 1440 px; sem violações detectadas pelo axe nos critérios automatizáveis selecionados de WCAG 2/2.1/2.2 A/AA. Também conferidos abertura de tutorial por teclado, consulta autenticada do CPF no perfil e retirada dele do resumo local. Há verificações que requerem análise humana; o resultado não certifica conformidade integral.
- Compilação móvel gerada com sucesso; modelos legais ainda rejeitam configuração sem revisão concluída.

Os testes de navegador precisam de Chrome e de `playwright-core`; o teste profissional também usa `axe-core`. Nesta revisão, essas ferramentas foram instaladas em diretórios temporários de QA e informadas por `NODE_PATH`, sem adicionar dependências ao produto. Capturas e relatório do axe ficam em `../tmp/professional-review/`. Não foram feitos testes em iPhone físico, avaliação completa com leitor de tela nem submissão às lojas nesta revisão. O commit e a implantação efetivamente publicados devem ser conferidos no GitHub/Vercel.
