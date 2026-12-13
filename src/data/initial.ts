import type { DB, TableName, Row } from '../types';

export function initialDb(): DB {
  return {
    CURSO: [
      { ID_CURSO: 1, NOME_CURSO: 'Análise e Desenv. de Sistemas' },
      { ID_CURSO: 2, NOME_CURSO: 'Engenharia de Software' },
      { ID_CURSO: 3, NOME_CURSO: 'Engenharia da Computação' },
      { ID_CURSO: 4, NOME_CURSO: 'Sistemas de Informação' },
    ],
    ALUNO: [
      { ID_ALUNO: 1, RA: '2024001', NOME: 'Ana Souza', EMAIL: 'ana.souza@email.com', ID_CURSO: 1 },
      { ID_ALUNO: 2, RA: '2024002', NOME: 'Bruno Lima', EMAIL: 'bruno.lima@email.com', ID_CURSO: 2 },
      { ID_ALUNO: 3, RA: '2024003', NOME: 'Carla Mendes', EMAIL: 'carla.m@email.com', ID_CURSO: 1 },
      { ID_ALUNO: 4, RA: '2024004', NOME: 'Diego Alves', EMAIL: 'diego.alves@email.com', ID_CURSO: 3 },
      { ID_ALUNO: 5, RA: '2024005', NOME: 'Elisa Rocha', EMAIL: 'elisa.rocha@email.com', ID_CURSO: 2 },
    ],
    MATRICULA: [
      { ID_MATRICULA: 1, ID_ALUNO: 1, ID_CURSO: 1 },
      { ID_MATRICULA: 2, ID_ALUNO: 2, ID_CURSO: 2 },
      { ID_MATRICULA: 3, ID_ALUNO: 3, ID_CURSO: 1 },
      { ID_MATRICULA: 4, ID_ALUNO: 4, ID_CURSO: 3 },
      { ID_MATRICULA: 5, ID_ALUNO: 1, ID_CURSO: 4 },
    ],
    seq: { ALUNO: 5, CURSO: 4, MATRICULA: 5 },
  };
}

export function cloneDb(db: DB): DB {
  return {
    ALUNO: db.ALUNO.map((r) => ({ ...r })),
    CURSO: db.CURSO.map((r) => ({ ...r })),
    MATRICULA: db.MATRICULA.map((r) => ({ ...r })),
    seq: { ...db.seq },
  };
}

export const PK: Record<TableName, string> = {
  ALUNO: 'ID_ALUNO',
  CURSO: 'ID_CURSO',
  MATRICULA: 'ID_MATRICULA',
};

export function rowId(table: TableName, row: Row): number {
  return (row as unknown as Record<string, number>)[PK[table]];
}

export function findRow(db: DB, table: TableName, id: number): Row | undefined {
  return (db[table] as Row[]).find((r) => rowId(table, r) === id);
}

export function cursoNome(db: DB, id: number): string {
  return db.CURSO.find((c) => c.ID_CURSO === id)?.NOME_CURSO ?? `curso ${id} (inexistente)`;
}

export const SAMPLE_STUDENTS: { NOME: string; EMAIL: string }[] = [
  { NOME: 'Fernanda Costa', EMAIL: 'fernanda.costa@email.com' },
  { NOME: 'Gabriel Martins', EMAIL: 'gabriel.martins@email.com' },
  { NOME: 'Helena Ribeiro', EMAIL: 'helena.ribeiro@email.com' },
  { NOME: 'Igor Fernandes', EMAIL: 'igor.f@email.com' },
  { NOME: 'Julia Carvalho', EMAIL: 'julia.carvalho@email.com' },
  { NOME: 'Lucas Pereira', EMAIL: 'lucas.pereira@email.com' },
  { NOME: 'Mariana Duarte', EMAIL: 'mariana.duarte@email.com' },
  { NOME: 'Nicolas Barros', EMAIL: 'nicolas.barros@email.com' },
];
