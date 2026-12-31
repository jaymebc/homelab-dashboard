const BREAKPOINT = 'desktop'; // v1: só desktop por enquanto (tablet/mobile entram depois)

// Ajustes globais de aparência (painel de ajustes) — guardados por dispositivo.
const DEFAULT_SETTINGS = {
  columnOffset: 0, // soma/subtrai do número automático de colunas de categoria (1/2/3)
  tileColumns: 4, // quantos ícones cabem lado a lado dentro de uma categoria
  categoryOpacity: 0.45, // opacidade do "chip" atrás do nome da categoria
  tileOpacity: 1, // opacidade do fundo dos cards de app
  headerOpacity: 0, // fundo atrás do relógio/data/clima (só no tema moderno com foto)
  fontFamily: 'system',
  fontScale: 1,
  weatherCity: 'Belo Horizonte, MG',
  weatherLat: -19.92083,
  weatherLon: -43.93778,
};

const FONT_STACKS = {
  system: '-apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif',
  rounded: 'ui-rounded, -apple-system, BlinkMacSystemFont, sans-serif',
  serif: 'Georgia, "New York", serif',
  mono: 'ui-monospace, "SF Mono", Menlo, monospace',
};

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem('settings') || '{}');
    return { ...DEFAULT_SETTINGS, ...saved };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

let settings = loadSettings();

function saveSettings() {
  localStorage.setItem('settings', JSON.stringify(settings));
}

function hexToRgba(hex, alpha) {
  const h = hex.replace('#', '').trim();
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Aplica os ajustes como variáveis CSS — funciona em cima de qualquer tema (claro/escuro/manual).
function applySettings() {
  const root = document.documentElement;
  const surfaceHex = getComputedStyle(root).getPropertyValue('--surface').trim() || '#1c1c1e';
  root.style.setProperty('--tile-bg', hexToRgba(surfaceHex, settings.tileOpacity));
  root.style.setProperty('--category-chip-bg', hexToRgba(surfaceHex, settings.categoryOpacity));
  // Sempre escuro: com foto de fundo o texto do cabeçalho é branco, nos dois modos.
  root.style.setProperty('--category-chip-photo-bg', hexToRgba('#1c1c1e', settings.categoryOpacity));
  root.style.setProperty('--header-chip-bg', hexToRgba('#1c1c1e', settings.headerOpacity));
  root.style.setProperty('--font-family', FONT_STACKS[settings.fontFamily] || FONT_STACKS.system);
  root.style.setProperty('--font-scale', settings.fontScale);
}

applyStoredTheme(); // antes de tudo, pra não "piscar" o tema errado
applyStoredBackground();
applySettings();

// Presets de tamanho pro modo de edição touch (resize por borda não é preciso o suficiente no dedo)
const SIZE_PRESETS = [
  { label: t('Pequeno'), w: 1, h: 1 },
  { label: t('Médio'), w: 2, h: 1 },
  { label: t('Grande'), w: 2, h: 2 },
];

const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;

let editing = false;
const grids = []; // { grid, categoryId }
const tileRefs = {}; // appId -> { el, app, grid }
let openMenuEl = null;
let categoriesCache = [];
let allApps = []; // pra busca (Spotlight-like), não precisa recarregar nada

async function loadDashboard() {
  const res = await fetch('/api/dashboard');
  return res.json();
}

// Ícones que são silhuetas pretas sólidas em fundo transparente — no card escuro ficam
// quase invisíveis. Em vez de mexer no arquivo, inverte a cor só quando o tema é escuro
// (preto vira branco, transparente continua transparente).
// Escolhe o ícone certo pro tema atual. Dois mecanismos, nessa ordem de preferência:
// 1) par claro/dark de verdade (campo iconDark, do catálogo selfhst/icons) — melhor qualidade
// 2) inverter a cor via CSS, decidido automaticamente pela análise de cor do backend
//    (campo iconTone, calculado em lib/icon-tone.js sempre que o ícone é escolhido)
function resolveIcon(app) {
  if (app.iconDark && currentEffectiveTheme() === 'dark') return app.iconDark;
  return app.icon;
}

function needsInvert(app) {
  const theme = currentEffectiveTheme();
  if (app.iconDark) return false; // já tem par de verdade, não precisa do truque
  if (app.iconTone === 'dark' && theme === 'dark') return true;
  if (app.iconTone === 'light' && theme === 'light') return true;
  return false;
}

function buildTile(app) {
  const el = document.createElement('a');
  el.className = 'tile';
  el.href = app.href || '#';
  el.target = '_blank';
  el.rel = 'noopener';

  const iconWrap = document.createElement('div');
  iconWrap.className = 'tile-icon';
  // fundo transparente — o próprio ícone (logo colorido) já traz sua cor

  if (app.icon) {
    const img = document.createElement('img');
    img.src = `/icons/${resolveIcon(app)}`;
    img.alt = '';
    if (needsInvert(app)) img.classList.add('icon-invert');
    iconWrap.appendChild(img);
  }

  const name = document.createElement('div');
  name.className = 'tile-name';
  name.textContent = app.name;

  const dot = document.createElement('span');
  dot.className = 'status-dot';
  dot.hidden = true; // só aparece quando temos um resultado de check pra esse app

  el.appendChild(iconWrap);
  el.appendChild(name);
  el.appendChild(dot);

  el.addEventListener('click', (e) => {
    if (editing) {
      e.preventDefault();
      openSizeMenu(app.id, el);
    }
  });

  if (isTouchDevice) {
    attachLongPress(el, app.id);
  } else {
    // desktop: lápis que aparece ao passar o mouse, pra editar o app
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'edit-pencil';
    editBtn.textContent = '✎';
    editBtn.title = t('Editar app');
    editBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openAppForm('edit', app);
    });
    el.appendChild(editBtn);
  }

  return el;
}

// Toque longo (sem mover o dedo) ativa o modo de edição — como segurar um ícone no iOS.
function attachLongPress(el, appId) {
  let timer = null;
  let startX = 0;
  let startY = 0;

  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    startX = e.clientX;
    startY = e.clientY;
    timer = setTimeout(() => {
      timer = null;
      enterEditMode();
      openSizeMenu(appId, el);
    }, 500);
  });

  const cancel = (e) => {
    if (e && e.pointerType && e.pointerType !== 'touch') return;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  el.addEventListener('pointermove', (e) => {
    if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) cancel(e);
  });
  el.addEventListener('pointerup', cancel);
  el.addEventListener('pointercancel', cancel);
}

function enterEditMode() {
  if (editing) return;
  editing = true;
  document.getElementById('app').classList.add('editing');
  document.getElementById('done-button').hidden = false;
  if (isTouchDevice) {
    grids.forEach(({ grid }) => grid.enableMove(true));
  }
}

function exitEditMode() {
  editing = false;
  document.getElementById('app').classList.remove('editing');
  document.getElementById('done-button').hidden = true;
  closeSizeMenu();
  if (isTouchDevice) {
    grids.forEach(({ grid }) => grid.enableMove(false));
  }
}

function closeSizeMenu() {
  if (openMenuEl) {
    openMenuEl.remove();
    openMenuEl = null;
  }
}

function openSizeMenu(appId, tileEl) {
  closeSizeMenu();

  const menu = document.createElement('div');
  menu.className = 'size-menu';

  for (const preset of SIZE_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = preset.label;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      applyPreset(appId, preset);
      closeSizeMenu();
    });
    menu.appendChild(btn);
  }

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.textContent = t('Editar app');
  editBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeSizeMenu();
    openAppForm('edit', tileRefs[appId].app);
  });
  menu.appendChild(editBtn);

  const rect = tileEl.getBoundingClientRect();
  menu.style.left = `${rect.left + window.scrollX}px`;
  menu.style.top = `${rect.bottom + window.scrollY + 6}px`;

  document.body.appendChild(menu);
  openMenuEl = menu;
}

function applyPreset(appId, preset) {
  const ref = tileRefs[appId];
  if (!ref) return;
  ref.grid.update(ref.gridItemEl, { w: preset.w, h: preset.h });
}

function saveLayout(breakpoint, positions) {
  fetch('/api/layout', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ breakpoint, positions }),
  }).catch((err) => console.error('Falha ao salvar layout', err));
}

