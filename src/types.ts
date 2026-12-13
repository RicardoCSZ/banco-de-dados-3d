export type Zone = 'usuario' | 'aplicacao' | 'sgbd' | 'banco';
export type TableName = 'ALUNO' | 'CURSO' | 'MATRICULA';
export type OpKind = 'INSERT' | 'SELECT' | 'UPDATE' | 'DELETE';
export type RelationId = 'curso_aluno' | 'aluno_matricula' | 'curso_matricula';
export type CameraPreset = 'overview' | Zone | 'tabelas' | 'relacoes';

export interface Aluno {
  ID_ALUNO: number;
  RA: string;
  NOME: string;
  EMAIL: string;
  ID_CURSO: number;
}

export interface Curso {
  ID_CURSO: number;
  NOME_CURSO: string;
}

export interface Matricula {
  ID_MATRICULA: number;
  ID_ALUNO: number;
  ID_CURSO: number;
}

export interface DB {
  ALUNO: Aluno[];
  CURSO: Curso[];
  MATRICULA: Matricula[];
  seq: { ALUNO: number; CURSO: number; MATRICULA: number };
}

export type Row = Aluno | Curso | Matricula;

export type HighlightKind =
  | 'scan'
  | 'match'
  | 'old'
  | 'new'
  | 'insert'
  | 'delete'
  | 'deleting'
  | 'error'
  | 'ref';

export interface RowRef {
  table: TableName;
  id: number;
}

export interface Highlight extends RowRef {
  kind: HighlightKind;
  field?: string;
}

export interface Link {
  from: RowRef;
  to: RowRef;
}

export type PacketColor = 'data' | 'sql' | 'ok' | 'error' | 'result';

export interface Packet {
  path: Zone[];
  label: string;
  color: PacketColor;
}

export interface Check {
  label: string;
  ok: boolean;
  detail?: string;
}

export interface Scan {
  table: TableName;
  ids: number[];
  matches: number[];
}

export interface Step {
  id: string;
  title: string;
  zone: Zone;
  camera?: CameraPreset;
  zoneMsg: string;
  /** O que o usuário está fazendo */
  user: string;
  /** O que acontece internamente */
  internal: string;
  /** Comando SQL relacionado */
  sql?: string;
  /** Exemplo do cotidiano */
  analogy?: string;
  packet?: Packet;
  highlights?: Highlight[];
  links?: Link[];
  scan?: Scan;
  checks?: Check[];
  view: 'before' | 'after';
  duration: number;
  status: 'info' | 'ok' | 'error';
}

export interface SelectResult {
  columns: string[];
  rows: (string | number)[][];
}

export interface Run {
  id: number;
  op: OpKind;
  label: string;
  sql: string;
  steps: Step[];
  before: DB;
  after: DB;
  ok: boolean;
  message: string;
  result?: SelectResult;
}

export type Selection =
  | { kind: 'row'; table: TableName; id: number }
  | { kind: 'zone'; zone: Zone }
  | { kind: 'table'; table: TableName }
  | null;
