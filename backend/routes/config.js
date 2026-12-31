// Rotas da API. Importante: cada request lê os YAMLs direto do disco,
// nunca guarda uma cópia em memória — assim edições manuais (Finder/VSCode
// via SMB) aparecem na UI sem precisar reiniciar o servidor.
//
// Formato do config.yaml: cada categoria traz seus próprios apps dentro (categories[].apps).
// A API continua devolvendo ao frontend duas listas separadas (categories + apps com
// o campo "category" preenchido), então o frontend não depende desse formato de arquivo.

const express = require('express');
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { getStatusCache } = require('../lib/status-checker');
const { publicRack, listVms } = require('../lib/rack');
const { computeIconTone } = require('../lib/icon-tone');
const { listCustomIcons, iconPath, saveCustomIcon } = require('../lib/custom-icons');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'config.yaml');
const LAYOUT_FILE = path.join(DATA_DIR, 'layout.yaml');
const ICONS_DIR = path.join(__dirname, '..', '..', 'icons');

const router = express.Router();

function readYaml(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return yaml.load(fs.readFileSync(file, 'utf8')) || fallback;
}

function writeYaml(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, yaml.dump(data, { lineWidth: 100 }));
}

function readConfig() {
  const config = readYaml(CONFIG_FILE, { categories: [] });
  config.categories = config.categories || [];
  for (const cat of config.categories) cat.apps = cat.apps || [];
  return config;
}

function allApps(config) {
  return config.categories.flatMap((cat) => cat.apps);
}

// Acha um app em qualquer categoria. Devolve a categoria que o contém e a posição na lista dela.
function locateApp(config, id) {
  for (const category of config.categories) {
    const index = category.apps.findIndex((a) => a.id === id);
    if (index !== -1) return { category, index };
  }
  return null;
}

function slugify(str) {
  return str
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const TILE_PALETTE = [
  '#0A84FF', '#30D158', '#FF9F0A', '#FF453A', '#BF5AF2', '#64D2FF',
  '#FF375F', '#FFD60A', '#5E5CE6', '#32ADE6', '#AC8E68', '#98989D',
];

function colorFromName(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return TILE_PALETTE[Math.abs(hash) % TILE_PALETTE.length];
}

// GET /api/dashboard — junta config.yaml (conteúdo) + layout.yaml (posição/cor)
// num único payload, já pronto pro frontend desenhar o grid.
router.get('/dashboard', (req, res) => {
  const config = readConfig();
  const layout = readYaml(LAYOUT_FILE, { colors: {}, desktop: {}, tablet: {}, mobile: {} });

  const apps = config.categories.flatMap((category) =>
    category.apps.map((app) => ({
      ...app,
      category: category.id,
      color: layout.colors?.[app.id] || '#888888',
      layout: {
        desktop: layout.desktop?.[app.id] || { x: 0, y: 0, w: 1, h: 1 },
        tablet: layout.tablet?.[app.id] || { x: 0, y: 0, w: 1, h: 1 },
        mobile: layout.mobile?.[app.id] || { x: 0, y: 0, w: 2, h: 1 },
      },
    }))
  );

  const categories = config.categories.map(({ apps: _apps, ...rest }) => rest);
  res.json({ categories, apps });
});

// PUT /api/layout — salva novas posições depois de arrastar/redimensionar.
// body: { breakpoint: 'desktop' | 'tablet' | 'mobile', positions: { [appId]: {x,y,w,h} } }
router.put('/layout', (req, res) => {
  const { breakpoint, positions } = req.body;
  if (!['desktop', 'tablet', 'mobile'].includes(breakpoint) || typeof positions !== 'object') {
    return res.status(400).json({ error: 'payload inválido' });
  }

  const layout = readYaml(LAYOUT_FILE, { colors: {}, desktop: {}, tablet: {}, mobile: {} });
  layout[breakpoint] = { ...layout[breakpoint], ...positions };
  writeYaml(LAYOUT_FILE, layout);

  res.json({ ok: true });
});

// GET /api/rack — dados da tela do rack (data/rack.yaml); { rack: null } se o arquivo não existe.
router.get('/rack', (req, res) => {
  try {
    res.json({ rack: publicRack() });
  } catch (err) {
    res.status(500).json({ error: `rack.yaml com erro: ${err.message}` });
  }
});

// GET /api/rack/vms — VMs e LXC do Proxmox com o estado de cada uma: { vms } ou { error }.
router.get('/rack/vms', async (req, res) => {
  try {
    res.json(await listVms());
  } catch {
    res.status(500).json({ error: 'rack.yaml com erro' });
  }
});

// GET /api/status — resultado do check periódico (ver lib/status-checker.js).
// { [appId]: { up: boolean, checkedAt: number } } — só entram apps self-hosted.
router.get('/status', (req, res) => {
  res.json(getStatusCache());
});

// GET /api/icons — lista os ícones para o seletor visual (os enviados pela tela vêm primeiro).
router.get('/icons', (req, res) => {
  const files = fs.readdirSync(ICONS_DIR).filter((f) => !f.startsWith('.'));
  res.json([...listCustomIcons(), ...files]);
});

// POST /api/icons?name=... — envia um ícone novo (corpo = o arquivo PNG, JPG ou WebP).
router.post('/icons', express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '10mb' }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(400).json({ error: 'envie uma imagem PNG, JPG ou WebP' });
  }
  const file = await saveCustomIcon(req.body, slugify(String(req.query.name || '')).slice(0, 40)).catch(() => null);
  if (!file) return res.status(400).json({ error: 'não consegui ler essa imagem (use PNG, JPG ou WebP)' });
  res.status(201).json({ file });
});