// Barra de tarefas do estilo clássico: botão Iniciar (abre os Ajustes) + relógio e data.
// Criada uma vez só (não a cada render) pra não acumular timers; o CSS só a mostra no estilo retrô.
function ensureTaskbar() {
  if (document.getElementById('taskbar')) return;

  const bar = document.createElement('div');
  bar.id = 'taskbar';
  bar.className = 'taskbar';

  const start = document.createElement('button');
  start.type = 'button';
  start.className = 'taskbar-start';
  start.textContent = t('Iniciar');
  start.addEventListener('click', toggleStartMenu);

  const tray = document.createElement('div');
  tray.className = 'taskbar-tray';
  tray.addEventListener('click', toggleDateTimeDialog);
  const time = document.createElement('span');
  time.className = 'taskbar-time';
  const date = document.createElement('span');
  date.className = 'taskbar-date';
  tray.appendChild(date);
  tray.appendChild(time);

  function tick() {
    const now = new Date();
    time.textContent = now.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
    date.textContent = now.toLocaleDateString(LOCALE);
    tray.title = now.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }
  tick();
  setInterval(tick, 1000);

  bar.appendChild(start);
  bar.appendChild(tray);
  document.body.appendChild(bar);
}

// Menu Iniciar do estilo clássico.
function closeStartMenu() {
  document.getElementById('start-menu')?.remove();
  document.querySelector('.taskbar-start')?.classList.remove('active');
  document.removeEventListener('mousedown', onStartMenuOutsideClick, true);
  document.removeEventListener('keydown', onStartMenuKey);
}

function onStartMenuOutsideClick(e) {
  if (e.target.closest('#start-menu, .taskbar-start')) return;
  closeStartMenu();
}

function onStartMenuKey(e) {
  if (e.key === 'Escape') closeStartMenu();
}

function toggleStartMenu() {
  if (document.getElementById('start-menu')) {
    closeStartMenu();
    return;
  }

  const menu = document.createElement('div');
  menu.id = 'start-menu';
  menu.className = 'w95-menu';

  const banner = document.createElement('div');
  banner.className = 'w95-menu-banner';
  banner.innerHTML = '<span>Dashboard<b>95</b></span>';
  menu.appendChild(banner);

  const list = document.createElement('div');
  list.className = 'w95-menu-list';

  function addItem(glyph, label, onClick) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'w95-menu-item';
    item.innerHTML = '<span class="w95-menu-glyph"></span><span></span>';
    item.firstChild.textContent = glyph;
    item.lastChild.textContent = label;
    item.addEventListener('click', () => {
      closeStartMenu();
      onClick();
    });
    list.appendChild(item);
  }

  addItem('+', t('Adicionar app'), () => openAppForm('create'));
  addItem('▤', t('Categorias...'), () => {
    openSettingsPanel();
    const input = document.querySelector('.category-add-row input');
    input?.scrollIntoView({ block: 'center' });
    input?.focus();
  });
  addItem('⚙', t('Ajustes...'), openSettingsPanel);
  const sep = document.createElement('div');
  sep.className = 'w95-menu-sep';
  list.appendChild(sep);
  addItem('◐', t('Mudar para o estilo moderno'), () => setStyle('modern'));

  menu.appendChild(list);
  document.body.appendChild(menu);
  document.querySelector('.taskbar-start')?.classList.add('active');
  document.addEventListener('mousedown', onStartMenuOutsideClick, true);
  document.addEventListener('keydown', onStartMenuKey);
}

// "Propriedades de Data/Hora" do Windows 95: calendário do mês à esquerda, relógio analógico
// à direita. É só para consulta (não muda a data/hora do sistema).
let dateTimeTimer = null;

function closeDateTimeDialog() {
  document.getElementById('datetime-dialog')?.remove();
  clearInterval(dateTimeTimer);
  dateTimeTimer = null;
  document.removeEventListener('keydown', onDateTimeKey);
}

function onDateTimeKey(e) {
  if (e.key === 'Escape') closeDateTimeDialog();
}

function toggleDateTimeDialog() {
  if (document.getElementById('datetime-dialog')) {
    closeDateTimeDialog();
    return;
  }

  const today = new Date();
  let viewYear = today.getFullYear();
  let viewMonth = today.getMonth();
  let selectedDay = today.getDate();

  const dlg = document.createElement('div');
  dlg.id = 'datetime-dialog';
  dlg.className = 'w95-dialog';

  const titlebar = document.createElement('div');
  titlebar.className = 'w95-titlebar';
  const titleText = document.createElement('span');
  titleText.textContent = t('Propriedades de Data/Hora');
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'w95-close';
  closeBtn.textContent = '×';
  closeBtn.addEventListener('click', closeDateTimeDialog);
  titlebar.appendChild(titleText);
  titlebar.appendChild(closeBtn);
  dlg.appendChild(titlebar);

  const body = document.createElement('div');
  body.className = 'w95-body';

  const tab = document.createElement('div');
  tab.className = 'w95-tab';
  tab.textContent = t('Data e Hora');
  body.appendChild(tab);

  const panel = document.createElement('div');
  panel.className = 'w95-panel';

  // --- Data ---
  const dateGroup = document.createElement('fieldset');
  dateGroup.className = 'w95-group';
  dateGroup.innerHTML = `<legend>${t('Data')}</legend>`;

  const controls = document.createElement('div');
  controls.className = 'w95-date-controls';
  const monthSelect = document.createElement('select');
  for (let m = 0; m < 12; m++) {
    const name = new Date(2000, m, 1).toLocaleDateString(LOCALE, { month: 'long' });
    const opt = document.createElement('option');
    opt.value = m;
    opt.textContent = name.charAt(0).toUpperCase() + name.slice(1);
    monthSelect.appendChild(opt);
  }
  monthSelect.value = viewMonth;
  const yearInput = document.createElement('input');
  yearInput.type = 'number';
  yearInput.min = 1970;
  yearInput.max = 2099;
  yearInput.value = viewYear;
  controls.appendChild(monthSelect);
  controls.appendChild(yearInput);
  dateGroup.appendChild(controls);

  const grid = document.createElement('div');
  grid.className = 'w95-calendar';
  dateGroup.appendChild(grid);

  function renderCalendar() {
    grid.innerHTML = '';
    for (const d of LANG === 'pt' ? ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S']) {
      const head = document.createElement('span');
      head.className = 'w95-cal-head';
      head.textContent = d;
      grid.appendChild(head);
    }
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    for (let i = 0; i < 42; i++) {
      const day = i - firstWeekday + 1;
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'w95-cal-day';
      if (day >= 1 && day <= daysInMonth) {
        cell.textContent = day;
        if (day === selectedDay) cell.classList.add('selected');
        if (day === today.getDate() && viewMonth === today.getMonth() && viewYear === today.getFullYear()) {
          cell.classList.add('today');
        }
        cell.addEventListener('click', () => {
          selectedDay = day;
          renderCalendar();
        });
      } else {
        cell.disabled = true;
      }
      grid.appendChild(cell);
    }
  }
  renderCalendar();

  monthSelect.addEventListener('change', () => {
    viewMonth = Number(monthSelect.value);
    renderCalendar();
  });
  yearInput.addEventListener('change', () => {
    const y = Math.max(1970, Math.min(2099, Number(yearInput.value) || viewYear));
    viewYear = y;
    yearInput.value = y;
    renderCalendar();
  });

  // --- Hora ---
  const timeGroup = document.createElement('fieldset');
  timeGroup.className = 'w95-group';
  timeGroup.innerHTML = `<legend>${t('Hora')}</legend>`;

  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', 'w95-clock');
  for (let i = 0; i < 60; i++) {
    const big = i % 5 === 0;
    const tick = document.createElementNS(NS, 'line');
    tick.setAttribute('x1', 50);
    tick.setAttribute('x2', 50);
    tick.setAttribute('y1', big ? 6 : 8);
    tick.setAttribute('y2', big ? 12 : 10);
    tick.setAttribute('stroke', '#000');
    tick.setAttribute('stroke-width', big ? 2 : 1);
    tick.setAttribute('transform', `rotate(${i * 6} 50 50)`);
    svg.appendChild(tick);
  }
  function hand(length, width, color) {
    const line = document.createElementNS(NS, 'line');
    line.setAttribute('x1', 50);
    line.setAttribute('y1', 50);
    line.setAttribute('x2', 50);
    line.setAttribute('y2', 50 - length);
    line.setAttribute('stroke', color);
    line.setAttribute('stroke-width', width);
    line.setAttribute('stroke-linecap', 'round');
    svg.appendChild(line);
    return line;
  }
  const hourHand = hand(26, 3, '#000');
  const minuteHand = hand(37, 2, '#000');
  const secondHand = hand(40, 1, '#808080');
  const digital = document.createElement('div');
  digital.className = 'w95-digital';
  timeGroup.appendChild(svg);
  timeGroup.appendChild(digital);

  function tickClock() {
    const now = new Date();
    const h = now.getHours();
    const m = now.getMinutes();
    const s = now.getSeconds();
    hourHand.setAttribute('transform', `rotate(${(h % 12) * 30 + m * 0.5} 50 50)`);
    minuteHand.setAttribute('transform', `rotate(${m * 6 + s * 0.1} 50 50)`);
    secondHand.setAttribute('transform', `rotate(${s * 6} 50 50)`);
    digital.textContent = now.toLocaleTimeString(LOCALE);
  }
  tickClock();
  dateTimeTimer = setInterval(tickClock, 1000);

  panel.appendChild(dateGroup);
  panel.appendChild(timeGroup);
  body.appendChild(panel);

  const footer = document.createElement('div');
  footer.className = 'w95-footer';
  for (const [label, handler, disabled] of [
    ['OK', closeDateTimeDialog, false],
    [t('Cancelar'), closeDateTimeDialog, false],
    [t('Aplicar'), null, true],
  ]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.disabled = disabled;
    if (handler) btn.addEventListener('click', handler);
    footer.appendChild(btn);
  }
  body.appendChild(footer);

  dlg.appendChild(body);
  document.body.appendChild(dlg);
  document.addEventListener('keydown', onDateTimeKey);
}

