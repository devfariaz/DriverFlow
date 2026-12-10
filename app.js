(() => {
  const KEYS = {
    DATA: 'driverflow_data_v1',
    GH: 'driverflow_gh_v1',
    THEME: 'driverflow_theme_v1',
    SHIFT_START: 'driverflow_shift_start_v1',
    ACTIVE_DRIVER: 'driverflow_active_driver_v1'
  };

  const ICONS = {
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>'
  };

  const $ = (id) => document.getElementById(id);
  const todayISO = () => new Date().toISOString().slice(0, 10);
  const fmtBRL = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  function parseBRNumber(val) {
    if (val === null || val === undefined) return NaN;
    const cleaned = String(val).trim().replace(/\s/g, '');
    if (!cleaned) return NaN;
    // Handle Brazilian format: 1.250,50 -> 1250.50 or 180,50 -> 180.50
    const normalized = cleaned.includes(',')
      ? cleaned.replace(/\./g, '').replace(',', '.')
      : cleaned;
    return parseFloat(normalized);
  }

  const defaultSettings = {
    drivers: { driver1: 'Deivid', driver2: 'Aline' },
    dailyGoal: 250,
    weeklyGoal: 1500,
    reservePct: 10
  };
  let db = loadJSON(KEYS.DATA, {
    updatedAt: new Date().toISOString(),
    currency: 'BRL',
    settings: { ...defaultSettings, drivers: { ...defaultSettings.drivers } },
    activeShifts: { driver1: null, driver2: null },
    entries: []
  });
  if (!db.settings) db.settings = { ...defaultSettings, drivers: { ...defaultSettings.drivers } };
  if (!db.settings.drivers) db.settings.drivers = { ...defaultSettings.drivers };
  if (!db.activeShifts) db.activeShifts = { driver1: null, driver2: null };

  let ghConfig = loadJSON(KEYS.GH, { repo: '', branch: 'main', path: 'dados.json', token: '' });
  let currentPeriod = 'today';
  let dashDriverFilter = 'all';
  let addDriver = localStorage.getItem(KEYS.ACTIVE_DRIVER) || 'driver1';
  let shiftInterval = null;

  function driverName(id) {
    if (id === 'driver1') return db.settings?.drivers?.driver1 || 'Deivid';
    if (id === 'driver2') return db.settings?.drivers?.driver2 || 'Aline';
    return 'Todos';
  }

  function updateDriverLabels() {
    const n1 = driverName('driver1');
    const n2 = driverName('driver2');
    $('tab-driver1-label').textContent = n1;
    $('tab-driver2-label').textContent = n2;
    $('add-driver1-label').textContent = n1;
    $('add-driver2-label').textContent = n2;
    document.querySelectorAll('#add-driver-bar .driver-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.driver === addDriver);
    });
  }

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
  function goToTab(targetId) {
    document.querySelectorAll('.tab-item').forEach((b) => b.classList.toggle('active', b.dataset.target === targetId));
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === targetId));
    if (targetId === 'view-data') {
      $('json-box').value = JSON.stringify(db, null, 2);
      loadSettingsInputs();
    }
  }
  document.querySelectorAll('.tab-item').forEach((btn) => {
    btn.addEventListener('click', () => goToTab(btn.dataset.target));
  });

  // Driver Filters
  document.querySelectorAll('#dash-driver-bar .driver-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#dash-driver-bar .driver-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      dashDriverFilter = btn.dataset.driver;
      renderAll();
    });
  });

  document.querySelectorAll('#add-driver-bar .driver-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      addDriver = btn.dataset.driver;
      localStorage.setItem(KEYS.ACTIVE_DRIVER, addDriver);
      updateDriverLabels();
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

  // Segment Control
  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const isInc = btn.dataset.type === 'income';
      $('form-income').classList.toggle('hidden', !isInc);
      $('form-expense').classList.toggle('hidden', isInc);
    });
  });

  // Shift Timer (persisted in dados.json per driver + synced to GitHub)
  function getShiftDriverKey() {
    return dashDriverFilter === 'all' ? addDriver : dashDriverFilter;
  }

  function formatClock(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function updateShiftUI() {
    const dKey = getShiftDriverKey();
    const activeShift = db.activeShifts?.[dKey];
    const bar = $('shift-bar');
    const btn = $('btn-shift-toggle');
    if (activeShift && activeShift.startedAt) {
      const startMs = new Date(activeShift.startedAt).getTime();
      const elapsed = Date.now() - startMs;
      const startDt = new Date(startMs);
      const timeStr = startDt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const dateStr = startDt.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      bar.classList.add('running');
      $('shift-status-label').textContent = `Turno ${driverName(dKey)} • início ${dateStr} às ${timeStr}`;
      $('shift-clock').textContent = formatClock(elapsed);
      btn.textContent = 'Encerrar Turno';
      btn.className = 'btn btn-danger btn-sm';
      if (!shiftInterval) shiftInterval = setInterval(updateShiftUI, 1000);
    } else {
      bar.classList.remove('running');
      $('shift-status-label').textContent = `Cronômetro • ${driverName(dKey)}`;
      $('shift-clock').textContent = '00:00:00';
      btn.textContent = 'Iniciar Turno';
      btn.className = 'btn btn-primary btn-sm';
      if (shiftInterval) { clearInterval(shiftInterval); shiftInterval = null; }
    }
  }

  $('btn-shift-toggle').addEventListener('click', async () => {
    const dKey = getShiftDriverKey();
    if (!db.activeShifts) db.activeShifts = { driver1: null, driver2: null };
    const activeShift = db.activeShifts[dKey];
    if (!activeShift || !activeShift.startedAt) {
      const now = new Date();
      db.activeShifts[dKey] = {
        startedAt: now.toISOString(),
        date: todayISO()
      };
      saveLocal();
      updateShiftUI();
      if (ghConfig.repo && ghConfig.token) await pushToGitHub(true);
    } else {
      const startMs = new Date(activeShift.startedAt).getTime();
      const elapsedMs = Date.now() - startMs;
      const hours = Math.max(0.1, Math.round((elapsedMs / 3600000) * 10) / 10);
      const startDate = activeShift.date || todayISO();
      const startHour = new Date(startMs).getHours();
      let shiftName = 'Manhã';
      if (startHour >= 12 && startHour < 18) shiftName = 'Tarde';
      else if (startHour >= 18) shiftName = 'Noite';
      else if (startHour < 5) shiftName = 'Madrugada';

      db.activeShifts[dKey] = null;
      saveLocal();
      updateShiftUI();
      if (ghConfig.repo && ghConfig.token) pushToGitHub(true);

      // Pre-fill income form for this driver & jump to Lançar
      addDriver = dKey;
      localStorage.setItem(KEYS.ACTIVE_DRIVER, addDriver);
      updateDriverLabels();
      $('inc-date').value = startDate;
      $('inc-hours').value = String(hours).replace('.', ',');
      $('inc-shift').value = shiftName;
      document.querySelector('.seg-btn[data-type="income"]').click();
      goToTab('view-add');
      $('inc-amount').focus();
    }
  });

  function filterByPeriod(entries) {
    const now = new Date();
    const today = todayISO();
    return entries.filter((e) => {
      if (dashDriverFilter !== 'all' && (e.driver || 'driver1') !== dashDriverFilter) return false;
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

  function getDashboardMetrics() {
    const list = filterByPeriod(db.entries);
    const income = list.filter((e) => e.type === 'income').reduce((s, e) => s + Number(e.amount), 0);
    const expense = list.filter((e) => e.type === 'expense').reduce((s, e) => s + Number(e.amount), 0);
    const hours = list.filter((e) => e.type === 'income').reduce((s, e) => s + Number(e.hours || 0), 0);
    const km = list.filter((e) => e.type === 'income').reduce((s, e) => s + Number(e.km || 0), 0);
    const profit = income - expense;
    const margin = income > 0 ? Math.round((profit / income) * 100) : 0;
    const hourly = hours > 0 ? profit / hours : 0;
    const perKm = km > 0 ? profit / km : 0;
    const reservePct = Number(db.settings?.reservePct ?? 10);
    const reserve = income * (reservePct / 100);
    return { list, income, expense, hours, km, profit, margin, hourly, perKm, reservePct, reserve };
  }

  function renderDashboard() {
    const m = getDashboardMetrics();

    $('dash-profit').textContent = fmtBRL(m.profit);
    $('dash-margin').textContent = `Margem: ${m.margin}%`;
    $('dash-hourly').textContent = `${fmtBRL(m.hourly)}/h`;
    $('dash-hours').textContent = `${m.hours.toFixed(1).replace('.', ',')} h`;
    $('dash-per-km').textContent = m.km > 0 ? `${fmtBRL(m.perKm)}/km` : '—';
    $('dash-km').textContent = `${Math.round(m.km)} km`;
    $('dash-income').textContent = fmtBRL(m.income);
    $('dash-expense').textContent = fmtBRL(m.expense);
    $('cat-total-label').textContent = fmtBRL(m.expense);
    $('reserve-label').textContent = `Reserva Manutenção (${m.reservePct}%)`;
    $('dash-reserve').textContent = fmtBRL(m.reserve);

    // Goal Progress (Hoje = dailyGoal, 7 dias = weeklyGoal, Mês = weeklyGoal * 4)
    const goalWrap = $('goal-wrap');
    let goalTarget = 0;
    let goalTitle = '';
    if (currentPeriod === 'today') { goalTarget = Number(db.settings?.dailyGoal || 250); goalTitle = 'Meta Diária'; }
    else if (currentPeriod === '7d') { goalTarget = Number(db.settings?.weeklyGoal || 1500); goalTitle = 'Meta Semanal'; }
    else if (currentPeriod === 'month') { goalTarget = Number(db.settings?.weeklyGoal || 1500) * 4; goalTitle = 'Meta Mensal'; }

    if (goalTarget > 0) {
      goalWrap.classList.remove('hidden');
      const pct = Math.min(100, Math.max(0, Math.round((m.income / goalTarget) * 100)));
      const missing = Math.max(0, goalTarget - m.income);
      $('goal-label').textContent = `${goalTitle}: ${fmtBRL(goalTarget)}`;
      $('goal-pct').textContent = `${pct}%`;
      $('goal-fill').style.width = `${pct}%`;
      $('goal-sub').textContent = missing > 0 ? `Faltam ${fmtBRL(missing)} (bruto)` : 'Meta batida!';
    } else {
      goalWrap.classList.add('hidden');
    }

    // Chart
    const byDay = {};
    m.list.forEach((e) => {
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
    m.list.filter((e) => e.type === 'expense').forEach((e) => {
      byCat[e.category] = (byCat[e.category] || 0) + Number(e.amount);
    });
    const catEl = $('category-breakdown');
    catEl.innerHTML = '';
    const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    if (cats.length === 0) {
      catEl.innerHTML = '<p class="muted-text">Nenhum gasto registrado neste período.</p>';
    } else {
      cats.forEach(([cat, val]) => {
        const pct = m.expense > 0 ? Math.round((val / m.expense) * 100) : 0;
        const row = document.createElement('div');
        row.className = 'cat-row';
        row.innerHTML = `<span>${cat}</span><strong>${fmtBRL(val)} <span class="subtitle">(${pct}%)</span></strong>`;
        catEl.appendChild(row);
      });
    }
  }

  // WhatsApp Report
  $('btn-whatsapp-report').addEventListener('click', () => {
    const m = getDashboardMetrics();
    const periodNames = { today: 'Hoje', '7d': 'Últimos 7 dias', month: 'Este Mês', all: 'Geral' };
    const text = [
      `*Resumo DriverFlow — ${driverName(dashDriverFilter)} (${periodNames[currentPeriod]})*`,
      `Receita Bruta: ${fmtBRL(m.income)}`,
      `Gastos: ${fmtBRL(m.expense)}`,
      `*Lucro Líquido: ${fmtBRL(m.profit)}* (Margem ${m.margin}%)`,
      `Horas: ${m.hours.toFixed(1)}h | Ganho/h: ${fmtBRL(m.hourly)}/h`,
      m.km > 0 ? `KM: ${Math.round(m.km)} km | Lucro/km: ${fmtBRL(m.perKm)}/km` : null,
      `Reserva Manutenção (${m.reservePct}%): ${fmtBRL(m.reserve)}`
    ].filter(Boolean).join('\n');
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  });

  function renderHistory() {
    const filter = $('history-filter').value;
    const list = [...db.entries]
      .filter((e) => (filter === 'all' || e.type === filter) && (dashDriverFilter === 'all' || (e.driver || 'driver1') === dashDriverFilter))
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
      const parts = [driverName(e.driver || 'driver1'), dateBR];
      if (e.km) parts.push(`${e.km} km`);
      if (e.trips) parts.push(`${e.trips} corridas`);
      if (e.note) parts.push(e.note);
      item.innerHTML = `
        <div class="entry-left">
          <h4>${title}</h4>
          <p>${parts.join(' • ')}</p>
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
    $('add-feedback').textContent = 'Lançamento salvo.';
    if (ghConfig.repo && ghConfig.token) await pushToGitHub(true);
  }

  async function deleteEntry(id) {
    if (!confirm('Excluir este lançamento?')) return;
    db.entries = db.entries.filter((e) => e.id !== id);
    saveLocal();
    renderAll();
    if (ghConfig.repo && ghConfig.token) await pushToGitHub(true);
  }

  // Forms
  $('inc-date').value = todayISO();
  $('exp-date').value = todayISO();

  $('form-income').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const amount = parseBRNumber($('inc-amount').value);
    const hours = parseBRNumber($('inc-hours').value);
    const km = $('inc-km').value ? parseBRNumber($('inc-km').value) : 0;
    if (isNaN(amount) || amount <= 0 || isNaN(hours) || hours <= 0) {
      $('add-feedback').style.color = 'var(--danger)';
      $('add-feedback').textContent = 'Informe um valor e horas válidos (ex.: 180,50 e 6,5).';
      return;
    }
    await addEntry({
      id: String(Date.now()),
      driver: addDriver,
      type: 'income',
      date: $('inc-date').value,
      amount,
      hours,
      km: isNaN(km) ? 0 : km,
      shift: $('inc-shift').value,
      platform: $('inc-platform').value,
      trips: $('inc-trips').value ? parseInt($('inc-trips').value, 10) : 0,
      note: $('inc-note').value.trim()
    });
    $('inc-amount').value = '';
    $('inc-hours').value = '';
    $('inc-km').value = '';
    $('inc-trips').value = '';
    $('inc-note').value = '';
  });

  $('form-expense').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const amount = parseBRNumber($('exp-amount').value);
    if (isNaN(amount) || amount <= 0) {
      $('add-feedback').style.color = 'var(--danger)';
      $('add-feedback').textContent = 'Informe um valor válido (ex.: 90,50).';
      return;
    }
    await addEntry({
      id: String(Date.now()),
      driver: addDriver,
      type: 'expense',
      date: $('exp-date').value,
      amount,
      category: $('exp-category').value,
      note: $('exp-note').value.trim()
    });
    $('exp-amount').value = '';
    $('exp-note').value = '';
  });

  // Settings (Drivers, Goals & Reserve)
  function loadSettingsInputs() {
    $('set-driver1-name').value = driverName('driver1');
    $('set-driver2-name').value = driverName('driver2');
    $('set-daily-goal').value = db.settings?.dailyGoal ?? 250;
    $('set-weekly-goal').value = db.settings?.weeklyGoal ?? 1500;
    $('set-reserve-pct').value = db.settings?.reservePct ?? 10;
  }

  $('btn-save-settings').addEventListener('click', async () => {
    db.settings = {
      drivers: {
        driver1: $('set-driver1-name').value.trim() || 'Deivid',
        driver2: $('set-driver2-name').value.trim() || 'Aline'
      },
      dailyGoal: parseBRNumber($('set-daily-goal').value) || 0,
      weeklyGoal: parseBRNumber($('set-weekly-goal').value) || 0,
      reservePct: Number($('set-reserve-pct').value) || 0
    };
    saveLocal();
    updateDriverLabels();
    renderAll();
    $('settings-status').style.color = 'var(--brand-primary)';
    $('settings-status').textContent = 'Configurações atualizadas.';
    if (ghConfig.repo && ghConfig.token) await pushToGitHub(true);
  });

  // GitHub Sync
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

  const toBase64Unicode = (str) => btoa(unescape(encodeURIComponent(str)));
  const fromBase64Unicode = (b64) => decodeURIComponent(escape(atob(b64.replace(/\n/g, ''))));

  async function pushToGitHub(silent = false, attempt = 1) {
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
      const headers = { Authorization: `Bearer ${ghConfig.token}`, Accept: 'application/vnd.github+json' };
      let sha;
      const getRes = await fetch(`${url}?ref=${ghConfig.branch}&_t=${Date.now()}`, { headers, cache: 'no-store' });
      if (getRes.ok) sha = (await getRes.json()).sha;
      const putRes = await fetch(url, {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          message: `Atualiza ${ghConfig.path} via DriverFlow`,
          content: toBase64Unicode(JSON.stringify(db, null, 2)),
          branch: ghConfig.branch,
          sha
        })
      });
      if (putRes.status === 409 && attempt < 3) {
        return await pushToGitHub(silent, attempt + 1);
      }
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
        status.textContent = `Erro ao salvar: ${err.message}`;
      }
    }
  }

  async function pullFromGitHub(silent = false) {
    readGhInputs();
    const status = $('gh-status');
    if (!ghConfig.repo) {
      if (!silent) {
        status.style.color = 'var(--danger)';
        status.textContent = 'Informe o repositório (ex.: devfariaz/DriverFlow).';
      }
      return false;
    }
    try {
      $('sync-indicator').textContent = 'Atualizando...';
      const url = `https://api.github.com/repos/${ghConfig.repo}/contents/${ghConfig.path}?ref=${ghConfig.branch}&_t=${Date.now()}`;
      const headers = { Accept: 'application/vnd.github+json' };
      if (ghConfig.token) headers.Authorization = `Bearer ${ghConfig.token}`;
      const res = await fetch(url, { headers, cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const parsed = JSON.parse(fromBase64Unicode(data.content));
      if (!Array.isArray(parsed.entries)) throw new Error('JSON inválido.');
      db = {
        ...db,
        ...parsed,
        settings: parsed.settings || db.settings,
        activeShifts: parsed.activeShifts || db.activeShifts || { driver1: null, driver2: null }
      };
      saveLocal();
      renderAll();
      if ($('json-box')) $('json-box').value = JSON.stringify(db, null, 2);
      $('sync-indicator').textContent = 'Sincronizado no GitHub';
      if (!silent) {
        status.style.color = 'var(--brand-primary)';
        status.textContent = 'dados.json carregado do GitHub.';
      }
      return true;
    } catch (err) {
      $('sync-indicator').textContent = 'Salvo localmente';
      if (!silent) {
        status.style.color = 'var(--danger)';
        status.textContent = `Erro ao carregar: ${err.message}`;
      }
      return false;
    }
  }

  $('btn-gh-save').addEventListener('click', () => pushToGitHub(false));
  $('btn-gh-load').addEventListener('click', () => pullFromGitHub(false));
  $('btn-quick-sync').addEventListener('click', () => {
    if (ghConfig.repo && ghConfig.token) pushToGitHub(false);
    else goToTab('view-data');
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
      db = {
        ...db,
        ...parsed,
        settings: parsed.settings || db.settings,
        activeShifts: parsed.activeShifts || db.activeShifts || { driver1: null, driver2: null }
      };
      saveLocal();
      renderAll();
      updateShiftUI();
      $('json-status').style.color = 'var(--brand-primary)';
      $('json-status').textContent = 'JSON importado com sucesso.';
    } catch (err) {
      $('json-status').style.color = 'var(--danger)';
      $('json-status').textContent = `Erro: ${err.message}`;
    }
  });

  async function refreshFromRemote() {
    if (ghConfig.repo) {
      const ok = await pullFromGitHub(true);
      if (ok) return;
    }
    try {
      const res = await fetch(`./dados.json?_t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const remote = await res.json();
        if (Array.isArray(remote.entries)) {
          db = {
            ...db,
            ...remote,
            settings: remote.settings || db.settings,
            activeShifts: remote.activeShifts || db.activeShifts || { driver1: null, driver2: null }
          };
          saveLocal();
          renderAll();
        }
      }
    } catch {}
  }

  async function init() {
    loadGhInputs();
    loadSettingsInputs();
    renderAll();
    await refreshFromRemote();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      refreshFromRemote();
    }
  });

  // Pull-to-refresh (drag down at top of page)
  let ptrStartY = 0;
  let ptrPulling = false;
  const ptrEl = $('ptr-indicator');

  document.addEventListener('touchstart', (e) => {
    if (window.scrollY <= 0 && e.touches.length === 1) {
      ptrStartY = e.touches[0].clientY;
      ptrPulling = true;
    }
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (!ptrPulling) return;
    const diff = e.touches[0].clientY - ptrStartY;
    if (diff > 35 && window.scrollY <= 0) {
      ptrEl.classList.add('visible');
      ptrEl.textContent = diff > 80 ? 'Solte para atualizar...' : 'Puxe para atualizar...';
    }
  }, { passive: true });

  document.addEventListener('touchend', async (e) => {
    if (!ptrPulling) return;
    ptrPulling = false;
    const diff = (e.changedTouches[0]?.clientY || 0) - ptrStartY;
    if (diff > 80 && window.scrollY <= 0) {
      ptrEl.textContent = 'Atualizando dados...';
      await refreshFromRemote();
      setTimeout(() => {
        ptrEl.classList.remove('visible');
        ptrEl.textContent = 'Puxe para atualizar';
      }, 450);
    } else {
      ptrEl.classList.remove('visible');
    }
  });

  function renderAll() {
    updateDriverLabels();
    updateShiftUI();
    renderDashboard();
    renderHistory();
  }

  init();
})();
