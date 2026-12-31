// Tela do rack: lê data/rack.yaml direto do disco a cada pedido (sem cópia em memória).
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { fetch, Agent } = require('undici');

// O Proxmox usa certificado próprio, como outros serviços da rede local.
const insecureAgent = new Agent({ connect: { rejectUnauthorized: false } });

const RACK_FILE = path.join(__dirname, '..', '..', 'data', 'rack.yaml');

function readRack() {
  if (!fs.existsSync(RACK_FILE)) return null;
  return yaml.load(fs.readFileSync(RACK_FILE, 'utf8')) || null;
}

// Aparelhos do rack que têm endereço para testar, no mesmo formato dos apps do painel.
// Um erro no rack.yaml não pode atrapalhar o teste dos apps.
function rackChecks() {
  try {
    return Object.entries(readRack()?.devices || {})
      .filter(([, d]) => d && (d.ping || d.url))
      .map(([id, d]) => ({ id: `rack:${id}`, ping: d.ping, href: d.url }));
  } catch (err) {
    console.error(`Status: não consegui ler o rack.yaml, corrija o arquivo.\n${err.message}`);
    return [];
  }
}

// O que vai para o navegador: nunca o bloco "proxmox", que guarda a chave de acesso
// (o painel não tem senha). Vai só o nome do aparelho que tem as máquinas virtuais.
function publicRack() {
  const rack = readRack();
  if (!rack) return null;
  const { proxmox, ...rest } = rack;
  return proxmox?.url && proxmox?.token ? { ...rest, vmHost: proxmox.device } : rest;
}

// Estado das VMs e LXC, perguntado ao Proxmox na hora. A chave só precisa do papel PVEAuditor.
async function listVms() {
  const { url, token } = readRack()?.proxmox || {};
  if (!url || !token) return { error: 'proxmox não configurado no rack.yaml' };
  let res;
  try {
    res = await fetch(new URL('/api2/json/cluster/resources?type=vm', url), {
      headers: { Authorization: `PVEAPIToken=${token}` },
      signal: AbortSignal.timeout(5000),
      dispatcher: insecureAgent,
    });
  } catch {
    return { error: 'o Proxmox não respondeu' };
  }
  if (!res.ok) return { error: `o Proxmox recusou o pedido (HTTP ${res.status})` };
  const { data = [] } = await res.json().catch(() => ({}));
  const vms = data
    .filter((v) => !v.template)
    .sort((a, b) => a.vmid - b.vmid)
    .map((v) => ({ id: v.vmid, name: v.name, type: v.type === 'lxc' ? 'LXC' : 'VM', up: v.status === 'running' }));
  return vms.length ? { vms } : { error: 'nenhuma máquina visível: confira a permissão da chave' };
}

module.exports = { publicRack, listVms, rackChecks };
