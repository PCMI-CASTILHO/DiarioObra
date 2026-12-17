# Diário de Obra — Frontend (PWA)

Aplicação web progressiva (**PWA**) offline-first em HTML5, CSS3 e JavaScript Vanilla com **ES Modules (`type="module"`)** para registro diário de atividades de obra em campo, compressão de fotos, controle de materiais de retorno, armazenamento local via IndexedDB e sincronização com o backend em Google Apps Script.

## Estrutura

```text
Front/
├── index.html                 # Interface principal e registro do Service Worker
├── manifest.json              # Manifesto PWA (ícones, tema, modo standalone)
├── sw.js                      # Service Worker (estratégia Network-First + fallback offline)
├── assets/
│   └── icons/                 # Favicons, logo e ícones PWA / maskable
├── src/
│   ├── css/
│   │   └── styles.css         # Estilos responsivos da aplicação
│   └── js/
│       ├── config.js          # URLs (TEST/PROD), limites de fotos/importação e isLocalhost()
│       ├── db.js              # Persistência local offline via IndexedDB
│       ├── materiais.js       # Catálogo/autocomplete e gerenciamento de materiais de retorno
│       ├── photos.js          # Compressão client-side (canvas) e upload de fotos
│       ├── ui.js              # Toasts, modais, banners e feedback visual
│       └── app.js             # Entrypoint, estado da tela, sincronização e geração de PDF
└── README.md
```

## Execução Local

Por utilizar `<script type="module">` e Service Worker, o projeto deve ser servido via **HTTP** em `localhost`:

```powershell
npx serve .
```

*(Ou utilize a extensão Live Server no editor e acesse via `http://localhost:...`.)*

## Ambientes (`TEST` / `PROD`)

Em [`src/js/config.js`](src/js/config.js), `getScriptUrl()` e `getPdfScriptUrl()` detectam automaticamente o host:
- **`localhost` / `127.0.0.1`:** aponta para `TEST_SCRIPT_URL` e `TEST_PDF_SCRIPT_URL` (ambiente `dev` do `DiarioObra/Back`).
- **Demais domínios (produção):** aponta para `PROD_SCRIPT_URL` e `PROD_PDF_SCRIPT_URL`.

## Recursos Principais

- **Offline-first (PWA):** registros e fotos ficam salvos localmente em IndexedDB e sincronizam automaticamente ao recuperar conexão (ou manualmente pelo botão **Sincronizar**).
- **Compressão automática de fotos:** redimensionamento até `1280px` (qualidade `0.75`, máx. 15 fotos por registro) antes do envio ao Google Drive.
- **Importação e edição:** permite importar até 50 registros recentes da planilha para continuar ou editar em campo.
- **Geração de PDF:** aciona o serviço `pdf/` do backend para gerar o relatório consolidado no Drive e notificar no WhatsApp.

## Fluxo de Trabalho Recomendado

1. Desenvolver e testar localmente na branch `develop` (`localhost` → backend `dev`).
2. Ao atualizar arquivos estáticos ou módulos em `src/`, incrementar `CACHE_NAME` em [`sw.js`](sw.js) quando necessário para invalidar cache antigo.
3. Fazer merge `develop` → `main` após validação em teste.
