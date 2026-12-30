const express = require('express');
const path = require('path');
const configRoutes = require('./routes/config');
const { startStatusChecker } = require('./lib/status-checker');
const { CUSTOM_DIR } = require('./lib/custom-icons');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Dados da API nunca podem ficar em cache. Em desenvolvimento, o frontend também não —
// evita servir uma mistura de versões antigas/novas. Em produção (NODE_ENV=production,
// definido no Dockerfile) o navegador pode guardar os arquivos, mas sempre revalida
// (ETag), então uma imagem nova aparece na hora, sem esperar o cache vencer.
const isProd = process.env.NODE_ENV === 'production';
app.use((req, res, next) => {
  if (!isProd || req.path.startsWith('/api')) res.set('Cache-Control', 'no-store');
  next();
});

// Serve o frontend (HTML/CSS/JS), os ícones e a lib gridstack como arquivos estáticos
app.use(express.static(path.join(__dirname, '..', 'frontend')));
app.use('/icons', express.static(path.join(__dirname, '..', 'icons'), { maxAge: isProd ? '7d' : 0 }));
app.use('/icons', express.static(CUSTOM_DIR, { maxAge: isProd ? '7d' : 0 })); // enviados pela tela
app.use('/vendor/gridstack', express.static(path.join(__dirname, 'node_modules', 'gridstack', 'dist')));

app.use('/api', configRoutes);

app.listen(PORT, () => {
  console.log(`Dashboard rodando em http://localhost:${PORT}`);
});

startStatusChecker();
