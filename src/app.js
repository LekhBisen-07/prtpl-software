/* =====================================================
   PRTPL VEHICLE DATABASE — app logic (v1.0.0)
   Loads after script.js. Theme, intro, cursor, nav and settings
   come from script.js; this file adds the vehicle data and pages.
   ===================================================== */
(function () {
  'use strict';

  const DB_KEY = 'prtpl-vehicle-db-v1';
  const CORE = [
    { key: 'sr', label: 'Sr No', type: 'number' },
    { key: 'vehicleNo', label: 'Vehicle No', type: 'text', required: true },
    { key: 'driver', label: 'Driver', type: 'text' },
    { key: 'incharge', label: 'Incharge', type: 'text' }
  ];
  const NAV_ORDER = ['dashboard', 'database', 'vehicles', 'settings'];
  const PARENT = { entry: 'database', upload: 'database', log: 'database' };
  const TAGS = { add: 'Add', edit: 'Modify', del: 'Delete', col: 'Column', up: 'Upload' };
  const HEAD_MAP = {
    sr: ['srno', 'srnumber', 'sno', 'serialno', 'sl', 'slno', 'sr', 's.no', 'no'],
    vehicleNo: ['vehicleno', 'vehiclenumber', 'vehicle', 'vehicleno.', 'vehiclenum', 'vehicleregno', 'regno', 'vehicleid'],
    driver: ['driver', 'drivername'],
    incharge: ['incharge', 'inchargename', 'in-charge', 'incharg']
  };

  let db = load();
  let pending = null;
  let memOnly = false;

  /* ---------- storage ---------- */
  function fresh() { return { columns: CORE.map(c => ({ ...c })), rows: [], log: [] }; }
  function load() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && Array.isArray(d.columns) && Array.isArray(d.rows)) {
          d.log = Array.isArray(d.log) ? d.log : [];
          return d;
        }
      }
    } catch (e) { /* storage blocked: use a session copy */ }
    return fresh();
  }
  function persist() {
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) { memOnly = true; }
    const note = document.getElementById('modeNote');
    if (note) note.hidden = !memOnly;
  }

  /* ---------- helpers ---------- */
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function normVeh(v) { return String(v == null ? '' : v).trim().toUpperCase().replace(/\s+/g, ' '); }
  function findVeh(v) { const n = normVeh(v); return n ? db.rows.find(r => normVeh(r.vehicleNo) === n) : null; }
  function nextSr() { return db.rows.reduce((m, r) => Math.max(m, Number(r.sr) || 0), 0) + 1; }
  function logEvent(tag, action, detail) {
    db.log.unshift({ t: new Date().toISOString(), tag, action, detail });
    if (db.log.length > 500) db.log.length = 500;
    persist();
  }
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
    $('#mForm').onsubmit = e => {
      e.preventDefault();
      const err = onSubmit(readFields(box));
      if (err) { $('#mErr').textContent = err; return; }
      closeModal();
    };
  }
  function closeModal() { $('#modal').hidden = true; $('#mForm').onsubmit = null; }
  $('#mCancel').addEventListener('click', closeModal);
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

  /* ---------- record actions ---------- */
  function vehicleFieldsFor(values) {
    const o = {};
    db.columns.forEach(c => {
      if (c.key === 'sr') return;
      if (values[c.key] !== undefined) o[c.key] = c.type === 'number' && values[c.key] !== '' ? Number(values[c.key]) : values[c.key];
    });
    return o;
  }
  function addVehicle(values) {
    const veh = normVeh(values.vehicleNo);
    if (!veh) return 'Vehicle No is required.';
    if (findVeh(veh)) return 'Vehicle ' + veh + ' already exists. Use Modify to change it.';
    const row = { id: uid(), sr: nextSr(), ...vehicleFieldsFor(values), vehicleNo: veh };
    db.rows.push(row);
    logEvent('add', 'Vehicle added', veh + (row.driver ? ' · ' + row.driver : ''));
    renderAll();
    return null;
  }
  function updateVehicle(id, values) {
    const row = db.rows.find(r => r.id === id);
    if (!row) return 'Record not found.';
    const veh = normVeh(values.vehicleNo);
    if (!veh) return 'Vehicle No is required.';
    if (db.rows.find(r => r.id !== id && normVeh(r.vehicleNo) === veh)) return 'Vehicle ' + veh + ' already exists in another record.';
    const before = row.vehicleNo;
    Object.assign(row, vehicleFieldsFor(values), { vehicleNo: veh });
    logEvent('edit', 'Vehicle modified', before === veh ? veh : before + ' → ' + veh);
    renderAll();
    flashRow(id);
    return null;
  }
  function deleteVehicle(id) {
    const row = db.rows.find(r => r.id === id);
    if (!row) return;
    db.rows = db.rows.filter(r => r.id !== id);
    db.rows.sort((a, b) => (Number(a.sr) || 0) - (Number(b.sr) || 0)).forEach((r, i) => { r.sr = i + 1; });
    logEvent('del', 'Vehicle deleted', row.vehicleNo);
    renderAll();
    toast('Vehicle ' + row.vehicleNo + ' deleted');
  }
  function slugKey(label) {
    let base = 'c_' + label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    if (base === 'c_') base = 'c_field';
    let k = base, n = 2;
    while (db.columns.some(c => c.key === k)) k = base + '_' + (n++);
    return k;
  }
  function addColumn(label, type, options) {
    label = String(label || '').trim();
    if (!label) return 'Column name is required.';
    if (db.columns.some(c => c.label.toLowerCase() === label.toLowerCase())) return 'A column named "' + label + '" already exists.';
    const col = { key: slugKey(label), label, type: type || 'text', custom: true };
    if (type === 'select') col.options = options || [];
    db.columns.push(col);
    logEvent('col', 'Column added', label + ' (' + col.type + ')');
    renderAll();
    return null;
  }
  function flashRow(id) {
    requestAnimationFrame(() => {
      const tr = document.querySelector('tr[data-id="' + id + '"]');
      if (tr) { tr.classList.remove('flash'); void tr.offsetWidth; tr.classList.add('flash'); }
    });
  }

  /* ---------- renderers ---------- */
  function renderStats() {
    const drivers = new Set(db.rows.map(r => normVeh(r.driver)).filter(Boolean));
    const incs = new Set(db.rows.map(r => normVeh(r.incharge)).filter(Boolean));
    const map = { veh: db.rows.length, drv: drivers.size, inc: incs.size, cols: db.columns.length };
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
    db.columns.forEach(c => hr.append(el('th', { text: c.label })));
    hr.append(el('th', { text: 'Actions' }));
    thead.append(hr);
    const rows = db.rows
      .filter(r => !q || db.columns.some(c => String(r[c.key] == null ? '' : r[c.key]).toLowerCase().includes(q)))
      .sort((a, b) => (Number(a.sr) || 0) - (Number(b.sr) || 0));
    $('#cnt').textContent = rows.length + ' of ' + db.rows.length + ' vehicles';
    if (!rows.length) {
      const td = el('td', { colspan: String(db.columns.length + 1), class: 'empty' });
      td.append(
        el('b', { text: db.rows.length ? 'No matches' : 'No vehicles yet' }),
        el('span', { text: db.rows.length ? 'Try another search term.' : 'Add your first vehicle with New entry, or upload an Excel sheet.' })
      );
      tbody.append(el('tr', null, td));
      return;
    }
    rows.forEach(r => {
      const tr = el('tr', { 'data-id': r.id });
      db.columns.forEach(c => {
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
    db.columns.forEach((c, i) => {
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
    const total = db.rows.length;
    const countBy = k => {
      const m = new Map();
      db.rows.forEach(r => { const v = (r[k] || '').toString().trim(); if (v) m.set(v, (m.get(v) || 0) + 1); });
      return m;
    };
    bars($('#rep-inc'), countBy('incharge'), total);
    bars($('#rep-drv'), countBy('driver'), total, 10);
    const colBox = $('#rep-col');
    colBox.textContent = '';
    db.columns.forEach(c => {
      const filled = db.rows.filter(r => r[c.key] != null && String(r[c.key]).trim() !== '').length;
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
    if (!db.log.length) {
      target.append(el('div', { class: 'empty' }, el('b', { text: 'Nothing logged yet' }), el('span', { text: 'Changes appear here as you work.' })));
      return;
    }
    db.log.slice(0, limit || 500).forEach(e => {
      const when = new Date(e.t);
      target.append(el('div', { class: 'li' },
        el('div', { class: 't', text: when.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) }),
        el('div', null,
          el('div', { class: 'a' }, el('span', { class: 'tag ' + e.tag, text: TAGS[e.tag] || e.tag }), e.action),
          el('div', { class: 'd', text: e.detail }))));
    });
  }
  function renderLog() { logItems($('#logList')); logItems($('#recentLog'), 6); }

  /* ---------- editors ---------- */
  function openEditor(id) {
    const row = db.rows.find(r => r.id === id);
    if (!row) return;
    const fields = db.columns.filter(c => c.key !== 'sr').map(c => ({
      ...c, value: row[c.key] == null ? '' : row[c.key], required: c.key === 'vehicleNo'
    }));
    openModal('Modify ' + row.vehicleNo, fields, vals => updateVehicle(id, vals), 'Save changes');
  }
  function confirmDelete(id) {
    const row = db.rows.find(r => r.id === id);
    if (!row) return;
    openModal('Delete ' + row.vehicleNo + '?', [], () => { deleteVehicle(id); return null; }, 'Delete', true);
    $('#mFields').append(el('p', { class: 'muted', text: 'This removes the vehicle record. This cannot be undone.' }));
  }
  $('#btnAddCol').addEventListener('click', () => {
    openModal('Add a new column', [
      { key: 'name', label: 'Column name', type: 'text', required: true },
      { key: 'type', label: 'Type', type: 'select', value: 'text', options: [
        { value: 'text', label: 'Text' }, { value: 'number', label: 'Number' }, { value: 'date', label: 'Date' }
      ] }
    ], vals => addColumn(vals.name, vals.type), 'Add column');
  });

  /* ---------- entry ---------- */
  $('#entryForm').addEventListener('submit', e => {
    e.preventDefault();
    const vals = readFields($('#entryFields'));
    const err = addVehicle(vals);
    const box = $('#entryErr');
    box.textContent = '';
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
          if (core) return { header: h, key: core };
          const existing = db.columns.find(c => c.label.toLowerCase() === String(h).trim().toLowerCase());
          return { header: h, key: existing ? existing.key : null, label: String(h).trim(), newCol: !existing };
        }).filter(p => p.key || p.label);
        const seen = new Set();
        let valid = 0, bad = 0, dupInFile = 0, upd = 0, add = 0;
        const rows = json.map(j => {
          const o = {};
          plan.forEach(p => { if (p.key) o[p.key] = j[p.header]; });
          const veh = normVeh(o.vehicleNo);
          if (!veh) { bad++; return null; }
          if (seen.has(veh)) dupInFile++;
          seen.add(veh);
          valid++;
          if (findVeh(veh)) upd++; else add++;
          return { values: o, veh };
        }).filter(Boolean);
        pending = { plan, rows, newCols: plan.filter(p => p.newCol) };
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
  function commitUpload() {
    if (!pending) return;
    let added = 0, updated = 0;
    pending.newCols.forEach(p => {
      const exists = db.columns.find(c => c.label.toLowerCase() === p.label.toLowerCase());
      if (exists) { p.key = exists.key; return; }
      const col = { key: slugKey(p.label), label: p.label, type: 'text', custom: true };
      db.columns.push(col);
      p.key = col.key;
    });
    pending.rows.forEach(r => {
      const vals = {};
      pending.plan.forEach(p => { if (p.key && r.values[p.key] !== undefined) vals[p.key] = r.values[p.key]; });
      const ex = findVeh(r.veh);
      if (ex) {
        Object.keys(vals).forEach(k => {
          if (k === 'vehicleNo' || k === 'sr') return;
          const v = vals[k];
          if (v !== '' && v != null) ex[k] = v;
        });
        updated++;
      } else {
        const row = { id: uid(), sr: nextSr(), vehicleNo: r.veh };
        Object.keys(vals).forEach(k => { if (k !== 'sr' && k !== 'vehicleNo' && vals[k] !== '') row[k] = vals[k]; });
        db.rows.push(row);
        added++;
      }
    });
    logEvent('up', 'Excel imported', added + ' added, ' + updated + ' updated');
    pending = null;
    $('#upPreview').hidden = true;
    $('#file').value = '';
    renderAll();
    openPage('vehicles');
    toast(added + ' added · ' + updated + ' updated');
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
  $('#logClear').addEventListener('click', () => {
    if (!db.log.length) return;
    db.log = [];
    persist();
    renderLog();
    toast('Log cleared');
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
  function renderAll() {
    persist();
    renderStats();
    renderDB();
    renderReports();
    renderLog();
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

  renderAll();
  openPage('dashboard');
})();