function buildHeader() {
  const header = document.createElement('div');
  header.className = 'header';

  const time = document.createElement('div');
  time.className = 'header-time';
  const date = document.createElement('div');
  date.className = 'header-date';

  function tick() {
    const now = new Date();
    time.textContent = now.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
    const formatted = now.toLocaleDateString(LOCALE, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    date.textContent = formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }
  tick();
  setInterval(tick, 1000);

  const clock = document.createElement('div');
  clock.className = 'header-clock';
  clock.appendChild(time);
  clock.appendChild(date);
  clock.appendChild(buildWeather());
  header.appendChild(clock);
  header.appendChild(buildSearch());
  return header;
}

// Clima — Open-Meteo (gratuito, sem chave/cadastro). Cidade configurável em Ajustes.
// Código WMO -> emoji + descrição em PT-BR (só os mais comuns; cai pra genérico se faltar)
const WEATHER_CODES = {
  0: ['☀️', t('Céu limpo')],
  1: ['🌤️', t('Poucas nuvens')],
  2: ['⛅', t('Parcialmente nublado')],
  3: ['☁️', t('Nublado')],
  45: ['🌫️', t('Neblina')],
  48: ['🌫️', t('Neblina')],
  51: ['🌦️', t('Garoa')],
  53: ['🌦️', t('Garoa')],
  55: ['🌦️', t('Garoa')],
  61: ['🌧️', t('Chuva')],
  63: ['🌧️', t('Chuva')],
  65: ['🌧️', t('Chuva forte')],
  80: ['🌦️', t('Pancadas de chuva')],
  81: ['🌦️', t('Pancadas de chuva')],
  82: ['🌧️', t('Pancadas fortes')],
  95: ['⛈️', t('Tempestade')],
  96: ['⛈️', t('Tempestade com granizo')],
  99: ['⛈️', t('Tempestade com granizo')],
};

function buildWeather() {
  const el = document.createElement('div');
  el.className = 'header-weather';
  el.hidden = true;

  async function refresh() {
    try {
      const { weatherLat, weatherLon, weatherCity } = settings;
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${weatherLat}&longitude=${weatherLon}&current=temperature_2m,weather_code&timezone=America/Sao_Paulo`;
      const res = await fetch(url);
      const data = await res.json();
      const temp = Math.round(data.current.temperature_2m);
      const [icon, desc] = WEATHER_CODES[data.current.weather_code] || ['🌡️', ''];
      const cityShort = weatherCity.split(',')[0];
      el.textContent = `${icon} ${t('{temp}°C em {city}', { temp, city: cityShort })}${desc ? ' — ' + desc : ''}`;
      el.hidden = false;
    } catch (err) {
      console.error('Falha ao buscar clima', err);
    }
  }

  refresh();
  setInterval(refresh, 30 * 60 * 1000); // clima não muda rápido, 30 em 30 min é de sobra

  return el;
}

// Busca estilo Spotlight — digita o nome, aparece uma lista, clica e abre o app.
// Não mexe no grid (não filtra os cards no lugar) — mais simples e não bagunça o layout.
function buildSearch() {
  const wrap = document.createElement('div');
  wrap.className = 'search-wrap';

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'search-input';
  input.placeholder = t('Buscar app…');
  input.autocomplete = 'off';

  const results = document.createElement('div');
  results.className = 'search-results';
  results.hidden = true;

  function renderResults(query) {
    results.innerHTML = '';
    const q = query.trim().toLowerCase();
    if (!q) {
      results.hidden = true;
      return;
    }
    const matches = allApps.filter((a) => a.name.toLowerCase().includes(q)).slice(0, 8);
    for (const app of matches) {
      const item = document.createElement('a');
      item.className = 'search-item';
      item.href = app.href || '#';
      item.target = '_blank';
      item.rel = 'noopener';

      if (app.icon) {
        const img = document.createElement('img');
        img.src = `/icons/${app.icon}`;
        item.appendChild(img);
      } else {
        const spacer = document.createElement('div');
        spacer.className = 'search-item-noicon';
        item.appendChild(spacer);
      }

      const name = document.createElement('span');
      name.textContent = app.name;
      item.appendChild(name);

      item.addEventListener('click', () => {
        // adiado — esconder/limpar na hora cancela a navegação em alguns navegadores
        setTimeout(() => {
          input.value = '';
          results.hidden = true;
          input.blur();
        }, 0);
      });

      results.appendChild(item);
    }

    // Sempre disponível, tipo o Spotlight — se não tem o app aqui, busca na web.
    const webItem = document.createElement('a');
    webItem.className = 'search-item search-item-web';
    webItem.href = `https://www.google.com/search?q=${encodeURIComponent(query.trim())}`;
    webItem.target = '_blank';
    webItem.rel = 'noopener';
    webItem.textContent = t('🔍 Buscar "{query}" na web', { query: query.trim() });
    webItem.addEventListener('click', () => {
      setTimeout(() => {
        input.value = '';
        results.hidden = true;
        input.blur();
      }, 0);
    });
    results.appendChild(webItem);

    results.hidden = false;
  }

  input.addEventListener('input', () => renderResults(input.value));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      input.value = '';
      results.hidden = true;
      input.blur();
    }
    if (e.key === 'Enter') {
      // Enter vai direto pro primeiro resultado (app local, se tiver um; senão web)
      const first = results.querySelector('.search-item');
      if (first) first.click();
    }
  });
  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target)) results.hidden = true;
  });

  wrap.appendChild(input);
  wrap.appendChild(results);
  return wrap;
}

// Tema manual (sol/lua) — sobrepõe o automático do sistema, guardado no navegador.
function applyStoredTheme() {
  const saved = localStorage.getItem('theme');
  if (saved === 'light' || saved === 'dark') {
    document.documentElement.setAttribute('data-theme', saved);
  }
}

// Tema visual: 'modern' (iOS, padrão, claro/escuro) ou um tema clássico (sempre claro). Guardado no navegador.
const THEMES = [
  { id: 'modern', name: t('Moderno (iOS)') },
  { id: 'win31', name: 'Windows 3.11' },
  { id: 'win95', name: 'Windows 95' },
  { id: 'macos', name: t('Mac OS clássico') },
  { id: 'xp', name: 'Windows XP' },
  { id: 'geocities', name: t('Site anos 90') },
];

const PALETTES = [
  { id: 'neon', name: t('Neon (padrão)') },
  { id: 'pastel', name: 'Pastel' },
  { id: 'azul', name: t('Azul e amarelo') },
  { id: 'rosa', name: t('Rosa-choque') },
  { id: 'noite', name: t('Noite (verde)') },
];

function currentPalette() {
  const saved = localStorage.getItem('palette');
  return PALETTES.some((p) => p.id === saved) ? saved : 'neon';
}

function setPalette(id) {
  if (id === 'neon') {
    localStorage.removeItem('palette');
    document.documentElement.removeAttribute('data-palette');
  } else {
    localStorage.setItem('palette', id);
    document.documentElement.setAttribute('data-palette', id);
  }
}

// Espaço e altura das células do grid por tema (os clássicos têm bordas grossas e pedem mais folga).
const THEME_GRID = {
  modern: { cellHeight: 82, margin: 6 },
  win31: { cellHeight: 84, margin: 4 },
  win95: { cellHeight: 92, margin: 10 },
  macos: { cellHeight: 86, margin: 5 },
  xp: { cellHeight: 88, margin: 6 },
  geocities: { cellHeight: 92, margin: 8 },
};

