import {
  MAX_FOTOS,
  SYNC_INTERVAL_MS,
  getApiToken,
  getCustomPdfUrl,
  getCustomScriptUrl,
  getDefaultPdfScriptUrl,
  getDefaultScriptUrl,
  getPdfScriptUrl,
  getScriptUrl,
  isLocalhost,
  isTestEnvironment,
  saveSettings
} from './config.js';
import {
  clearAllRecords,
  clearDraftDB,
  deleteRecordById,
  getAllRecords,
  getRecord,
  getRecordByChave,
  initDB,
  loadDraftDB,
  putRecord,
  saveDraftDB
} from './db.js';
import { MATERIAIS_RETORNO } from './materiais.js';
import {
  compressImage,
  getPhotoPreviewSrc,
  isPhotoUploading,
  uploadPendingPhotos
} from './photos.js';
import {
  escAttr,
  escHtml,
  formatDateBR,
  getLocalISODate,
  icon,
  normalizeDate,
  showConfirmModal,
  showImportModal,
  showSettingsModal,
  toast
} from './ui.js';

const state = {
  tipoServico: '',
  situacao: 'Em andamento',
  diario: [],
  editId: null,
  editingDiaryIdx: null,
  fotos: [],            // [{ dataUrl, nome, link }]
  materiaisRetorno: []  // [{ nome, qtd }]
};

let draftTimer = null;
let isSyncing = false;
let isImporting = false;
let syncInterval = null;

