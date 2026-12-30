// Lê data/services.yaml (formato do gethomepage/homepage) e gera
// data/config.yaml (apps + categorias) e data/layout.yaml (posição/cor no grid).
//
// Roda uma vez, sob demanda (não faz parte da API do dia a dia):
//   node backend/import/parse-homepage.js            (não sobrescreve um config.yaml existente)
//   node backend/import/parse-homepage.js --force    (sobrescreve)

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { computeIconTone } = require('../lib/icon-tone');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const SOURCE_FILE = path.join(DATA_DIR, 'services.yaml');
const CONFIG_FILE = path.join(DATA_DIR, 'config.yaml');
const LAYOUT_FILE = path.join(DATA_DIR, 'layout.yaml');

const ICONS_DIR = path.join(__dirname, '..', '..', 'icons');

function slugify(str) {
  return str
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // remove acentos
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Procura o ícone no catálogo: primeiro o "icon" do Homepage (ex: "plex.png"), depois o nome do app.
function findIcon(name, wanted) {
  const bases = [String(wanted || '').replace(/\.(svg|png|webp)$/i, ''), slugify(name)];
  for (const base of bases) {
    if (!/^[a-z0-9][a-z0-9._-]*$/i.test(base)) continue;
    for (const ext of ['svg', 'png']) {
      const file = `${base.toLowerCase()}.${ext}`;
      if (fs.existsSync(path.join(ICONS_DIR, file))) return file;
    }
  }
  return null;
}

// Paleta curada (cores de sistema do iOS) em vez de HSL aleatório — garante que
// qualquer combinação de cores lado a lado sempre combine, em vez da "sopa" de
// neon que um hue aleatório com saturação fixa produz.
const TILE_PALETTE = [
  '#0A84FF', // azul
  '#30D158', // verde
  '#FF9F0A', // laranja
  '#FF453A', // vermelho
  '#BF5AF2', // roxo
  '#64D2FF', // azul claro
  '#FF375F', // rosa
  '#FFD60A', // amarelo
  '#5E5CE6', // índigo
  '#32ADE6', // ciano
  '#AC8E68', // marrom
  '#98989D', // cinza
];

// Cor de tile determinística a partir do nome (mesmo app sempre cai na mesma cor).
function colorFromName(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return TILE_PALETTE[Math.abs(hash) % TILE_PALETTE.length];
}

async function main() {
  if (!fs.existsSync(SOURCE_FILE)) {
    console.error(`Não achei ${SOURCE_FILE}. Copie o services.yaml do Homepage para lá.`);
    process.exit(1);
  }
  if (fs.existsSync(CONFIG_FILE) && !process.argv.includes('--force')) {
    console.error(`${CONFIG_FILE} já existe. Faça uma cópia e rode de novo com --force.`);
    process.exit(1);
  }
  const raw = fs.readFileSync(SOURCE_FILE, 'utf8');
  const doc = yaml.load(raw); // array de { "Nome da Categoria": [ {AppName: {...}}, ... ] }

  const categories = [];
  const colors = {};
  const desktop = {};
  const tablet = {};
  const mobile = {};

  let catOrder = 1;

  for (const catEntry of doc) {
    const catName = Object.keys(catEntry)[0];
    const catId = slugify(catName);
    const catApps = [];
    categories.push({ id: catId, name: catName, order: catOrder++, apps: catApps });

    let col = 0; // reseta por categoria — cada grid começa do zero

    const items = catEntry[catName] || [];
    for (const itemEntry of items) {
      const appName = Object.keys(itemEntry)[0];
      const fields = itemEntry[appName] || {};
      const appId = slugify(appName);

      if (Array.isArray(fields)) {
        console.log(`Grupo aninhado ignorado: "${appName}" (crie à mão depois).`);
        continue;
      }
      const icon = findIcon(appName, fields.icon);

      catApps.push({
        id: appId,
        name: appName,
        description: fields.description || '',
        href: fields.href || '',
        icon,
        iconTone: icon ? await computeIconTone(path.join(ICONS_DIR, icon)) : null,
        ping: fields.ping || null,
      });

      colors[appId] = colorFromName(appName);
      desktop[appId] = { x: col % 4, y: Math.floor(col / 4), w: 1, h: 1 };
      tablet[appId] = { x: col % 4, y: Math.floor(col / 4), w: 1, h: 1 };
      mobile[appId] = { x: col % 2, y: Math.floor(col / 2), w: 1, h: 1 };
      col++;
    }
  }

  fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true });
  fs.writeFileSync(CONFIG_FILE, yaml.dump({ categories }, { lineWidth: 100 }));
  fs.writeFileSync(LAYOUT_FILE, yaml.dump({ colors, desktop, tablet, mobile }, { lineWidth: 100 }));

  const apps = categories.flatMap((c) => c.apps);
  console.log(`Import concluído: ${categories.length} categorias, ${apps.length} apps.`);
  console.log(`Gerado: ${CONFIG_FILE}`);
  console.log(`Gerado: ${LAYOUT_FILE}`);

  const missingIcons = apps.filter((a) => !a.icon).map((a) => a.name);
  if (missingIcons.length) {
    console.log('Apps sem ícone (escolha pela tela):', missingIcons.join(', '));
  }
}

main().catch((err) => {
  console.error('Falha no import:', err.message);
  process.exit(1);
});
