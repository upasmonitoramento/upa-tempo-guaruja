# Compilar e preparar o envio do Conecta Saúde

1. Em `mobile/`: `npm ci`, `npm run preview` para a prévia local, `npm run sync` para copiar a versão pública aos projetos nativos. `npm run assets:stores` separa artes em `release/out/`.
2. Android: configurar Android Studio, SDK API 36 e JDK 21 conforme [Capacitor 8](https://capacitorjs.com/docs/getting-started/environment-setup). Com JAVA_HOME e ANDROID_HOME definidos, executar `.\tools\build-android.ps1` para APK de teste em `release/out/testes/`.
3. iPhone: no Mac com Xcode compatível com a loja, executar `npm run sync -- ios` e abrir `ios/App/App.xcodeproj`. Testar em simulador e aparelho. O projeto usa Swift Package Manager e o alvo é iPhone.
4. Antes do build de envio, confirmar o identificador provisório `br.com.saudeemtemporeal.guaruja` com o titular. Confirmar API, domínio, links públicos de suporte e privacidade, endereço/telefone das unidades e versão. Executar `npm run check:release` para verificar as origens dos apps e as páginas públicas.

## Variáveis públicas de build

- `MOBILE_API_ORIGIN`: origem HTTPS da API, sem caminho. Padrão para teste: portal atual.
- `MOBILE_SITE_ORIGIN`: origem HTTPS do portal.
- `MOBILE_PRIVACY_URL` e `MOBILE_SUPPORT_URL`: páginas revisadas e já publicadas, acessíveis sem login. A fonte atual é `frontend/privacidade.html` e `frontend/contato.html`; conferir as URLs antes do build de envio:
  - `https://upa-tempo-guaruja.vercel.app/privacidade.html`
  - `https://upa-tempo-guaruja.vercel.app/contato.html`
  Ao adotar domínio próprio, publicar/verificar as mesmas páginas e atualizar as variáveis; não trocar a origem da API sem testar CORS e autenticação.
- `MOBILE_RELEASE=1`: exige os links finais na compilação. Não incluir credenciais nessas variáveis.

Para AAB assinado, definir `SAUDE_UPLOAD_KEYSTORE` (caminho absoluto), `SAUDE_UPLOAD_STORE_PASSWORD`, `SAUDE_UPLOAD_KEY_ALIAS` e `SAUDE_UPLOAD_KEY_PASSWORD` em ambiente local seguro. Executar `.\tools\build-android.ps1 -Release`. Saída em `release/out/google-play/`. Chaves e senhas ficam fora do Git e do chat.

Para iPhone, sincronizar com `MOBILE_RELEASE=1` e URLs finais no Mac, selecionar a equipe de assinatura do titular no Xcode e usar **Product → Archive → Distribute App**. O build é enviado ao App Store Connect.

Teste em aparelhos: primeira abertura da interface empacotada, navegação sem login, API e atualização, sem conexão e reconexão, mapa, detalhes, rotas, chamadas, mídia contextual, privacidade/suporte, voltar, leitor de tela e áreas seguras. Conferir o acesso público e testar login e logout, sessão expirada, recuperação e permissões distintas de administrador e funcionário em ambiente fictício. O portal do parceiro inclui ativação por convite após recebimento e validação do email, com navegação própria; conferir esse fluxo e as políticas das lojas antes do envio final. Validar os favoritos locais após reabrir, troca de cidade e limpeza de dados. Conferir as páginas institucionais e a ajuda administrativa sem prometer funcionamento offline de dados ao vivo. Suba o número de build em atualizações e mantenha o identificador do mesmo cadastro da loja.

## Privacidade, contas e revisão final

O pacote copia as páginas públicas de sobre, privacidade, termos, acessibilidade e contato da mesma fonte do portal. Manter a mesma versão textual nas URLs entregues às lojas. O canal confirmado é `upasmonitoramento@gmail.com`, sob responsabilidade de Ian Salustiano Rodrigues; não incluir CPF ou endereço residencial nesses materiais.

O app nativo remove o autocadastro comum da tela de login, mas isso não permite declarar que nenhum usuário possa criar conta: verificar ativação de parceiros, convites, painel e redirecionamentos. Se qualquer fluxo do binário permitir criação, implementar e testar os meios de exclusão exigidos pela Apple e pelo Google antes de enviar. Revisar as declarações das lojas contra essa realidade. `MOBILE_RELEASE=1`, assinatura e geração de arquivos não confirmam aprovação ou conformidade.