// POST /api/apps — cria um app novo (botão "+").
// body: { name, description, href, ping, icon, category }
router.post('/apps', async (req, res) => {
  const { name, description, href, ping, icon, category } = req.body;
  if (!name || !category) {
    return res.status(400).json({ error: 'name e category são obrigatórios' });
  }

  const config = readConfig();
  const targetCategory = config.categories.find((c) => c.id === category);
  if (!targetCategory) {
    return res.status(400).json({ error: `categoria "${category}" não existe` });
  }

  const id = slugify(name);
  if (!id) {
    return res.status(400).json({ error: 'o nome precisa ter pelo menos uma letra ou número' });
  }
  if (allApps(config).some((a) => a.id === id)) {
    return res.status(409).json({ error: `já existe um app com id "${id}"` });
  }

  // Analisa a cor do ícone escolhido — decide sozinho se precisa inverter no escuro/claro
  // (ver lib/icon-tone.js). Não se aplica a ícones com par claro/dark próprio (iconDark manual).
  const iconTone = icon ? await computeIconTone(iconPath(icon)) : null;

  const app = {
    id,
    name,
    description: description || '',
    href: href || '',
    icon: icon || null,
    iconTone,
    ping: ping || null,
  };
  targetCategory.apps.push(app);
  writeYaml(CONFIG_FILE, config);

  const layout = readYaml(LAYOUT_FILE, { colors: {}, desktop: {}, tablet: {}, mobile: {} });
  layout.colors[id] = colorFromName(name);
  layout.desktop[id] = { x: 0, y: 0, w: 1, h: 1 };
  layout.tablet[id] = { x: 0, y: 0, w: 1, h: 1 };
  layout.mobile[id] = { x: 0, y: 0, w: 2, h: 1 };
  writeYaml(LAYOUT_FILE, layout);

  res.status(201).json({ ...app, category: targetCategory.id });
});

// PUT /api/apps/:id — edita um app existente (nome, descrição, url, ícone, categoria).
router.put('/apps/:id', async (req, res) => {
  const config = readConfig();
  const found = locateApp(config, req.params.id);
  if (!found) return res.status(404).json({ error: 'app não encontrado' });
  const app = found.category.apps[found.index];

  const { name, description, href, ping, icon, category } = req.body;

  let targetCategory = found.category;
  if (category !== undefined && category !== found.category.id) {
    targetCategory = config.categories.find((c) => c.id === category);
    if (!targetCategory) {
      return res.status(400).json({ error: `categoria "${category}" não existe` });
    }
  }

  if (name !== undefined) app.name = name;
  if (description !== undefined) app.description = description;
  if (href !== undefined) app.href = href;
  if (ping !== undefined) app.ping = ping;
  if (icon !== undefined && icon !== app.icon) {
    app.icon = icon;
    app.iconDark = undefined; // ícone trocado manualmente — o par claro/dark antigo não vale mais
    app.iconTone = icon ? await computeIconTone(iconPath(icon)) : null;
  }

  if (targetCategory !== found.category) {
    found.category.apps.splice(found.index, 1);
    targetCategory.apps.push(app);
  }

  writeYaml(CONFIG_FILE, config);
  res.json({ ...app, category: targetCategory.id });
});

