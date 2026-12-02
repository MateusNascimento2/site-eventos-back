// Temas do convite. Os ids são os mesmos que o front usa em themeId
const LAYOUTS = [
  { id: 'sunset', name: 'Pôr do sol', from: '#ffe3d3', to: '#ff9a85', accent: '#c2392b' },
  { id: 'lavender', name: 'Lavanda', from: '#ece5ff', to: '#a793ff', accent: '#5b3fd1' },
  { id: 'sage', name: 'Jardim', from: '#e6f1de', to: '#90c186', accent: '#2f6b3a' },
  { id: 'gold', name: 'Champanhe', from: '#fff3cf', to: '#f5b83d', accent: '#8a5a00' },
];

const LAYOUT_PADRAO = LAYOUTS[0].id;

function layoutExiste(id) {
  return LAYOUTS.some((layout) => layout.id === id);
}

// Evento antigo com layout que não existe mais volta para o padrão
function layoutOuPadrao(id) {
  return layoutExiste(id) ? id : LAYOUT_PADRAO;
}

module.exports = { LAYOUTS, LAYOUT_PADRAO, layoutExiste, layoutOuPadrao };