function currentStyle() {
  const saved = localStorage.getItem('style');
  return THEMES.some((t) => t.id === saved) ? saved : 'modern';
}

function setStyle(style) {
  if (style === 'modern') {
    localStorage.removeItem('style');
    document.documentElement.removeAttribute('data-style');
  } else {
    localStorage.setItem('style', style);
    document.documentElement.setAttribute('data-style', style);
  }
  applySettings(); // --surface mudou, recalcula as cores com alpha
  render(); // ícones com variante clara/escura dependem do tema efetivo (ver resolveIcon)
}

function currentEffectiveTheme() {
  if (currentStyle() !== 'modern') return 'light';
  const saved = localStorage.getItem('theme');
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

const SUN_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.5M12 19v2.5M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2.5 12H5M19 12h2.5M4.2 19.8L6 18M18 6l1.8-1.8"/></svg>';
const MOON_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z"/></svg>';

function buildThemeToggle() {
  const btn = document.createElement('button');
  btn.className = 'theme-toggle';
  btn.type = 'button';
  btn.title = t('Alternar tema claro/escuro');

  function refresh() {
    btn.innerHTML = currentEffectiveTheme() === 'dark' ? SUN_ICON : MOON_ICON;
  }
  refresh();

  btn.addEventListener('click', () => {
    const next = currentEffectiveTheme() === 'dark' ? 'light' : 'dark';
    localStorage.setItem('theme', next);
    document.documentElement.setAttribute('data-theme', next);
    applySettings(); // --surface mudou, recalcula as cores com alpha
    refresh();
    render(); // alguns ícones têm variante clara/escura própria (ver resolveIcon)
  });

  return btn;
}

// Imagem de fundo (opções fixas, curadas — não é upload livre).
const BACKGROUND_OPTIONS = [
  { id: 'city', label: t('Cidade') },
  { id: 'wet-leaf', label: t('Folha molhada') },
  { id: 'tilt-shift', label: 'Tilt-shift' },
  { id: 'rain-glass', label: t('Vidro com chuva') },
  { id: 'apollo11', label: 'Apollo 11' },
  { id: 'earthrise', label: 'Earthrise' },
  { id: 'wet-window', label: t('Vidro molhado') },
];

function applyStoredBackground() {
  const saved = localStorage.getItem('background');
  if (saved) applyBackground(saved);
}

function applyBackground(id) {
  if (id) {
    document.body.style.backgroundImage = `url(/backgrounds/${id}.jpg)`;
    document.body.classList.add('has-background');
    document.body.dataset.bg = id;
  } else {
    document.body.style.backgroundImage = '';
    document.body.classList.remove('has-background');
    delete document.body.dataset.bg;
  }
}

// Grade de miniaturas embutida direto no painel de ajustes (não é mais um modal próprio).
function buildBackgroundPickerGrid() {
  const grid = document.createElement('div');
  grid.className = 'background-picker-grid';

  function refresh() {
    grid.innerHTML = '';
    const current = localStorage.getItem('background') || '';

    const noneItem = document.createElement('button');
    noneItem.type = 'button';
    noneItem.className = 'background-picker-item none-option' + (current === '' ? ' selected' : '');
    noneItem.textContent = t('Nenhuma');
    noneItem.addEventListener('click', () => {
      localStorage.removeItem('background');
      applyBackground(null);
      refresh();
    });
    grid.appendChild(noneItem);

    for (const opt of BACKGROUND_OPTIONS) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'background-picker-item' + (current === opt.id ? ' selected' : '');
      item.title = opt.label;
      const img = document.createElement('img');
      img.src = `/backgrounds/thumbs/${opt.id}.jpg`;
      item.appendChild(img);
      item.addEventListener('click', () => {
        localStorage.setItem('background', opt.id);
        applyBackground(opt.id);
        refresh();
      });
      grid.appendChild(item);
    }
  }
  refresh();

  return grid;
}

function buildDoneButton() {
  const btn = document.createElement('button');
  btn.id = 'done-button';
  btn.type = 'button';
  btn.className = 'done-button';
  btn.textContent = t('Concluir');
  btn.hidden = true;
  btn.addEventListener('click', exitEditMode);
  return btn;
}

const SETTINGS_ICON =
  '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 13a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V19a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 17.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 13a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>';

function buildSettingsButton() {
  const btn = document.createElement('button');
  btn.className = 'settings-button';
  btn.type = 'button';
  btn.innerHTML = SETTINGS_ICON;
  btn.title = t('Ajustes');
  btn.addEventListener('click', openSettingsPanel);
  return btn;
}

// Botão da tela do rack: só aparece para quem tem um data/rack.yaml.
async function showRackButton() {
  const { rack } = await fetch('/api/rack').then((r) => r.json()).catch(() => ({}));
  document.querySelector('.rack-button')?.remove();
  if (!rack) return;
  const link = document.createElement('a');
  link.className = 'rack-button';
  link.href = '/rack.html';
  link.title = t('Ver o rack');
  link.setAttribute('aria-label', t('Ver o rack'));
  link.innerHTML =
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M4 9h16M4 15h16M8 5.5h.01M8 12h.01M8 18.5h.01"/></svg>';
  document.body.appendChild(link);
}

function sliderRow(labelText, min, max, step, value, onInput) {
  const label = document.createElement('label');
  label.className = 'settings-row';
  const top = document.createElement('div');
  top.className = 'settings-row-label';
  top.textContent = labelText;
  const input = document.createElement('input');
  input.type = 'range';
  input.min = min;
  input.max = max;
  input.step = step;
  input.value = value;
  input.addEventListener('input', () => onInput(Number(input.value)));
  label.appendChild(top);
  label.appendChild(input);
  return label;
}

function stepperRow(labelText, min, max, value, onChange) {
  const row = document.createElement('div');
  row.className = 'settings-row settings-stepper';
  const top = document.createElement('div');
  top.className = 'settings-row-label';
  top.textContent = labelText;

  const controls = document.createElement('div');
  controls.className = 'stepper-controls';
  const minusBtn = document.createElement('button');
  minusBtn.type = 'button';
  minusBtn.textContent = '−';
  const valueSpan = document.createElement('span');
  valueSpan.textContent = value;
  const plusBtn = document.createElement('button');
  plusBtn.type = 'button';
  plusBtn.textContent = '+';

  let current = value;
  function update(v) {
    current = Math.max(min, Math.min(max, v));
    valueSpan.textContent = current;
    onChange(current);
  }
  minusBtn.addEventListener('click', () => update(current - 1));
  plusBtn.addEventListener('click', () => update(current + 1));

  controls.appendChild(minusBtn);
  controls.appendChild(valueSpan);
  controls.appendChild(plusBtn);
  row.appendChild(top);
  row.appendChild(controls);
  return row;
}

