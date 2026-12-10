(() => {
  const KEYS = {
    DATA: 'driveflow_data_v1',
    GH: 'driveflow_gh_v1',
    THEME: 'driveflow_theme_v1'
  };

  const ICONS = {
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>'
  };

  const $ = (id) => document.getElementById(id);
  const todayISO = () => new Date().toISOString().slice(0, 10);
  const fmtBRL = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  let db = loadJSON(KEYS.DATA, { updatedAt: new Date().toISOString(), currency: 'BRL', entries: [] });
  let ghConfig = loadJSON(KEYS.GH, { repo: '', branch: 'main', path: 'dados.json', token: '' });
  let currentPeriod = 'today';

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch { return fallback; }
  }

  function saveLocal() {
    db.updatedAt = new Date().toISOString();
    localStorage.setItem(KEYS.DATA, JSON.stringify(db));
  }

  // Theme
  let theme = localStorage.getItem(KEYS.THEME) || 'dark';
  function applyTheme(t) {
    theme = t;
    document.documentElement.setAttribute('data-theme', t);
    localStorage.setItem(KEYS.THEME, t);
    $('theme-toggle').innerHTML = t === 'dark' ? ICONS.sun : ICONS.moon;
  }
  applyTheme(theme);
  $('theme-toggle').addEventListener('click', () => applyTheme(theme === 'dark' ? 'light' : 'dark'));

  // Navigation
  document.querySelectorAll('.tab-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-item').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
      btn.classList.add('active');
      $(btn.dataset.target).classList.add('active');
      if (btn.dataset.target === 'view-data') {
        $('json-box').value = JSON.stringify(db, null, 2);
      }
    });
  });

  // Period Filter
  document.querySelectorAll('.period-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.period-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentPeriod = btn.dataset.period;
      renderDashboard();
    });
  });

  // Segment Control (Income vs Expense)
  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const isInc = btn.dataset.type === 'income';
      $('form-income').classList.toggle('hidden', !isInc);
      $('form-expense').classList.toggle('hidden', isInc);
    });
  });

  function filterByPeriod(entries) {
    const now = new Date();
    const today = todayISO();
    return entries.filter((e) => {
      if (currentPeriod === 'all') return true;
      if (currentPeriod === 'today') return e.date === today;
      const d = new Date(e.date + 'T12:00:00');
      if (currentPeriod === '7d') {
        const diff = (now - d) / (1000 * 60 * 60 * 24);
        return diff >= -1 && diff <= 7;
      }
      if (currentPeriod === 'month') {
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      }
      return true;
    });
  }

  function renderDashboard() {
    const list = filterByPeriod(db.entries);
    const income = list.filter((e) => e.type === 'income').reduce((s, e) => s + Number(e.amount), 0);
    const expense = list.filter((e) => e.type === 'expense').reduce((s, e) => s + Number(e.amount), 0);
    const hours = list.filter((e) => e.type === 'income').reduce((s, e) => s + Number(e.hours || 0), 0);
    const profit = income - expense;
    const margin = income > 0 ? Math.round((profit / income) * 100) : 0;
    const hourly = hours > 0 ? profit / hours : 0;

    $('dash-profit').textContent = fmtBRL(profit);
    $('dash-margin').textContent = `Margem: ${margin}%`;
    $('dash-hourly').textContent = `${fmtBRL(hourly)}/h`;
    $('dash-hours').textContent = `${hours.toFixed(1).replace('.', ',')} h`;
    $('dash-income').textContent = fmtBRL(income);
    $('dash-expense').textContent = fmtBRL(expense);
    $('cat-total-label').textContent = fmtBRL(expense);

    // Chart: Revenue vs Expense by day (last 7 active days)
    const byDay = {};
    list.forEach((e) => {
      if (!byDay[e.date]) byDay[e.date] = { inc: 0, exp: 0 };
      if (e.type === 'income') byDay[e.date].inc += Number(e.amount);
      else byDay[e.date].exp += Number(e.amount);
    });
    const days = Object.keys(byDay).sort().slice(-7);
    const chartEl = $('chart-bars');
    chartEl.innerHTML = '';
    if (days.length === 0) {
      chartEl.innerHTML = '<p class="muted-text">Nenhum lançamento neste período.</p>';
    } else {
      const maxVal = Math.max(...days.map((d) => Math.max(byDay[d].inc, byDay[d].exp)), 1);
      days.forEach((d) => {
        const incPct = (byDay[d].inc / maxVal) * 100;
        const expPct = (byDay[d].exp / maxVal) * 100;
        const label = d.split('-').reverse().slice(0, 2).join('/');
        const row = document.createElement('div');
        row.className = 'chart-row';
        row.innerHTML = `
          <div class="chart-row-top">
            <strong>${label}</strong>
            <span><span class="accent-green">${fmtBRL(byDay[d].inc)}</span> / <span class="accent-red">${fmtBRL(byDay[d].exp)}</span></span>
          </div>
          <div class="chart-track">
            <div class="bar-inc" style="width:${incPct}%"></div>
            <div class="bar-exp" style="width:${expPct}%"></div>
          </div>
        `;
        chartEl.appendChild(row);
      });
    }

    // Category Breakdown
    const byCat = {};
    list.filter((e) => e.type === 'expense').forEach((e) => {
      byCat[e.category] = (byCat[e.category] || 0) + Number(e.amount);
    });
    const catEl = $('category-breakdown');
    catEl.innerHTML = '';
    const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    if (cats.length === 0) {
      catEl.innerHTML = '<p class="muted-text">Nenhum gasto registrado neste período.</p>';
    } else {
      cats.forEach(([cat, val]) => {
        const pct = expense > 0 ? Math.round((val / expense) * 100) : 0;
        const row = document.createElement('div');
        row.className = 'cat-row';
        row.innerHTML = `<span>${cat}</span><strong>${fmtBRL(val)} <span class="subtitle">(${pct}%)</span></strong>`;
        catEl.appendChild(row);
      });
    }
  }

  function renderHistory() {
    const filter = $('history-filter').value;
    const list = [...db.entries]
      .filter((e) => filter === 'all' || e.type === filter)
      .sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));

    const el = $('entries-list');
    el.innerHTML = '';
    if (list.length === 0) {
      el.innerHTML = '<p class="muted-text">Nenhum lançamento encontrado.</p>';
      return;
    }

    list.forEach((e) => {
      const item = document.createElement('div');
      item.className = 'entry-item';
      const dateBR = e.date.split('-').reverse().join('/');
      const isInc = e.type === 'income';
      const title = isInc ? `${e.platform} • ${e.shift} (${e.hours}h)` : e.category;
      const sub = `${dateBR}${e.trips ? ` • ${e.trips} corridas` : ''}${e.note ? ` • ${e.note}` : ''}`;
      item.innerHTML = `
        <div class="entry-left">
          <h4>${title}</h4>
          <p>${sub}</p>
        </div>
        <div class="entry-right">
          <strong class="${isInc ? 'accent-green' : 'accent-red'}">${isInc ? '+' : '-'}${fmtBRL(e.amount)}</strong>
          <button class="del-btn" data-id="${e.id}">Excluir</button>
        </div>
      `;
      item.querySelector('.del-btn').addEventListener('click', () => deleteEntry(e.id));
      el.appendChild(item);
    });
  }

  $('history-filter').addEventListener('change', renderHistory);

  async function addEntry(entry) {
    db.entries.push(entry);
    saveLocal();
    renderAll();
    $('add-feedback').style.color = 'var(--brand-primary)';
    $('add-feedback').textContent = 'Lançamento salvo localmente.';
    if (ghConfig.repo && ghConfig.token) {
      await pushToGitHub(true);
    }
  }

  async function deleteEntry(id) {
    if (!confirm('Excluir este lançamento?')) return;
    db.entries = db.entries.filter((e) => e.id !== id);
    saveLocal();
    renderAll();
    if (ghConfig.repo && ghConfig.token) {
      await pushToGitHub(true);
    }
  }

  // Forms
  $('inc-date').value = todayISO();
  $('exp-date').value = todayISO();

  $('form-income').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    await addEntry({
      id: String(Date.now()),
      type: 'income',
      date: $('inc-date').value,
      amount: parseFloat($('inc-amount').value),
      hours: parseFloat($('inc-hours').value),
      shift: $('inc-shift').value,
      platform: $('inc-platform').value,
      trips: $('inc-trips').value ? parseInt($('inc-trips').value, 10) : 0,
      note: $('inc-note').value.trim()
    });
    $('inc-amount').value = '';
    $('inc-hours').value = '';
    $('inc-trips').value = '';
    $('inc-note').value = '';
  });

  $('form-expense').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    await addEntry({
      id: String(Date.now()),
      type: 'expense',
      date: $('exp-date').value,
      amount: parseFloat($('exp-amount').value),
      category: $('exp-category').value,
      note: $('exp-note').value.trim()
    });
    $('exp-amount').value = '';
    $('exp-note').value = '';
  });

  // GitHub Sync (Contents API)
  function loadGhInputs() {
    $('gh-repo').value = ghConfig.repo || '';
    $('gh-branch').value = ghConfig.branch || 'main';
    $('gh-path').value = ghConfig.path || 'dados.json';
    $('gh-token').value = ghConfig.token || '';
  }

  function readGhInputs() {
    ghConfig = {
      repo: $('gh-repo').value.trim(),
      branch: $('gh-branch').value.trim() || 'main',
      path: $('gh-path').value.trim() || 'dados.json',
      token: $('gh-token').value.trim()
    };
    localStorage.setItem(KEYS.GH, JSON.stringify(ghConfig));
  }

  function toBase64Unicode(str) {
    return btoa(unescape(encodeURIComponent(str)));
  }

  function fromBase64Unicode(b64) {
    return decodeURIComponent(escape(atob(b64.replace(/\n/g, ''))));
  }

  async function pushToGitHub(silent = false) {
    readGhInputs();
    const status = $('gh-status');
    if (!ghConfig.repo || !ghConfig.token) {
      if (!silent) {
        status.style.color = 'var(--danger)';
        status.textContent = 'Preencha o repositório e o token do GitHub.';
      }
      return;
    }
    try {
      $('sync-indicator').textContent = 'Sincronizando...';
      const url = `https://api.github.com/repos/${ghConfig.repo}/contents/${ghConfig.path}`;
      const headers = {
        Authorization: `Bearer ${ghConfig.token}`,
        Accept: 'application/vnd.github+json'
      };
      let sha = undefined;
      const getRes = await fetch(`${url}?ref=${ghConfig.branch}`, { headers });
      if (getRes.ok) {
        const existing = await getRes.json();
        sha = existing.sha;
      }
      const putRes = await fetch(url, {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Atualiza ${ghConfig.path} via DriverFlow`,
          content: toBase64Unicode(JSON.stringify(db, null, 2)),
          branch: ghConfig.branch,
          sha
        })
      });
      if (!putRes.ok) throw new Error(`HTTP ${putRes.status}`);
      $('sync-indicator').textContent = 'Sincronizado no GitHub';
      if (!silent) {
        status.style.color = 'var(--brand-primary)';
        status.textContent = 'dados.json salvo no GitHub com sucesso.';
      }
    } catch (err) {
      $('sync-indicator').textContent = 'Erro ao sincronizar';
      if (!silent) {
        status.style.color = 'var(--danger)';
        status.textContent = `Erro ao salvar no GitHub: ${err.message}`;
      }
    }
  }

  async function pullFromGitHub() {
    readGhInputs();
    const status = $('gh-status');
    if (!ghConfig.repo) {
      status.style.color = 'var(--danger)';
      status.textContent = 'Informe o repositório (ex.: devfariaz/uber-financas).';
      return;
    }
    try {
      $('sync-indicator').textContent = 'Carregando...';
      const url = `https://api.github.com/repos/${ghConfig.repo}/contents/${ghConfig.path}?ref=${ghConfig.branch}`;
      const headers = { Accept: 'application/vnd.github+json' };
      if (ghConfig.token) headers.Authorization = `Bearer ${ghConfig.token}`;
      const res = await fetch(url, { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const parsed = JSON.parse(fromBase64Unicode(data.content));
      if (!Array.isArray(parsed.entries)) throw new Error('JSON inválido.');
      db = parsed;
      saveLocal();
      renderAll();
      $('json-box').value = JSON.stringify(db, null, 2);
      $('sync-indicator').textContent = 'Sincronizado no GitHub';
      status.style.color = 'var(--brand-primary)';
      status.textContent = 'dados.json carregado do GitHub.';
    } catch (err) {
      $('sync-indicator').textContent = 'Salvo localmente';
      status.style.color = 'var(--danger)';
      status.textContent = `Erro ao carregar: ${err.message}`;
    }
  }

  $('btn-gh-save').addEventListener('click', () => pushToGitHub(false));
  $('btn-gh-load').addEventListener('click', pullFromGitHub);
  $('btn-quick-sync').addEventListener('click', () => {
    if (ghConfig.repo && ghConfig.token) pushToGitHub(false);
    else document.querySelector('[data-target="view-data"]').click();
  });

  // Manual JSON
  $('btn-download-json').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'dados.json';
    a.click();
  });

  $('btn-import-json').addEventListener('click', () => {
    try {
      const parsed = JSON.parse($('json-box').value);
      if (!Array.isArray(parsed.entries)) throw new Error('Falta o array "entries".');
      db = parsed;
      saveLocal();
      renderAll();
      $('json-status').style.color = 'var(--brand-primary)';
      $('json-status').textContent = 'JSON importado com sucesso.';
    } catch (err) {
      $('json-status').style.color = 'var(--danger)';
      $('json-status').textContent = `Erro: ${err.message}`;
    }
  });

  // Initial load from ./dados.json if local is empty
  async function init() {
    loadGhInputs();
    if (db.entries.length === 0) {
      try {
        const res = await fetch('./dados.json');
        if (res.ok) {
          const initial = await res.json();
          if (Array.isArray(initial.entries) && initial.entries.length > 0) {
            db = initial;
            saveLocal();
          }
        }
      } catch {}
    }
    renderAll();
  }

  function renderAll() {
    renderDashboard();
    renderHistory();
  }

  init();
})();
