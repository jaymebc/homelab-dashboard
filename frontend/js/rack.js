// Tela do rack. Tudo o que é desenhado vem de data/rack.yaml (via /api/rack).
const s = document.getElementById('r'), info = document.getElementById('info'), NS = 'http://www.w3.org/2000/svg';
function el(t, a, p) { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); (p || s).appendChild(e); return e; }
const R = (p, x, y, w, h, f, rx = 4, extra = {}) => el('rect', { x, y, width: w, height: h, fill: f, rx, ...extra }, p);
const C = (p, cx, cy, r, f, extra = {}) => el('circle', { cx, cy, r, fill: f, ...extra }, p);
function T(p, x, y, t, f = '#222', sz = 13, extra = {}) { const e = el('text', { x, y, fill: f, 'font-size': sz, 'text-anchor': 'middle', ...extra }, p); e.textContent = t; return e; }
const P = (p, d, stroke, w, extra = {}) => el('path', { d, fill: 'none', stroke, 'stroke-width': w, 'stroke-linecap': 'round', ...extra }, p);

const G = {};
let cabos;
function item(key, texto, links, draw, parent) {
  const g = el('g', { tabindex: 0, 'aria-label': texto }, parent);
  draw(g); G[key] = g;
  const on = () => {
    limpar(); info.textContent = texto; s.classList.add('foco');
    [key, ...links].forEach((k) => {
      const e = G[k]; if (!e) return;
      if (e.classList.contains('cabo')) { e.classList.add('on'); return; }
      const b = e.getBBox();
      el('rect', { x: b.x - 4, y: b.y - 4, width: b.width + 8, height: b.height + 8, fill: 'none', stroke: '#ffd23f', 'stroke-width': 4, rx: 6, class: 'marca', 'pointer-events': 'none' });
    });
  };
  g.addEventListener('mouseenter', on); g.addEventListener('focus', on);
  g.addEventListener('click', (e) => { e.stopPropagation(); fixo = on; on(); });
  g.addEventListener('mouseleave', () => (fixo ? fixo() : limpar()));
  return g;
}
let fixo = null;
s.addEventListener('click', () => { fixo = null; limpar(); });
function limpar() {
  s.querySelectorAll('.marca').forEach((e) => e.remove());
  s.querySelectorAll('.cabo.on').forEach((e) => e.classList.remove('on'));
  s.classList.remove('foco');
}

