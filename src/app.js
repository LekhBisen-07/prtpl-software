/* =====================================================
   PRTPL VEHICLE DATABASE — app logic (v1.1.0)
   Data lives in PostgreSQL. This page reads and writes it only through
   window.prtplDb (preload.js → main.js → db.js).
   ===================================================== */
(function () {
  'use strict';

  const api = window.prtplDb;
  const NAV_ORDER = ['dashboard', 'database', 'vehicles', 'settings'];
  const PARENT = { entry: 'database', upload: 'database', log: 'database' };
  const TAGS = { add: 'Add', edit: 'Modify', del: 'Delete', col: 'Column', up: 'Upload' };
  const HEAD_MAP = {
    sr: ['srno', 'srnumber', 'sno', 'serialno', 'sl', 'slno', 'sr', 's.no', 'no'],
    vehicleNo: ['vehicleno', 'vehiclenumber', 'vehicle', 'vehicleno.', 'vehiclenum', 'vehicleregno', 'regno', 'vehicleid'],
    driver: ['driver', 'drivername'],
    incharge: ['incharge', 'inchargename', 'in-charge', 'incharg']
  };

  // Cached copy of the database, refreshed after every change.
  let state = { columns: [], rows: [], log: [] };
  let pending = null;

  /* ---------- helpers ---------- */
  function normVeh(v) { return String(v == null ? '' : v).trim().toUpperCase().replace(/\s+/g, ' '); }
  function findVeh(v) { const n = normVeh(v); return n ? state.rows.find(r => normVeh(r.vehicleNo) === n) : null; }
  function nextSr() { return state.rows.reduce((m, r) => Math.max(m, Number(r.sr) || 0), 0) + 1; }
  function toast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toast._h);
    toast._h = setTimeout(() => t.classList.remove('on'), 2600);
  }
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      if (k === 'class') n.className = attrs[k];
      else if (k === 'text') n.textContent = attrs[k];
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    }
    kids.forEach(k => { if (k != null) n.append(k.nodeType ? k : document.createTextNode(String(k))); });
    return n;
  }
  function animateNumber(node, to) {
    const from = Number(node.dataset.v || 0);
    node.dataset.v = to;
    const start = performance.now(), dur = 800;
    (function step(now) {
      const p = Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - p, 3);
      node.textContent = Math.round(from + (to - from) * e);
      if (p < 1) requestAnimationFrame(step);
    })(start);
  }
  function makeField(col, value, id) {
    const wrap = el('label', { class: 'f' });
    wrap.append(el('span', { text: col.label + (col.required ? ' *' : '') }));
    let input;
    if (col.type === 'select') {
      input = el('select', { class: 'select', id });
      (col.options || []).forEach(o => input.append(el('option', { value: o.value, text: o.label })));
    } else {
      input = el('input', { class: 'input', id, type: col.type === 'number' ? 'number' : col.type === 'date' ? 'date' : 'text', autocomplete: 'off' });
      if (col.type === 'number') input.step = 'any';
    }
    input.dataset.key = col.key;
    if (value != null) input.value = value;
    wrap.append(input);
    return wrap;
  }
  function readFields(container) {
    const out = {};
    $$('[data-key]', container).forEach(i => { out[i.dataset.key] = i.value.trim(); });
    return out;
  }

  /* ---------- database calls ---------- */
  // Reload everything from the database. Shows an offline note if it fails.
  async function refresh() {
    try {
      state = await api.loadAll();
      setDbStatus(true);
    } catch (err) {
      setDbStatus(false, err.message);
    }
    renderAll();
  }
  function setDbStatus(ok, msg) {
    const note = $('#modeNote');
    if (!note) return;
    note.hidden = ok;
    note.textContent = ok ? '' : 'Database offline. ' + (msg || '');
  }
  // Runs a change, then reloads. Resolves to an error message, or null on success.
  async function apiCall(fn) {
    try {
      const r = await fn();
      if (r && r.error) return r.error;
      await refresh();
      return null;
    } catch (err) {
      return err.message;
    }
  }

  /* ---------- modal ---------- */
  function openModal(title, fields, onSubmit, okLabel, danger) {
    $('#mTitle').textContent = title;
    const box = $('#mFields');
    box.textContent = '';
    const base = 'm' + Date.now();
    fields.forEach((f, i) => box.append(makeField(f, f.value, base + i)));
    $('#mErr').textContent = '';
    const ok = $('#mOk');
    ok.textContent = okLabel || 'Save';
    ok.className = 'btn ' + (danger ? 'danger solid' : 'primary');
    $('#modal').hidden = false;
    const first = box.querySelector('input,select');
    if (first) setTimeout(() => first.focus(), 40);
    $('#mForm').onsubmit = async e => {
      e.preventDefault();
      ok.disabled = true;
      const err = await onSubmit(readFields(box));
      ok.disabled = false;
      if (err) { $('#mErr').textContent = err; return; }
      closeModal();
    };
  }
  function closeModal() { $('#modal').hidden = true; $('#mForm').onsubmit = null; }
  $('#mCancel').addEventListener('click', closeModal);
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

  /* ---------- record actions ---------- */
  function openEditor(id) {
    const row = state.rows.find(r => r.id === String(id));
    if (!row) return;
    const fields = state.columns.filter(c => c.key !== 'sr').map(c => ({
      ...c, value: row[c.key] == null ? '' : row[c.key], required: c.key === 'vehicleNo'
    }));
    openModal('Modify ' + row.vehicleNo, fields, async vals => {
      const err = await apiCall(() => api.updateVehicle(id, vals));
      if (!err) flashRow(id);
      return err;
    }, 'Save changes');
  }
  function confirmDelete(id) {
    const row = state.rows.find(r => r.id === String(id));
    if (!row) return;
    openModal('Delete ' + row.vehicleNo + '?', [], async () => {
      const err = await apiCall(() => api.deleteVehicle(id));
      if (!err) toast('Vehicle ' + row.vehicleNo + ' deleted');
      return err;
    }, 'Delete', true);
    $('#mFields').append(el('p', { class: 'muted', text: 'This removes the vehicle record. This cannot be undone.' }));
  }
  $('#btnAddCol').addEventListener('click', () => {
    openModal('Add a new column', [
      { key: 'name', label: 'Column name', type: 'text', required: true },
      { key: 'type', label: 'Type', type: 'select', value: 'text', options: [
        { value: 'text', label: 'Text' }, { value: 'number', label: 'Number' }, { value: 'date', label: 'Date' }
      ] }
    ], vals => apiCall(() => api.addColumn(vals.name, vals.type)), 'Add column');
  });
  function flashRow(id) {
    requestAnimationFrame(() => {
      const tr = document.querySelector('tr[data-id="' + id + '"]');
      if (tr) { tr.classList.remove('flash'); void tr.offsetWidth; tr.classList.add('flash'); }
    });
  }

  /* ---------- renderers ---------- */
  function renderStats() {
    const drivers = new Set(state.rows.map(r => normVeh(r.driver)).filter(Boolean));
    const incs = new Set(state.rows.map(r => normVeh(r.incharge)).filter(Boolean));
    const map = { veh: state.rows.length, drv: drivers.size, inc: incs.size, cols: state.columns.length };
    $$('[data-stat]').forEach(n => {
      const v = map[n.dataset.stat];
      if (v != null) animateNumber(n, v);
    });
  }
  function renderDB() {
    const q = ($('#q').value || '').trim().toLowerCase();
    const thead = $('#tbl thead'), tbody = $('#tbl tbody');
    thead.textContent = '';
    tbody.textContent = '';
    const hr = el('tr');
    state.columns.forEach(c => hr.append(el('th', { text: c.label })));
    hr.append(el('th', { text: 'Actions' }));
    thead.append(hr);
    const rows = state.rows
      .filter(r => !q || state.columns.some(c => String(r[c.key] == null ? '' : r[c.key]).toLowerCase().includes(q)));
    $('#cnt').textContent = rows.length + ' of ' + state.rows.length + ' vehicles';
    if (!rows.length) {
      const td = el('td', { colspan: String(state.columns.length + 1), class: 'empty' });
      td.append(
        el('b', { text: state.rows.length ? 'No matches' : 'No vehicles yet' }),
        el('span', { text: state.rows.length ? 'Try another search term.' : 'Add your first vehicle with New entry, or upload an Excel sheet.' })
      );
      tbody.append(el('tr', null, td));
      return;
    }
    rows.forEach(r => {
      const tr = el('tr', { 'data-id': r.id });
      state.columns.forEach(c => {
        const v = r[c.key];
        tr.append(el('td', { class: c.key === 'vehicleNo' ? 'veh' : '', text: v == null ? '' : String(v) }));
      });
      tr.append(el('td', null, el('div', { class: 'acts' },
        el('button', { class: 'btn sm', type: 'button', text: 'Modify', onclick: () => openEditor(r.id) }),
        el('button', { class: 'btn sm danger', type: 'button', text: 'Delete', onclick: () => confirmDelete(r.id) }))));
      tbody.append(tr);
    });
  }
  function renderEntryForm() {
    const box = $('#entryFields');
    box.textContent = '';
    state.columns.forEach((c, i) => {
      if (c.key === 'sr') {
        const w = makeField({ key: 'sr', label: 'Sr No', type: 'number' }, nextSr(), 'e_sr');
        const inp = w.querySelector('input');
        inp.disabled = true;
        inp.removeAttribute('data-key');
        box.append(w);
      } else {
        box.append(makeField(c, '', 'e_' + i));
      }
    });
  }
  function bars(target, map, total, limit) {
    target.textContent = '';
    const arr = [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit || 50);
    if (!arr.length) { target.append(el('div', { class: 'muted', text: 'No data yet.' })); return; }
    const max = arr[0][1];
    arr.forEach(([k, v]) => {
      const bar = el('i');
      target.append(el('div', { class: 'bl' },
        el('div', { class: 'head' }, el('span', { text: k }), el('span', { text: v + ' · ' + Math.round(v / total * 100) + '%' })),
        el('div', { class: 'bar' }, bar)));
      requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = (v / max * 100) + '%'; }));
    });
  }
  function renderReports() {
    const total = state.rows.length;
    const countBy = k => {
      const m = new Map();
      state.rows.forEach(r => { const v = (r[k] || '').toString().trim(); if (v) m.set(v, (m.get(v) || 0) + 1); });
      return m;
    };
    bars($('#rep-inc'), countBy('incharge'), total);
    bars($('#rep-drv'), countBy('driver'), total, 10);
    const colBox = $('#rep-col');
    colBox.textContent = '';
    state.columns.forEach(c => {
      const filled = state.rows.filter(r => r[c.key] != null && String(r[c.key]).trim() !== '').length;
      const pct = total ? Math.round(filled / total * 100) : 0;
      const bar = el('i');
      colBox.append(el('div', { class: 'bl' },
        el('div', { class: 'head' }, el('span', { text: c.label }), el('span', { text: filled + '/' + total + ' · ' + pct + '%' })),
        el('div', { class: 'bar' }, bar)));
      requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = pct + '%'; }));
    });
  }
  function logItems(target, limit) {
    target.textContent = '';
    if (!state.log.length) {
      target.append(el('div', { class: 'empty' }, el('b', { text: 'Nothing logged yet' }), el('span', { text: 'Changes appear here as you work.' })));
      return;
    }
    state.log.slice(0, limit || 500).forEach(e => {
      const when = new Date(e.t);
      target.append(el('div', { class: 'li' },
        el('div', { class: 't', text: when.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) }),
        el('div', null,
          el('div', { class: 'a' }, el('span', { class: 'tag ' + e.tag, text: TAGS[e.tag] || e.tag }), e.action),
          el('div', { class: 'd', text: e.detail }))));
    });
  }
  function renderLog() { logItems($('#logList')); logItems($('#recentLog'), 6); }

  function renderAll() {
    renderStats();
    renderDB();
    renderReports();
    renderLog();
  }

  /* ---------- entry ---------- */
  $('#entryForm').addEventListener('submit', async e => {
    e.preventDefault();
    const vals = readFields($('#entryFields'));
    const box = $('#entryErr');
    box.textContent = '';
    const err = await apiCall(() => api.addVehicle(vals));
    if (err) {
      box.append(err);
      const veh = normVeh(vals.vehicleNo), ex = findVeh(veh);
      if (ex && veh) box.append(el('button', { class: 'btn sm warn', type: 'button', style: 'margin-left:10px', text: 'Modify ' + veh, onclick: () => openEditor(ex.id) }));
      return;
    }
    toast('Vehicle saved');
    e.target.reset();
    openPage('vehicles');
  });
  $('#entryReset').addEventListener('click', () => setTimeout(() => { $('#entryErr').textContent = ''; }, 0));

  /* ---------- excel upload ---------- */
  function mapHeader(h) {
    const n = String(h).toLowerCase().replace(/\s+/g, '').replace(/_/g, '');
    for (const k in HEAD_MAP) if (HEAD_MAP[k].includes(n)) return k;
    return null;
  }
  function parseFile(file) {
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const wb = XLSX.read(ev.target.result, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json(ws, { defval: '', raw: false });
        if (!json.length) { toast('The sheet has no data rows'); return; }
        const headers = Object.keys(json[0]);
        const plan = headers.map(h => {
          const core = mapHeader(h);
          if (core) return { header: h, core };
          const label = String(h).trim();
          if (!label) return null;
          const exists = state.columns.some(c => c.custom && c.label.toLowerCase() === label.toLowerCase());
          return { header: h, label, newCol: !exists };
        }).filter(Boolean);

        const seen = new Set();
        let valid = 0, bad = 0, dupInFile = 0, upd = 0, add = 0;
        const rows = json.map(j => {
          const values = {}, extra = {};
          plan.forEach(p => {
            if (p.core) { if (p.core !== 'sr') values[p.core] = j[p.header]; }
            else extra[p.label] = j[p.header];
          });
          const veh = normVeh(values.vehicleNo);
          if (!veh) { bad++; return null; }
          if (seen.has(veh)) dupInFile++;
          seen.add(veh);
          valid++;
          if (findVeh(veh)) upd++; else add++;
          return { veh, driver: values.driver, incharge: values.incharge, extra };
        }).filter(Boolean);

        pending = { rows, newCols: plan.filter(p => p.newCol) };
        const chips = $('#upChips');
        chips.textContent = '';
        chips.append(el('span', { class: 'chip' }, 'Rows read ', el('b', { text: String(json.length) })));
        chips.append(el('span', { class: 'chip new' }, 'New ', el('b', { text: String(add) })));
        chips.append(el('span', { class: 'chip upd' }, 'Update ', el('b', { text: String(upd) })));
        if (bad) chips.append(el('span', { class: 'chip bad' }, 'No vehicle no. ', el('b', { text: String(bad) })));
        if (dupInFile) chips.append(el('span', { class: 'chip bad' }, 'Duplicate in file ', el('b', { text: String(dupInFile) })));
        if (pending.newCols.length) chips.append(el('span', { class: 'chip new' }, 'New columns ', el('b', { text: pending.newCols.map(c => c.label).join(', ') })));
        $('#upPreview').hidden = false;
        $('#upCommit').disabled = !valid;
      } catch (err) {
        toast('Could not read that file');
      }
    };
    reader.readAsArrayBuffer(file);
  }
  async function commitUpload() {
    if (!pending) return;
    const payload = {
      newColumns: pending.newCols.map(p => ({ label: p.label })),
      rows: pending.rows.map(r => ({ vehicleNo: r.veh, driver: r.driver, incharge: r.incharge, extra: r.extra }))
    };
    const btn = $('#upCommit');
    btn.disabled = true;
    try {
      const res = await api.importVehicles(payload);
      pending = null;
      $('#upPreview').hidden = true;
      $('#file').value = '';
      await refresh();
      openPage('vehicles');
      toast(res.added + ' added · ' + res.updated + ' updated');
    } catch (err) {
      toast(err.message);
    } finally {
      btn.disabled = false;
    }
  }
  const drop = $('#drop'), file = $('#file');
  file.addEventListener('change', () => { if (file.files[0]) parseFile(file.files[0]); });
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) parseFile(f); });
  drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } });
  $('#upCancel').addEventListener('click', () => { pending = null; $('#upPreview').hidden = true; file.value = ''; });
  $('#upCommit').addEventListener('click', commitUpload);

  /* ---------- log ---------- */
  $('#logClear').addEventListener('click', async () => {
    if (!state.log.length) return;
    const err = await apiCall(() => api.clearLog());
    toast(err || 'Log cleared');
  });

  $('#q').addEventListener('input', renderDB);

  /* ---------- pages ---------- */
  function renderPage(id) {
    if (id === 'dashboard') { renderStats(); renderReports(); renderLog(); }
    if (id === 'vehicles') renderDB();
    if (id === 'entry') renderEntryForm();
    if (id === 'upload') $('#upPreview').hidden = !pending;
    if (id === 'log') renderLog();
  }
  function openPage(id) {
    goTo(id);
    const parent = PARENT[id] || id;
    $$('.nav li').forEach(li => li.classList.toggle('active', li.dataset.page === parent));
    renderPage(id);
    const page = document.getElementById(id);
    if (page) page.scrollTop = 0;
  }

  // nav and in-page links
  $$('.nav li').forEach(li => li.addEventListener('click', () => openPage(li.dataset.page)));
  const logo = document.getElementById('logo');
  if (logo) logo.addEventListener('click', () => openPage('dashboard'));
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-go]');
    if (!t) return;
    e.preventDefault();
    openPage(t.dataset.go);
  });

  // arrow keys step through the four main pages (captured so script.js does not also move)
  document.addEventListener('keydown', e => {
    if (!document.body.classList.contains('ready')) return;
    if (!/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
    if (e.target.closest && e.target.closest('input,select,textarea')) return;
    if (!$('#modal').hidden) return;
    e.stopImmediatePropagation();
    const active = $('.page.active');
    const cur = active ? active.id : 'dashboard';
    const base = Math.max(0, NAV_ORDER.indexOf(PARENT[cur] || cur));
    const dir = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
    openPage(NAV_ORDER[(base + dir + NAV_ORDER.length) % NAV_ORDER.length]);
  }, true);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('#modal').hidden) closeModal();
  });

  // start: load from the database, then show the dashboard
  (async () => {
    await refresh();
    openPage('dashboard');
  })();
})();
