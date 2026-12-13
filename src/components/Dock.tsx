import { useEffect, useRef, type ReactNode } from 'react';
import { actions, clock, currentStep, getState, useStore } from '../sim/store';
import { buildInsert } from '../sim/operations';
import { SAMPLE_STUDENTS } from '../data/initial';
import { ZONE_DOCS } from '../data/docs';
import { Btn, OP_STYLE, SqlCode, panel } from './ui';

function StepProgress() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const st = currentStep(getState());
      if (ref.current) ref.current.style.width = `${st ? Math.min(100, (clock.elapsed / st.duration) * 100) : 0}%`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
      <div ref={ref} className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500" />
    </div>
  );
}

function startDemo() {
  const db = getState().db;
  const used = new Set(db.ALUNO.map((a) => a.EMAIL));
  const s = SAMPLE_STUDENTS.find((x) => !used.has(x.EMAIL)) ?? SAMPLE_STUDENTS[0];
  const ra = String(db.ALUNO.reduce((m, a) => Math.max(m, Number(a.RA) || 0), 2024000) + 1);
  actions.startRun(buildInsert(db, { RA: ra, NOME: s.NOME, EMAIL: s.EMAIL, ID_CURSO: db.CURSO[1]?.ID_CURSO ?? db.CURSO[0]?.ID_CURSO ?? 1 }));
}

function Controls() {
  const mode = useStore((s) => s.mode);
  const run = useStore((s) => s.run);
  const playing = useStore((s) => s.playing);
  const speed = useStore((s) => s.speed);
  const manual = useStore((s) => s.manual);
  const showExplanations = useStore((s) => s.showExplanations);
  const showSQL = useStore((s) => s.showSQL);
  const autoCamera = useStore((s) => s.autoCamera);
  const presentation = useStore((s) => s.presentation);
  const isProf = mode === 'professor';

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {isProf && (
        <Btn variant="primary" onClick={() => (run ? actions.play() : startDemo())} title="Inicia a simulação (cadastro de exemplo se nada estiver rodando)">
          🚀 Iniciar
        </Btn>
      )}
      <Btn onClick={actions.restart} disabled={!run} title="Reiniciar (R)">
        ⟲
      </Btn>
      <Btn onClick={actions.prev} disabled={!run} title="Voltar etapa (←)">
        ◀
      </Btn>
      <Btn onClick={actions.togglePlay} disabled={!run} variant="soft" className="min-w-[88px]" title="Pausar / continuar (Espaço)">
        {playing ? '⏸ Pausar' : '▶ Play'}
      </Btn>
      <Btn onClick={actions.next} disabled={!run} title="Avançar etapa (→)">
        ▶
      </Btn>
      {isProf && (
        <>
          <div className="mx-1 flex items-center rounded-xl bg-white/5 ring-1 ring-white/10">
            <button className="px-2.5 py-2 text-sm font-bold text-slate-300 hover:text-white" onClick={actions.slower} title="Diminuir velocidade (-)">
              −
            </button>
            <span className="w-12 text-center font-mono text-xs text-cyan-200">{speed}x</span>
            <button className="px-2.5 py-2 text-sm font-bold text-slate-300 hover:text-white" onClick={actions.faster} title="Aumentar velocidade (+)">
              +
            </button>
          </div>
          <Btn active={manual} onClick={() => actions.toggle('manual')} title="Pausa automaticamente ao fim de cada etapa" className="text-xs">
            ⏯ Passo a passo
          </Btn>
          <Btn active={showExplanations} onClick={() => actions.toggle('showExplanations')} title="Explicações (E)" className="text-xs">
            💬 Explicações
          </Btn>
          <Btn active={showSQL} onClick={() => actions.toggle('showSQL')} title="Comandos SQL (S)" className="text-xs">
            {'</>'} SQL
          </Btn>
          <Btn active={autoCamera} onClick={() => actions.toggle('autoCamera')} title="A câmera segue a etapa atual (C)" className="text-xs">
            🎥 Auto
          </Btn>
          <Btn active={presentation} onClick={() => void actions.togglePresentation()} title="Tela cheia / apresentação (F)" className="text-xs">
            ⛶ Apresentar
          </Btn>
        </>
      )}
      {!isProf && (
        <Btn active={showSQL} onClick={() => actions.toggle('showSQL')} className="text-xs">
          {'</>'} SQL
        </Btn>
      )}
    </div>
  );
}

