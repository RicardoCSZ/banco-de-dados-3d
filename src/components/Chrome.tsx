import { useEffect, useRef, useState } from 'react';
import { actions, useStore } from '../sim/store';
import type { CameraPreset } from '../types';
import { SceneController } from '../three/SceneController';
import { Btn, panel } from './ui';

export function Scene3D() {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    let ctrl: SceneController | null = null;
    try {
      ctrl = new SceneController(ref.current);
    } catch (e) {
      console.error(e);
      setError('Não foi possível iniciar o 3D (WebGL). Atualize o navegador ou ative a aceleração de hardware.');
    }
    return () => ctrl?.dispose();
  }, []);
  return (
    <div ref={ref} className="absolute inset-0">
      {error && <div className="absolute inset-0 flex items-center justify-center p-8 text-center text-rose-300">{error}</div>}
    </div>
  );
}

const CAMS: { id: CameraPreset; label: string }[] = [
  { id: 'overview', label: 'Visão geral' },
  { id: 'usuario', label: 'Usuário' },
  { id: 'aplicacao', label: 'Aplicação' },
  { id: 'sgbd', label: 'SGBD' },
  { id: 'banco', label: 'Banco' },
  { id: 'relacoes', label: 'Relações' },
];

export function TopBar() {
  const mode = useStore((s) => s.mode);
  const leftOpen = useStore((s) => s.leftOpen);
  const presentation = useStore((s) => s.presentation);
  const showRelations = useStore((s) => s.showRelations);

  return (
    <header className={`${panel} pointer-events-auto absolute left-3 right-3 top-3 z-40 flex h-12 items-center gap-2 px-3`}>
      {!presentation && (
        <button onClick={() => actions.toggle('leftOpen')} className="rounded-lg px-2 py-1 text-lg text-slate-300 hover:bg-white/10" title="Mostrar/ocultar painel">
          ☰
        </button>
      )}
      <div className="flex min-w-0 items-center gap-2">
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-cyan-400 to-blue-600 text-base shadow-lg shadow-cyan-500/30">🗄️</div>
        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm font-extrabold tracking-wide text-white">Como funciona um Banco de Dados</div>
          <div className="hidden truncate text-[11px] text-slate-400 sm:block">Simulação 3D interativa · Usuário → Aplicação → SGBD → Banco</div>
        </div>
      </div>

      <div className="ml-auto hidden items-center gap-1 xl:flex">
        {CAMS.map((c) => (
          <button key={c.id} onClick={() => actions.camera(c.id)} className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-400 hover:bg-white/10 hover:text-white">
            {c.label}
          </button>
        ))}
      </div>

      <div className="ml-auto flex items-center gap-1.5 xl:ml-2">
        <Btn active={showRelations} onClick={() => actions.toggle('showRelations')} className="hidden py-1.5 text-xs md:inline-flex" title="Linhas de relacionamento">
          🔗
        </Btn>
        <div className="flex rounded-xl bg-white/5 p-0.5 ring-1 ring-white/10">
          {(['professor', 'aluno'] as const).map((m) => (
            <button
              key={m}
              onClick={() => actions.setMode(m)}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${mode === m ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:text-white'}`}
            >
              {m === 'professor' ? '🎓 Professor' : '🧑‍🎓 Aluno'}
            </button>
          ))}
        </div>
        <Btn onClick={actions.resetDb} className="py-1.5 text-xs" title="Volta o banco aos dados iniciais">
          ↺ <span className="hidden sm:inline">Banco</span>
        </Btn>
        <Btn onClick={actions.openWelcome} className="py-1.5 text-xs" title="Ajuda e atalhos">
          ?
        </Btn>
        {presentation && (
          <Btn onClick={() => void actions.togglePresentation()} className="py-1.5 text-xs">
            Sair da apresentação
          </Btn>
        )}
        {!leftOpen && !presentation && <span className="sr-only">painel oculto</span>}
      </div>
    </header>
  );
}

export function ToastView() {
  const toast = useStore((s) => s.toast);
  if (!toast) return null;
  const tone =
    toast.kind === 'ok'
      ? 'border-emerald-400/40 bg-emerald-950/85 text-emerald-100'
      : toast.kind === 'error'
        ? 'border-rose-400/40 bg-rose-950/85 text-rose-100'
        : 'border-sky-400/40 bg-slate-900/90 text-sky-100';
  return (
    <div className="pointer-events-none absolute left-1/2 top-[4.5rem] z-50 w-[min(520px,calc(100vw-2rem))] -translate-x-1/2">
      <div key={toast.id} className={`toast-in pointer-events-auto flex items-start gap-3 rounded-2xl border p-4 shadow-2xl backdrop-blur-xl ${tone}`}>
        <span className="text-2xl">{toast.kind === 'ok' ? '✅' : toast.kind === 'error' ? '⛔' : 'ℹ️'}</span>
        <div className="flex-1">
          <div className="font-bold">{toast.title}</div>
          <div className="text-sm opacity-90">{toast.text}</div>
        </div>
        <button onClick={actions.dismissToast} className="opacity-60 hover:opacity-100">
          ✕
        </button>
      </div>
    </div>
  );
}

const SHORTCUTS: [string, string][] = [
  ['Espaço', 'Play / pausa'],
  ['→ / ←', 'Avançar / voltar etapa'],
  ['R', 'Reiniciar simulação'],
  ['+ / −', 'Velocidade'],
  ['E', 'Explicações'],
  ['S', 'Comandos SQL'],
  ['C', 'Câmera automática'],
  ['F', 'Tela cheia / apresentação'],
  ['1 a 6', 'Câmeras: geral, usuário, aplicação, SGBD, banco, relações'],
];

export function Welcome() {
  const open = useStore((s) => s.welcome);
  if (!open) return null;
  return (
    <div className="absolute inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <div className={`${panel} anim-in max-h-full w-full max-w-2xl overflow-auto p-6`}>
        <div className="mb-1 text-xs font-bold uppercase tracking-[0.2em] text-cyan-300">Aula de Banco de Dados</div>
        <h1 className="mb-2 text-2xl font-extrabold text-white sm:text-3xl">Como funciona um Banco de Dados?</h1>
        <p className="mb-5 text-sm leading-relaxed text-slate-300">
          Acompanhe uma informação desde o clique do usuário até ser gravada no disco. Cada operação mostra, ao mesmo tempo, <b className="text-sky-300">o que o usuário faz</b>,{' '}
          <b className="text-amber-300">o que acontece dentro do banco</b> e <b className="text-violet-300">qual comando SQL representa isso</b>.
        </p>
        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          <button onClick={() => actions.setMode('professor')} className="rounded-2xl border border-cyan-400/30 bg-cyan-500/10 p-4 text-left transition hover:bg-cyan-500/20">
            <div className="text-lg font-bold text-cyan-200">🎓 Modo Professor</div>
            <div className="mt-1 text-xs text-slate-300">Controle total: play, pausa, etapas, velocidade, câmera automática, explicações e tela cheia para projetar.</div>
          </button>
          <button onClick={() => actions.setMode('aluno')} className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 text-left transition hover:bg-emerald-500/20">
            <div className="text-lg font-bold text-emerald-200">🧑‍🎓 Modo Aluno</div>
            <div className="mt-1 text-xs text-slate-300">Exploração livre: clique nas tabelas e registros, execute operações e veja o resultado de cada uma.</div>
          </button>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">Atalhos de teclado</div>
          <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
            {SHORTCUTS.map(([k, d]) => (
              <div key={k} className="flex items-center gap-2 text-xs text-slate-300">
                <kbd className="min-w-[56px] rounded-md border border-white/15 bg-white/5 px-1.5 py-0.5 text-center font-mono text-[11px] text-slate-200">{k}</kbd>
                {d}
              </div>
            ))}
          </div>
        </div>
        <div className="mt-4 text-right">
          <Btn onClick={actions.closeWelcome}>Fechar</Btn>
        </div>
      </div>
    </div>
  );
}
