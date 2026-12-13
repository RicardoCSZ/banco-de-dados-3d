import { actions, displayedDb, getState, useStore } from '../sim/store';
import { buildDelete } from '../sim/operations';
import { LEGEND, TABLE_DOCS, ZONE_DOCS } from '../data/docs';
import { cursoNome, findRow, PK } from '../data/initial';
import { COLUMNS } from '../three/layout';
import type { Aluno, DB, TableName } from '../types';
import { Badge, Btn, panel } from './ui';

export function RightPanel() {
  const selection = useStore((s) => s.selection);
  const run = useStore((s) => s.run);
  const stepIndex = useStore((s) => s.stepIndex);
  const mode = useStore((s) => s.mode);
  useStore((s) => s.version);
  const db = displayedDb(getState());
  const showResult = Boolean(run?.result && stepIndex === run.steps.length - 1);

  return (
    <aside className="pointer-events-none absolute right-3 top-[4.5rem] z-20 flex max-h-[calc(100%-19rem)] w-[min(330px,calc(100vw-1.5rem))] flex-col gap-3">
      {showResult && run?.result && (
        <div className={`${panel} pointer-events-auto scroll-thin overflow-auto p-4`}>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-bold text-sky-200">📋 Resultado da consulta</h3>
            <span className="text-xs text-slate-400">{run.result.rows.length} linha(s)</span>
          </div>
          {run.result.rows.length ? (
            <table className="w-full text-left text-xs">
              <thead>
                <tr>
                  {run.result.columns.map((c) => (
                    <th key={c} className="border-b border-white/10 px-1.5 py-1 font-mono text-[10px] text-slate-400">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {run.result.rows.map((r, i) => (
                  <tr key={i} className="odd:bg-white/[0.03]">
                    {r.map((v, j) => (
                      <td key={j} className="max-w-[110px] truncate px-1.5 py-1 font-mono text-slate-200" title={String(v)}>
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-slate-400">Nenhum registro atende à condição.</p>
          )}
        </div>
      )}

      {selection ? (
        <div className={`${panel} pointer-events-auto scroll-thin overflow-auto p-4`}>
          <div className="mb-2 flex items-start justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Inspetor</span>
            <button onClick={() => actions.select(null)} className="text-slate-500 hover:text-slate-200" title="Fechar">
              ✕
            </button>
          </div>
          {selection.kind === 'zone' && <ZoneInfo zone={selection.zone} />}
          {selection.kind === 'table' && <TableInfo table={selection.table} db={db} />}
          {selection.kind === 'row' && <RowInfo table={selection.table} id={selection.id} db={db} />}
        </div>
      ) : (
        !showResult && (
          <div className={`${panel} pointer-events-auto p-4`}>
            <h3 className="mb-1 text-sm font-bold text-slate-100">{mode === 'aluno' ? '🧭 Explore à vontade' : '🎓 Dica para a aula'}</h3>
            <p className="text-xs leading-relaxed text-slate-400">
              Clique em qualquer elemento 3D — as quatro áreas, uma tabela ou uma linha — para ver o que ele é. Arraste para girar, use a roda do mouse para
              aproximar e o botão direito para mover a câmera.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-x-2 gap-y-1.5">
              {LEGEND.map((l) => (
                <div key={l.label} className="flex items-center gap-1.5 text-[11px] text-slate-300">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: l.color, boxShadow: `0 0 8px ${l.color}` }} />
                  {l.label}
                </div>
              ))}
            </div>
          </div>
        )
      )}
    </aside>
  );
}

function ZoneInfo({ zone }: { zone: keyof typeof ZONE_DOCS }) {
  const d = ZONE_DOCS[zone];
  return (
    <div className="space-y-2">
      <h3 className="text-lg font-bold text-white">
        {d.icon} {d.title}
      </h3>
      <p className="text-sm leading-relaxed text-slate-300">{d.what}</p>
      <p className="text-xs text-slate-400">
        <b className="text-slate-300">Exemplo:</b> {d.example}
      </p>
      <p className="rounded-lg bg-amber-500/10 p-2 text-xs text-amber-200">🍽️ {d.analogy}</p>
      <Btn className="text-xs" onClick={() => actions.camera(zone)}>
        🎥 Aproximar câmera
      </Btn>
    </div>
  );
}

function TableInfo({ table, db }: { table: TableName; db: DB }) {
  const d = TABLE_DOCS[table];
  return (
    <div className="space-y-2">
      <h3 className="text-lg font-bold text-white">🗂️ {d.title}</h3>
      <p className="text-sm leading-relaxed text-slate-300">{d.what}</p>
      <ul className="space-y-1">
        {d.columns.map((c) => (
          <li key={c.name} className="flex items-start gap-2 text-xs">
            <span className="mt-0.5 w-6 shrink-0">
              {c.tag && <Badge className={c.tag === 'PK' ? 'bg-yellow-400 text-slate-900' : 'bg-violet-400 text-slate-900'}>{c.tag}</Badge>}
            </span>
            <span>
              <b className="font-mono text-slate-100">{c.name}</b> <span className="text-slate-400">— {c.desc}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-400">
        Registros (linhas): <b className="text-slate-200">{db[table].length}</b> · Colunas (campos): <b className="text-slate-200">{d.columns.length}</b>
      </p>
      <Btn className="text-xs" onClick={() => actions.camera('tabelas')}>
        🎥 Ver tabelas
      </Btn>
    </div>
  );
}

function RowInfo({ table, id, db }: { table: TableName; id: number; db: DB }) {
  const row = findRow(db, table, id) as Record<string, string | number> | undefined;
  if (!row) return <p className="text-sm text-slate-400">Este registro não existe mais.</p>;
  const cols = COLUMNS[table];

  let related: string[] = [];
  if (table === 'ALUNO') {
    const a = row as unknown as Aluno;
    const mats = db.MATRICULA.filter((m) => m.ID_ALUNO === a.ID_ALUNO);
    related = [
      `Curso principal: ${cursoNome(db, a.ID_CURSO)} (FK ID_CURSO = ${a.ID_CURSO})`,
      mats.length ? `${mats.length} matrícula(s): ${mats.map((m) => cursoNome(db, m.ID_CURSO)).join(', ')}` : 'Sem matrículas na tabela MATRICULA',
    ];
  } else if (table === 'CURSO') {
    const n = db.ALUNO.filter((a) => a.ID_CURSO === id).length;
    const m = db.MATRICULA.filter((x) => x.ID_CURSO === id).length;
    related = [`${n} aluno(s) com este curso principal (1:N)`, `${m} matrícula(s) neste curso`];
  } else {
    const aId = Number(row.ID_ALUNO);
    const cId = Number(row.ID_CURSO);
    related = [`Aluno: ${db.ALUNO.find((a) => a.ID_ALUNO === aId)?.NOME ?? '?'} (FK ID_ALUNO = ${aId})`, `Curso: ${cursoNome(db, cId)} (FK ID_CURSO = ${cId})`];
  }

  return (
    <div className="space-y-3">
      <h3 className="text-base font-bold text-white">
        Registro de <span className="font-mono text-cyan-300">{table}</span>
      </h3>
      <div className="overflow-hidden rounded-lg border border-white/10">
        {cols.map((c) => (
          <div key={c.key} className="flex items-center justify-between gap-2 border-b border-white/5 px-2.5 py-1.5 text-xs last:border-0">
            <span className="flex items-center gap-1.5 font-mono text-slate-400">
              {c.pk && <Badge className="bg-yellow-400 text-slate-900">PK</Badge>}
              {c.fk && <Badge className="bg-violet-400 text-slate-900">FK</Badge>}
              {c.key}
            </span>
            <span className="truncate font-mono text-slate-100">{String(row[c.key])}</span>
          </div>
        ))}
      </div>
      <ul className="space-y-1 text-xs text-slate-300">
        {related.map((r) => (
          <li key={r} className="flex gap-1.5">
            <span className="text-violet-300">↳</span>
            {r}
          </li>
        ))}
      </ul>
      <p className="text-[11px] text-slate-500">
        Os registros relacionados estão destacados em violeta e ligados por linhas amarelas (FK → {PK[table] === 'ID_MATRICULA' ? 'PKs' : 'PK'}).
      </p>
      {table === 'ALUNO' && (
        <div className="grid grid-cols-3 gap-2">
          <Btn className="text-xs" onClick={() => actions.request('SELECT', id)}>
            SELECT
          </Btn>
          <Btn className="text-xs" onClick={() => actions.request('UPDATE', id)}>
            UPDATE
          </Btn>
          <Btn className="text-xs" onClick={() => actions.request('DELETE', id)}>
            DELETE
          </Btn>
        </div>
      )}
      {table === 'CURSO' && (
        <Btn className="w-full text-xs" onClick={() => actions.startRun(buildDelete(getState().db, 'CURSO', id, getState().fkPolicy))}>
          🗑 Tentar excluir este curso (testar integridade)
        </Btn>
      )}
    </div>
  );
}