export function Dock() {
  const run = useStore((s) => s.run);
  const stepIndex = useStore((s) => s.stepIndex);
  const showExplanations = useStore((s) => s.showExplanations);
  const showSQL = useStore((s) => s.showSQL);
  const presentation = useStore((s) => s.presentation);
  const leftOpen = useStore((s) => s.leftOpen);
  const step = run ? run.steps[stepIndex] : null;
  const big = presentation;

  const left = presentation || !leftOpen ? 'left-3' : 'left-3 lg:left-[396px]';

  return (
    <div className={`pointer-events-none absolute bottom-3 right-3 z-30 ${left} flex flex-col gap-2`}>
      <div id="dock-panel" className={`${panel} pointer-events-auto p-3`}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {run ? (
              <>
                <span className={`rounded-md px-2 py-0.5 font-mono text-xs font-extrabold text-slate-950 ${OP_STYLE[run.op].bg}`}>{run.op}</span>
                <span className="truncate text-sm font-semibold text-slate-200">{run.label.replace(/^\w+ · /, '')}</span>
              </>
            ) : (
              <span className="text-sm text-slate-400">Nenhuma operação em andamento</span>
            )}
          </div>
          <Controls />
        </div>

        {run && (
          <>
            <div className="mb-2 flex gap-1">
              {run.steps.map((s, i) => (
                <button
                  key={s.id}
                  title={`${i + 1}. ${s.title}`}
                  onClick={() => actions.goto(i)}
                  className={`h-2 flex-1 rounded-full transition ${
                    i === stepIndex
                      ? s.status === 'error'
                        ? 'bg-rose-400'
                        : 'bg-cyan-300'
                      : i < stepIndex
                        ? s.status === 'error'
                          ? 'bg-rose-500/60'
                          : 'bg-cyan-600/70'
                        : 'bg-white/10 hover:bg-white/25'
                  }`}
                />
              ))}
            </div>
            <StepProgress />
          </>
        )}

        {step ? (
          <div className="mt-3">
            <div className="mb-2 flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500">
                ETAPA {stepIndex + 1}/{run?.steps.length}
              </span>
              <span className="text-xs text-slate-500">·</span>
              <span className="text-xs font-semibold text-slate-400">
                {ZONE_DOCS[step.zone].icon} {ZONE_DOCS[step.zone].title}
              </span>
            </div>
            <h2 key={step.id} className={`anim-in font-bold ${big ? 'text-3xl' : 'text-xl'} ${step.status === 'error' ? 'text-rose-300' : step.status === 'ok' ? 'text-emerald-300' : 'text-white'}`}>
              {step.title}
            </h2>

            {showExplanations && (
              <div key={`c-${step.id}`} className={`anim-in mt-3 grid gap-3 ${showSQL && step.sql ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
                <Card icon="👤" title="O que o usuário está fazendo" big={big} tone="sky">
                  {step.user}
                </Card>
                <Card icon="⚙️" title="O que acontece internamente" big={big} tone="amber">
                  {step.internal}
                  {step.checks && (
                    <ul className="mt-2 space-y-1">
                      {step.checks.map((c, i) => (
                        <li key={c.label} className="check-in flex items-center gap-2 text-xs" style={{ animationDelay: `${i * 260}ms` }}>
                          <span className={c.ok ? 'text-emerald-400' : 'text-rose-400'}>{c.ok ? '✔' : '✖'}</span>
                          <span className={c.ok ? 'text-slate-300' : 'font-semibold text-rose-300'}>{c.label}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
                {showSQL && step.sql && (
                  <Card icon="🧾" title="Comando SQL" big={big} tone="violet">
                    <SqlCode sql={step.sql} className={big ? 'text-base' : ''} />
                  </Card>
                )}
              </div>
            )}
            {showExplanations && step.analogy && (
              <p className={`mt-2 text-amber-200/90 ${big ? 'text-base' : 'text-xs'}`}>🍽️ No dia a dia: {step.analogy}</p>
            )}
          </div>
        ) : (
          <div className="mt-2 grid gap-2 text-sm text-slate-400 md:grid-cols-3">
            <p>
              <b className="text-slate-200">1.</b> Preencha o formulário e clique em <b className="text-cyan-300">CADASTRAR</b> — ou use <b className="text-cyan-300">🚀 Iniciar</b>.
            </p>
            <p>
              <b className="text-slate-200">2.</b> Acompanhe os dados viajando: Usuário → Aplicação → SGBD → Banco.
            </p>
            <p>
              <b className="text-slate-200">3.</b> Experimente SELECT, UPDATE e DELETE na aba <b className="text-cyan-300">Operações SQL</b>.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

const TONES = {
  sky: 'border-sky-400/25 bg-sky-500/[0.07] text-sky-200',
  amber: 'border-amber-400/25 bg-amber-500/[0.07] text-amber-200',
  violet: 'border-violet-400/25 bg-violet-500/[0.07] text-violet-200',
};

function Card({ icon, title, children, big, tone }: { icon: string; title: string; children: ReactNode; big: boolean; tone: keyof typeof TONES }) {
  return (
    <div className={`rounded-xl border p-3 ${TONES[tone]}`}>
      <div className={`mb-1 font-bold uppercase tracking-wide ${big ? 'text-sm' : 'text-[11px]'}`}>
        {icon} {title}
      </div>
      <div className={`leading-relaxed text-slate-200 ${big ? 'text-lg' : 'text-[13px]'}`}>{children}</div>
    </div>
  );
}
