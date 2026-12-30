// Ícones enviados pela tela. Ficam em data/icons (o volume), então sobrevivem às atualizações
// da imagem e aparecem na hora, sem precisar de novo build.

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const BUILTIN_DIR = path.join(__dirname, '..', '..', 'icons');
const CUSTOM_DIR = path.join(__dirname, '..', '..', 'data', 'icons');
const PREFIX = 'meu-'; // evita colidir com nomes do catálogo que já vem na imagem
const ALLOWED = ['png', 'jpeg', 'webp']; // SVG fica de fora: pode carregar código

function listCustomIcons() {
  if (!fs.existsSync(CUSTOM_DIR)) return [];
  return fs.readdirSync(CUSTOM_DIR).filter((f) => f.startsWith(PREFIX) && f.endsWith('.png'));
}

function iconPath(file) {
  const custom = path.join(CUSTOM_DIR, path.basename(file));
  return fs.existsSync(custom) ? custom : path.join(BUILTIN_DIR, file);
}

// Valida pelo conteúdo (não pela extensão), ajusta para um quadrado 256x256 e grava como PNG.
async function saveCustomIcon(buffer, slug) {
  const image = sharp(buffer, { limitInputPixels: 50e6 });
  const meta = await image.metadata().catch(() => null);
  if (!meta || !ALLOWED.includes(meta.format)) return null;
  const png = await image
    .rotate() // respeita a orientação de fotos do iPhone
    .resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha()
    .png()
    .toBuffer();

  fs.mkdirSync(CUSTOM_DIR, { recursive: true });
  const base = PREFIX + (slug || 'icone');
  let file = `${base}.png`;
  for (let n = 2; fs.existsSync(path.join(CUSTOM_DIR, file)); n++) file = `${base}-${n}.png`;
  fs.writeFileSync(path.join(CUSTOM_DIR, file), png);
  return file;
}

module.exports = { CUSTOM_DIR, listCustomIcons, iconPath, saveCustomIcon };
