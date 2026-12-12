// Canvas adaptations of Yunshiro/yunn-design (7148908), licensed under MIT.
// Source definitions: https://github.com/Yunshiro/yunn-design/tree/7148908/systems
// Copyright and license: licenses/yunn-design.txt
function adapt(style) {
  const { paper, panel, rim, ink, accent, dark, lineRed, lineBlue } = style
  return {
    ...style,
    point: style.point || ink,
    glint: paper,
    pressed: style.pressed || rim,
    disabled: style.disabled || (style.edges === 'hard' ? panel : rim),
    accentDown: style.accentDown || accent,
    onAccent: style.onAccent || (dark ? '#121317' : '#FFFFFF'),
    error: dark ? '#FFB8AB' : '#842A29',
    notice: dark ? '#F4CC85' : '#67481F',
    chip: style.chip || panel,
    lines: { 1: lineRed, 2: lineBlue },
    teamText: dark ? { 1: '#FFC5B9', 2: '#C7E0FF' } : { 1: '#762A36', 2: '#21456F' },
    land: dark ? 0.16 : 0.20
  }
}

module.exports = {
  'adobe-brutalism': adapt({
    name: '沙漠陶土', background: '#F6EFE4', paper: '#FDF8EF', panel: '#ECDEC9',
    rim: '#3A2014', grid: '#DCC4AB', motif: 'pin', edges: 'hard', radius: 0,
    ink: '#2C170E', muted: '#6E4B3A', accent: '#A33718', chip: '#ECDEC9',
    lineRed: '#B34328', lineBlue: '#32636B'
  }),
  'dieter-rams-functional': adapt({
    name: '博朗工业', background: '#E5E6E8', paper: '#F2F3F4', panel: '#DCDFE2',
    rim: '#C5C8CE', grid: '#ADB2BB', motif: 'punch', radius: 5,
    ink: '#141517', muted: '#50555E', accent: '#EA5413', onAccent: '#141517',
    pressed: '#CCD0D6', lineRed: '#B64519', lineBlue: '#414F66'
  }),
  'aerospace-stealth': adapt({
    name: '钛金碳纤', background: '#101215', paper: '#181B20', panel: '#22262E',
    rim: '#424A55', grid: '#353C48', motif: 'slash', radius: 4, dark: true,
    ink: '#EEF1F5', muted: '#A3ADBA', accent: '#E63946', onAccent: '#101215',
    lineRed: '#FF7B83', lineBlue: '#A9B9D9'
  }),
  'thermal-receipt': adapt({
    name: '热敏小票', background: '#F1F2EE', paper: '#FAFBF8', panel: '#E7E8E3',
    rim: '#C4C7BD', grid: '#B5B9AE', motif: 'perforated', radius: 1,
    ink: '#111111', muted: '#555752', accent: '#111111',
    lineRed: '#8B4B44', lineBlue: '#33546A'
  }),
  'bauhaus-primary': adapt({
    name: '包豪斯拼贴', background: '#F4F1EA', paper: '#FFFFFF', panel: '#ECDCB8',
    rim: '#111111', grid: '#D9D2C5', motif: 'mesh', edges: 'hard', radius: 0,
    ink: '#111111', muted: '#454545', accent: '#1246A8', chip: '#F2C200',
    lineRed: '#C82F30', lineBlue: '#1246A8'
  }),
  'acid-swiss-neo-brutal': adapt({
    name: '酸性瑞士', background: '#D7FF00', paper: '#FFFFFF', panel: '#F0F2DF',
    rim: '#0A0A0A', grid: '#D6D9CE', motif: 'mesh', edges: 'hard', radius: 0,
    ink: '#0A0A0A', muted: '#262626', accent: '#6C1AFF', chip: '#F5FBCE',
    lineRed: '#BD2658', lineBlue: '#621BD2'
  }),
  'pop-candy-clay': adapt({
    name: '糖霜孟菲斯', background: '#FFF2F6', paper: '#FFFFFF', panel: '#FFF7CF',
    rim: '#16141E', grid: '#F0C7DA', motif: 'cut', edges: 'hard', radius: 13,
    ink: '#16141E', muted: '#575068', accent: '#2454FF', chip: '#FFD43B',
    lineRed: '#CE3460', lineBlue: '#2454D8'
  }),
  'tadao-ando-concrete': adapt({
    name: '混凝土天光', background: '#D4D3CE', paper: '#E8E7E2', panel: '#DFDED9',
    rim: '#C7C6C0', grid: '#BEBDB6', motif: 'punch', radius: 1,
    ink: '#1C1C1A', muted: '#504F4B', accent: '#1C1C1A',
    lineRed: '#8D4738', lineBlue: '#315873'
  }),
  'clinical-sterile-lab': adapt({
    name: '无菌实验室', background: '#F1F6FA', paper: '#FFFFFF', panel: '#E5F0F7',
    rim: '#CFE0EC', grid: '#D4E7F2', motif: 'mesh', radius: 4,
    ink: '#0F2332', muted: '#486579', accent: '#006C9F',
    lineRed: '#AE3B41', lineBlue: '#0076A9'
  }),
  'dunhuang-mineral': adapt({
    name: '敦煌矿彩', background: '#E7DAC2', paper: '#F1E6D2', panel: '#EFE2C9',
    rim: '#B28E45', grid: '#CCAF76', motif: 'pin', radius: 7,
    ink: '#2A1D14', muted: '#654B35', accent: '#1D5A7A',
    lineRed: '#A43B28', lineBlue: '#1D5A7A'
  }),
  'vercel-geist-light': adapt({
    name: '精密黑白', background: '#FFFFFF', paper: '#FFFFFF', panel: '#F5F5F5',
    rim: '#D4D4D4', grid: '#E5E5E5', motif: 'mesh', radius: 6,
    ink: '#171717', muted: '#626262', accent: '#171717',
    lineRed: '#934854', lineBlue: '#315984'
  }),
  'notion-clean-light': adapt({
    name: '温润纸感', background: '#FFFFFF', paper: '#FEFEFB', panel: '#F7F7F5',
    rim: '#E9E7E2', grid: '#DFDBD4', motif: 'dot', radius: 11,
    ink: '#191918', muted: '#615D59', accent: '#191918',
    lineRed: '#A65059', lineBlue: '#356784'
  }),
  'vercel-geist-dark': adapt({
    name: '黑曜微光', background: '#0A0A0A', paper: '#111111', panel: '#171717',
    rim: '#383838', grid: '#303030', motif: 'mesh', radius: 5, dark: true,
    ink: '#EDEDED', muted: '#A7A7A7', accent: '#EDEDED',
    lineRed: '#EF8E90', lineBlue: '#82BBF4'
  }),
  'linear-graphite-dark': adapt({
    name: '深石墨高光', background: '#08090A', paper: '#141518', panel: '#1C1E22',
    rim: '#3C4050', grid: '#30323A', motif: 'dash', radius: 7, dark: true,
    ink: '#F7F8F8', muted: '#A0A5AE', accent: '#F7F8F8',
    lineRed: '#EF9C9D', lineBlue: '#ADB7FF'
  })
}
