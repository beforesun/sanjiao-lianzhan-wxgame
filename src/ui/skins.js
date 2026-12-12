// Keep IDs stable for saved preferences and previously unlocked skins.
module.exports = {
  paper: {
    name: '蓝莓手账', background: '#F8F1E9', paper: '#FFF9F3', rim: '#EBE0EC',
    grid: '#CDD4EC', motif: 'dot', point: '#4D3F62', glint: '#FFF9F3',
    ink: '#30283B', muted: '#62576B', panel: '#EEE4E9', pressed: '#E1D4DF',
    accent: '#514274', accentDown: '#392F57', onAccent: '#FFF9F3',
    disabled: '#D9CEDB', error: '#982D41', notice: '#845024', chip: '#FFF8F2',
    lines: { 1: '#BB3E65', 2: '#5264B2' },
    teamText: { 1: '#92274B', 2: '#354693' }, land: 0.21
  },
  neon: {
    name: '玻璃糖纸', background: '#EAF4F1', paper: '#FAFDFB', rim: '#D7E9E5',
    grid: '#BEDFD7', motif: 'cut', point: '#265950', glint: '#F5FFFC',
    ink: '#173B35', muted: '#43635D', panel: '#DAEBE5', pressed: '#C8E0D8',
    accent: '#216054', accentDown: '#17463C', onAccent: '#F7FFFB',
    disabled: '#B7D3CB', error: '#8A305B', notice: '#6C4930', chip: '#F5FFFD',
    lines: { 1: '#A43F83', 2: '#177B73' },
    teamText: { 1: '#873164', 2: '#195B54' }, land: 0.18
  },
  chalk: {
    name: '夜航信笺', background: '#162235', paper: '#202F46', rim: '#344862',
    grid: '#415471', motif: 'dash', point: '#D9E6F6', glint: '#819CB8',
    ink: '#EFF4FF', muted: '#B6C6DD', panel: '#273850', pressed: '#344A66',
    accent: '#C0D9FA', accentDown: '#9FBCDF', onAccent: '#13253F',
    disabled: '#405572', error: '#FFB59E', notice: '#F4C991', chip: '#2D3F59',
    lines: { 1: '#FFA891', 2: '#88BEFC' },
    teamText: { 1: '#FFBEAA', 2: '#AFD4FF' }, land: 0.16
  },
  wash: {
    name: '珐琅棋盘', background: '#F3EBDD', paper: '#FFF8EA', rim: '#385E97',
    grid: '#D1BDA2', motif: 'pin', point: '#345583', glint: '#FFF8EA',
    ink: '#303E55', muted: '#575E6D', panel: '#E9E0D1', pressed: '#DAD0C0',
    accent: '#344F80', accentDown: '#263D67', onAccent: '#FFF9EE',
    disabled: '#D8CEC1', error: '#983E2A', notice: '#805022', chip: '#FFF6E6',
    lines: { 1: '#AE4B38', 2: '#315EB1' },
    teamText: { 1: '#872F24', 2: '#2B498D' }, land: 0.22
  },
  ...require('./yunnSkins')
}
