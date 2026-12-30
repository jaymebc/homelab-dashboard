// "Isso é self-hosted, dá pra checar" — mesma heurística usada nos scripts de
// import do Uptime Kuma: IP privado, Tailscale, ou *.synology.me / *.local
function isLocal(url) {
  if (!url) return false;
  return /192\.168\.|^https?:\/\/10\.|^https?:\/\/172\.(1[6-9]|2[0-9]|3[0-1])\.|^https?:\/\/100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\.|\.synology\.me|\.local\b/.test(
    url
  );
}

module.exports = { isLocal };