// Lista as categorias com renomear, reordenar e excluir (só vazia), mais o campo de nova categoria.
function buildCategoryManager() {
  const wrap = document.createElement('div');

  const label = document.createElement('div');
  label.className = 'settings-section-label';
  label.textContent = t('Categorias');
  wrap.appendChild(label);

  const list = document.createElement('div');
  list.className = 'category-list';
  wrap.appendChild(list);

  const errorEl = document.createElement('p');
  errorEl.className = 'form-error';
  errorEl.hidden = true;
  wrap.appendChild(errorEl);

  const addRow = document.createElement('div');
  addRow.className = 'category-add-row';
  const addInput = document.createElement('input');
  addInput.type = 'text';
  addInput.placeholder = t('Nova categoria');
  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.textContent = t('Criar');
  addRow.appendChild(addInput);
  addRow.appendChild(addBtn);
  wrap.appendChild(addRow);

  const resetRow = document.createElement('div');
  resetRow.className = 'category-add-row window-only';
  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.textContent = t('Reabrir janelas e restaurar ordem');
  resetBtn.addEventListener('click', resetWindows);
  resetRow.appendChild(resetBtn);
  wrap.appendChild(resetRow);

  async function call(url, method, body) {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    }).catch(() => null);
    const error = await requestError(res);
    errorEl.textContent = error || '';
    errorEl.hidden = !error;
    if (error) return false;
    await render();
    refreshList();
    return true;
  }

  function iconButton(text, title, onClick, disabled) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = text;
    btn.title = title;
    btn.disabled = !!disabled;
    btn.addEventListener('click', onClick);
    return btn;
  }

  function refreshList() {
    list.innerHTML = '';
    const sorted = [...categoriesCache].sort((a, b) => a.order - b.order);
    sorted.forEach((cat, i) => {
      const count = allApps.filter((a) => a.category === cat.id).length;
      const row = document.createElement('div');
      row.className = 'category-row';

      const name = document.createElement('span');
      name.className = 'category-row-name';
      name.textContent = cat.name;
      const badge = document.createElement('span');
      badge.className = 'category-row-count';
      badge.textContent = count;

      const move = (delta) => {
        const ids = sorted.map((c) => c.id);
        [ids[i], ids[i + delta]] = [ids[i + delta], ids[i]];
        call('/api/categories/reorder', 'POST', { ids });
      };

      function startRename() {
        const input = document.createElement('input');
        input.type = 'text';
        input.value = cat.name;
        input.className = 'category-row-name';
        name.replaceWith(input);
        input.focus();
        input.select();
        let done = false;
        const finish = async (save) => {
          if (done) return;
          done = true;
          const value = input.value.trim();
          if (save && value && value !== cat.name) await call(`/api/categories/${cat.id}`, 'PUT', { name: value });
          else refreshList();
        };
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') finish(true);
          if (e.key === 'Escape') finish(false);
        });
        input.addEventListener('blur', () => finish(true));
      }

      row.appendChild(name);
      row.appendChild(badge);
      row.appendChild(iconButton('↑', t('Subir'), () => move(-1), i === 0));
      row.appendChild(iconButton('↓', t('Descer'), () => move(1), i === sorted.length - 1));
      row.appendChild(iconButton('✎', t('Renomear'), startRename));
      row.appendChild(
        iconButton(
          '✕',
          count ? t('Só dá pra excluir categoria vazia') : t('Excluir categoria'),
          async () => {
            const ok = await showConfirm(t('Excluir a categoria "{name}"?', { name: cat.name }));
            if (ok) call(`/api/categories/${cat.id}`, 'DELETE');
          },
          count > 0
        )
      );
      list.appendChild(row);
    });
  }

  async function create() {
    const value = addInput.value.trim();
    if (!value) return;
    if (await call('/api/categories', 'POST', { name: value })) addInput.value = '';
  }
  addBtn.addEventListener('click', create);
  addInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      create();
    }
  });

  refreshList();
  return wrap;
}

