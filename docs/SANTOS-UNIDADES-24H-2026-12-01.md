# Santos — unidades municipais de urgência 24 horas

Conferência em 01/12/2026. Escopo: UPAs e pronto atendimento/pronto-socorro municipal de demanda espontânea, em funcionamento 24 horas todos os dias. Excluir UBS, vacinação, consultas de rotina, CAPS, ambulatórios, bases SAMU e hospitais privados/conveniados.

## Lista confirmada: três UPAs

| Unidade | Endereço do diretório municipal atual | Telefone | CNES |
|---|---|---|---|
| UPA Central | Rua Joaquim Távora, 260 — Vila Mathias, Santos/SP | (13) 3213-2500 | 7872593 |
| UPA Zona Noroeste | Avenida Jovino de Melo, 927 — Bom Retiro, Santos/SP | (13) 3228-3703 | 9714138 |
| UPA Zona Leste | Praça Visconde de Ouro Preto, s/n — Estuário, Santos/SP | (13) 3228-3704 | 0102229 |

A fonte principal é o [diretório de unidades da Prefeitura](https://www.santos.sp.gov.br/?q=servico/enderecos-das-unidades), cuja página informa atualização em 10/11/2026. A [página individual da UPA Central](https://www.santos.sp.gov.br/?q=local/upa-central) explicita funcionamento 24 horas.

A [prestação de contas de 2026 na Câmara Municipal](https://www.camarasantos.sp.gov.br/santos-busca-ampliar-leitos-hospitalares-diz-secretario-de-saude) confirma três UPAs municipais. A [notícia municipal de janeiro de 2026](https://www.santos.sp.gov.br/?q=node/168450) explica que os três antigos prontos-socorros passaram a ser as UPAs. Não somar antigos PS como unidades adicionais.

## Exclusões importantes

- Policlínica e Pronto Atendimento Nova Cintra: PA noturno de segunda a sexta-feira e 24 horas aos sábados, domingos e feriados. Não é PA de urgência 24/7, portanto não integrar esta lista estrita. Fonte: diretório municipal acima.
- Não somar hospitais ao cadastro de UPAs automaticamente: hospital de referência não significa, por si só, porta municipal geral de demanda espontânea.
- Não incluir equipamentos privados/conveniados como se fossem acesso SUS universal.
- Unidades de atenção básica, vacinação e acompanhamento permanecem fora do escopo solicitado.

## Divergências cadastrais oficiais

- UPA Central: diretório municipal usa número 260; [CNES atual](https://cnes2.datasus.gov.br/Mod_Conjunto.asp?VCo_Unidade=3548507872593) e escalas municipais usam 256, na mesma rua. Preservar nota da divergência; não apresentar certeza de número de entrada diferente da fonte selecionada.
- UPA Zona Noroeste: diretório municipal atualizado e [requerimento da Câmara de agosto de 2026](https://administrativo.camarasantos.sp.gov.br/publico/suite/exclusiva/aplicativo/ide/sistema_ferramenta/ferramentas/ferramenta_customizada/acao/legislativo.camarasantos.sp.gov.br/buscar_documento/detalhes.php?cod=289130) usam número 927. Contratos/CNES registram 625/Areia Branca. Não resolver a divergência por suposição.
- A seção municipal antiga /locais mantém “UPA da Zona Leste provisória” na Avenida Afonso Pena, 382. Não usar essa localização antiga para a unidade atual.
- Não usar o número 5111 para a UPA Zona Leste apenas porque aparece em diretórios comerciais: a fonte municipal atual informa s/n.

## Mapa e coordenadas

Não foram confirmadas coordenadas de entrada precisas para todas as unidades. A leitura do mapa legado do CNES retornou:

| Unidade | Latitude/longitude do CNES | Avaliação |
|---|---|---|
| Central | -23.961, -46.334 | Parece inconsistente com o endereço atual; não publicar marcador sem verificação. |
| Zona Noroeste | -23.94267, -46.37105 | Candidato oficial, mas ainda conferir o ponto de entrada visualmente. |
| Zona Leste | Campos vazios | Não há ponto disponível nesse mapa legado. |

Fontes diretas: [geo Central](https://cnes2.datasus.gov.br/geo.asp?VUnidade=3548507872593), [geo Noroeste](https://cnes2.datasus.gov.br/geo.asp?VUnidade=3548509714138), [geo Leste](https://cnes2.datasus.gov.br/geo.asp?VUnidade=3548500102229).

Recomendação: disponibilizar rotas por nome e endereço verificado; manter marcadores ausentes até validar os pontos. Não usar centro genérico da cidade nem coordenadas estimadas como se fossem posição da unidade. Antes de confirmar os pontos, o mapa deve explicar que a localização exata está pendente, sem impedir consulta de endereço/telefone.

## Especialidades, fila e plantão

A [gestora atual da UPA Zona Leste](https://sbcdsaude.org.br/sbcd-assume-a-gestao-da-upa-zona-leste-de-santos-com-foco-na-continuidade-do-atendimento/) confirma Clínica Médica, Ortopedia, Pediatria e Odontologia, com operação 24 horas. Ela assumiu em 31/03/2026. Notícias sobre a antiga gestão Pró-Saúde não comprovam a gestão atual.

Não transformar informação geral de especialidades em confirmação de profissional presente agora. Não cadastrar nomes de plantonistas, quantidade de médicos presentes, fila ou espera estimada sem fonte autorizada e atual. Escalas públicas históricas não equivalem a presença confirmada ou atendimento ao vivo. Para Santos, esses campos devem ficar não informados até atualização manual autorizada ou integração real.

## Limites da conferência

Esta pesquisa confirma o recorte municipal acima, não realiza ligação para as unidades, não verifica entrada física no local e não assegura disponibilidade de especialidades em um plantão específico. Revisar fontes cadastrais quando houver mudança de unidade, telefone ou endereço.