const jack = (g, x, y, w, h) => { R(g, x, y, w, h, '#b7bbc1', 2); R(g, x + 3, y + 3, w - 6, h - 6, '#14151a', 1); R(g, x + 9, y + h - 8, w - 18, 4, '#c8a64b', 0); };
// caminho em ângulos retos com os cantos arredondados
function rota(pts, r = 14) {
  let d = `M${pts[0]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
    const perto = (o) => { const dx = o[0] - b[0], dy = o[1] - b[1], l = Math.hypot(dx, dy) || 1, k = Math.min(r, l / 2) / l; return [b[0] + dx * k, b[1] + dy * k]; };
    d += `L${perto(a)}Q${b} ${perto(c)}`;
  }
  return d + `L${pts[pts.length - 1]}`;
}

// Formas dos aparelhos de prateleira: [desenho, esquerda, largura, base] nas coordenadas originais.
const FORMAS = {
  sbc: [(g, label) => {
  R(g, 330, 1024, 230, 17, '#101114', 3); R(g, 385, 1031, 40, 6, '#e8701a', 2);
  R(g, 350, 968, 190, 58, 'url(#preto)', 10, { stroke: '#4b4f56', 'stroke-width': 2 }); R(g, 358, 972, 174, 13, '#4a4e55', 5);
  C(g, 500, 1008, 5, '#7CFC00', { class: 'pisca' }); T(g, 425, 1012, label, '#ddd', 16);
  }, 330, 230, 1041],
  gamepad: [(g, label) => {
  el('path', { d: 'M815 985Q815 955 845 950H1085Q1110 955 1110 985L1100 1028Q1095 1040 1075 1040H850Q830 1040 825 1028Z', fill: 'url(#claro)' }, g);
  el('path', { d: 'M832 955Q845 918 885 918H1040Q1085 918 1095 955Z', fill: '#d7dae0', stroke: '#9298a1' }, g);
  P(g, 'M855 938h28M869 924v28', '#2b2d33', 10);
  for (const x of [918, 1002]) { C(g, x, 940, 19, '#c3c7ce'); C(g, x, 935, 13, '#33363d'); }
  for (const [x, y] of [[1050, 926], [1036, 938], [1064, 938], [1050, 950]]) C(g, x, y, 6, '#2b2d33');
    T(g, 962, 1012, label, '#222', 14);
  }, 815, 295, 1040],
  modem: [(g, label) => {
  R(g, 1062, 828, 100, 212, 'url(#preto)', 12, { stroke: '#4b4f56', 'stroke-width': 2 });
  T(g, 1112, 852, label, '#fff', 15);
  ['TEL1', '5GHz', '2.4GHz', 'Online'].forEach((t, i) => { C(g, 1112, 878 + i * 38, 4, i === 3 ? '#39e75f' : '#555'); T(g, 1112, 898 + i * 38, t, '#ddd', 12); });
  }, 1062, 100, 1040],
  nas: [(g, label) => {
  R(g, 322, 1075, 428, 318, 'url(#preto)', 14, { stroke: '#4b4f56', 'stroke-width': 2 });
  R(g, 356, 1115, 325, 252, '#0b0c0e', 6);
  for (let i = 0; i < 5; i++) { const x = 368 + i * 62; R(g, x, 1128, 52, 228, 'url(#trilho)', 3); C(g, x + 26, 1308, 10, 'url(#alu)'); R(g, x + 24, 1336, 4, 14, '#777', 1); }
  ['STATUS', 'DISK 1', 'DISK 2', 'DISK 3', 'DISK 4', 'DISK 5'].forEach((t, i) => { T(g, 710, 1138 + i * 27, t, '#aaa', 9); R(g, 732, 1131 + i * 27, 7, 9, '#39e75f', 2, i ? { class: 'pisca', style: `animation-delay:-${i * 0.23}s` } : {}); });
  R(g, 700, 1296, 18, 34, '#2a5fb0', 2);
  C(g, 716, 1360, 17, '#0e1730', { stroke: '#3b82f6', 'stroke-width': 3 }); T(g, 716, 1366, '⏻', '#7fb0ff', 16);
  T(g, 706, 1388, label, '#ddd', 12);
  }, 322, 428, 1393],
  disk: [(g, label) => {
  R(g, 758, 1140, 82, 252, 'url(#preto)', 14, { stroke: '#4b4f56', 'stroke-width': 2 });
  for (const [x, y] of [[793, 1195], [805, 1195], [793, 1207], [805, 1207]]) C(g, x, y, 4, '#fff');
  R(g, 783, 1232, 32, 145, '#e9e7df', 3);
  T(g, 804, 1305, label, '#333', 17, { transform: 'rotate(-90 799 1305)' });
  }, 758, 82, 1392],
  minipc: [(g, label) => {
  el('path', { d: 'M870 1268H1082L1100 1315H852Z', fill: '#6d7178' }, g);
  R(g, 852, 1310, 248, 82, 'url(#alu)', 12);
  C(g, 915, 1358, 9, '#eee', { stroke: '#666' }); C(g, 960, 1358, 6, '#222'); R(g, 986, 1354, 22, 8, '#222', 4); R(g, 1024, 1351, 34, 13, '#444', 2);
  T(g, 976, 1298, label, '#eee', 14);
  }, 852, 248, 1392],
  ups: [(g, label) => {
  R(g, 525, 1450, 575, 185, 'url(#preto)', 14);
  for (let y = 1500; y < 1570; y += 16) for (let x = 660; x < 800; x += 14) C(g, x, y, 3.5, '#090a0b');
  T(g, 940, 1540, label, '#777', 20);
  }, 525, 575, 1635],
  laptop: [(g, label) => {
  el('path', { d: 'M448 1610H995L1062 1748Q1066 1760 1050 1760H390Q374 1760 380 1748Z', fill: 'url(#preto)', stroke: '#5b5f66', 'stroke-width': 2 }, g);
  C(g, 720, 1665, 30, 'none', { stroke: '#b9bcc2', 'stroke-width': 3 }); T(g, 720, 1671, label, '#cfd2d6', 18);
  R(g, 376, 1758, 690, 46, 'url(#preto)', 18);
  R(g, 420, 1776, 600, 4, '#8d9198', 2);
  }, 376, 690, 1804],
  box: [(g, label) => { R(g, 0, -90, 200, 90, 'url(#preto)', 10, { stroke: '#4b4f56', 'stroke-width': 2 }); T(g, 100, -40, label, '#ddd', 16); }, 0, 200, 0],
};
const TOM = { blue: ['#1f7fd6', '#0c4a86'], red: ['#d6303c', '#7d131b'], black: ['#4a4e55', '#000'], yellow: ['#e0b522', '#7a6008'], white: ['#eceef0', '#8b8f95'] };

const ficha = document.getElementById('ficha');
let situacao = {}; // resposta de /api/status

function desenhar(rack) {
  const devices = rack.devices || {}, ports = rack.ports || {};
  const units = rack.units || 20, U = 93;
  const topo = (u) => 142 + (units - u) * U; // borda de cima da unidade u
  const base = topo(0);
  s.setAttribute('viewBox', `130 -50 1270 ${base + 98}`);
  document.title = rack.title || 'Rack';

  R(s, 160, -38, 1230, base + 72, '#0c0d0f', 24, { stroke: '#2c2e33', 'stroke-width': 6 });
  R(s, 225, -8, 1100, base + 12, '#08090a', 6);
  for (const x of [238, 1240]) {
    R(s, x, 142, 56, units * U, 'url(#trilho)', 3);
    for (let u = 0; u < units; u++) for (const d of [14, 45, 76]) R(s, x + 20, 142 + u * U + d - 7, 15, 15, '#050506', 2);
  }
  for (let u = 0; u <= units; u++) P(s, `M188 ${142 + u * U}H236`, '#55585f', 2);
  for (let u = 1; u <= units; u++) T(s, 210, topo(u) + 54, `${u}U`, '#9a9da4', 20);
  const parafuso = (g, x, y) => { C(g, x, y, 12, 'url(#alu)'); P(g, `M${x - 6} ${y}H${x + 6}M${x} ${y - 6}V${y + 6}`, '#555', 2.5); };

  if (rack.fans) {
    const g = el('g', {});
    for (const [x, w] of [[480, 230], [878, 242]]) {
      R(g, x, -18, w, 78, 'url(#preto)', 6);
      for (let i = 0; i < 9; i++) R(g, x + 16 + i * (w - 32) / 9, -4, 12, 50, '#050506', 6);
    }
    C(g, 775, 105, 24, '#111'); C(g, 775, 105, 17, '#1fb6c9');
  }

  // porta do switch N e porta do patch panel N
  const sw = rack.switch, pp = rack.patch, rt = rack.router;
  const nsw = sw?.ports || 0, npp = pp?.ports || 0;
  const passo = Math.min(31, 341 / Math.max(1, Math.ceil(nsw / 2) - 1));
  const yr = rt ? topo(rt.u) : 0, ys = sw ? topo(sw.u) : 0, yp = pp ? topo(pp.u) : 0;
  const swXY = (n) => [760 + Math.floor((n - 1) / 2) * passo, ys + (n % 2 ? 38 : 66)];
  const ppX = (n) => 320 + (n - 1) * (867 / Math.max(1, npp - 1));
  const temPatch = (n) => pp && n <= npp && ports[n]?.cable && !ports[n].direct;
  const descr = (n) => {
    const p = ports[n];
    if (!p?.name) return p?.speed ? (p.speed >= 1000 ? '1 Gbps' : '100 Mbps') : t('nenhum aparelho identificado');
    return p.name + (p.speed ? `, ${p.speed >= 1000 ? '1 Gbps' : `${p.speed} Mbps`}` : '');
  };
  const doAparelho = (id) => Object.keys(ports).filter((n) => ports[n].to === id).map(Number);
  const ligacoes = (id) => [
    ...doAparelho(id).flatMap((n) => ['s' + n, 'p' + n, 'c' + n]),
    ...(rt && id === rt.id ? ['cwan', 'cup'] : []),
    ...(rt?.wan?.to === id ? ['cwan'] : []),
  ];
  const nome = (id) => [devices[id]?.name || id, devices[id]?.ip].filter(Boolean).join(', ');
  const aparelho = (id, draw) => { const g = item(id, nome(id), ligacoes(id), draw); g.addEventListener('click', () => abrir(id)); return g; };

  if (rt) {
    aparelho(rt.id, (g) => {
      el('path', { d: `M305 ${yr + 95}H1238L1180 ${yr + 175}H362Z`, fill: 'url(#fundoChapa)' }, g);
      R(g, 270, yr, 1002, 96, 'url(#prata)', 4);
      R(g, 322, yr + 21, 48, 48, '#15153a', 6);
      for (let i = 0; i < 46; i++) C(g, 327 + (i * 37) % 38, yr + 26 + (i * 23) % 38, 1.6, i % 3 ? '#5b7cff' : '#b06bff');
      T(g, 345, yr + 86, rt.label || '', '#333', 13);
      R(g, 693, yr + 27, 227, 64, '#dfe1e4', 3, { stroke: '#8e9298', 'stroke-width': 2 });
      for (const x of [284, 1256]) { parafuso(g, x, yr + 15); parafuso(g, x, yr + 80); }
    });
    for (let i = 0; i < (rt.ports || 0); i++) item('u' + (i + 1), `${nome(rt.id)}: ${t('porta {n}', { n: i + 1 })}`, [], (g) => jack(g, 950 + Math.floor(i / 2) * 33, yr + 43 + (i % 2) * 27, 31, 25));
    if (rt.wan) item('u' + rt.wan.port, `${nome(rt.id)}: ${t('porta {n}', { n: rt.wan.port })} → ${nome(rt.wan.to)}`, [rt.wan.to, 'cwan'], (g) => { jack(g, 1108, yr + 65, 34, 28); T(g, 1125, yr + 60, rt.wan.port, '#333', 12); });
    if (rt.uplink) item('u' + rt.uplink.port, `${nome(rt.id)}: ${t('porta {n}', { n: rt.uplink.port })} → switch ${rt.uplink.switchPort}`, ['sfp', 'cup'], (g) => { R(g, 1152, yr + 63, 42, 30, '#9da1a8', 3); R(g, 1157, yr + 69, 32, 18, '#14151a', 2); T(g, 1173, yr + 60, rt.uplink.port, '#333', 12); });
  }

  if (sw) {
    aparelho(sw.id, (g) => {
      el('path', { d: `M305 ${ys + 90}H1234L1180 ${ys + 153}H362Z`, fill: 'url(#fundoChapa)' }, g);
      R(g, 270, ys, 998, 92, 'url(#prata)', 4);
      R(g, 320, ys + 21, 48, 48, '#15153a', 6);
      for (let i = 0; i < 46; i++) C(g, 325 + (i * 31) % 38, ys + 26 + (i * 17) % 38, 1.6, i % 3 ? '#5b7cff' : '#b06bff');
      T(g, 344, ys + 84, sw.label || '', '#333', 12);
      for (const x of [284, 1252]) { parafuso(g, x, ys + 15); parafuso(g, x, ys + 75); }
    });
    for (let n = 1; n <= nsw; n++) {
      const [x, y] = swXY(n), p = ports[n];
      const texto = `Switch ${n}${temPatch(n) ? ` → patch panel ${n}` : ''}: ${descr(n)}`;
      item('s' + n, texto, [...(temPatch(n) ? ['p' + n] : []), 'c' + n, ...(p?.to ? [p.to] : [])], (g) => {
        jack(g, x - 15, y, 30, 25);
        if (p?.cable) R(g, x - 8, y + 5, 16, 15, TOM[p.cable]?.[0] || '#4a4e55', 2);
        T(g, x + 5, n % 2 ? y - 2 : y + 33, n, '#333', 9);
      });
    }
    if (sw.sfp) item('sfp', `Switch ${sw.sfp} (SFP)`, ['cup', ...(rt?.uplink ? ['u' + rt.uplink.port] : [])], (g) => { R(g, 1150, ys + 44, 36, 26, '#9da1a8', 3); R(g, 1155, ys + 49, 26, 16, '#14151a', 2); });
  }

  if (pp) {
    item('pp', `Patch panel, ${npp}`, [], (g) => {
      R(g, 265, yp - 2, 985, 98, 'url(#preto)', 4);
      R(g, 290, yp + 100, 940, 12, '#2a2c31', 3);
      for (const x of [278, 1238]) { parafuso(g, x, yp + 12); parafuso(g, x, yp + 78); }
    });
    for (let n = 1; n <= npp; n++) {
      const x = ppX(n), p = ports[n], ok = temPatch(n);
      item('p' + n, `Patch panel ${n}${ok ? ` → switch ${n}: ${descr(n)}` : `: ${t('livre')}`}`, ok ? ['s' + n, 'c' + n, ...(p.to ? [p.to] : [])] : [], (g) => {
        R(g, x - 17, yp, 34, 28, '#f1efe8', 2);
        (p?.label || []).slice(0, 2).forEach((txt, i, a) => T(g, x, yp + (a.length > 1 ? 12 : 18) + i * 12, txt, '#111', 11, { 'font-weight': 600 }));
        jack(g, x - 16, yp + 30, 32, 36);
        if (ok) R(g, x - 10, yp + 35, 20, 24, TOM[p.cable]?.[0] || '#4a4e55', 3);
        T(g, x, yp + 86, n, '#eee', 13);
      });
    }
  }

  // prateleiras e aparelhos
  const caixas = {};
  for (const shelf of rack.shelves || []) {
    const y = topo(shelf.u || 0);
    const frente = (shelf.items || []).filter((i) => !i.behind), fundo = (shelf.items || []).filter((i) => i.behind);
    const tam = (i) => FORMAS[i.type] || FORMAS.box;
    const por = (i, x, baseY) => {
      const [draw, x0, w, y0] = tam(i);
      aparelho(i.id, (g) => draw(el('g', { transform: `translate(${x - x0} ${baseY - y0})` }, g), i.label || ''));
      caixas[i.id] = { x, w, y: baseY };
    };
    for (const i of fundo) por(i, 772 - tam(i)[2] / 2, y - 170);
    const total = frente.reduce((a, i) => a + tam(i)[2], 0);
    const vao = frente.length > 1 ? Math.min(90, (870 - total) / (frente.length - 1)) : 0;
    let x = 772 - (total + vao * (frente.length - 1)) / 2;
    for (const i of frente) { por(i, x, y); x += tam(i)[2] + vao; }
    R(s, 315, y, 915, 20, 'url(#preto)', 3, { stroke: '#4a4e55', 'stroke-width': 1.5 });
    for (let i = 345; i < 1190; i += 52) R(s, i, y + 8, 26, 4, '#050506', 2);
    for (const px of [292, 1253]) { R(s, px - 24, y - 8, 48, 42, 'url(#trilho)', 3); parafuso(s, px, y + 13); }
  }

  // cabos
  cabos = el('g', {});
  function cabo(key, d, cor, texto, links) {
    const [claro, escuro] = TOM[cor] || TOM.black;
    const g = item(key, texto, links, (c) => {
      P(c, d, escuro, 12); P(c, d, claro, 8); P(c, d, '#fff', 2, { opacity: 0.3, transform: 'translate(-2 -1)' });
    }, cabos);
    g.classList.add('cabo');
  }
  for (const n of Object.keys(ports).map(Number)) {
    const p = ports[n];
    if (!p.cable || n > nsw) continue;
    const [x, y] = swXY(n);
    if (temPatch(n)) {
      const calha = ys + 108 + (n % 7) * 10;
      cabo('c' + n, rota([[x, y + 12], [x, calha], [ppX(n), calha], [ppX(n), yp + 35]]), p.cable, `Switch ${n} → patch panel ${n}: ${descr(n)}`, ['s' + n, 'p' + n, ...(p.to ? [p.to] : [])]);
    } else if (p.direct && caixas[p.to]) {
      // cabo direto: desce pela lateral esquerda, sem passar na frente dos aparelhos
      const a = caixas[p.to], meio = a.y - 40;
      cabo('c' + n, rota([[x, y + 12], [x, ys + 160], [252, ys + 160], [252, meio], [a.x + 20, meio]], 22), p.cable, `Switch ${n}: ${descr(n)}`, ['s' + n, p.to]);
    }
  }
  if (rt?.uplink && sw?.sfp) cabo('cup', `M1173 ${yr + 85}C1228 ${yr + 115} 1228 ${ys + 30} 1168 ${ys + 57}`, 'black', `${nome(rt.id)} → switch ${rt.uplink.switchPort}`, ['u' + rt.uplink.port, 'sfp']);
  const modem = rt?.wan && caixas[rt.wan.to];
  if (modem) cabo('cwan', rota([[1125, yr + 79], [1125, yr + 157], [1300, yr + 157], [1300, modem.y - 106], [modem.x + modem.w, modem.y - 106]], 24), 'white', `${nome(rt.wan.to)} → ${nome(rt.id)}`, ['u' + rt.wan.port, rt.wan.to]);

  // porta do switch ou do patch panel abre a ficha do que está na ponta
  for (const n of Object.keys(ports).map(Number)) {
    for (const g of [G['s' + n], G['p' + n]]) g?.addEventListener('click', () => {
      if (devices[ports[n].to]) return abrir(ports[n].to);
      mostrar({ name: ports[n].name || `${t('Porta')} ${n}`, port: `Switch ${n}${temPatch(n) ? `, patch panel ${n}` : ''}`, notes: [descr(n)] });
    });
  }

  const camada = el('g', { 'pointer-events': 'none' });
  function mostrar(d, id) {
    ficha.textContent = '';
    const novo = (tag, texto, pai = ficha) => { const e = pai.appendChild(document.createElement(tag)); e.textContent = texto; return e; };
    const fechar = novo('button', '×');
    fechar.setAttribute('aria-label', t('Fechar'));
    fechar.onclick = () => { ficha.hidden = true; fixo = null; limpar(); };
    novo('h2', d.name || id);
    const st = id && situacao[`rack:${id}`];
    if (st) novo('div', `● ${t(st.up ? 'no ar' : 'fora do ar')}`).style.color = st.up ? '#39e75f' : '#ff5a5f';
    const dl = novo('dl', '');
    for (const [rotulo, v] of [['IP', d.ip], [t('Porta'), d.port]]) if (v) { novo('dt', rotulo, dl); novo('dd', v, dl); }
    const ul = novo('ul', '');
    for (const n of d.notes || []) novo('li', n, ul);
    if (id && id === rack.vmHost) maquinas(ul);
    if (/^https?:\/\//.test(d.url || '')) { const a = novo('a', d.urlLabel || d.url); a.href = d.url; a.target = '_blank'; a.rel = 'noopener'; }
    ficha.hidden = false;
    ficha.dataset.id = id || '';
  }
  // troca as notas fixas do aparelho pela lista ao vivo do Proxmox, com bolinha verde ou vermelha
  async function maquinas(ul) {
    const res = await fetch('/api/rack/vms').then((r) => r.json()).catch(() => ({ error: 'sem resposta do painel' }));
    if (!ul.isConnected) return; // a ficha mudou enquanto a resposta chegava
    if (!res.vms) {
      const aviso = document.createElement('p');
      aviso.textContent = t(res.error);
      aviso.style.color = '#ffb020';
      ul.before(aviso);
      return;
    }
    ul.textContent = '';
    ul.className = 'vms';
    for (const vm of res.vms) {
      const li = ul.appendChild(document.createElement('li'));
      const bola = li.appendChild(document.createElement('i'));
      bola.className = vm.up ? 'ligada' : '';
      bola.title = t(vm.up ? 'ligada' : 'desligada');
      li.appendChild(document.createElement('span')).textContent = vm.name;
      li.appendChild(document.createElement('small')).textContent = `${vm.type} ${vm.id}`;
      bola.setAttribute('aria-label', bola.title);
    }
  }
  function abrir(id) { mostrar(devices[id] || { name: id }, id); }

  // luzes das portas (verde = 1 Gbps, amarelo = 100 Mbps) e selos de no ar / fora do ar
  function luzes() {
    camada.textContent = '';
    const luz = (x, y, cor, n) => { C(camada, x, y, 10, cor, { opacity: 0.28 }); C(camada, x, y, 6, cor, { stroke: '#101113', 'stroke-width': 1.5, class: 'pisca', style: `animation-delay:-${(n * 0.17) % 1.3}s` }); };
    for (const n of Object.keys(ports).map(Number)) {
      const p = ports[n];
      if (!p.speed || n > nsw) continue;
      const fora = p.to && situacao[`rack:${p.to}`]?.up === false;
      const cor = fora ? '#ff3b44' : p.speed >= 1000 ? '#2bff6a' : '#ffb020';
      const [x, y] = swXY(n);
      luz(x, n % 2 ? y - 9 : y + 34, cor, n);
      if (temPatch(n)) luz(ppX(n) + 12, yp + 64, cor, n);
    }
    for (const id of Object.keys(devices)) {
      const st = situacao[`rack:${id}`];
      if (!st || !G[id]) continue;
      const b = G[id].getBBox();
      const faceplate = id === rt?.id || id === sw?.id;
      const x = faceplate ? 430 : b.x + b.width - 6, y = faceplate ? b.y + 20 : b.y + 6;
      C(camada, x, y, 17, st.up ? '#1fbf55' : '#ff3b44', { stroke: '#fff', 'stroke-width': 3, class: st.up ? '' : 'pisca' });
      T(camada, x, y + 7, st.up ? '✓' : '!', '#fff', 20, { 'font-weight': 700 });
    }
  }
  return luzes;
}

async function iniciar() {
  document.documentElement.lang = LANG;
  document.getElementById('voltar').textContent = `← ${t('Voltar ao painel')}`;
  document.querySelector('label span').textContent = t('Mostrar todos os cabos');
  info.textContent = t('Passe o mouse ou clique em uma porta ou um aparelho.');
  const res = await fetch('/api/rack').then((r) => r.json());
  if (!res.rack) { info.textContent = res.error || 'data/rack.yaml'; return; }
  const luzes = desenhar(res.rack);
  s.classList.add('sem');
  s.addEventListener('click', () => { ficha.hidden = true; });
  document.getElementById('cabos').addEventListener('change', (e) => s.classList.toggle('sem', !e.target.checked));
  const atualizar = async () => {
    situacao = await fetch('/api/status').then((r) => r.json()).catch(() => situacao);
    luzes();
  };
  await atualizar();
  setInterval(atualizar, 30 * 1000);
}

iniciar();
