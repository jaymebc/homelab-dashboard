# Debian "slim" em vez de Alpine — usamos o pacote "sharp" (processa imagem, biblioteca
# nativa em C++) que é mais confiável nessa base do que na Alpine (que usa uma libc
# diferente, musl, e às vezes dá problema com pacotes nativos).
# Node 22 (não 20): o pacote "undici" que usamos exige Node >=22.19 — no 20 ele
# quebra ao iniciar (erro "markAsUncloneable is not a function").
FROM node:22-slim

ENV NODE_ENV=production

WORKDIR /app

# Copia só os arquivos de dependência primeiro (não o código todo ainda).
# Assim, o Docker só reinstala os pacotes quando esses arquivos mudam — reaproveita
# a etapa de "npm install" em builds futuros se só o código do app tiver mudado.
COPY backend/package.json backend/package-lock.json ./backend/
RUN cd backend && npm ci --omit=dev

# Agora sim, o resto do código.
COPY backend ./backend
COPY frontend ./frontend
COPY icons ./icons

# A imagem redistribui ícones e bibliotecas, então as licenças vão junto.
COPY LICENSE THIRD-PARTY-NOTICES.md ./
COPY licenses ./licenses

# A pasta data/ NÃO entra aqui de propósito — ela vem de fora, como volume mapeado
# (ver docker-compose.yml), pra o YAML nunca ficar preso só dentro do container.

EXPOSE 3000
CMD ["node", "backend/server.js"]
