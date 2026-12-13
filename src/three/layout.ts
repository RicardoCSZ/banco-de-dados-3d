import type { CameraPreset, TableName, Zone } from '../types';

export const ZONE_ORDER: Zone[] = ['usuario', 'aplicacao', 'sgbd', 'banco'];

export const ZONES: Record<Zone, { x: number; color: string; title: string; subtitle: string }> = {
  usuario: { x: -21, color: '#38bdf8', title: 'USUÁRIO', subtitle: 'quem usa o sistema' },
  aplicacao: { x: -9, color: '#a78bfa', title: 'APLICAÇÃO', subtitle: 'o software' },
  sgbd: { x: 3, color: '#f59e0b', title: 'SGBD', subtitle: 'gerenciador do banco' },
  banco: { x: 15, color: '#34d399', title: 'BANCO DE DADOS', subtitle: 'onde os dados ficam' },
};

/** Altura do "duto" por onde os pacotes viajam */
export const PIPE_Y = 1.25;

export interface ColumnDef {
  key: string;
  w: number;
  pk?: boolean;
  fk?: TableName;
}

export const COLUMNS: Record<TableName, ColumnDef[]> = {
  ALUNO: [
    { key: 'ID_ALUNO', w: 0.14, pk: true },
    { key: 'RA', w: 0.13 },
    { key: 'NOME', w: 0.24 },
    { key: 'EMAIL', w: 0.33 },
    { key: 'ID_CURSO', w: 0.16, fk: 'CURSO' },
  ],
  CURSO: [
    { key: 'ID_CURSO', w: 0.28, pk: true },
    { key: 'NOME_CURSO', w: 0.72 },
  ],
  MATRICULA: [
    { key: 'ID_MATRICULA', w: 0.38, pk: true },
    { key: 'ID_ALUNO', w: 0.31, fk: 'ALUNO' },
    { key: 'ID_CURSO', w: 0.31, fk: 'CURSO' },
  ],
};

export const TABLES: Record<TableName, { x: number; z: number; rotY: number; width: number; color: string }> = {
  CURSO: { x: 5, z: -9, rotY: 0.38, width: 8, color: '#c084fc' },
  ALUNO: { x: 17, z: -12, rotY: 0, width: 13, color: '#34d399' },
  MATRICULA: { x: 29, z: -9, rotY: -0.38, width: 8.5, color: '#22d3ee' },
};

export const ROW_H = 0.58;
export const ROW_GAP = 0.06;
/** Y do centro do cabeçalho das tabelas (topo fixo, linhas crescem para baixo) */
export const HEADER_Y = 8.9;

export function rowY(index: number): number {
  return HEADER_Y - (ROW_H + ROW_GAP) * (index + 1) - 0.08;
}

/** Posição X local (centro) de uma coluna dentro do painel da tabela */
export function columnX(table: TableName, key: string): number {
  const cols = COLUMNS[table];
  const W = TABLES[table].width;
  let acc = 0;
  for (const c of cols) {
    if (c.key === key) return -W / 2 + (acc + c.w / 2) * W;
    acc += c.w;
  }
  return 0;
}

export const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { pos: [2, 15, 33], target: [4, 3.2, -3] },
  usuario: { pos: [-21, 5.2, 11.5], target: [-21, 2.2, 0] },
  aplicacao: { pos: [-9, 5.2, 11.5], target: [-9, 2.2, 0] },
  sgbd: { pos: [3, 5.2, 11.5], target: [3, 2.2, 0] },
  banco: { pos: [16, 7, 12], target: [17, 4.5, -7] },
  tabelas: { pos: [17, 6.5, 7], target: [17, 5.5, -10] },
  relacoes: { pos: [17, 14, 7], target: [17, 6.5, -9.5] },
};
