export function escAttr(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escHtml(str) {
  return escAttr(str).replace(/\r?\n/g, '<br>');
}

export function getLocalISODate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function normalizeDate(dateStr) {
  if (!dateStr) return '';
  const str = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  return str;
}

export function formatDateBR(iso) {
  if (!iso) return '–';
  const data = normalizeDate(iso);
  const parts = data.split('-');
  if (parts.length !== 3) return escAttr(data);
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

export function icon(name, extraClass = '') {
  const cls = extraClass ? `icon ${extraClass}` : 'icon';
  return `<svg class="${cls}" aria-hidden="true"><use href="#ic-${name}"></use></svg>`;
}

let toastTimer = null;
export function toast(msg, type = 'info') {
  const el = document.getElementById('toast');
  const iconWrap = document.getElementById('toast-icon');
  const text = document.getElementById('toast-text');
  if (!el || !iconWrap || !text) return;

  el.className = `toast ${type}`;
  const iconName =
    type === 'success' ? 'check-circle' :
    type === 'error'   ? 'alert-circle' : 'info';
  iconWrap.innerHTML = icon(iconName);
  text.textContent = msg;
  el.style.display = 'flex';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.display = 'none'; }, 4000);
}

function openModal(html, onBind) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `<div class="modal-backdrop" role="dialog" aria-modal="true">${html}</div>`;
  const backdrop = root.firstElementChild;

  const close = () => {
    document.removeEventListener('keydown', onKeyDown);
    root.innerHTML = '';
  };

  let handleDismiss = close;
  const onKeyDown = (e) => {
    if (e.key === 'Escape') handleDismiss();
  };
  document.addEventListener('keydown', onKeyDown);

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) handleDismiss();
  });

  const setDismiss = (fn) => {
    handleDismiss = () => {
      close();
      fn();
    };
  };

  onBind(backdrop, close, setDismiss);
}

export function showConfirmModal({
  title,
  message,
  confirmText = 'Confirmar',
  confirmDanger = false,
  cancelText = 'Cancelar'
}) {
  return new Promise((resolve) => {
    const btnClass = confirmDanger ? 'btn-danger' : 'btn-primary';
    const html = `
      <div class="modal-box">
        <div class="modal-header">
          <h3>${escAttr(title)}</h3>
          <button type="button" class="modal-close" data-action="cancel" aria-label="Fechar">${icon('x')}</button>
        </div>
        <div class="modal-body">
          <p>${escHtml(message)}</p>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn-secondary" data-action="cancel">${escAttr(cancelText)}</button>
          <button type="button" class="${btnClass}" data-action="confirm">${escAttr(confirmText)}</button>
        </div>
      </div>
    `;
    openModal(html, (backdrop, close, setDismiss) => {
      setDismiss(() => resolve(false));
      backdrop.querySelectorAll('[data-action="cancel"]').forEach((b) => {
        b.addEventListener('click', () => { close(); resolve(false); });
      });
      backdrop.querySelector('[data-action="confirm"]').addEventListener('click', () => {
        close();
        resolve(true);
      });
    });
  });
}

export function showImportModal({ pendingCount = 0 }) {
  return new Promise((resolve) => {
    const warningHtml = pendingCount > 0
      ? `<div class="modal-warning">${icon('alert-triangle')} Atenção: você possui <strong>${pendingCount} registro(s) pendente(s)</strong> ainda não sincronizados. "Substituir tudo" apagará esses dados locais.</div>`
      : '';

    const html = `
      <div class="modal-box">
        <div class="modal-header">
          <h3>Importar Registros da Planilha</h3>
          <button type="button" class="modal-close" data-action="cancel" aria-label="Fechar">${icon('x')}</button>
        </div>
        <div class="modal-body">
          <p>Escolha como deseja importar os registros armazenados no Google Sheets:</p>
          ${warningHtml}
          <ul class="modal-options-desc">
            <li><strong>Importar apenas novos:</strong> mantém seus registros locais intactos e baixa apenas obras que ainda não existem neste aparelho.</li>
            <li><strong>Substituir tudo:</strong> apaga a lista local deste aparelho e recarrega tudo a partir da planilha.</li>
          </ul>
        </div>
        <div class="modal-actions modal-actions-stack">
          <button type="button" class="btn-secondary" data-action="cancel">Cancelar</button>
          <button type="button" class="btn-primary" data-action="merge">${icon('download')} Importar apenas novos</button>
          <button type="button" class="btn-danger" data-action="replace">${icon('trash')} Substituir tudo</button>
        </div>
      </div>
    `;
    openModal(html, (backdrop, close, setDismiss) => {
      setDismiss(() => resolve('cancel'));
      backdrop.querySelectorAll('[data-action="cancel"]').forEach((b) => {
        b.addEventListener('click', () => { close(); resolve('cancel'); });
      });
      backdrop.querySelector('[data-action="merge"]').addEventListener('click', () => {
        close();
        resolve('merge');
      });
      backdrop.querySelector('[data-action="replace"]').addEventListener('click', () => {
        close();
        resolve('replace');
      });
    });
  });
}