function openSettingsPanel() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });

  const modal = document.createElement('div');
  modal.className = 'modal settings-modal';

  const title = document.createElement('h3');
  title.textContent = t('Ajustes');
  modal.appendChild(title);

  // Tema visual
  const themeLabel = document.createElement('label');
  themeLabel.className = 'settings-row';
  const themeTop = document.createElement('div');
  themeTop.className = 'settings-row-label';
  themeTop.textContent = t('Tema');
  const themeSelect = document.createElement('select');
  themeSelect.className = 'theme-select';
  for (const theme of THEMES) {
    const opt = document.createElement('option');
    opt.value = theme.id;
    opt.textContent = theme.name;
    if (currentStyle() === theme.id) opt.selected = true;
    themeSelect.appendChild(opt);
  }
  themeSelect.addEventListener('change', () => {
    overlay.remove(); // fecha os Ajustes pra pessoa ver o resultado
    setStyle(themeSelect.value);
  });
  themeLabel.appendChild(themeTop);
  themeLabel.appendChild(themeSelect);
  modal.appendChild(themeLabel);

  // Idioma — recarrega a página pra redesenhar tudo (inclusive barra de tarefas e clima)
  const langLabel = document.createElement('label');
  langLabel.className = 'settings-row';
  const langTop = document.createElement('div');
  langTop.className = 'settings-row-label';
  langTop.textContent = t('Idioma');
  const langSelect = document.createElement('select');
  langSelect.className = 'theme-select';
  for (const [value, label] of [['auto', t('Automático')], ['pt', 'Português'], ['en', 'English']]) {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    if (languageChoice() === value) opt.selected = true;
    langSelect.appendChild(opt);
  }
  langSelect.addEventListener('change', () => {
    localStorage.setItem('language', langSelect.value);
    location.reload();
  });
  langLabel.appendChild(langTop);
  langLabel.appendChild(langSelect);
  modal.appendChild(langLabel);

  // Paleta de cores (só aparece no tema anos 90)
  const paletteLabel = document.createElement('label');
  paletteLabel.className = 'settings-row geocities-only';
  const paletteTop = document.createElement('div');
  paletteTop.className = 'settings-row-label';
  paletteTop.textContent = t('Paleta de cores');
  const paletteSelect = document.createElement('select');
  paletteSelect.className = 'theme-select';
  for (const palette of PALETTES) {
    const opt = document.createElement('option');
    opt.value = palette.id;
    opt.textContent = palette.name;
    if (currentPalette() === palette.id) opt.selected = true;
    paletteSelect.appendChild(opt);
  }
  paletteSelect.addEventListener('change', () => setPalette(paletteSelect.value));
  paletteLabel.appendChild(paletteTop);
  paletteLabel.appendChild(paletteSelect);
  modal.appendChild(paletteLabel);

  // Adicionar app
  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'settings-add-app';
  addBtn.innerHTML = `<span>+</span> ${t('Adicionar app')}`;
  addBtn.addEventListener('click', () => {
    overlay.remove();
    openAppForm('create');
  });
  modal.appendChild(addBtn);

  modal.appendChild(buildCategoryManager());

  // Fundo, opacidade e fonte só se aplicam ao estilo moderno (o clássico tem visual fixo)
  const modernOnly = document.createElement('div');
  modernOnly.className = 'modern-only';

  // Imagem de fundo
  const bgLabel = document.createElement('div');
  bgLabel.className = 'settings-section-label';
  bgLabel.textContent = t('Imagem de fundo');
  modernOnly.appendChild(bgLabel);
  modernOnly.appendChild(buildBackgroundPickerGrid());

  // Opacidade
  const opacityLabel = document.createElement('div');
  opacityLabel.className = 'settings-section-label';
  opacityLabel.textContent = t('Opacidade');
  modernOnly.appendChild(opacityLabel);

  modernOnly.appendChild(
    sliderRow(t('Cabeçalho (com foto)'), 0, 1, 0.05, settings.headerOpacity, (v) => {
      settings.headerOpacity = v;
      applySettings();
      saveSettings();
    })
  );
  modernOnly.appendChild(
    sliderRow(t('Categorias'), 0, 1, 0.05, settings.categoryOpacity, (v) => {
      settings.categoryOpacity = v;
      applySettings();
      saveSettings();
    })
  );
  modernOnly.appendChild(
    sliderRow(t('Ícones (cards)'), 0.2, 1, 0.05, settings.tileOpacity, (v) => {
      settings.tileOpacity = v;
      applySettings();
      saveSettings();
    })
  );

  // Texto
  const textLabel = document.createElement('div');
  textLabel.className = 'settings-section-label';
  textLabel.textContent = t('Texto');
  modernOnly.appendChild(textLabel);

  const fontRow = document.createElement('label');
  fontRow.className = 'settings-row';
  const fontTop = document.createElement('div');
  fontTop.className = 'settings-row-label';
  fontTop.textContent = t('Fonte');
  const fontSelect = document.createElement('select');
  const fontChoices = [
    ['system', t('Padrão (sistema)')],
    ['rounded', t('Arredondada')],
    ['serif', t('Serifada')],
    ['mono', t('Monoespaçada')],
  ];
  for (const [value, label] of fontChoices) {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    if (settings.fontFamily === value) opt.selected = true;
    fontSelect.appendChild(opt);
  }
  fontSelect.addEventListener('change', () => {
    settings.fontFamily = fontSelect.value;
    applySettings();
    saveSettings();
  });
  fontRow.appendChild(fontTop);
  fontRow.appendChild(fontSelect);
  modernOnly.appendChild(fontRow);

  modernOnly.appendChild(
    sliderRow(t('Tamanho do texto'), 0.8, 1.4, 0.05, settings.fontScale, (v) => {
      settings.fontScale = v;
      applySettings();
      saveSettings();
    })
  );

  modal.appendChild(modernOnly);

  // Clima
  const weatherLabel = document.createElement('div');
  weatherLabel.className = 'settings-section-label';
  weatherLabel.textContent = t('Clima');
  modal.appendChild(weatherLabel);

  const weatherRow = document.createElement('label');
  weatherRow.className = 'settings-row';
  const weatherTop = document.createElement('div');
  weatherTop.className = 'settings-row-label';
  weatherTop.textContent = t('Cidade');
  const weatherInputRow = document.createElement('div');
  weatherInputRow.className = 'settings-city-row';
  const cityInput = document.createElement('input');
  cityInput.type = 'text';
  cityInput.value = settings.weatherCity;
  cityInput.placeholder = t('Ex: Belo Horizonte');
  const cityApplyBtn = document.createElement('button');
  cityApplyBtn.type = 'button';
  cityApplyBtn.textContent = t('Aplicar');
  const cityStatus = document.createElement('div');
  cityStatus.className = 'settings-city-status';

  cityApplyBtn.addEventListener('click', async () => {
    const query = cityInput.value.trim();
    if (!query) return;
    cityStatus.textContent = t('Buscando…');
    try {
      const res = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=${LANG}&format=json`
      );
      const data = await res.json();
      const place = data.results?.[0];
      if (!place) {
        cityStatus.textContent = t('Cidade não encontrada.');
        return;
      }
      settings.weatherLat = place.latitude;
      settings.weatherLon = place.longitude;
      settings.weatherCity = `${place.name}, ${place.admin1 || place.country}`;
      saveSettings();
      cityStatus.textContent = `✓ ${settings.weatherCity}`;
      render();
    } catch (err) {
      cityStatus.textContent = t('Falha ao buscar — tenta de novo.');
    }
  });

  weatherInputRow.appendChild(cityInput);
  weatherInputRow.appendChild(cityApplyBtn);
  weatherRow.appendChild(weatherTop);
  weatherRow.appendChild(weatherInputRow);
  weatherRow.appendChild(cityStatus);
  modal.appendChild(weatherRow);

  // Layout do grid
  const layoutLabel = document.createElement('div');
  layoutLabel.className = 'settings-section-label';
  layoutLabel.textContent = 'Grid';
  modal.appendChild(layoutLabel);

  const baseCols = getBaseColumnCount();
  modal.appendChild(
    stepperRow(t('Colunas de categorias'), 1, 6, baseCols + settings.columnOffset, (v) => {
      settings.columnOffset = v - baseCols;
      saveSettings();
      render();
    })
  );
  modal.appendChild(
    stepperRow(t('Ícones por linha'), 2, 6, settings.tileColumns, (v) => {
      settings.tileColumns = v;
      saveSettings();
      render();
    })
  );

  // Blog e redes do autor
  const author = document.createElement('div');
  author.className = 'settings-author';
  for (const [label, href, icon] of [
    ['Chicletes para o Cérebro', 'https://chicletes.jaymebc.com/', null],
    ['X', 'https://x.com/ChicleCerebro', '/icons/x.svg'],
    ['Instagram', 'https://www.instagram.com/chiclecerebro/', '/logo-instagram.svg'],
    ['GitHub', 'https://github.com/jaymebc', '/icons/github.svg'],
  ]) {
    const link = document.createElement('a');
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener';
    if (icon) {
      // o logo vira máscara, pintada com a cor do texto de cada tema
      const logo = document.createElement('span');
      logo.style.setProperty('--logo', `url(${icon})`);
      link.appendChild(logo);
      // só o símbolo na tela; o nome fica na dica e para leitores de tela
      link.title = label;
      link.setAttribute('aria-label', label);
    } else {
      link.className = 'settings-author-blog';
      link.textContent = label;
    }
    author.appendChild(link);
  }
  modal.appendChild(author);

  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}

// Formulário único, reaproveitado tanto pra criar (botão "+") quanto pra editar
// (lápis no desktop / "Editar app" no menu de toque longo).
function openAppForm(mode, app) {
  closeAppForm();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'app-form-overlay';
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeAppForm();
  });

  const modal = document.createElement('div');
  modal.className = 'modal';

  const title = document.createElement('h3');
  title.textContent = mode === 'create' ? t('Novo app') : t('Editar app');
  modal.appendChild(title);

  const form = document.createElement('form');

  const nameInput = fieldInput(form, t('Nome'), app?.name || '');
  const descInput = fieldInput(form, t('Descrição'), app?.description || '');
  const hrefInput = fieldInput(form, 'URL', app?.href || '');
  const pingInput = fieldInput(form, t('Ping (endereço usado só pra checar se está no ar — deixe em branco pra usar a URL acima)'), app?.ping || '');

  // categoria
  const catLabel = document.createElement('label');
  catLabel.textContent = t('Categoria');
  const catSelect = document.createElement('select');
  for (const cat of categoriesCache) {
    const opt = document.createElement('option');
    opt.value = cat.id;
    opt.textContent = cat.name;
    if (app && app.category === cat.id) opt.selected = true;
    catSelect.appendChild(opt);
  }
  catLabel.appendChild(catSelect);
  form.appendChild(catLabel);

  // ícone
  let selectedIcon = app?.icon || null;
  const iconLabel = document.createElement('label');
  iconLabel.textContent = t('Ícone');
  const iconBtn = document.createElement('button');
  iconBtn.type = 'button';
  iconBtn.className = 'icon-picker-trigger';
  form.appendChild(iconLabel);
  form.appendChild(iconBtn);

  function refreshIconBtn() {
    iconBtn.innerHTML = '';
    if (selectedIcon) {
      const img = document.createElement('img');
      img.src = `/icons/${selectedIcon}`;
      iconBtn.appendChild(img);
    }
    const span = document.createElement('span');
    span.textContent = selectedIcon ? t('Trocar ícone') : t('Escolher ícone');
    iconBtn.appendChild(span);
  }
  refreshIconBtn();

  iconBtn.addEventListener('click', () => {
    openIconPicker((iconFile) => {
      selectedIcon = iconFile;
      refreshIconBtn();
    });
  });

  const errorEl = document.createElement('p');
  errorEl.className = 'form-error';
  errorEl.hidden = true;
  form.appendChild(errorEl);

  const actions = document.createElement('div');
  actions.className = 'modal-actions';

  if (mode === 'edit') {
    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'danger';
    deleteBtn.textContent = t('Excluir');
    deleteBtn.addEventListener('click', async () => {
      const ok = await showConfirm(t('Excluir "{name}"? Isso não pode ser desfeito.', { name: app.name }));
      if (!ok) return;
      const error = await requestError(await fetch(`/api/apps/${app.id}`, { method: 'DELETE' }).catch(() => null));
      if (error) {
        errorEl.textContent = error;
        errorEl.hidden = false;
        return;
      }
      closeAppForm();
      render();
    });
    actions.appendChild(deleteBtn);
  }

  const spacer = document.createElement('div');
  spacer.style.flex = '1';
  actions.appendChild(spacer);

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.textContent = t('Cancelar');
  cancelBtn.addEventListener('click', closeAppForm);

  const saveBtn = document.createElement('button');
  saveBtn.type = 'submit';
  saveBtn.className = 'primary';
  saveBtn.textContent = t('Salvar');

  actions.appendChild(cancelBtn);
  actions.appendChild(saveBtn);
  form.appendChild(actions);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      name: nameInput.value.trim(),
      description: descInput.value.trim(),
      href: hrefInput.value.trim(),
      ping: pingInput.value.trim() || null,
      icon: selectedIcon,
      category: catSelect.value,
    };
    if (!payload.name || !payload.category) return;

    const res = await (mode === 'create'
      ? fetch('/api/apps', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      : fetch(`/api/apps/${app.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
    ).catch(() => null);
    const error = await requestError(res);
    if (error) {
      errorEl.textContent = error;
      errorEl.hidden = false;
      return;
    }
    closeAppForm();
    render();
  });

  modal.appendChild(form);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}

// Devolve null se a resposta foi ok, senão uma mensagem pra mostrar no formulário.
async function requestError(res) {
  if (!res) return t('Sem resposta do servidor. Confira a conexão e tente de novo.');
  if (res.ok) return null;
  const body = await res.json().catch(() => ({}));
  return body.error ? t(body.error) : t('Erro {status} ao salvar.', { status: res.status });
}

function fieldInput(form, labelText, value) {
  const label = document.createElement('label');
  label.textContent = labelText;
  const input = document.createElement('input');
  input.type = 'text';
  input.value = value;
  label.appendChild(input);
  form.appendChild(label);
  return input;
}

// Confirmação própria do app (não usa window.confirm — não é confiável em todo navegador/contexto).
function showConfirm(message) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.style.zIndex = '60';

    const box = document.createElement('div');
    box.className = 'modal confirm-modal';

    const p = document.createElement('p');
    p.textContent = message;
    box.appendChild(p);

    const actions = document.createElement('div');
    actions.className = 'modal-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = t('Cancelar');

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'danger';
    confirmBtn.textContent = t('Excluir');

    function finish(result) {
      overlay.remove();
      resolve(result);
    }
    cancelBtn.addEventListener('click', () => finish(false));
    confirmBtn.addEventListener('click', () => finish(true));
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) finish(false);
    });

    actions.appendChild(cancelBtn);
    actions.appendChild(confirmBtn);
    box.appendChild(actions);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
  });
}

