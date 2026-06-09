// ===== APP.JS - Extintor Control =====

(function () {
  'use strict';

  // ===== DATA LAYER (localStorage) =====
  const DB = {
    get(key) {
      try { return JSON.parse(localStorage.getItem(key)) || []; }
      catch { return []; }
    },
    set(key, data) {
      localStorage.setItem(key, JSON.stringify(data));
    },

    // Extintores
    getExtintores() { return DB.get('extintores'); },
    getExtintor(id) { return DB.getExtintores().find(e => e.id === id); },
    saveExtintor(ext) {
      const all = DB.getExtintores();
      const idx = all.findIndex(e => e.id === ext.id);
      if (idx >= 0) all[idx] = ext;
      else all.push(ext);
      DB.set('extintores', all);
    },
    deleteExtintor(id) {
      DB.set('extintores', DB.getExtintores().filter(e => e.id !== id));
      // Also remove related maintenances
      DB.set('manutencoes', DB.getManutencoes().filter(m => m.extintorId !== id));
    },

    // Tipos de Manutenção
    getTipos() {
      const tipos = DB.get('tipos_manutencao');
      if (tipos.length === 0) {
        const defaults = [
          { id: genId(), nome: 'Troca de mangueira', validadeMeses: 12 },
          { id: genId(), nome: 'Troca de esguicho', validadeMeses: 12 },
          { id: genId(), nome: 'Recarga de extintor', validadeMeses: 12 },
          { id: genId(), nome: 'Pintura de extintor', validadeMeses: 24 },
          { id: genId(), nome: 'Inspeção visual', validadeMeses: 1 },
          { id: genId(), nome: 'Teste hidrostático', validadeMeses: 5 },
        ];
        DB.set('tipos_manutencao', defaults);
        return defaults;
      }
      return tipos;
    },
    saveTipo(tipo) {
      const all = DB.getTipos();
      const idx = all.findIndex(t => t.id === tipo.id);
      if (idx >= 0) all[idx] = tipo;
      else all.push(tipo);
      DB.set('tipos_manutencao', all);
    },
    deleteTipo(id) {
      DB.set('tipos_manutencao', DB.getTipos().filter(t => t.id !== id));
    },

    // Manutenções
    getManutencoes() { return DB.get('manutencoes'); },
    getManutencoesByExtintor(extId) {
      return DB.getManutencoes().filter(m => m.extintorId === extId);
    },
    saveManutencao(m) {
      const all = DB.getManutencoes();
      const idx = all.findIndex(x => x.id === m.id);
      if (idx >= 0) all[idx] = m;
      else all.push(m);
      DB.set('manutencoes', all);
    },
    deleteManutencao(id) {
      DB.set('manutencoes', DB.getManutencoes().filter(m => m.id !== id));
    },
  };

  // ===== UTILITIES =====
  function genId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function formatDate(d) {
    if (!d) return '-';
    const p = d.split('-');
    return `${p[2]}/${p[1]}/${p[0]}`;
  }

  function addMonths(dateStr, months) {
    const d = new Date(dateStr);
    d.setMonth(d.getMonth() + parseInt(months));
    return d.toISOString().split('T')[0];
  }

  function daysUntil(dateStr) {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const target = new Date(dateStr);
    return Math.ceil((target - now) / (1000 * 60 * 60 * 24));
  }

  function getStatus(vencimento) {
    const days = daysUntil(vencimento);
    if (days < 0) return 'danger';
    if (days <= 30) return 'warn';
    return 'ok';
  }

  function getStatusLabel(status) {
    const map = { ok: '✅ Em dia', warn: '🟡 A vencer', danger: '🔴 Vencido' };
    return map[status] || status;
  }

  function maskCnpj(v) {
    v = v.replace(/\D/g, '');
    v = v.replace(/^(\d{2})(\d)/, '$1.$2');
    v = v.replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3');
    v = v.replace(/\.(\d{3})(\d)/, '.$1/$2');
    v = v.replace(/(\d{4})(\d)/, '$1-$2');
    return v.slice(0, 18);
  }

  function cleanCnpj(v) { return v.replace(/\D/g, ''); }

  // Get overall status of an extintor (worst of all maintenances)
  function getExtintorStatus(extId) {
    const mans = DB.getManutencoesByExtintor(extId);
    if (mans.length === 0) return 'ok';
    let worst = 'ok';
    mans.forEach(m => {
      const s = getStatus(m.vencimento);
      if (s === 'danger') worst = 'danger';
      else if (s === 'warn' && worst !== 'danger') worst = 'warn';
    });
    return worst;
  }

  function getCnpjs() {
    const set = new Set(DB.getExtintores().map(e => e.cnpj).filter(Boolean));
    return Array.from(set).sort();
  }

  function escapeHtml(str) {
    const d = document.createElement('div');
    d.textContent = str || '';
    return d.innerHTML;
  }

  // ===== TOAST =====
  function toast(msg, type = 'success') {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  // ===== UI: NAVIGATION =====
  const pages = document.querySelectorAll('.page');
  const navLinks = document.querySelectorAll('.nav-link');
  const navMenu = document.getElementById('navMenu');
  const navToggle = document.getElementById('navToggle');

  function showPage(name, pushState = true) {
    pages.forEach(p => p.classList.toggle('active', p.id === `page-${name}`));
    navLinks.forEach(a => a.classList.toggle('active', a.dataset.page === name));
    navMenu.classList.remove('open');
    if (pushState) history.pushState({ page: name }, '', `#${name}`);

    // Auto-refresh ao trocar de aba
    if (name === 'extintores') renderExtintores();
    else if (name === 'dashboard') renderDashboard();
    else if (name === 'manutencoes') { renderManutencoes(); renderExtintorSelects(); renderTipoSelects(); }
    else if (name === 'tipos') renderTipos();
    else if (name === 'relatorios') { renderCnpjSelect(); renderTipoSelects(); }
  }

  navLinks.forEach(a => a.addEventListener('click', (e) => {
    e.preventDefault();
    showPage(a.dataset.page);
  }));

  navToggle.addEventListener('click', () => navMenu.classList.toggle('open'));

  // Close menu on outside click
  document.addEventListener('click', (e) => {
    if (!navMenu.contains(e.target) && !navToggle.contains(e.target)) {
      navMenu.classList.remove('open');
    }
  });

  // Handle browser back/forward
  window.addEventListener('popstate', () => {
    const hash = location.hash.slice(1) || 'dashboard';
    showPage(hash, false);
  });

  // ===== UI: MODALS =====
  function openModal(id) { document.getElementById(id).classList.add('active'); }
  function closeModal(id) { document.getElementById(id).classList.remove('active'); }

  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => {
      const modal = btn.closest('.modal-overlay');
      if (modal) modal.classList.remove('active');
    });
  });

  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.classList.remove('active');
    });
  });

  // ===== UI: RENDER SELECT OPTIONS =====
  function renderExtintorSelects() {
    const exts = DB.getExtintores();
    const options = '<option value="">Selecione o extintor...</option>' +
      exts.map(e => `<option value="${e.id}">${escapeHtml(e.codigo)} - ${escapeHtml(e.local)}</option>`).join('');

    const selManut = document.getElementById('manutExtintor');
    if (selManut) selManut.innerHTML = options;
  }

  function renderTipoSelects() {
    const tipos = DB.getTipos();
    const options = '<option value="">Selecione o tipo...</option>' +
      tipos.map(t => `<option value="${t.id}" data-validade="${t.validadeMeses}">${escapeHtml(t.nome)} (${t.validadeMeses} meses)</option>`).join('');

    const selManut = document.getElementById('manutTipo');
    if (selManut) selManut.innerHTML = options;

    const selRel = document.getElementById('relTipoManut');
    if (selRel) {
      selRel.innerHTML = '<option value="">Todos os tipos</option>' +
        tipos.map(t => `<option value="${escapeHtml(t.nome)}">${escapeHtml(t.nome)}</option>`).join('');
    }
  }

  function renderCnpjSelect() {
    const sel = document.getElementById('relCnpj');
    if (!sel) return;
    const cnpjs = getCnpjs();
    sel.innerHTML = '<option value="">Todas as empresas</option>' +
      cnpjs.map(c => `<option value="${c}">${maskCnpj(c)}</option>`).join('');
  }

  // ===== RENDER: DASHBOARD =====
  function renderDashboard() {
    const exts = DB.getExtintores();
    let countOk = 0, countWarn = 0, countDanger = 0;

    exts.forEach(e => {
      const s = getExtintorStatus(e.id);
      if (s === 'ok') countOk++;
      else if (s === 'warn') countWarn++;
      else countDanger++;
    });

    document.getElementById('statOk').textContent = countOk;
    document.getElementById('statWarn').textContent = countWarn;
    document.getElementById('statDanger').textContent = countDanger;
    document.getElementById('statTotal').textContent = exts.length;

    // Vencimentos
    const tbody = document.querySelector('#tableVencimentos tbody');
    const allMans = DB.getManutencoes().map(m => {
      const ext = DB.getExtintor(m.extintorId);
      return { ...m, extCodigo: ext ? ext.codigo : 'N/A', extEmpresa: ext ? (ext.empresa || maskCnpj(ext.cnpj)) : 'N/A' };
    }).filter(m => getStatus(m.vencimento) !== 'ok')
      .sort((a, b) => new Date(a.vencimento) - new Date(b.vencimento));

    if (allMans.length === 0) {
      tbody.innerHTML = '';
      document.getElementById('emptyVencimentos').style.display = 'block';
    } else {
      document.getElementById('emptyVencimentos').style.display = 'none';
      tbody.innerHTML = allMans.map(m => {
        const st = getStatus(m.vencimento);
        const days = daysUntil(m.vencimento);
        const daysLabel = days < 0 ? `Há ${Math.abs(days)} dia(s)` : `Em ${days} dia(s)`;
        return `<tr>
          <td>${escapeHtml(m.extCodigo)}</td>
          <td>${escapeHtml(m.extEmpresa)}</td>
          <td>${escapeHtml(m.tipoNome)}</td>
          <td>${formatDate(m.vencimento)} <small>(${daysLabel})</small></td>
          <td><span class="badge badge-${st}">${getStatusLabel(st)}</span></td>
          <td><button class="btn btn-sm btn-secondary" onclick="window._app.registrarManutencao('${m.extintorId}')">Registrar</button></td>
        </tr>`;
      }).join('');
    }
  }

  // ===== RENDER: EXTINTORES =====
  function renderExtintores() {
    const filter = (document.getElementById('filterExtintor')?.value || '').toLowerCase();
    const filterTipo = document.getElementById('filterTipo')?.value || '';
    const filterStatus = document.getElementById('filterStatus')?.value || '';

    let exts = DB.getExtintores();

    if (filter) {
      exts = exts.filter(e =>
        (e.codigo || '').toLowerCase().includes(filter) ||
        (e.empresa || '').toLowerCase().includes(filter) ||
        (e.local || '').toLowerCase().includes(filter) ||
        (e.cnpj || '').includes(filter)
      );
    }
    if (filterTipo) exts = exts.filter(e => e.tipo === filterTipo);
    if (filterStatus) exts = exts.filter(e => getExtintorStatus(e.id) === filterStatus);

    const tbody = document.querySelector('#tableExtintores tbody');

    if (exts.length === 0) {
      tbody.innerHTML = '';
      document.getElementById('emptyExtintores').style.display = 'block';
      return;
    }

    document.getElementById('emptyExtintores').style.display = 'none';
    tbody.innerHTML = exts.map(e => {
      const st = getExtintorStatus(e.id);
      const cnpjFmt = e.cnpj ? maskCnpj(e.cnpj) : '-';
      const tipoLabels = { AP: 'AP', CO2: 'CO₂', PQ: 'Pó Químico', AG: 'Água', FM: 'Form. Filme' };
      return `<tr>
        <td><strong>${escapeHtml(e.codigo)}</strong></td>
        <td>${escapeHtml(e.empresa || '-')}<br><small>${cnpjFmt}</small></td>
        <td>${tipoLabels[e.tipo] || e.tipo}</td>
        <td>${escapeHtml(e.capacidade)}</td>
        <td>${escapeHtml(e.local)}</td>
        <td><span class="badge badge-${st}">${getStatusLabel(st)}</span></td>
        <td class="actions">
          <button class="btn btn-sm btn-secondary" onclick="window._app.verQR('${e.id}')" title="QR Code">📱</button>
          <button class="btn btn-sm btn-secondary" onclick="window._app.editarExtintor('${e.id}')" title="Editar">✏️</button>
          <button class="btn btn-sm btn-secondary" onclick="window._app.registrarManutencao('${e.id}')" title="Manutenção">🔧</button>
          <button class="btn btn-sm btn-danger" onclick="window._app.confirmarExcluirExtintor('${e.id}')" title="Excluir">🗑️</button>
        </td>
      </tr>`;
    }).join('');
  }

  // ===== RENDER: MANUTENÇÕES =====
  function renderManutencoes() {
    const allMans = DB.getManutencoes().map(m => {
      const ext = DB.getExtintor(m.extintorId);
      return { ...m, extCodigo: ext ? ext.codigo : 'N/A' };
    }).sort((a, b) => new Date(b.dataRealizada) - new Date(a.dataRealizada));

    const tbody = document.querySelector('#tableManutencoes tbody');

    if (allMans.length === 0) {
      tbody.innerHTML = '';
      document.getElementById('emptyManutencoes').style.display = 'block';
      return;
    }

    document.getElementById('emptyManutencoes').style.display = 'none';
    tbody.innerHTML = allMans.map(m => {
      const st = getStatus(m.vencimento);
      return `<tr>
        <td>${escapeHtml(m.extCodigo)}</td>
        <td>${escapeHtml(m.tipoNome)}</td>
        <td>${formatDate(m.dataRealizada)}</td>
        <td>${formatDate(m.vencimento)}</td>
        <td><span class="badge badge-${st}">${getStatusLabel(st)}</span></td>
        <td>${escapeHtml(m.observacoes || '-')}</td>
        <td class="actions">
          <button class="btn btn-sm btn-danger" onclick="window._app.excluirManutencao('${m.id}')">🗑️</button>
        </td>
      </tr>`;
    }).join('');
  }

  // ===== RENDER: TIPOS =====
  function renderTipos() {
    const tipos = DB.getTipos();
    const tbody = document.querySelector('#tableTipos tbody');

    if (tipos.length === 0) {
      tbody.innerHTML = '';
      document.getElementById('emptyTipos').style.display = 'block';
      return;
    }

    document.getElementById('emptyTipos').style.display = 'none';
    tbody.innerHTML = tipos.map(t => `<tr>
      <td>${escapeHtml(t.nome)}</td>
      <td>${t.validadeMeses} mês(es)</td>
      <td class="actions">
        <button class="btn btn-sm btn-secondary" onclick="window._app.editarTipo('${t.id}')">✏️</button>
        <button class="btn btn-sm btn-danger" onclick="window._app.excluirTipo('${t.id}')">🗑️</button>
      </td>
    </tr>`).join('');
  }

  // ===== RENDER: RELATÓRIO =====
  function renderRelatorio() {
    const cnpjFilter = document.getElementById('relCnpj')?.value || '';
    const tipoFilter = document.getElementById('relTipoManut')?.value || '';
    const dataInicio = document.getElementById('relDataInicio')?.value || '';
    const dataFim = document.getElementById('relDataFim')?.value || '';
    const statusFilter = document.getElementById('relStatusFiltro')?.value || '';

    let mans = DB.getManutencoes().map(m => {
      const ext = DB.getExtintor(m.extintorId);
      return {
        ...m,
        extCodigo: ext ? ext.codigo : 'N/A',
        extEmpresa: ext ? (ext.empresa || maskCnpj(ext.cnpj)) : 'N/A',
        extCnpj: ext ? ext.cnpj : '',
      };
    });

    if (cnpjFilter) mans = mans.filter(m => m.extCnpj === cnpjFilter);
    if (tipoFilter) mans = mans.filter(m => m.tipoNome === tipoFilter);
    if (dataInicio) mans = mans.filter(m => m.dataRealizada >= dataInicio);
    if (dataFim) mans = mans.filter(m => m.dataRealizada <= dataFim);
    if (statusFilter) mans = mans.filter(m => getStatus(m.vencimento) === statusFilter);

    mans.sort((a, b) => new Date(b.dataRealizada) - new Date(a.dataRealizada));

    const tbody = document.querySelector('#tableRelatorio tbody');

    if (mans.length === 0) {
      tbody.innerHTML = '';
      document.getElementById('emptyRelatorio').style.display = 'block';
      document.getElementById('emptyRelatorio').textContent = 'Nenhum resultado encontrado.';
      return;
    }

    document.getElementById('emptyRelatorio').style.display = 'none';
    tbody.innerHTML = mans.map(m => {
      const st = getStatus(m.vencimento);
      return `<tr>
        <td>${escapeHtml(m.extCodigo)}</td>
        <td>${escapeHtml(m.extEmpresa)}</td>
        <td>${escapeHtml(m.tipoNome)}</td>
        <td>${formatDate(m.dataRealizada)}</td>
        <td>${formatDate(m.vencimento)}</td>
        <td><span class="badge badge-${st}">${getStatusLabel(st)}</span></td>
      </tr>`;
    }).join('');
  }

  // ===== EXPORT CSV =====
  function exportCSV() {
    const rows = document.querySelectorAll('#tableRelatorio tbody tr');
    if (rows.length === 0) { toast('Nenhum dado para exportar.', 'error'); return; }

    const headers = ['Extintor', 'Empresa', 'Manutenção', 'Data Realizada', 'Vencimento', 'Status'];
    const csvRows = [headers.join(';')];

    rows.forEach(row => {
      const cells = row.querySelectorAll('td');
      const rowData = Array.from(cells).slice(0, 6).map(c => {
        // Strip emojis/badges, keep text
        return `"${c.textContent.replace(/[""]/g, '').trim()}"`;
      });
      csvRows.push(rowData.join(';'));
    });

    const blob = new Blob(['\ufeff' + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio_extintores_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast('CSV exportado com sucesso!');
  }

  // ===== QR CODE =====
  function gerarQR(extId) {
    const ext = DB.getExtintor(extId);
    if (!ext) { toast('Extintor não encontrado.', 'error'); return; }

    // Get base URL — works for file://, localhost, and any hosted URL
    const baseUrl = window.location.origin + window.location.pathname;
    const url = `${baseUrl}?extintor=${extId}`;

    const container = document.getElementById('qrContainer');
    container.innerHTML = `
      <img src="https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(url)}&margin=10"
           alt="QR Code de ${escapeHtml(ext.codigo)}">
      <div class="qr-info">
        <strong>${escapeHtml(ext.codigo)}</strong><br>
        ${escapeHtml(ext.local)}<br>
        <small>${escapeHtml(ext.empresa || maskCnpj(ext.cnpj))}</small>
      </div>
      <div id="qrPrintContent" class="qr-print-area" style="display:none;">
        <h2>${escapeHtml(ext.codigo)}</h2>
        <p>${escapeHtml(ext.empresa || maskCnpj(ext.cnpj))}</p>
        <img src="https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(url)}&margin=5" alt="QR Code">
        <p>${escapeHtml(ext.local)}</p>
      </div>
    `;

    openModal('modalQR');
  }

  window._printQR = function () {
    const content = document.getElementById('qrPrintContent');
    if (!content) return;
    content.style.display = 'flex';
    content.style.flexDirection = 'column';
    content.style.alignItems = 'center';
    content.style.gap = '8px';
    window.print();
    content.style.display = 'none';
  };

  // ===== DETALHE VIA QR CODE =====
  function showDetalhe(extId) {
    const ext = DB.getExtintor(extId);
    if (!ext) {
      toast('Extintor não encontrado.', 'error');
      showPage('dashboard');
      return;
    }

    const mans = DB.getManutencoesByExtintor(extId).sort((a, b) => new Date(b.dataRealizada) - new Date(a.dataRealizada));
    const cnpjFmt = ext.cnpj ? maskCnpj(ext.cnpj) : '-';
    const tipoLabels = { AP: 'Água Pressurizada', CO2: 'CO₂', PQ: 'Pó Químico', AG: 'Água', FM: 'Formador de Filme' };
    const st = getExtintorStatus(extId);

    const container = document.getElementById('detalheContent');
    container.innerHTML = `
      <div class="detalhe-header">
        <span class="badge badge-${st}">${getStatusLabel(st)}</span>
        <h1>🧯 ${escapeHtml(ext.codigo)}</h1>
        <div class="detalhe-info">
          <div class="detalhe-info-item"><strong>Empresa</strong>${escapeHtml(ext.empresa || '-')}</div>
          <div class="detalhe-info-item"><strong>CNPJ</strong>${cnpjFmt}</div>
          <div class="detalhe-info-item"><strong>Tipo</strong>${tipoLabels[ext.tipo] || ext.tipo}</div>
          <div class="detalhe-info-item"><strong>Capacidade</strong>${escapeHtml(ext.capacidade)}</div>
          <div class="detalhe-info-item"><strong>Localização</strong>${escapeHtml(ext.local)}</div>
          <div class="detalhe-info-item"><strong>Fabricação</strong>${formatDate(ext.fabricacao)}</div>
        </div>
      </div>

      <div class="card">
        <h2>📋 Histórico de Manutenções</h2>
        ${mans.length === 0 ? '<p class="empty-msg">Nenhuma manutenção registrada.</p>' : `
          <div class="table-wrapper">
            <table>
              <thead><tr><th>Tipo</th><th>Data</th><th>Vencimento</th><th>Status</th><th>Obs</th></tr></thead>
              <tbody>
                ${mans.map(m => {
                  const mst = getStatus(m.vencimento);
                  return `<tr>
                    <td>${escapeHtml(m.tipoNome)}</td>
                    <td>${formatDate(m.dataRealizada)}</td>
                    <td>${formatDate(m.vencimento)}</td>
                    <td><span class="badge badge-${mst}">${getStatusLabel(mst)}</span></td>
                    <td>${escapeHtml(m.observacoes || '-')}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;

    showPage('detalhe');
  }

  // ===== FORM HANDLERS =====

  // Extintor form
  let editingExtintorId = null;

  function editarExtintor(id) {
    const ext = DB.getExtintor(id);
    if (!ext) return;
    editingExtintorId = id;
    document.getElementById('modalExtintorTitle').textContent = 'Editar Extintor';
    document.getElementById('extCodigo').value = ext.codigo;
    document.getElementById('extCnpj').value = maskCnpj(ext.cnpj);
    document.getElementById('extTipo').value = ext.tipo;
    document.getElementById('extCapacidade').value = ext.capacidade;
    document.getElementById('extLocal').value = ext.local;
    document.getElementById('extFabricacao').value = ext.fabricacao || '';
    document.getElementById('extEmpresa').value = ext.empresa || '';
    openModal('modalExtintor');
  }

  document.getElementById('formExtintor').addEventListener('submit', (e) => {
    e.preventDefault();
    const ext = {
      id: editingExtintorId || genId(),
      codigo: document.getElementById('extCodigo').value.trim(),
      cnpj: cleanCnpj(document.getElementById('extCnpj').value),
      tipo: document.getElementById('extTipo').value,
      capacidade: document.getElementById('extCapacidade').value.trim(),
      local: document.getElementById('extLocal').value.trim(),
      fabricacao: document.getElementById('extFabricacao').value,
      empresa: document.getElementById('extEmpresa').value.trim(),
    };
    DB.saveExtintor(ext);
    closeModal('modalExtintor');
    e.target.reset();
    editingExtintorId = null;
    document.getElementById('modalExtintorTitle').textContent = 'Novo Extintor';
    refreshAll();
    toast(editingExtintorId !== null ? 'Extintor atualizado!' : 'Extintor cadastrado!');
  });

  // CNPJ mask
  document.getElementById('extCnpj').addEventListener('input', (e) => {
    e.target.value = maskCnpj(e.target.value);
  });

  // Tipo form
  let editingTipoId = null;

  function editarTipo(id) {
    const tipo = DB.getTipos().find(t => t.id === id);
    if (!tipo) return;
    editingTipoId = id;
    document.getElementById('modalTipoTitle').textContent = 'Editar Tipo';
    document.getElementById('tipoNome').value = tipo.nome;
    document.getElementById('tipoValidade').value = tipo.validadeMeses;
    openModal('modalTipo');
  }

  document.getElementById('formTipo').addEventListener('submit', (e) => {
    e.preventDefault();
    const tipo = {
      id: editingTipoId || genId(),
      nome: document.getElementById('tipoNome').value.trim(),
      validadeMeses: parseInt(document.getElementById('tipoValidade').value) || 12,
    };
    DB.saveTipo(tipo);
    closeModal('modalTipo');
    e.target.reset();
    editingTipoId = null;
    document.getElementById('modalTipoTitle').textContent = 'Novo Tipo de Manutenção';
    refreshAll();
    toast('Tipo salvo!');
  });

  // Manutencao form
  document.getElementById('manutTipo').addEventListener('change', () => {
    const sel = document.getElementById('manutTipo');
    const option = sel.options[sel.selectedIndex];
    const validade = option.dataset.validade;
    if (validade) {
      document.getElementById('manutValidade').value = validade;
      calcVencimento();
    }
  });

  document.getElementById('manutData').addEventListener('change', calcVencimento);
  document.getElementById('manutValidade').addEventListener('input', calcVencimento);

  function calcVencimento() {
    const data = document.getElementById('manutData').value;
    const meses = document.getElementById('manutValidade').value;
    if (data && meses) {
      document.getElementById('manutVencimento').value = addMonths(data, parseInt(meses));
    }
  }

  document.getElementById('formManutencao').addEventListener('submit', (e) => {
    e.preventDefault();
    const extintorId = document.getElementById('manutExtintor').value;
    const tipoId = document.getElementById('manutTipo').value;
    const sel = document.getElementById('manutTipo');
    const tipoNome = sel.options[sel.selectedIndex]?.text.split(' (')[0] || '';

    const m = {
      id: genId(),
      extintorId,
      tipoId,
      tipoNome,
      dataRealizada: document.getElementById('manutData').value,
      vencimento: document.getElementById('manutVencimento').value,
      observacoes: document.getElementById('manutObs').value.trim(),
    };

    DB.saveManutencao(m);
    e.target.reset();
    document.getElementById('manutVencimento').value = '';
    refreshAll();
    toast('Manutenção registrada!');
  });

  // ===== DELETE CONFIRMATION =====
  let deleteCallback = null;

  document.getElementById('btnConfirmDelete').addEventListener('click', () => {
    if (deleteCallback) deleteCallback();
    closeModal('modalConfirm');
    document.getElementById('confirmMsg').textContent = 'Tem certeza que deseja excluir?';
  });

  function confirmDelete(msg, cb) {
    document.getElementById('confirmMsg').textContent = msg;
    deleteCallback = cb;
    openModal('modalConfirm');
  }

  // ===== REFRESH ALL =====
  function refreshAll() {
    renderExtintorSelects();
    renderTipoSelects();
    renderCnpjSelects();
    renderDashboard();
    renderExtintores();
    renderManutencoes();
    renderTipos();
  }

  // ===== EVENT LISTENERS =====
  document.getElementById('btnNovoExtintor').addEventListener('click', () => {
    editingExtintorId = null;
    document.getElementById('modalExtintorTitle').textContent = 'Novo Extintor';
    document.getElementById('formExtintor').reset();
    openModal('modalExtintor');
  });

  document.getElementById('btnNovoTipo').addEventListener('click', () => {
    editingTipoId = null;
    document.getElementById('modalTipoTitle').textContent = 'Novo Tipo de Manutenção';
    document.getElementById('formTipo').reset();
    openModal('modalTipo');
  });

  document.getElementById('btnAtualizarExtintores').addEventListener('click', () => {
    renderExtintores();
    renderDashboard();
    toast('Lista atualizada!', 'info');
  });

  document.getElementById('filterExtintor').addEventListener('input', renderExtintores);
  document.getElementById('filterTipo').addEventListener('change', renderExtintores);
  document.getElementById('filterStatus').addEventListener('change', renderExtintores);

  document.getElementById('btnFiltrarRel').addEventListener('click', renderRelatorio);
  document.getElementById('btnExportCSV').addEventListener('click', exportCSV);

  document.getElementById('btnPrintQR').addEventListener('click', window._printQR);

  document.getElementById('btnVoltar').addEventListener('click', () => {
    showPage('dashboard');
  });

  // ===== PUBLIC API (for inline onclick) =====
  window._app = {
    editarExtintor,
    confirmarExcluirExtintor(id) {
      confirmDelete('Excluir este extintor e todas as suas manutenções?', () => {
        DB.deleteExtintor(id);
        refreshAll();
        toast('Extintor excluído.');
      });
    },
    verQR: gerarQR,
    registrarManutencao(extId) {
      showPage('manutencoes');
      const sel = document.getElementById('manutExtintor');
      if (sel) {
        sel.value = extId;
        sel.dispatchEvent(new Event('change'));
      }
    },
    editarTipo,
    excluirTipo(id) {
      confirmDelete('Excluir este tipo de manutenção?', () => {
        DB.deleteTipo(id);
        refreshAll();
        toast('Tipo excluído.');
      });
    },
    excluirManutencao(id) {
      confirmDelete('Excluir esta manutenção?', () => {
        DB.deleteManutencao(id);
        refreshAll();
        toast('Manutenção excluída.');
      });
    },
  };

  // ===== INIT =====
  function init() {
    // Check for QR Code scan (?extintor=ID)
    const params = new URLSearchParams(location.search);
    const extId = params.get('extintor');

    refreshAll();

    if (extId) {
      showDetalhe(extId);
    } else {
      const hash = location.hash.slice(1);
      if (hash && document.getElementById(`page-${hash}`)) {
        showPage(hash, false);
      } else {
        showPage('dashboard', false);
      }
    }

    // Set default date to today
    const today = new Date().toISOString().split('T')[0];
    const dataInput = document.getElementById('manutData');
    if (dataInput) dataInput.value = today;
  }

  init();

})();