export function showSettingsModal({
  apiToken = '',
  customScriptUrl = '',
  customPdfUrl = '',
  defaultScriptUrl = '',
  defaultPdfUrl = '',
  isLocal = false,
  reason = ''
}) {
  return new Promise((resolve) => {
    const reasonHtml = reason
      ? `<div class="modal-warning">${icon('alert-circle')} ${escHtml(reason)}</div>`
      : '';

    const scriptPlaceholder = isLocal
      ? `Padrão localhost (TESTE): ${defaultScriptUrl}`
      : `Padrão produção: ${defaultScriptUrl}`;
    const pdfPlaceholder = isLocal
      ? `Padrão localhost (TESTE): ${defaultPdfUrl}`
      : `Padrão produção: ${defaultPdfUrl}`;
    const scriptHint = isLocal
      ? 'Em localhost/127.0.0.1 o app já usa automaticamente a planilha, pasta e grupo WhatsApp de TESTE. Preencha apenas se quiser apontar para outro Web App.'
      : 'Deixe em branco para usar a planilha oficial de produção. Preencha para testar outro formulário/planilha.';
    const resetLabel = isLocal ? 'Usar Padrão Local (Teste)' : 'Restaurar Produção';

    const html = `
      <div class="modal-box modal-box-wide">
        <div class="modal-header">
          <h3>Configurações &amp; Ambiente de Teste</h3>
          <button type="button" class="modal-close" data-action="cancel" aria-label="Fechar">${icon('x')}</button>
        </div>
        <div class="modal-body">
          ${reasonHtml}
          <div class="modal-field">
            <label for="cfg-token">Chave de Acesso da Equipe (opcional)</label>
            <input type="password" id="cfg-token" value="${escAttr(apiToken)}" placeholder="Só preencha se API_TOKEN estiver ativo no Apps Script" autocomplete="off">
          </div>
          <div class="modal-field">
            <label for="cfg-script-url">URL do Web App — Planilha / Fotos (opcional)</label>
            <input type="url" id="cfg-script-url" value="${escAttr(customScriptUrl)}" placeholder="${escAttr(scriptPlaceholder)}">
            <small>${escHtml(scriptHint)}</small>
          </div>
          <div class="modal-field">
            <label for="cfg-pdf-url">URL do Web App — Gerador de PDF (opcional)</label>
            <input type="url" id="cfg-pdf-url" value="${escAttr(customPdfUrl)}" placeholder="${escAttr(pdfPlaceholder)}">
          </div>
        </div>
        <div class="modal-actions modal-actions-between">
          <button type="button" class="btn-secondary" data-action="reset">${escAttr(resetLabel)}</button>
          <div style="display:flex; gap:8px;">
            <button type="button" class="btn-secondary" data-action="cancel">Cancelar</button>
            <button type="button" class="btn-primary" data-action="save">Salvar</button>
          </div>
        </div>
      </div>
    `;
    openModal(html, (backdrop, close, setDismiss) => {
      setDismiss(() => resolve(null));
      backdrop.querySelectorAll('[data-action="cancel"]').forEach((b) => {
        b.addEventListener('click', () => { close(); resolve(null); });
      });
      backdrop.querySelector('[data-action="reset"]').addEventListener('click', () => {
        backdrop.querySelector('#cfg-script-url').value = '';
        backdrop.querySelector('#cfg-pdf-url').value = '';
        close();
        resolve({
          saved: true,
          apiToken: backdrop.querySelector('#cfg-token').value.trim(),
          customScriptUrl: '',
          customPdfUrl: ''
        });
      });
      backdrop.querySelector('[data-action="save"]').addEventListener('click', () => {
        const result = {
          saved: true,
          apiToken: backdrop.querySelector('#cfg-token').value.trim(),
          customScriptUrl: backdrop.querySelector('#cfg-script-url').value.trim(),
          customPdfUrl: backdrop.querySelector('#cfg-pdf-url').value.trim()
        };
        close();
        resolve(result);
      });
    });
  });
}
