// Idioma do painel: automático (segue o navegador), português ou inglês. Guardado por dispositivo.
// O texto em português é a própria chave; o que não estiver na tabela aparece em português.
const LANGUAGES = ['auto', 'pt', 'en'];

function languageChoice() {
  const saved = localStorage.getItem('language');
  return LANGUAGES.includes(saved) ? saved : 'auto';
}

const LANG =
  languageChoice() === 'auto'
    ? (navigator.language || '').toLowerCase().startsWith('pt') ? 'pt' : 'en'
    : languageChoice();

// Formato de data e hora: em inglês, respeita a variante do navegador (en-GB, en-US...).
const LOCALE = LANG === 'pt' ? 'pt-BR' : /^en\b/i.test(navigator.language || '') ? navigator.language : 'en-US';

const EN = {
  // tela do rack
  'Ver o rack': 'View the rack',
  'Voltar ao painel': 'Back to the dashboard',
  'Passe o mouse ou clique em uma porta ou um aparelho.': 'Hover or click a port or a device.',
  'Mostrar todos os cabos': 'Show all cables',
  'no ar': 'online',
  'fora do ar': 'offline',
  'ligada': 'running',
  'desligada': 'stopped',
  'o Proxmox não respondeu': 'Proxmox did not answer',
  'sem resposta do painel': 'no answer from the dashboard',
  'proxmox não configurado no rack.yaml': 'proxmox is not set up in rack.yaml',
  'nenhuma máquina visível: confira a permissão da chave': 'no machine visible: check the token permission',
  'Porta': 'Port',
  'porta {n}': 'port {n}',
  'livre': 'free',
  'nenhum aparelho identificado': 'no device identified',

  // cards e menus
  'Editar app': 'Edit app',
  'Pequeno': 'Small',
  'Médio': 'Medium',
  'Grande': 'Large',
  'Concluir': 'Done',
  'Fechar': 'Close',
  'Restaurar': 'Restore',
  'Minimizar': 'Minimize',
  'Abrir "{name}"': 'Open "{name}"',
  // barra de tarefas, menu Iniciar e Data/Hora
  'Iniciar': 'Start',
  'Adicionar app': 'Add app',
  'Categorias...': 'Categories...',
  'Ajustes...': 'Settings...',
  'Mudar para o estilo moderno': 'Switch to the modern style',
  'Propriedades de Data/Hora': 'Date/Time Properties',
  'Data e Hora': 'Date & Time',
  'Data': 'Date',
  'Hora': 'Time',
  'Cancelar': 'Cancel',
  'Aplicar': 'Apply',
  // rótulos desenhados pelo CSS dos temas
  'Gerenciador de Programas': 'Program Manager',
  'Relógio': 'Clock',
  'Arquivo   Editar   Exibir   Especial': 'File   Edit   View   Special',
  // busca
  'Buscar app…': 'Search apps…',
  '🔍 Buscar "{query}" na web': '🔍 Search the web for "{query}"',
  // clima
  'Céu limpo': 'Clear sky',
  'Poucas nuvens': 'Mostly clear',
  'Parcialmente nublado': 'Partly cloudy',
  'Nublado': 'Overcast',
  'Neblina': 'Fog',
  'Garoa': 'Drizzle',
  'Chuva': 'Rain',
  'Chuva forte': 'Heavy rain',
  'Pancadas de chuva': 'Rain showers',
  'Pancadas fortes': 'Heavy showers',
  'Tempestade': 'Thunderstorm',
  'Tempestade com granizo': 'Thunderstorm with hail',
  '{temp}°C em {city}': '{temp}°C in {city}',
  // ajustes
  'Ajustes': 'Settings',
  'Alternar tema claro/escuro': 'Toggle light/dark theme',
  'Idioma': 'Language',
  'Automático': 'Automatic',
  'Tema': 'Theme',
  'Moderno (iOS)': 'Modern (iOS)',
  'Mac OS clássico': 'Classic Mac OS',
  'Site anos 90': '90s website',
  'Paleta de cores': 'Color palette',
  'Neon (padrão)': 'Neon (default)',
  'Azul e amarelo': 'Blue and yellow',
  'Rosa-choque': 'Hot pink',
  'Noite (verde)': 'Night (green)',
  'Imagem de fundo': 'Background picture',
  'Nenhuma': 'None',
  'Cidade': 'City',
  'Folha molhada': 'Wet leaf',
  'Vidro com chuva': 'Rainy glass',
  'Vidro molhado': 'Wet window',
  'Opacidade': 'Opacity',
  'Cabeçalho (com foto)': 'Header (with picture)',
  'Categorias': 'Categories',
  'Ícones (cards)': 'Icons (cards)',
  'Texto': 'Text',
  'Fonte': 'Font',
  'Padrão (sistema)': 'Default (system)',
  'Arredondada': 'Rounded',
  'Serifada': 'Serif',
  'Monoespaçada': 'Monospace',
  'Tamanho do texto': 'Text size',
  'Clima': 'Weather',
  'Ex: Belo Horizonte': 'E.g. London',
  'Buscando…': 'Searching…',
  'Cidade não encontrada.': 'City not found.',
  'Falha ao buscar — tenta de novo.': 'Search failed. Please try again.',
  'Colunas de categorias': 'Category columns',
  'Ícones por linha': 'Icons per row',
  // categorias
  'Nova categoria': 'New category',
  'Criar': 'Create',
  'Reabrir janelas e restaurar ordem': 'Reopen windows and restore order',
  'Subir': 'Move up',
  'Descer': 'Move down',
  'Renomear': 'Rename',
  'Só dá pra excluir categoria vazia': 'Only empty categories can be deleted',
  'Excluir categoria': 'Delete category',
  'Excluir a categoria "{name}"?': 'Delete the category "{name}"?',
  // formulário de app e ícones
  'Novo app': 'New app',
  'Nome': 'Name',
  'Descrição': 'Description',
  'Ping (endereço usado só pra checar se está no ar — deixe em branco pra usar a URL acima)':
    'Ping (address used only to check that it is online; leave blank to use the URL above)',
  'Categoria': 'Category',
  'Ícone': 'Icon',
  'Trocar ícone': 'Change icon',
  'Escolher ícone': 'Choose icon',
  'Excluir': 'Delete',
  'Excluir "{name}"? Isso não pode ser desfeito.': 'Delete "{name}"? This cannot be undone.',
  'Salvar': 'Save',
  'Buscar ícone…': 'Search icons…',
  'Enviar ícone': 'Upload icon',
  'A imagem passa de 10 MB.': 'The image is larger than 10 MB.',
  'Digite pelo menos 2 letras pra buscar entre os {count} ícones.': 'Type at least 2 letters to search {count} icons.',
  // erros (inclusive os que o servidor devolve)
  'Sem resposta do servidor. Confira a conexão e tente de novo.':
    'No response from the server. Check your connection and try again.',
  'Erro {status} ao salvar.': 'Error {status} while saving.',
  'app não encontrado': 'app not found',
  'name e category são obrigatórios': 'name and category are required',
  'name é obrigatório': 'name is required',
  'payload inválido': 'invalid request',
  'não consegui ler essa imagem (use PNG, JPG ou WebP)': 'could not read this image (use PNG, JPG or WebP)',
  'envie uma imagem PNG, JPG ou WebP': 'send a PNG, JPG or WebP image',
  'ids precisa listar todas as categorias, uma vez cada': 'ids must list every category exactly once',
  'a categoria ainda tem apps — mova ou exclua eles antes': 'the category still has apps; move or delete them first',
  'categoria não encontrada': 'category not found',
  'o nome precisa ter pelo menos uma letra ou número': 'the name needs at least one letter or number',
};