function closeAppForm() {
  document.getElementById('app-form-overlay')?.remove();
  document.getElementById('icon-picker-overlay')?.remove();
}

let iconListCache = null;

async function openIconPicker(onSelect) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'icon-picker-overlay';
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });

  const modal = document.createElement('div');
  modal.className = 'modal icon-picker-modal';

  const search = document.createElement('input');
  search.type = 'text';
  search.placeholder = t('Buscar ícone…');
  modal.appendChild(search);

  // Enviar um ícone próprio (Mac, iPhone ou iPad)
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'image/png,image/jpeg,image/webp';
  fileInput.hidden = true;
  const uploadBtn = document.createElement('button');
  uploadBtn.type = 'button';
  uploadBtn.className = 'icon-picker-trigger icon-upload';
  uploadBtn.textContent = t('Enviar ícone');
  const uploadError = document.createElement('p');
  uploadError.className = 'form-error';
  uploadError.hidden = true;
  uploadBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    uploadError.hidden = true;
    uploadBtn.disabled = true;
    const name = file.name.replace(/\.[^.]*$/, '');
    const res = await fetch(`/api/icons?name=${encodeURIComponent(name)}`, {
      method: 'POST',
      headers: { 'Content-Type': file.type },
      body: file,
    }).catch(() => null);
    const error = res?.status === 413 ? t('A imagem passa de 10 MB.') : await requestError(res);
    uploadBtn.disabled = false;
    fileInput.value = '';
    if (error) {
      uploadError.textContent = error;
      uploadError.hidden = false;
      return;
    }
    iconListCache = null; // a lista mudou
    onSelect((await res.json()).file);
    overlay.remove();
  });
  modal.appendChild(uploadBtn);
  modal.appendChild(fileInput);
  modal.appendChild(uploadError);

  const grid = document.createElement('div');
  grid.className = 'icon-picker-grid';
  modal.appendChild(grid);

  if (!iconListCache) {
    const res = await fetch('/api/icons');
    iconListCache = await res.json();
  }

  function renderResults(query) {
    grid.innerHTML = '';
    if (!query || query.length < 2) {
      const hint = document.createElement('p');
      hint.className = 'icon-picker-hint';
      hint.textContent = t('Digite pelo menos 2 letras pra buscar entre os {count} ícones.', { count: iconListCache.length });
      grid.appendChild(hint);
      return;
    }
    const q = query.toLowerCase();
    const matches = iconListCache.filter((f) => f.toLowerCase().includes(q)).slice(0, 80);
    for (const file of matches) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'icon-picker-item';
      const img = document.createElement('img');
      img.src = `/icons/${file}`;
      img.loading = 'lazy';
      btn.appendChild(img);
      btn.title = file;
      btn.addEventListener('click', () => {
        onSelect(file);
        overlay.remove();
      });
      grid.appendChild(btn);
    }
  }

  search.addEventListener('input', () => renderResults(search.value));
  renderResults('');

  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  search.focus();
}

// Número "automático" de colunas pro tamanho de tela atual (sem o ajuste manual).
function getBaseColumnCount() {
  const w = window.innerWidth;
  if (w < 620) return 1;
  if (w < 1000) return 2;
  return 3;
}

// Quantas colunas de categoria cabem na tela — o automático, ajustado pelo
// "Colunas de categorias" do painel de ajustes (columnOffset).
function getColumnCount() {
  return Math.max(1, Math.min(6, getBaseColumnCount() + settings.columnOffset));
}

// ---- Janelas dos temas clássicos: fechar, minimizar e reordenar. Tudo fica só neste dispositivo
// (localStorage); nada disso mexe no config.yaml. No tema moderno essas opções não existem. ----
function loadJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

let windowState = (() => {
  const saved = loadJson('windowState', {});
  return { closed: saved.closed || [], collapsed: saved.collapsed || [] };
})();

function saveWindowState() {
  localStorage.setItem('windowState', JSON.stringify(windowState));
}

// Posição das janelas: guardamos em quais colunas e em que ordem elas estão (por quantidade de
// colunas, já que o iPad girado tem mais colunas que em pé). Fechar/minimizar/arrastar "congelam"
// a disposição atual; sem isso, as janelas se distribuem sozinhas pela coluna mais vazia.
function snapshotColumns() {
  const columnEls = [...document.querySelectorAll('.categories-column')];
  if (columnEls.length === 0) return null;
  const cols = columnEls.map((col) =>
    [...col.children].filter((el) => el.classList.contains('category')).map((el) => el.dataset.categoryId)
  );
  // janelas fechadas não estão na tela, mas continuam com o lugar que tinham
  const previous = loadJson('windowColumns', {})[columnEls.length] || [];
  const onScreen = new Set(cols.flat());
  previous.forEach((ids, colIndex) => {
    ids.forEach((id, pos) => {
      if (!onScreen.has(id) && cols[colIndex]) cols[colIndex].splice(Math.min(pos, cols[colIndex].length), 0, id);
    });
  });
  return cols;
}

function saveColumns(cols) {
  const all = loadJson('windowColumns', {});
  all[cols.length] = cols;
  localStorage.setItem('windowColumns', JSON.stringify(all));
}

function toggleWindowFlag(flag, id) {
  if (currentStyle() !== 'modern') {
    const cols = snapshotColumns();
    if (cols) saveColumns(cols);
  }
  const list = windowState[flag];
  const index = list.indexOf(id);
  if (index === -1) list.push(id);
  else list.splice(index, 1);
  saveWindowState();
  render();
}

function resetWindows() {
  windowState = { closed: [], collapsed: [] };
  saveWindowState();
  localStorage.removeItem('windowColumns');
  localStorage.removeItem('windowOrder');
  render();
}

function orderedCategories(categories) {
  return [...categories].sort((a, b) => a.order - b.order);
}

function windowButton(kind, title, onClick) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `win-btn win-${kind}`;
  btn.title = title;
  btn.setAttribute('aria-label', title);
  btn.addEventListener('pointerdown', (e) => e.stopPropagation());
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
  return btn;
}

// Arrastar a janela pela barra de título (mouse ou toque). Ao soltar, ela fica na coluna e na
// posição indicadas pela barra vermelha, mesmo se o dedo estiver num espaço vazio da coluna.
function enableWindowDrag(label, section, categoryId) {
  label.addEventListener('pointerdown', (down) => {
    if (down.target.closest('.win-btn')) return;
    if (down.pointerType === 'mouse' && down.button !== 0) return;

    const startX = down.clientX;
    const startY = down.clientY;
    let dragging = false;
    let ghost = null;
    let indicator = null;
    let drop = null;
    let offsetX = 0;
    let offsetY = 0;
    label.setPointerCapture(down.pointerId);

    // no iPad, impede a página de rolar (e o Safari de cancelar o gesto) enquanto arrasta
    const blockScroll = (e) => {
      if (dragging) e.preventDefault();
    };
    label.addEventListener('touchmove', blockScroll, { passive: false });

    function cleanup() {
      label.removeEventListener('pointermove', move);
      label.removeEventListener('pointerup', up);
      label.removeEventListener('pointercancel', cleanup);
      label.removeEventListener('touchmove', blockScroll);
      ghost?.remove();
      indicator?.remove();
      section.classList.remove('drag-source');
    }

    function move(ev) {
      if (!dragging) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 6) return;
        dragging = true;
        const rect = section.getBoundingClientRect();
        offsetX = startX - rect.left;
        offsetY = startY - rect.top;
        ghost = section.cloneNode(true);
        ghost.classList.add('drag-ghost');
        ghost.style.width = `${rect.width}px`;
        document.body.appendChild(ghost);
        indicator = document.createElement('div');
        indicator.className = 'drop-indicator';
        document.body.appendChild(indicator);
        section.classList.add('drag-source');
      }
      ghost.style.left = `${ev.clientX - offsetX}px`;
      ghost.style.top = `${ev.clientY - offsetY}px`;

      // coluna sob o dedo (ou a mais próxima, se estiver no espaço entre colunas)
      let col = null;
      let best = Infinity;
      for (const c of document.querySelectorAll('.categories-column')) {
        const r = c.getBoundingClientRect();
        const dist = ev.clientX < r.left ? r.left - ev.clientX : ev.clientX > r.right ? ev.clientX - r.right : 0;
        if (dist < best) {
          best = dist;
          col = c;
        }
      }
      if (!col) return;
      const sections = [...col.children].filter((el) => el.classList.contains('category') && el !== section);
      let index = sections.findIndex((s) => {
        const r = s.getBoundingClientRect();
        return ev.clientY < r.top + r.height / 2;
      });
      if (index === -1) index = sections.length;
      drop = { col, sections, index };

      const colRect = col.getBoundingClientRect();
      let y;
      if (index < sections.length) y = sections[index].getBoundingClientRect().top - 4;
      else if (sections.length > 0) y = sections[sections.length - 1].getBoundingClientRect().bottom + 2;
      else y = colRect.top;
      indicator.style.display = 'block';
      indicator.style.left = `${colRect.left}px`;
      indicator.style.width = `${colRect.width}px`;
      indicator.style.top = `${y}px`;
    }

    function up() {
      const place = drop;
      const wasDragging = dragging;
      cleanup();
      if (!wasDragging || !place) return;

      const cols = snapshotColumns();
      if (!cols) return;
      for (const ids of cols) {
        const i = ids.indexOf(categoryId);
        if (i !== -1) ids.splice(i, 1);
      }
      const colIndex = [...document.querySelectorAll('.categories-column')].indexOf(place.col);
      const target = cols[colIndex];
      const reference = place.sections[place.index];
      let at = reference ? target.indexOf(reference.dataset.categoryId) : target.length;
      if (at === -1) at = target.length;
      target.splice(at, 0, categoryId);
      saveColumns(cols);
      render();
    }

    label.addEventListener('pointermove', move);
    label.addEventListener('pointerup', up);
    label.addEventListener('pointercancel', cleanup);
  });
}