function genKey() {
  return `diario_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function populateMateriaisDatalist() {
  const dl = document.getElementById('mat-ret-list');
  if (!dl) return;
  dl.innerHTML = MATERIAIS_RETORNO
    .map((item) => `<option value="${escAttr(item)}">`)
    .join('');
}

function renderEnvBadge() {
  const badge = document.getElementById('env-badge');
  if (!badge) return;
  badge.style.display = isTestEnvironment() ? 'inline-block' : 'none';
}

function renderEditingBanner() {
  const banner = document.getElementById('editing-banner');
  const label = document.getElementById('editing-banner-label');
  if (!banner || !label) return;

  if (!state.editId) {
    banner.style.display = 'none';
    return;
  }

  const cliente = document.getElementById('cliente').value.trim() || 'Registro sem cliente';
  const granja = document.getElementById('granja').value.trim();
  label.textContent = granja ? `${cliente} · ${granja}` : cliente;
  banner.style.display = 'flex';
}

function collect() {
  return {
    tecnico: document.getElementById('tecnico').value.trim(),
    auxiliares: document.getElementById('auxiliares').value.trim(),
    cliente: document.getElementById('cliente').value.trim(),
    cidade: document.getElementById('cidade').value.trim(),
    granja: document.getElementById('granja').value.trim(),
    tipoServico: state.tipoServico,
    situacao: state.situacao,
    diario: state.diario.map((e) => ({ ...e })),
    fotos: state.fotos.map((f) => ({
      dataUrl: f.dataUrl || null,
      nome: f.nome || 'foto.jpg',
      link: f.link || null
    })),
    materiaisRetorno: state.materiaisRetorno.map((m) => ({ ...m }))
  };
}

function hasFormContent() {
  const f = collect();
  return Boolean(
    state.editId ||
    f.tecnico ||
    f.auxiliares ||
    f.cliente ||
    f.cidade ||
    f.granja ||
    f.tipoServico ||
    f.diario.length > 0 ||
    f.fotos.length > 0 ||
    f.materiaisRetorno.length > 0
  );
}

function validate() {
  const f = collect();
  if (!f.tecnico) { toast('Preencha o campo Técnico Responsável', 'error'); return false; }
  if (!f.cliente) { toast('Preencha o campo Cliente', 'error'); return false; }
  if (!f.cidade)  { toast('Preencha o campo Cidade – UF', 'error'); return false; }
  if (!f.granja)  { toast('Preencha o campo Granja / Núcleo', 'error'); return false; }
  if (!f.tipoServico) { toast('Selecione o Tipo de Serviço', 'error'); return false; }
  if (!f.situacao) { toast('Selecione a Situação', 'error'); return false; }
  if (f.diario.length === 0) { toast('Adicione ao menos uma entrada ao diário', 'error'); return false; }
  return true;
}

// ═══════════════════════════════════════════════
// DIARY ENTRIES
// ═══════════════════════════════════════════════
function setDiaryEditMode(idx) {
  state.editingDiaryIdx = idx;
  const row = document.getElementById('diary-input-row');
  const editBar = document.getElementById('diary-edit-bar');
  const normalLabel = document.getElementById('add-normal-label');
  const occLabel = document.getElementById('add-occ-label');

  if (idx !== null && state.diario[idx]) {
    const entry = state.diario[idx];
    document.getElementById('diary-date').value = normalizeDate(entry.data) || getLocalISODate();
    document.getElementById('diary-text').value = entry.texto || '';
    row.classList.add('editing-entry');
    editBar.style.display = 'flex';
    normalLabel.textContent = 'Salvar Normal';
    occLabel.textContent = 'Salvar Ocorrência';
    document.getElementById('diary-text').focus();
  } else {
    row.classList.remove('editing-entry');
    editBar.style.display = 'none';
    normalLabel.textContent = 'Normal';
    occLabel.textContent = 'Ocorrência';
  }
}

function cancelDiaryEdit() {
  setDiaryEditMode(null);
  document.getElementById('diary-date').value = getLocalISODate();
  document.getElementById('diary-text').value = '';
}

function addOrUpdateDiaryEntry(tipo) {
  const dateEl = document.getElementById('diary-date');
  const textEl = document.getElementById('diary-text');
  const date = normalizeDate(dateEl.value);
  const text = textEl.value.trim();

  if (!date) { toast('Selecione a data da entrada', 'error'); return; }
  if (!text) { toast('Escreva o relatório do dia', 'error'); return; }

  const isEditing = state.editingDiaryIdx !== null && state.diario[state.editingDiaryIdx];
  if (isEditing) {
    state.diario[state.editingDiaryIdx] = { data: date, texto: text, tipo };
    setDiaryEditMode(null);
    toast(`Entrada (${tipo}) atualizada`, 'success');
  } else {
    state.diario.push({ data: date, texto: text, tipo });
    toast(`Entrada (${tipo}) adicionada`, 'success');
  }

  state.diario.sort((a, b) => String(a.data).localeCompare(String(b.data)));

  // Mantém a data atual selecionada para facilitar lançamentos contínuos
  dateEl.value = getLocalISODate();
  textEl.value = '';

  renderDiary();
  scheduleDraft();
}

function renderDiary() {
  const container = document.getElementById('diary-entries');
  const empty = document.getElementById('diary-empty');

  Array.from(container.querySelectorAll('.diary-entry')).forEach((el) => el.remove());

  if (state.diario.length === 0) {
    empty.style.display = 'block';
    return;
  }

  empty.style.display = 'none';

  state.diario.forEach((entry, idx) => {
    const tipo = entry.tipo || 'Normal';
    const bgColor = tipo === 'Normal' ? '#d1fae5' : '#fee2e2';
    const borderColor = tipo === 'Normal' ? '#10b981' : '#ef4444';

    const el = document.createElement('div');
    el.className = 'diary-entry';
    el.style.backgroundColor = bgColor;
    el.style.borderLeftColor = borderColor;
    el.innerHTML = `
      <div class="entry-date">${formatDateBR(entry.data)}</div>
      <div class="entry-text">${escHtml(entry.texto)}</div>
      <div class="entry-actions">
        <button type="button" class="btn-edit-text" data-idx="${idx}" title="Editar entrada" aria-label="Editar entrada">
          ${icon('edit')}
        </button>
        <button type="button" class="btn-danger-text" data-idx="${idx}" title="Remover entrada" aria-label="Remover entrada">
          ${icon('trash')}
        </button>
      </div>
    `;
    el.querySelector('.btn-edit-text').addEventListener('click', () => {
      setDiaryEditMode(idx);
    });
    el.querySelector('.btn-danger-text').addEventListener('click', () => {
      if (state.editingDiaryIdx === idx) cancelDiaryEdit();
      else if (state.editingDiaryIdx !== null && state.editingDiaryIdx > idx) state.editingDiaryIdx--;
      state.diario.splice(idx, 1);
      renderDiary();
      scheduleDraft();
      toast('Entrada removida', 'info');
    });
    container.appendChild(el);
  });
}

// ═══════════════════════════════════════════════
// MATERIAIS DE RETORNO
// ═══════════════════════════════════════════════
function addMaterialRetorno() {
  const nomeEl = document.getElementById('mat-ret-input');
  const qtdEl = document.getElementById('mat-ret-qtd');
  const nome = nomeEl.value.trim();
  const qtd = parseInt(qtdEl.value, 10) || 1;

  if (!nome) { toast('Digite ou selecione um material', 'error'); return; }
  if (qtd < 1) { toast('Quantidade deve ser ao menos 1', 'error'); return; }

  state.materiaisRetorno.push({ nome, qtd });
  nomeEl.value = '';
  qtdEl.value = '1';
  renderMateriaisRetorno();
  scheduleDraft();
  toast('Material de retorno adicionado', 'success');
}

function renderMateriaisRetorno() {
  const container = document.getElementById('mat-ret-list-display');
  const empty = document.getElementById('mat-ret-empty');

  Array.from(container.querySelectorAll('.material-item')).forEach((el) => el.remove());

  if (state.materiaisRetorno.length === 0) {
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';

  state.materiaisRetorno.forEach((item, idx) => {
    const el = document.createElement('div');
    el.className = 'material-item';
    el.innerHTML = `
      <div class="mat-qty">${escAttr(item.qtd)}x</div>
      <div class="mat-nome">${escHtml(item.nome)}</div>
      <div class="entry-actions">
        <button type="button" class="btn-danger-text" data-midx="${idx}" title="Remover material" aria-label="Remover material">
          ${icon('trash')}
        </button>
      </div>
    `;
    el.querySelector('.btn-danger-text').addEventListener('click', () => {
      state.materiaisRetorno.splice(idx, 1);
      renderMateriaisRetorno();
      scheduleDraft();
      toast('Material removido', 'info');
    });
    container.appendChild(el);
  });
}

// ═══════════════════════════════════════════════
// FOTOS
// ═══════════════════════════════════════════════
async function handlePhotoSelect(files) {
  const remaining = MAX_FOTOS - state.fotos.length;
  if (remaining <= 0) { toast(`Limite de ${MAX_FOTOS} fotos atingido`, 'error'); return; }

  const list = Array.from(files).filter((f) => !f.type || f.type.startsWith('image/'));
  if (list.length === 0) { toast('Selecione apenas arquivos de imagem', 'error'); return; }

  const toAdd = list.slice(0, remaining);
  if (list.length > remaining) {
    toast(`Apenas ${remaining} foto(s) aceita(s) — limite de ${MAX_FOTOS}`, 'info');
  }

  for (const file of toAdd) {
    try {
      const compressed = await compressImage(file);
      state.fotos.push({
        dataUrl: compressed.dataUrl,
        nome: compressed.nome,
        link: null
      });
    } catch (err) {
      console.warn('Erro ao processar imagem:', err);
    }
  }

  renderPhotos();
  scheduleDraft();
}

function renderPhotos() {
  const grid = document.getElementById('photo-grid');
  const counter = document.getElementById('photo-counter');
  grid.innerHTML = '';

  if (state.fotos.length === 0) {
    counter.style.display = 'none';
    return;
  }

  counter.style.display = 'block';
  counter.textContent = `${state.fotos.length} / ${MAX_FOTOS} foto(s)`;

  state.fotos.forEach((foto, idx) => {
    const uploading = isPhotoUploading(foto);
    const statusLabel = foto.link ? 'uploaded' : 'pending';
    const statusText = foto.link ? '✓ Drive' : (uploading ? '↑ enviando' : '⏳ local');
    const previewSrc = getPhotoPreviewSrc(foto);

    const thumb = document.createElement('div');
    thumb.className = 'photo-thumb';
    thumb.innerHTML = `
      ${previewSrc
        ? `<img src="${escAttr(previewSrc)}" alt="foto ${idx + 1}" loading="lazy">`
        : `<div class="photo-fallback">${icon('images')}<span>Drive</span></div>`}
      <div class="thumb-overlay">
        <button type="button" class="remove-photo" data-idx="${idx}" title="Remover foto" aria-label="Remover foto">
          ${icon('x')}
        </button>
      </div>
      <div class="thumb-status ${statusLabel}">${statusText}</div>
    `;

    const imgEl = thumb.querySelector('img');
    if (imgEl) {
      imgEl.addEventListener('error', () => {
        const fallback = document.createElement('div');
        fallback.className = 'photo-fallback';
        fallback.innerHTML = `${icon('images')}<span>${foto.link ? 'Drive (offline)' : 'Sem preview'}</span>`;
        imgEl.replaceWith(fallback);
      });
    }

    thumb.querySelector('.remove-photo').addEventListener('click', (ev) => {
      ev.stopPropagation();
      state.fotos.splice(idx, 1);
      renderPhotos();
      scheduleDraft();
    });

    grid.appendChild(thumb);
  });
}

async function openSettingsModal(reason = '') {
  const res = await showSettingsModal({
    apiToken: getApiToken(),
    customScriptUrl: getCustomScriptUrl(),
    customPdfUrl: getCustomPdfUrl(),
    defaultScriptUrl: getDefaultScriptUrl(),
    defaultPdfUrl: getDefaultPdfScriptUrl(),
    isLocal: isLocalhost(),
    reason
  });
  if (res && res.saved) {
    saveSettings(res);
    renderEnvBadge();
    toast(
      isTestEnvironment()
        ? 'Configurações salvas (modo TESTE ativo)'
        : 'Configurações salvas (planilha oficial)',
      'success'
    );
  }
}

// ═══════════════════════════════════════════════
// SAVE LOCAL
// ═══════════════════════════════════════════════
async function saveLocal() {
  if (!validate()) return;

  const existingId = state.editId ? Number(state.editId) : null;
  const existing = existingId ? await getRecord(existingId).catch(() => null) : null;

  const id = existing ? existing.id : Date.now();
  const chave = existing?.chave || genKey();

  const buildRecord = (fotosSnapshot) => {
    const f = collect();
    return {
      id,
      chave,
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      tecnico: f.tecnico,
      auxiliares: f.auxiliares,
      cliente: f.cliente,
      cidade: f.cidade,
      granja: f.granja,
      tipoServico: f.tipoServico,
      situacao: f.situacao,
      diario: f.diario,
      fotos: fotosSnapshot || f.fotos,
      materiaisRetorno: f.materiaisRetorno || [],
      sincronizado: false,
      syncedAt: null,
      serverId: existing?.serverId || null
    };
  };

  // Salva localmente imediatamente para garantir zero perda antes de qualquer chamada de rede
  await putRecord(buildRecord());
  state.editId = id;
  renderEditingBanner();

  if (navigator.onLine && state.fotos.some((f) => !f.link)) {
    toast('Enviando fotos ao Drive...', 'info');
    const uploadRes = await uploadPendingPhotos(state.fotos, {
      endpoint: getScriptUrl(),
      token: getApiToken(),
      onProgress: (curr, total) => {
        toast(`Enviando foto ${curr} de ${total}...`, 'info');
      },
      onPhotoUploaded: async () => {
        renderPhotos();
        await putRecord(buildRecord(state.fotos.map((f) => ({
          dataUrl: f.dataUrl || null,
          nome: f.nome || 'foto.jpg',
          link: f.link || null
        }))));
      }
    });

    if (uploadRes.unauthorized) {
      await openSettingsModal('Chave de acesso inválida ao enviar fotos.');
    } else if (uploadRes.failed > 0) {
      toast(`${uploadRes.failed} foto(s) ficaram locais e serão tentadas na sincronização.`, 'error');
    }
  }

  await saveDraft();
  await updatePendingCount();
  await renderSaved();
  toast(existing ? 'Registro atualizado!' : 'Registro salvo localmente!', 'success');

  if (navigator.onLine) {
    setTimeout(() => attemptSync({ silent: true }), 600);
  }
}

// ═══════════════════════════════════════════════
// RENDER SAVED
// ═══════════════════════════════════════════════
async function renderSaved() {
  const list = document.getElementById('saved-list');
  list.innerHTML = '';
  const records = await getAllRecords();
  records.sort((a, b) => Number(b.id) - Number(a.id));

  if (records.length === 0) {
    list.innerHTML = '<p style="font-size:0.85rem; color:var(--text-muted);">Nenhum registro salvo ainda.</p>';
    return;
  }

  records.forEach((rec) => {
    const el = document.createElement('div');
    el.className = 'saved-record';
    const date = new Date(Number(rec.id)).toLocaleDateString('pt-BR');
    const clienteSafe = escAttr(rec.cliente || '–');
    const granjaSafe = escAttr(rec.granja || '–');
    const tipoSafe = escAttr(rec.tipoServico || '–');
    const sitSafe = escAttr(rec.situacao || '–');
    const qtdDiario = Array.isArray(rec.diario) ? rec.diario.length : 0;

    el.innerHTML = `
      <div style="display:flex; align-items:center; gap:10px; flex:1; min-width:0;">
        <div class="record-icon ${rec.sincronizado ? 'synced' : ''}" title="${rec.sincronizado ? 'Sincronizado' : 'Pendente de sincronização'}"></div>
        <div class="record-info">
          <div class="record-title">${clienteSafe}</div>
          <div class="record-meta">${granjaSafe} · ${tipoSafe} · ${sitSafe} · ${date} · ${qtdDiario} entrada(s)</div>
        </div>
      </div>
      <div class="record-actions">
        <button type="button" class="record-btn edit-rec">${icon('edit')} Editar</button>
        <button type="button" class="record-btn pdf pdf-rec" ${!rec.sincronizado ? 'title="Sincronize antes de gerar o PDF"' : ''}>${icon('file-pdf')} PDF</button>
        <button type="button" class="record-btn danger del-rec" title="Excluir registro local" aria-label="Excluir registro">${icon('trash')}</button>
      </div>
    `;
    el.querySelector('.edit-rec').addEventListener('click', () => loadRecord(rec.id));
    el.querySelector('.pdf-rec').addEventListener('click', () => gerarPdf(rec.chave, rec.sincronizado));
    el.querySelector('.del-rec').addEventListener('click', () => deleteRecord(rec.id));
    list.appendChild(el);
  });
}

async function loadRecord(id) {
  const rec = await getRecord(id);
  if (!rec) { toast('Registro não encontrado', 'error'); return; }

  cancelDiaryEdit();
  document.getElementById('tecnico').value = rec.tecnico || '';
  document.getElementById('auxiliares').value = rec.auxiliares || '';
  document.getElementById('cliente').value = rec.cliente || '';
  document.getElementById('cidade').value = rec.cidade || '';
  document.getElementById('granja').value = rec.granja || '';

  state.tipoServico = rec.tipoServico || '';
  document.querySelectorAll('#tipo-servico-group .service-type-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.value === state.tipoServico);
  });

  state.situacao = rec.situacao || 'Em andamento';
  document.querySelectorAll('#situacao-group .service-type-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.value === state.situacao);
  });
  document.getElementById('situacao').value = state.situacao;

  if (Array.isArray(rec.diario)) {
    state.diario = rec.diario.map((entry) => ({
      data: normalizeDate(entry.data),
      texto: entry.texto,
      tipo: entry.tipo || 'Normal'
    }));
  } else {
    state.diario = [];
  }

  state.fotos = (rec.fotos || []).map((f) => ({
    dataUrl: f.dataUrl || f.link || '',
    nome: f.nome || 'foto.jpg',
    link: f.link || null
  }));
  renderPhotos();

  state.materiaisRetorno = (rec.materiaisRetorno || []).map((m) => ({ nome: m.nome, qtd: m.qtd }));
  renderMateriaisRetorno();

  state.editId = rec.id;
  renderEditingBanner();
  renderDiary();
  await saveDraft();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  toast('Registro carregado para edição', 'info');
}

// ═══════════════════════════════════════════════
// GERAR PDF
// ═══════════════════════════════════════════════
async function gerarPdf(chave, sincronizado) {
  if (!sincronizado) {
    toast('Sincronize o registro antes de gerar o PDF', 'error');
    return;
  }
  if (!navigator.onLine) {
    toast('Sem conexão. Conecte-se à internet para gerar o PDF.', 'error');
    return;
  }

  const pdfEndpoint = getPdfScriptUrl();
  if (!pdfEndpoint || pdfEndpoint.startsWith('COLE_AQUI')) {
    toast('Configure a URL do gerador de PDF nas configurações', 'error');
    return;
  }

  toast('Gerando PDF, aguarde...', 'info');

  try {
    const res = await fetch(pdfEndpoint, {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ chave, token: getApiToken() })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.status === 'ok' && data.link) {
      toast('PDF gerado! Abrindo...', 'success');
      window.open(data.link, '_blank', 'noopener');
    } else {
      toast('Erro ao gerar PDF: ' + (data.message || 'desconhecido'), 'error');
    }
  } catch (err) {
    toast('Erro de conexão ao gerar PDF: ' + err.message, 'error');
  }
}

async function deleteRecord(id) {
  const rec = await getRecord(id).catch(() => null);
  if (!rec) return;

  const extraAviso = !rec.sincronizado
    ? '\n\nEste registro ainda NÃO foi sincronizado com a planilha — se excluir agora, será perdido permanentemente.'
    : '\n\nIsso remove o registro apenas deste aparelho (dados já sincronizados na planilha permanecem lá).';

  const confirmed = await showConfirmModal({
    title: 'Excluir registro?',
    message: `Deseja excluir "${rec.cliente || 'Registro'}" (${rec.granja || 'sem granja'})?${extraAviso}`,
    confirmText: 'Excluir',
    confirmDanger: true
  });
  if (!confirmed) return;

  await deleteRecordById(id);
  if (Number(state.editId) === Number(id)) {
    state.editId = null;
    renderEditingBanner();
    await saveDraft();
  }
  await updatePendingCount();
  await renderSaved();
  toast('Registro excluído', 'info');
}

// ═══════════════════════════════════════════════
// CLEAR FORM
// ═══════════════════════════════════════════════
async function clearForm({ skipConfirm = false, silentToast = false } = {}) {
  if (!skipConfirm && hasFormContent()) {
    const confirmed = await showConfirmModal({
      title: 'Limpar formulário?',
      message: state.editId
        ? 'Você sairá da edição atual e limpará todos os campos do formulário (registros já salvos abaixo não serão apagados).'
        : 'Todos os campos digitados neste formulário serão limpos.',
      confirmText: 'Limpar',
      confirmDanger: true
    });
    if (!confirmed) return false;
  }

  cancelDiaryEdit();
  document.getElementById('tecnico').value = '';
  document.getElementById('auxiliares').value = '';
  document.getElementById('cliente').value = '';
  document.getElementById('cidade').value = '';
  document.getElementById('granja').value = '';
  document.querySelectorAll('#tipo-servico-group .service-type-btn').forEach((b) => b.classList.remove('active'));
  state.tipoServico = '';

  document.querySelectorAll('#situacao-group .service-type-btn').forEach((b) => b.classList.remove('active'));
  document.querySelector('#situacao-group .service-type-btn[data-value="Em andamento"]').classList.add('active');
  state.situacao = 'Em andamento';
  document.getElementById('situacao').value = 'Em andamento';

  state.diario = [];
  state.editId = null;
  state.fotos = [];
  state.materiaisRetorno = [];
  renderEditingBanner();
  renderPhotos();
  renderMateriaisRetorno();
  document.getElementById('diary-date').value = getLocalISODate();
  document.getElementById('diary-text').value = '';
  renderDiary();
  await clearDraftDB();
  if (!silentToast) toast('Formulário limpo', 'info');
  return true;
}

// ═══════════════════════════════════════════════
// DRAFT (IndexedDB)
// ═══════════════════════════════════════════════
function scheduleDraft() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveDraft, 400);
}

async function saveDraft() {
  const f = collect();
  try {
    await saveDraftDB({
      formData: f,
      editId: state.editId
    });
  } catch (err) {
    console.warn('Falha ao salvar rascunho no IndexedDB:', err);
  }
}

async function loadDraft() {
  try {
    const d = await loadDraftDB();
    if (!d) return;

    if (d.formData) {
      document.getElementById('tecnico').value = d.formData.tecnico || '';
      document.getElementById('auxiliares').value = d.formData.auxiliares || '';
      document.getElementById('cliente').value = d.formData.cliente || '';
      document.getElementById('cidade').value = d.formData.cidade || '';
      document.getElementById('granja').value = d.formData.granja || '';

      state.tipoServico = d.formData.tipoServico || '';
      document.querySelectorAll('#tipo-servico-group .service-type-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.value === state.tipoServico);
      });

      state.situacao = d.formData.situacao || 'Em andamento';
      document.querySelectorAll('#situacao-group .service-type-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.value === state.situacao);
      });
      document.getElementById('situacao').value = state.situacao;

      if (Array.isArray(d.formData.diario)) {
        state.diario = d.formData.diario.map((entry) => ({
          data: normalizeDate(entry.data),
          texto: entry.texto,
          tipo: entry.tipo || 'Normal'
        }));
      } else {
        state.diario = [];
      }

      state.fotos = (d.formData.fotos || [])
        .filter((f) => f && (f.dataUrl || f.link))
        .map((f) => ({
          dataUrl: f.dataUrl || f.link || '',
          nome: f.nome || 'foto.jpg',
          link: f.link || null
        }));
      renderPhotos();

      state.materiaisRetorno = (d.formData.materiaisRetorno || []).map((m) => ({
        nome: m.nome,
        qtd: m.qtd
      }));
      renderMateriaisRetorno();
      renderDiary();
    }
    state.editId = d.editId || null;
    renderEditingBanner();
  } catch (err) {
    console.warn('Falha ao carregar rascunho:', err);
  }
}

// ═══════════════════════════════════════════════
// SYNC (CORS + validação estrita)
// ═══════════════════════════════════════════════
async function attemptSync({ silent = false } = {}) {
  if (isSyncing || !navigator.onLine) return;

  const endpoint = getScriptUrl();
  const token = getApiToken();

  isSyncing = true;
  const syncIcon = document.getElementById('sync-icon');
  const syncBtn = document.getElementById('sync-btn');
  syncIcon.classList.add('spin');
  syncBtn.disabled = true;

  try {
    const all = await getAllRecords();
    const pending = all.filter((r) => !r.sincronizado);

    if (pending.length === 0) {
      if (!silent) toast('Tudo já está sincronizado', 'info');
      return;
    }

    let successCount = 0;
    let errorCount = 0;
    let needsAuth = false;

    for (const rec of pending) {
      if (Array.isArray(rec.fotos) && rec.fotos.some((f) => !f.link)) {
        const upRes = await uploadPendingPhotos(rec.fotos, {
          endpoint,
          token,
          onPhotoUploaded: async () => {
            await putRecord(rec);
          }
        });
        if (upRes.unauthorized) {
          needsAuth = true;
          errorCount++;
          break;
        }
      }

      const fotosLinks = (rec.fotos || []).map((f) => f.link).filter(Boolean).join(', ');
      const matsJson = JSON.stringify(rec.materiaisRetorno || []);
      const entries = (rec.diario && rec.diario.length > 0)
        ? rec.diario
        : [{ data: '', texto: '', tipo: 'Normal' }];

      const syncedAt = new Date().toISOString();
      const rows = entries.map((entry, idx) => ({
        syncedAt,
        id: rec.id,
        chave: rec.chave,
        tecnico: rec.tecnico || '',
        auxiliares: rec.auxiliares || '',
        cliente: rec.cliente,
        cidade: rec.cidade,
        granja: rec.granja,
        tipoServico: rec.tipoServico,
        situacao: rec.situacao,
        data: entry.data,
        texto: entry.texto,
        episodio: entry.tipo || 'Normal',
        fotos: fotosLinks,
        materiaisRetorno: idx === 0 ? matsJson : ''
      }));

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          mode: 'cors',
          headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify({ rows, chave: rec.chave, token })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data = await res.json();
        if (data.code === 'UNAUTHORIZED') {
          needsAuth = true;
          errorCount++;
          break;
        }
        if (data.status !== 'ok') {
          throw new Error(data.message || 'Falha ao gravar na planilha');
        }

        rec.sincronizado = true;
        rec.syncedAt = syncedAt;
        await putRecord(rec);

        // Atualiza links na tela se o registro estiver aberto no formulário
        if (Number(state.editId) === Number(rec.id) && Array.isArray(rec.fotos)) {
          state.fotos = rec.fotos.map((f) => ({ ...f }));
          renderPhotos();
        }
        successCount++;
      } catch (err) {
        console.warn('Erro ao sincronizar registro:', rec.chave, err);
        errorCount++;
      }
    }

    await updatePendingCount();
    await renderSaved();

    if (needsAuth) {
      toast('Chave de acesso inválida ou obrigatória', 'error');
      if (!silent) await openSettingsModal('Informe a chave de acesso configurada no Apps Script.');
    } else if (errorCount === 0) {
      toast(`${successCount} registro(s) enviado(s) ao Google Sheets`, 'success');
    } else if (!silent || successCount > 0) {
      toast(`${successCount} enviado(s), ${errorCount} com erro`, 'error');
    }
  } finally {
    isSyncing = false;
    syncIcon.classList.remove('spin');
    syncBtn.disabled = false;
  }
}

async function updatePendingCount() {
  const all = await getAllRecords();
  const count = all.filter((r) => !r.sincronizado).length;

  const badge = document.getElementById('sync-badge');
  const label = document.getElementById('pending-label');
  if (count > 0) {
    badge.textContent = count;
    badge.style.display = 'grid';
    label.textContent = `· ${count} pendente(s)`;
  } else {
    badge.style.display = 'none';
    label.textContent = '';
  }
}

// ═══════════════════════════════════════════════
// IMPORTAR REGISTROS DA PLANILHA
// ═══════════════════════════════════════════════
async function importFromSheet() {
  if (isImporting) return;
  if (!navigator.onLine) {
    toast('Sem conexão. Conecte-se para importar da planilha.', 'error');
    return;
  }

  const allLocal = await getAllRecords();
  const pendingCount = allLocal.filter((r) => !r.sincronizado).length;
  const choice = await showImportModal({ pendingCount });
  if (choice === 'cancel') return;

  const substituirTudo = choice === 'replace';
  const endpoint = getScriptUrl();
  const token = getApiToken();
  const url = token ? `${endpoint}?token=${encodeURIComponent(token)}` : endpoint;

  isImporting = true;
  const importBtn = document.getElementById('import-btn');
  const originalHtml = importBtn.innerHTML;
  importBtn.innerHTML = `${icon('spinner', 'spin')} Importando...`;
  importBtn.disabled = true;

  try {
    const response = await fetch(url, { method: 'GET', mode: 'cors' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();

    if (data.code === 'UNAUTHORIZED') {
      await openSettingsModal('Chave de acesso inválida para importar registros.');
      return;
    }
    if (data.status !== 'ok') throw new Error(data.message || 'Erro desconhecido');

    const registros = data.registros || [];
    if (registros.length === 0) {
      toast('Nenhum registro encontrado na planilha.', 'info');
      return;
    }

    if (substituirTudo) {
      await clearAllRecords();
    }

    let importados = 0;
    let ignorados = 0;

    for (const rec of registros) {
      const numericId = Number(rec.id) || Date.now();
      const porChave = rec.chave ? await getRecordByChave(rec.chave).catch(() => null) : null;
      const porId = !porChave ? await getRecord(numericId).catch(() => null) : null;
      const existente = porChave || porId;

      if (!substituirTudo && existente) {
        ignorados++;
        continue;
      }

      const diarioNormalizado = (rec.diario || []).map((entry) => ({
        data: normalizeDate(entry.data),
        texto: entry.texto,
        tipo: entry.episodio || 'Normal'
      }));

      const novoRegistro = {
        id: numericId,
        chave: rec.chave,
        createdAt: rec.createdAt || new Date(numericId).toISOString(),
        updatedAt: new Date().toISOString(),
        tecnico: rec.tecnico || '',
        auxiliares: rec.auxiliares || '',
        cliente: rec.cliente,
        cidade: rec.cidade,
        granja: rec.granja,
        tipoServico: rec.tipoServico,
        situacao: rec.situacao || 'Em andamento',
        diario: diarioNormalizado,
        fotos: (rec.fotos || []),
        materiaisRetorno: (rec.materiaisRetorno || []),
        sincronizado: true,
        syncedAt: new Date().toISOString(),
        serverId: null
      };
      await putRecord(novoRegistro);
      importados++;
    }

    await updatePendingCount();
    await renderSaved();
    toast(`Importação concluída: ${importados} importado(s), ${ignorados} ignorado(s).`, 'success');
  } catch (err) {
    console.error(err);
    toast('Erro ao importar: ' + err.message, 'error');
  } finally {
    isImporting = false;
    importBtn.innerHTML = originalHtml;
    importBtn.disabled = false;
  }
}

// ═══════════════════════════════════════════════
// STATUS
// ═══════════════════════════════════════════════
function updateStatus() {
  const dot = document.getElementById('status-dot');
  const txt = document.getElementById('status-text');
  if (navigator.onLine) {
    dot.classList.add('online');
    txt.textContent = 'Online';
  } else {
    dot.classList.remove('online');
    txt.textContent = 'Offline';
  }
}

// ═══════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', async () => {
  await initDB();
  populateMateriaisDatalist();
  renderEnvBadge();
  updateStatus();
  await loadDraft();
  await updatePendingCount();
  await renderSaved();

  if (!document.getElementById('diary-date').value) {
    document.getElementById('diary-date').value = getLocalISODate();
  }

  document.querySelectorAll('#tipo-servico-group .service-type-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#tipo-servico-group .service-type-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.tipoServico = btn.dataset.value;
      document.getElementById('tipo-servico').value = state.tipoServico;
      scheduleDraft();
    });
  });

  document.querySelectorAll('#situacao-group .service-type-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#situacao-group .service-type-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.situacao = btn.dataset.value;
      document.getElementById('situacao').value = state.situacao;
      scheduleDraft();
    });
  });

  document.getElementById('add-normal-btn').addEventListener('click', () => addOrUpdateDiaryEntry('Normal'));
  document.getElementById('add-occ-btn').addEventListener('click', () => addOrUpdateDiaryEntry('Ocorrência'));
  document.getElementById('cancel-diary-edit-btn').addEventListener('click', cancelDiaryEdit);

  document.getElementById('save-btn').addEventListener('click', saveLocal);
  document.getElementById('clear-btn').addEventListener('click', () => clearForm());
  document.getElementById('banner-new-btn').addEventListener('click', () => clearForm());
  document.getElementById('add-mat-ret-btn').addEventListener('click', addMaterialRetorno);
  document.getElementById('settings-btn').addEventListener('click', () => openSettingsModal());

  document.getElementById('mat-ret-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addMaterialRetorno(); }
  });

  const photoInput = document.getElementById('photo-input');
  const photoDropArea = document.getElementById('photo-drop-area');

  photoDropArea.addEventListener('click', () => photoInput.click());
  photoInput.addEventListener('change', (e) => {
    if (e.target.files.length) {
      handlePhotoSelect(e.target.files);
      e.target.value = '';
    }
  });

  photoDropArea.addEventListener('dragover', (e) => { e.preventDefault(); photoDropArea.classList.add('drag-over'); });
  photoDropArea.addEventListener('dragleave', () => photoDropArea.classList.remove('drag-over'));
  photoDropArea.addEventListener('drop', (e) => {
    e.preventDefault();
    photoDropArea.classList.remove('drag-over');
    if (e.dataTransfer.files.length) handlePhotoSelect(e.dataTransfer.files);
  });

  document.getElementById('sync-btn').addEventListener('click', () => {
    if (!navigator.onLine) { toast('Sem conexão', 'error'); return; }
    attemptSync({ silent: false });
  });

  document.getElementById('import-btn').addEventListener('click', importFromSheet);

  document.getElementById('diary-text').addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') addOrUpdateDiaryEntry('Normal');
  });

  ['cliente', 'cidade', 'granja', 'tecnico', 'auxiliares'].forEach((id) => {
    document.getElementById(id).addEventListener('input', () => {
      renderEditingBanner();
      scheduleDraft();
    });
  });

  window.addEventListener('online', () => {
    updateStatus();
    attemptSync({ silent: true });
  });
  window.addEventListener('offline', updateStatus);

  syncInterval = setInterval(() => {
    if (navigator.onLine) attemptSync({ silent: true });
  }, SYNC_INTERVAL_MS);
});
