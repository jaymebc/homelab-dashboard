// Decide se um ícone precisa de ajuste de cor pra continuar visível, dependendo do tema.
//
// A ideia (a pedido do usuário): não é "tema claro vs escuro" que importa, é a cor real
// do ÍCONE em si. Um ícone preto/cinza-escuro sem cor própria (ex: um logo monocromático)
// some no card escuro; um ícone branco/cinza-claro sem cor própria some no card claro.
// Ícones com cor de verdade (vermelho da Netflix, verde do Spotify) têm contraste de
// matiz suficiente pra não precisar de ajuste, mesmo quando "escuros" em luminância.
//
// Resultado: 'dark' (inverter no tema escuro), 'light' (inverter no tema claro), ou
// 'color' (tem cor própria — nunca inverter, senão fica com cor errada).

const sharp = require('sharp');

const SAMPLE = 24; // pequeno o suficiente pra ser rápido, grande o suficiente pra não distorcer a média
const SATURATION_THRESHOLD = 18; // 0-255; abaixo disso, consideramos "sem cor própria" (cinza/preto/branco)
const DARK_LUMINANCE_MAX = 90; // abaixo disso = escuro o suficiente pra sumir no card escuro
const LIGHT_LUMINANCE_MIN = 190; // acima disso = claro o suficiente pra sumir no card claro

async function computeIconTone(iconPath) {
  try {
    const { data, info } = await sharp(iconPath)
      .resize(SAMPLE, SAMPLE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    let totalLum = 0;
    let totalSat = 0;
    let totalAlpha = 0;

    for (let i = 0; i < data.length; i += info.channels) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a <= 20) continue;

      const weight = a / 255;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);

      totalLum += lum * weight;
      totalSat += sat * weight;
      totalAlpha += weight;
    }

    if (totalAlpha < 1) return null; // ícone vazio/todo transparente na amostra

    const avgLum = totalLum / totalAlpha;
    const avgSat = totalSat / totalAlpha;

    if (avgSat > SATURATION_THRESHOLD) return 'color'; // tem cor própria, não mexe
    if (avgLum <= DARK_LUMINANCE_MAX) return 'dark';
    if (avgLum >= LIGHT_LUMINANCE_MIN) return 'light';
    return 'color'; // meio-termo (cinza médio) — deixa como está, não arrisca
  } catch {
    return null;
  }
}

module.exports = { computeIconTone };