async function render() {
  const { categories, apps } = await loadDashboard();
  categoriesCache = categories;
  allApps = apps;
  grids.length = 0;
  for (const key of Object.keys(tileRefs)) delete tileRefs[key];
  const root = document.getElementById('app');
  root.innerHTML = '';
  root.appendChild(buildHeader());
  document.getElementById('done-button')?.remove();
  document.querySelector('.settings-button')?.remove();
  document.querySelector('.theme-toggle')?.remove();
  document.body.appendChild(buildDoneButton());
  document.body.appendChild(buildThemeToggle());
  document.body.appendChild(buildSettingsButton());
  showRackButton();
  ensureTaskbar();

  const categoriesEl = document.createElement('div');
  categoriesEl.className = 'categories';
  root.appendChild(categoriesEl);

  // Distribuição manual nas colunas (em vez do CSS columns) — a cada categoria,
  // entra na coluna que estiver com menos "peso" (linhas) até agora. Mais previsível
  // que o balanceamento automático do navegador, que desalinhava o início das colunas.
  const numColumns = getColumnCount();
  const columnEls = [];
  const columnWeights = [];
  for (let i = 0; i < numColumns; i++) {
    const col = document.createElement('div');
    col.className = 'categories-column';
    categoriesEl.appendChild(col);
    columnEls.push(col);
    columnWeights.push(0);
  }

  const windowMode = currentStyle() !== 'modern';
  const sorted = orderedCategories(categories);
  const closedCategories = [];

  // Nos temas clássicos, se a pessoa já arrumou as janelas, usa o lugar salvo (coluna e posição);
  // janelas sem lugar salvo (novas) vão por último, para a coluna mais vazia.
  const savedColumns = windowMode ? loadJson('windowColumns', {})[numColumns] : null;
  const savedSlot = new Map();
  savedColumns?.forEach((ids, col) =>
    ids.forEach((id, pos) => savedSlot.set(id, { col: Math.min(col, numColumns - 1), pos }))
  );

  const plan = [];
  for (const category of sorted) {
    const appsInCategory = apps.filter((a) => a.category === category.id);
    if (appsInCategory.length === 0) continue;
    if (windowMode && windowState.closed.includes(category.id)) {
      closedCategories.push(category);
      continue;
    }
    plan.push({ category, appsInCategory, slot: savedSlot.get(category.id) });
  }
  plan.sort((x, y) => (x.slot ? 0 : 1) - (y.slot ? 0 : 1) || (x.slot && y.slot ? x.slot.pos - y.slot.pos : 0));

  for (const { category, appsInCategory, slot } of plan) {
    const collapsed = windowMode && windowState.collapsed.includes(category.id);

    const section = document.createElement('section');
    section.className = 'category' + (collapsed ? ' collapsed' : '');
    section.dataset.categoryId = category.id;

    const label = document.createElement('h2');
    label.className = 'category-label';
    label.textContent = category.name;
    if (windowMode) {
      label.appendChild(windowButton('close', t('Fechar'), () => toggleWindowFlag('closed', category.id)));
      label.appendChild(
        windowButton('min', collapsed ? t('Restaurar') : t('Minimizar'), () => toggleWindowFlag('collapsed', category.id))
      );
      enableWindowDrag(label, section, category.id);
    }
    section.appendChild(label);

    const targetCol = slot ? slot.col : columnWeights.indexOf(Math.min(...columnWeights));
    columnEls[targetCol].appendChild(section);
    if (collapsed) {
      columnWeights[targetCol] += 1; // só a barra de título
      continue;
    }
    columnWeights[targetCol] += 1 + Math.ceil(appsInCategory.length / settings.tileColumns); // +1 pro cabeçalho

    const gridEl = document.createElement('div');
    gridEl.className = 'grid-stack';
    section.appendChild(gridEl);

    const grid = GridStack.init(
      {
        column: settings.tileColumns,
        cellHeight: THEME_GRID[currentStyle()].cellHeight,
        margin: THEME_GRID[currentStyle()].margin,
        float: false,
        animate: false, // ligada depois de posicionar os cards (abaixo), senão eles deslizam do canto a cada render
        // touch: sem resize por borda (impreciso no dedo) e sem arrastar fora do modo de edição
        resizable: { autoHide: true },
        disableResize: isTouchDevice,
        disableDrag: isTouchDevice,
      },
      gridEl
    );
    grids.push({ grid, categoryId: category.id });

    for (const app of appsInCategory) {
      const pos = app.layout[BREAKPOINT];
      const widgetEl = grid.addWidget({
        x: pos.x,
        y: pos.y,
        w: pos.w,
        h: pos.h,
        id: app.id,
      });
      const content = widgetEl.querySelector('.grid-stack-item-content');
      const tileEl = buildTile(app);
      content.appendChild(tileEl);
      tileRefs[app.id] = { grid, gridItemEl: widgetEl, app, tileEl };
    }

    grid.setAnimation(true, true); // arrastar/redimensionar continuam animados

    grid.on('change', () => {
      const positions = {};
      grid.engine.nodes.forEach((node) => {
        positions[node.id] = { x: node.x, y: node.y, w: node.w, h: node.h };
      });
      saveLayout(BREAKPOINT, positions);
    });
  }

  // Janelas fechadas viram ícones com o nome da categoria; um clique reabre.
  if (closedCategories.length > 0) {
    const shelf = document.createElement('div');
    shelf.className = 'closed-shelf';
    for (const category of closedCategories) {
      const icon = document.createElement('button');
      icon.type = 'button';
      icon.className = 'closed-icon';
      icon.title = t('Abrir "{name}"', { name: category.name });
      icon.innerHTML = '<span class="closed-glyph"></span><span class="closed-name"></span>';
      icon.lastChild.textContent = category.name;
      icon.addEventListener('click', () => toggleWindowFlag('closed', category.id));
      shelf.appendChild(icon);
    }
    root.appendChild(shelf);
  }

  applyStatus();
}

// Bolinha de status (verde/vermelha) — busca no nosso próprio backend, que faz o
// check periódico (ver backend/lib/status-checker.js). Não depende de nada externo.
// Último status recebido: cada redesenho cria cards novos, e sem isto as bolinhas sumiriam até a próxima consulta.
let lastStatus = {};

function applyStatus() {
  for (const [appId, info] of Object.entries(lastStatus)) {
    const ref = tileRefs[appId];
    if (!ref) continue;
    const dot = ref.tileEl.querySelector('.status-dot');
    if (!dot) continue;
    dot.hidden = false;
    dot.classList.toggle('up', info.up);
    dot.classList.toggle('down', !info.up);
  }
}

async function refreshStatus() {
  try {
    const res = await fetch('/api/status');
    lastStatus = await res.json();
    applyStatus();
  } catch (err) {
    console.error('Falha ao buscar status', err);
  }
}

render().then(refreshStatus);
setInterval(refreshStatus, 30 * 1000);

let lastColumnCount = getColumnCount();
let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const current = getColumnCount();
    if (current !== lastColumnCount) {
      lastColumnCount = current;
      render();
    }
  }, 200);
});