// DELETE /api/apps/:id — remove o app do config.yaml e suas entradas no layout.yaml.
router.delete('/apps/:id', (req, res) => {
  const config = readConfig();
  const found = locateApp(config, req.params.id);
  if (!found) return res.status(404).json({ error: 'app não encontrado' });
  found.category.apps.splice(found.index, 1);
  writeYaml(CONFIG_FILE, config);

  const layout = readYaml(LAYOUT_FILE, { colors: {}, desktop: {}, tablet: {}, mobile: {} });
  delete layout.colors[req.params.id];
  delete layout.desktop[req.params.id];
  delete layout.tablet[req.params.id];
  delete layout.mobile[req.params.id];
  writeYaml(LAYOUT_FILE, layout);

  res.json({ ok: true });
});

// POST /api/categories — cria uma categoria nova, no fim da ordem.
// body: { name }
router.post('/categories', (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  if (!name) return res.status(400).json({ error: 'name é obrigatório' });

  const id = slugify(name);
  if (!id) {
    return res.status(400).json({ error: 'o nome precisa ter pelo menos uma letra ou número' });
  }

  const config = readConfig();
  if (config.categories.some((c) => c.id === id)) {
    return res.status(409).json({ error: `já existe uma categoria com id "${id}"` });
  }

  const order = Math.max(0, ...config.categories.map((c) => c.order || 0)) + 1;
  const category = { id, name, order, apps: [] };
  config.categories.push(category);
  writeYaml(CONFIG_FILE, config);

  res.status(201).json({ id, name, order });
});

// POST /api/categories/reorder — define a ordem de exibição das categorias.
// body: { ids: [categoryId, ...] } — precisa conter todas as categorias, sem repetir.
router.post('/categories/reorder', (req, res) => {
  const { ids } = req.body;
  const config = readConfig();
  const known = config.categories.map((c) => c.id);
  if (
    !Array.isArray(ids) ||
    ids.length !== known.length ||
    new Set(ids).size !== ids.length ||
    !ids.every((id) => known.includes(id))
  ) {
    return res.status(400).json({ error: 'ids precisa listar todas as categorias, uma vez cada' });
  }

  config.categories = ids.map((id, i) => ({ ...config.categories.find((c) => c.id === id), order: i + 1 }));
  writeYaml(CONFIG_FILE, config);

  res.json({ ok: true });
});

// PUT /api/categories/:id — renomeia (o id interno não muda).
// body: { name }
router.put('/categories/:id', (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  if (!name) return res.status(400).json({ error: 'name é obrigatório' });

  const config = readConfig();
  const category = config.categories.find((c) => c.id === req.params.id);
  if (!category) return res.status(404).json({ error: 'categoria não encontrada' });

  category.name = name;
  writeYaml(CONFIG_FILE, config);

  res.json({ id: category.id, name: category.name, order: category.order });
});

// DELETE /api/categories/:id — só exclui categoria vazia, pra nunca perder apps sem querer.
router.delete('/categories/:id', (req, res) => {
  const config = readConfig();
  const category = config.categories.find((c) => c.id === req.params.id);
  if (!category) return res.status(404).json({ error: 'categoria não encontrada' });
  if (category.apps.length > 0) {
    return res.status(409).json({ error: 'a categoria ainda tem apps — mova ou exclua eles antes' });
  }

  config.categories = config.categories.filter((c) => c.id !== category.id);
  writeYaml(CONFIG_FILE, config);

  res.json({ ok: true });
});

module.exports = router;