// Mensagens do servidor que trazem um nome no meio.
const EN_PATTERNS = [
  [/^o Proxmox recusou o pedido \(HTTP (\d+)\)$/, 'Proxmox refused the request (HTTP $1)'],
  [/^categoria "(.*)" não existe$/, 'category "$1" does not exist'],
  [/^já existe um app com id "(.*)"$/, 'an app with id "$1" already exists'],
  [/^já existe uma categoria com id "(.*)"$/, 'a category with id "$1" already exists'],
];

function t(text, values) {
  let out = text;
  if (LANG === 'en') {
    const pattern = EN[text] ? null : EN_PATTERNS.find(([re]) => re.test(text));
    out = EN[text] || (pattern ? text.replace(pattern[0], pattern[1]) : text);
  }
  for (const [key, value] of Object.entries(values || {})) out = out.split(`{${key}}`).join(value);
  return out;
}

document.documentElement.lang = LANG === 'pt' ? 'pt-BR' : 'en';

// Os rótulos que o CSS desenha leem estas variáveis (o português fica como padrão no próprio CSS).
for (const [name, text] of [
  ['--txt-program-manager', 'Gerenciador de Programas'],
  ['--txt-clock', 'Relógio'],
  ['--txt-mac-menu', 'Arquivo   Editar   Exibir   Especial'],
]) {
  document.documentElement.style.setProperty(name, JSON.stringify(t(text)));
}
