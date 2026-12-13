import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { actions, getState, useStore, type Tab } from '../sim/store';
import {
  buildDelete,
  buildInsert,
  buildSelect,
  buildUpdate,
  insertSql,
  selectSql,
  updateSql,
  deleteSql,
  type SelectQuery,
  type UpdField,
} from '../sim/operations';
import { SAMPLE_STUDENTS } from '../data/initial';
import { CONCEPTS } from '../data/docs';
import type { OpKind } from '../types';
import { Badge, Btn, Field, OP_STYLE, SqlCode, inputCls, panel } from './ui';

const TABS: { id: Tab; label: string }[] = [
  { id: 'cadastro', label: '📝 Cadastro' },
  { id: 'operacoes', label: '⚡ Operações SQL' },
  { id: 'relacoes', label: '🔗 Relacionamentos' },
];

export function LeftPanel() {
  const tab = useStore((s) => s.tab);
  return (
    <aside id="left-panel" className={`${panel} pointer-events-auto absolute bottom-3 left-3 top-[4.5rem] z-20 flex w-[min(380px,calc(100vw-1.5rem))] flex-col overflow-hidden`}>
      <div className="flex gap-1 border-b border-white/10 p-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => actions.setTab(t.id)}
            className={`flex-1 rounded-lg px-2 py-2 text-xs font-bold transition ${
              tab === t.id ? 'bg-cyan-400/15 text-cyan-200 ring-1 ring-cyan-300/40' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto p-4">
        {tab === 'cadastro' && <CadastroForm />}
        {tab === 'operacoes' && <OperationsPanel />}
        {tab === 'relacoes' && <RelationsPanel />}
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------------ */

function nextRa(): string {
  const db = getState().db;
  const max = db.ALUNO.reduce((m, a) => Math.max(m, Number(a.RA) || 0), 2024000);
  return String(max + 1);
}

function CadastroForm() {
  const cursos = useStore((s) => s.db.CURSO);
  const showSQL = useStore((s) => s.showSQL);
  const [RA, setRA] = useState('');
  const [NOME, setNome] = useState('');
  const [EMAIL, setEmail] = useState('');
  const [ID_CURSO, setCurso] = useState<number>(cursos[0]?.ID_CURSO ?? 1);

  const fillSample = () => {
    const used = new Set(getState().db.ALUNO.map((a) => a.EMAIL));
    const pool = SAMPLE_STUDENTS.filter((x) => !used.has(x.EMAIL));
    const pick = (pool.length ? pool : SAMPLE_STUDENTS)[Math.floor(Math.random() * (pool.length || SAMPLE_STUDENTS.length))];
    setRA(nextRa());
    setNome(pick.NOME);
    setEmail(pick.EMAIL);
    setCurso(cursos[Math.floor(Math.random() * cursos.length)]?.ID_CURSO ?? 1);
  };

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    actions.startRun(buildInsert(getState().db, { RA, NOME, EMAIL, ID_CURSO }));
  };

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-sky-400/20 bg-gradient-to-b from-slate-900 to-slate-950">
        <div className="flex items-center gap-2 border-b border-white/10 bg-sky-500/10 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          <span className="ml-2 text-xs font-bold tracking-wide text-sky-200">Sistema Acadêmico · Cadastro de Aluno</span>
        </div>
        <form onSubmit={submit} className="space-y-3 p-4">
          <Field label="RA" hint="registro acadêmico (único)">
            <input className={inputCls} value={RA} onChange={(e) => setRA(e.target.value)} placeholder="Ex.: 2024006" />
          </Field>
          <Field label="Nome">
            <input className={inputCls} value={NOME} onChange={(e) => setNome(e.target.value)} placeholder="Nome completo" />
          </Field>
          <Field label="E-mail">
            <input className={inputCls} value={EMAIL} onChange={(e) => setEmail(e.target.value)} placeholder="nome@email.com" />
          </Field>
          <Field label="Curso" hint="vira ID_CURSO (FK)">
            <select className={inputCls} value={ID_CURSO} onChange={(e) => setCurso(Number(e.target.value))}>
              {cursos.map((c) => (
                <option key={c.ID_CURSO} value={c.ID_CURSO}>
                  {c.ID_CURSO} · {c.NOME_CURSO}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex gap-2 pt-1">
            <Btn type="submit" variant="primary" className="flex-1 py-2.5 text-base tracking-wide">
              CADASTRAR
            </Btn>
            <Btn onClick={fillSample} title="Preenche com dados de exemplo">
              🎲 Exemplo
            </Btn>
          </div>
        </form>
      </div>

      {showSQL && (
        <div className="rounded-xl border border-white/10 bg-black/30 p-3">
          <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">SQL que será gerado</div>
          <SqlCode sql={insertSql({ RA, NOME, EMAIL, ID_CURSO })} />
        </div>
      )}

      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
        <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">Testar validações</div>
        <div className="grid grid-cols-2 gap-2">
          <Btn
            className="text-xs"
            onClick={() => actions.startRun(buildInsert(getState().db, { RA: getState().db.ALUNO[0]?.RA ?? '2024001', NOME: 'Aluno Repetido', EMAIL: 'repetido@email.com', ID_CURSO: cursos[0]?.ID_CURSO ?? 1 }))}
          >
            RA duplicado
          </Btn>
          <Btn className="text-xs" onClick={() => actions.startRun(buildInsert(getState().db, { RA: nextRa(), NOME: 'Teste E-mail', EMAIL: 'email-invalido', ID_CURSO: cursos[0]?.ID_CURSO ?? 1 }))}>
            E-mail inválido
          </Btn>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          O e-mail inválido é barrado pela <b className="text-violet-300">aplicação</b>; o RA duplicado só é percebido pelo <b className="text-amber-300">SGBD</b> (restrição UNIQUE).
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

const OPS: OpKind[] = ['INSERT', 'SELECT', 'UPDATE', 'DELETE'];
const OP_DESC: Record<OpKind, string> = {
  INSERT: 'Inserir um novo registro',
  SELECT: 'Consultar registros',
  UPDATE: 'Alterar um registro',
  DELETE: 'Excluir um registro',
};

function OperationsPanel() {
  const db = useStore((s) => s.db);
  const fkPolicy = useStore((s) => s.fkPolicy);
  const opRequest = useStore((s) => s.opRequest);
  const alunos = db.ALUNO;
  const cursos = db.CURSO;

  const [op, setOp] = useState<Exclude<OpKind, 'INSERT'>>('SELECT');
  const [selKind, setSelKind] = useState<SelectQuery['kind']>('all');
  const [selCurso, setSelCurso] = useState<number>(cursos[0]?.ID_CURSO ?? 1);
  const [termo, setTermo] = useState('an');
  const [pkId, setPkId] = useState<number>(alunos[0]?.ID_ALUNO ?? 1);
  const [updId, setUpdId] = useState<number>(alunos[0]?.ID_ALUNO ?? 1);
  const [updField, setUpdField] = useState<UpdField>('NOME');
  const [updValue, setUpdValue] = useState('');
  const [delId, setDelId] = useState<number>(alunos[alunos.length - 1]?.ID_ALUNO ?? 1);

  // Pedido vindo do inspetor (clique em um registro)
  useEffect(() => {
    if (!opRequest || opRequest.op === 'INSERT') return;
    setOp(opRequest.op);
    if (opRequest.id != null) {
      if (opRequest.op === 'UPDATE') setUpdId(opRequest.id);
      if (opRequest.op === 'DELETE') setDelId(opRequest.id);
      if (opRequest.op === 'SELECT') {
        setSelKind('pk');
        setPkId(opRequest.id);
      }
    }
  }, [opRequest?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  // Garante que os IDs escolhidos ainda existem
  useEffect(() => {
    const ids = alunos.map((a) => a.ID_ALUNO);
    if (ids.length) {
      if (!ids.includes(updId)) setUpdId(ids[0]);
      if (!ids.includes(delId)) setDelId(ids[ids.length - 1]);
      if (!ids.includes(pkId)) setPkId(ids[0]);
    }
  }, [alunos]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pré-preenche o valor atual do campo a alterar
  useEffect(() => {
    const a = alunos.find((x) => x.ID_ALUNO === updId);
    if (a) setUpdValue(String(a[updField]));
  }, [updId, updField]); // eslint-disable-line react-hooks/exhaustive-deps

  const query: SelectQuery = useMemo(() => {
    switch (selKind) {
      case 'pk':
        return { kind: 'pk', id: pkId };
      case 'curso':
        return { kind: 'curso', idCurso: selCurso };
      case 'nome':
        return { kind: 'nome', termo };
      case 'join':
        return { kind: 'join' };
      default:
        return { kind: 'all' };
    }
  }, [selKind, pkId, selCurso, termo]);

  const sql =
    op === 'SELECT' ? selectSql(query) : op === 'UPDATE' ? updateSql(updId, updField, updValue) : deleteSql('ALUNO', delId);

  const run = () => {
    const d = getState().db;
    if (op === 'SELECT') actions.startRun(buildSelect(d, query));
    if (op === 'UPDATE') actions.startRun(buildUpdate(d, updId, updField, updValue));
    if (op === 'DELETE') actions.startRun(buildDelete(d, 'ALUNO', delId, getState().fkPolicy));
  };

  const delAluno = alunos.find((a) => a.ID_ALUNO === delId);
  const delMatriculas = db.MATRICULA.filter((m) => m.ID_ALUNO === delId).length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        {OPS.map((o) => {
          const st = OP_STYLE[o];
          const active = o === op;
          return (
            <button
              key={o}
              onClick={() => (o === 'INSERT' ? actions.setTab('cadastro') : setOp(o))}
              className={`rounded-xl border p-3 text-left transition ${
                active ? `border-transparent bg-white/10 ring-2 ${st.ring}` : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07]'
              }`}
            >
              <div className={`font-mono text-sm font-extrabold ${st.text}`}>{o}</div>
              <div className="text-[11px] text-slate-400">{OP_DESC[o]}</div>
            </button>
          );
        })}
      </div>

      {alunos.length === 0 && op !== 'SELECT' ? (
        <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-200">A tabela ALUNO está vazia. Cadastre um aluno primeiro.</p>
      ) : (
        <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
          {op === 'SELECT' && (
            <>
              <Field label="Tipo de consulta">
                <select className={inputCls} value={selKind} onChange={(e) => setSelKind(e.target.value as SelectQuery['kind'])}>
                  <option value="all">Todos os alunos</option>
                  <option value="pk">Um aluno pelo ID (chave primária)</option>
                  <option value="curso">Alunos de um curso (WHERE)</option>
                  <option value="nome">Pesquisar por nome (LIKE)</option>
                  <option value="join">Aluno + nome do curso (JOIN)</option>
                </select>
              </Field>
              {selKind === 'pk' && (
                <Field label="ID_ALUNO">
                  <select className={inputCls} value={pkId} onChange={(e) => setPkId(Number(e.target.value))}>
                    {alunos.map((a) => (
                      <option key={a.ID_ALUNO} value={a.ID_ALUNO}>
                        {a.ID_ALUNO} · {a.NOME}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              {selKind === 'curso' && (
                <Field label="Curso">
                  <select className={inputCls} value={selCurso} onChange={(e) => setSelCurso(Number(e.target.value))}>
                    {cursos.map((c) => (
                      <option key={c.ID_CURSO} value={c.ID_CURSO}>
                        {c.ID_CURSO} · {c.NOME_CURSO}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              {selKind === 'nome' && (
                <Field label="Nome contém">
                  <input className={inputCls} value={termo} onChange={(e) => setTermo(e.target.value)} />
                </Field>
              )}
            </>
          )}

          {op === 'UPDATE' && (
            <>
              <Field label="Aluno (WHERE ID_ALUNO = …)">
                <select className={inputCls} value={updId} onChange={(e) => setUpdId(Number(e.target.value))}>
                  {alunos.map((a) => (
                    <option key={a.ID_ALUNO} value={a.ID_ALUNO}>
                      {a.ID_ALUNO} · {a.NOME}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Campo (SET …)">
                <select className={inputCls} value={updField} onChange={(e) => setUpdField(e.target.value as UpdField)}>
                  <option value="NOME">NOME</option>
                  <option value="EMAIL">EMAIL</option>
                  <option value="RA">RA</option>
                  <option value="ID_CURSO">ID_CURSO (troca de curso)</option>
                </select>
              </Field>
              <Field label="Novo valor">
                {updField === 'ID_CURSO' ? (
                  <select className={inputCls} value={updValue} onChange={(e) => setUpdValue(e.target.value)}>
                    {cursos.map((c) => (
                      <option key={c.ID_CURSO} value={String(c.ID_CURSO)}>
                        {c.ID_CURSO} · {c.NOME_CURSO}
                      </option>
                    ))}
                    <option value="99">99 · (curso inexistente — testar FK)</option>
                  </select>
                ) : (
                  <input className={inputCls} value={updValue} onChange={(e) => setUpdValue(e.target.value)} />
                )}
              </Field>
            </>
          )}

          {op === 'DELETE' && (
            <>
              <Field label="Aluno (WHERE ID_ALUNO = …)">
                <select className={inputCls} value={delId} onChange={(e) => setDelId(Number(e.target.value))}>
                  {alunos.map((a) => (
                    <option key={a.ID_ALUNO} value={a.ID_ALUNO}>
                      {a.ID_ALUNO} · {a.NOME}
                    </option>
                  ))}
                </select>
              </Field>
              {delAluno && (
                <p className={`rounded-lg p-2.5 text-xs leading-relaxed ${delMatriculas ? 'bg-amber-500/10 text-amber-200' : 'bg-emerald-500/10 text-emerald-200'}`}>
                  {delMatriculas
                    ? `${delAluno.NOME} tem ${delMatriculas} matrícula(s). Regra atual: ON DELETE ${fkPolicy} → ${
                        fkPolicy === 'RESTRICT' ? 'o SGBD vai bloquear a exclusão.' : 'as matrículas também serão apagadas.'
                      }`
                    : `${delAluno.NOME} não tem matrículas: pode ser excluído sem afetar outras tabelas.`}
                </p>
              )}
            </>
          )}

          <div className="rounded-lg bg-black/30 p-3">
            <SqlCode sql={sql} />
          </div>
          <Btn variant={op === 'DELETE' ? 'danger' : 'primary'} className="w-full py-2.5" onClick={run}>
            ▶ Executar {op}
          </Btn>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function RelationsPanel() {
  const showRelations = useStore((s) => s.showRelations);
  const focus = useStore((s) => s.focusRelation);
  const policy = useStore((s) => s.fkPolicy);

  const test = (kind: 'fk_insert' | 'del_curso' | 'del_aluno_ref' | 'del_aluno_free') => {
    const db = getState().db;
    const pol = getState().fkPolicy;
    if (kind === 'fk_insert') {
      actions.startRun(buildInsert(db, { RA: nextRa(), NOME: 'Teste Integridade', EMAIL: 'teste.integridade@email.com', ID_CURSO: 99 }));
    } else if (kind === 'del_curso') {
      const c = db.CURSO.find((x) => db.ALUNO.some((a) => a.ID_CURSO === x.ID_CURSO)) ?? db.CURSO[0];
      if (c) actions.startRun(buildDelete(db, 'CURSO', c.ID_CURSO, pol));
    } else {
      const withRef = kind === 'del_aluno_ref';
      const a = db.ALUNO.find((x) => db.MATRICULA.some((m) => m.ID_ALUNO === x.ID_ALUNO) === withRef);
      if (a) actions.startRun(buildDelete(db, 'ALUNO', a.ID_ALUNO, pol));
      else actions.toast('info', 'Nenhum aluno encontrado', withRef ? 'Nenhum aluno possui matrícula.' : 'Todos os alunos possuem matrícula.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Btn active={showRelations} onClick={() => actions.toggle('showRelations')} className="flex-1 text-xs">
          {showRelations ? '👁 Linhas visíveis' : '🚫 Linhas ocultas'}
        </Btn>
        <Btn onClick={() => actions.focusRelation(null)} className="flex-1 text-xs" active={!focus}>
          Mostrar todas
        </Btn>
        <Btn onClick={() => actions.camera('relacoes')} className="text-xs" title="Câmera nas tabelas">
          🎥
        </Btn>
      </div>

      {CONCEPTS.map((c) => (
        <div key={c.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="mb-1 flex items-center gap-2">
            <Badge className={c.badge === 'PK' ? 'bg-yellow-400 text-slate-900' : c.badge === 'FK' ? 'bg-violet-400 text-slate-900' : 'bg-cyan-400 text-slate-900'}>
              {c.badge}
            </Badge>
            <h3 className="text-sm font-bold text-slate-100">{c.title}</h3>
          </div>
          <p className="text-[13px] leading-relaxed text-slate-300">{c.text}</p>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-400">💡 {c.example}</p>
          {c.relation && (
            <Btn className="mt-2 text-xs" active={focus === c.relation} onClick={() => actions.focusRelation(c.relation ?? null)}>
              Mostrar no 3D
            </Btn>
          )}
          {c.id === 'pk' && (
            <Btn className="mt-2 text-xs" onClick={() => { actions.select({ kind: 'table', table: 'ALUNO' }); actions.camera('tabelas'); }}>
              Ver tabela ALUNO
            </Btn>
          )}
        </div>
      ))}

      <div className="rounded-xl border border-amber-400/20 bg-amber-500/[0.06] p-3">
        <h3 className="mb-1 text-sm font-bold text-amber-200">Regra ao excluir (ON DELETE)</h3>
        <div className="mb-2 grid grid-cols-2 gap-2">
          {(['RESTRICT', 'CASCADE'] as const).map((p) => (
            <Btn key={p} active={policy === p} onClick={() => actions.setPolicy(p)} className="font-mono text-xs">
              {p}
            </Btn>
          ))}
        </div>
        <p className="text-xs leading-relaxed text-slate-300">
          {policy === 'RESTRICT'
            ? 'RESTRICT: o SGBD proíbe apagar um registro que ainda tem dependentes.'
            : 'CASCADE: ao apagar um registro, o SGBD apaga também todos os que dependem dele.'}
        </p>
      </div>

      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
        <h3 className="mb-2 text-sm font-bold text-slate-100">Testar integridade referencial</h3>
        <div className="grid gap-2">
          <Btn className="justify-start text-xs" onClick={() => test('fk_insert')}>➕ Inserir aluno no curso 99 (inexistente)</Btn>
          <Btn className="justify-start text-xs" onClick={() => test('del_curso')}>🗑 Excluir um curso que tem alunos</Btn>
          <Btn className="justify-start text-xs" onClick={() => test('del_aluno_ref')}>🗑 Excluir aluno com matrícula</Btn>
          <Btn className="justify-start text-xs" onClick={() => test('del_aluno_free')}>🗑 Excluir aluno sem matrícula</Btn>
        </div>
      </div>
    </div>
  );
}
