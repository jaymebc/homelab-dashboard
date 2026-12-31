// Checagem de status "faça você mesmo" — substitui a ideia de depender do Uptime Kuma
// só pra pintar uma bolinha verde/vermelha no dashboard. A cada CHECK_INTERVAL, lê o
// config.yaml direto do disco (sempre atual) e testa cada app self-hosted.

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { fetch, Agent } = require('undici'); // usa o fetch DESSE pacote, não o global —
// misturar o Agent do undici com o fetch nativo do Node quebra dependendo da versão
const { isLocal } = require('./local-check');
const { rackChecks } = require('./rack');

// Serviços locais costumam usar certificado HTTPS autoassinado (ex: o DSM do Synology).
// Como só nos importa "tem algo respondendo", ignoramos erro de certificado aqui —
// é o mesmo espírito do "ignoreTls" que configuramos no Uptime Kuma antes.
const insecureAgent = new Agent({ connect: { rejectUnauthorized: false } });

const CONFIG_FILE = path.join(__dirname, '..', '..', 'data', 'config.yaml');
const CHECK_INTERVAL = 60 * 1000; // 1 minuto
const TIMEOUT = 5000; // 5s por app — não vale a pena esperar mais que isso

let statusCache = {}; // { [appId]: { up: boolean, checkedAt: number } }

async function checkOne(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    // Qualquer resposta HTTP conta como "no ar" — mesmo 401/403 (só nos importa
    // se tem algo vivo respondendo, não se a gente tem permissão de ver o conteúdo).
    await fetch(url, { signal: controller.signal, redirect: 'manual', dispatcher: insecureAgent });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function runCheck() {
  const config = fs.existsSync(CONFIG_FILE) ? yaml.load(fs.readFileSync(CONFIG_FILE, 'utf8')) : null;
  const apps = (config?.categories || []).flatMap((c) => c.apps || []).concat(rackChecks());
  const checkable = apps.filter((a) => isLocal(a.ping) || isLocal(a.href));

  const results = await Promise.allSettled(
    checkable.map(async (app) => {
      const up = await checkOne(app.ping || app.href);
      return { id: app.id, up };
    })
  );

  const next = {};
  for (const r of results) {
    if (r.status === 'fulfilled') {
      next[r.value.id] = { up: r.value.up, checkedAt: Date.now() };
    }
  }
  statusCache = next;
}

function startStatusChecker() {
  // Um erro de digitação no config.yaml não pode derrubar o servidor: registra e tenta de novo.
  const check = () =>
    runCheck().catch((err) => {
      console.error(`Status: não consegui ler o config.yaml, corrija o arquivo.\n${err.message}`);
    });
  check(); // já roda uma vez ao subir, sem esperar o primeiro intervalo
  setInterval(check, CHECK_INTERVAL);
}

function getStatusCache() {
  return statusCache;
}

module.exports = { startStatusChecker, getStatusCache };
