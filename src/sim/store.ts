import { useSyncExternalStore } from 'react';
import type { CameraPreset, DB, OpKind, RelationId, Run, Selection, Step } from '../types';
import { initialDb } from '../data/initial';
import type { FkPolicy } from './operations';

export type Mode = 'professor' | 'aluno';
export type Tab = 'cadastro' | 'operacoes' | 'relacoes';

export interface Toast {
  id: number;
  kind: 'ok' | 'error' | 'info';
  title: string;
  text: string;
}

export interface OpRequest {
  op: OpKind;
  id?: number;
  nonce: number;
}

export interface State {
  mode: Mode;
  welcome: boolean;
  db: DB;
  run: Run | null;
  stepIndex: number;
  playing: boolean;
  speed: number;
  manual: boolean;
  showExplanations: boolean;
  showSQL: boolean;
  autoCamera: boolean;
  showRelations: boolean;
  presentation: boolean;
  leftOpen: boolean;
  tab: Tab;
  fkPolicy: FkPolicy;
  selection: Selection;
  focusRelation: RelationId | null;
  camera: { preset: CameraPreset; nonce: number };
  toast: Toast | null;
  opRequest: OpRequest | null;
  /** Incrementa sempre que o banco ou a execução mudam (usado pela cena 3D) */
  version: number;
}

export const SPEEDS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3];

let state: State = {
  mode: 'professor',
  welcome: true,
  db: initialDb(),
  run: null,
  stepIndex: 0,
  playing: false,
  speed: 1,
  manual: false,
  showExplanations: true,
  showSQL: true,
  autoCamera: true,
  showRelations: true,
  presentation: false,
  leftOpen: true,
  tab: 'cadastro',
  fkPolicy: 'RESTRICT',
  selection: null,
  focusRelation: null,
  camera: { preset: 'overview', nonce: 0 },
  toast: null,
  opRequest: null,
  version: 0,
};

const listeners = new Set<() => void>();

/** Relógio da etapa atual (ms). Mutável e fora do React para não re-renderizar a cada frame. */
export const clock = { elapsed: 0 };

export const getState = (): State => state;

export function setState(patch: Partial<State> | ((s: State) => Partial<State>)): void {
  const p = typeof patch === 'function' ? patch(state) : patch;
  state = { ...state, ...p };
  listeners.forEach((l) => l());
}

export function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useStore<T>(selector: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state));
}

export function displayedDb(s: State): DB {
  if (!s.run) return s.db;
  return s.run.steps[s.stepIndex].view === 'after' ? s.run.after : s.run.before;
}

export function currentStep(s: State): Step | null {
  return s.run ? s.run.steps[s.stepIndex] : null;
}

export function stepProgress(s: State): number {
  const st = currentStep(s);
  if (!st) return 0;
  return Math.min(1, clock.elapsed / st.duration);
}

export function isFinished(s: State): boolean {
  return Boolean(s.run && s.stepIndex === s.run.steps.length - 1 && clock.elapsed >= s.run.steps[s.stepIndex].duration);
}

let toastSeq = 0;
let toastTimer: number | undefined;

function goStep(i: number): void {
  const s = state;
  if (!s.run) return;
  const last = s.run.steps.length - 1;
  const idx = Math.max(0, Math.min(last, i));
  clock.elapsed = 0;
  setState({ stepIndex: idx });
  if (idx === last) {
    actions.toast(s.run.ok ? 'ok' : 'error', s.run.ok ? 'Operação concluída' : 'Operação recusada', s.run.message);
  }
}

export const actions = {
  startRun(run: Run) {
    clock.elapsed = 0;
    setState((s) => ({ run, db: run.after, stepIndex: 0, playing: true, selection: null, version: s.version + 1, toast: null }));
  },
  play() {
    const s = state;
    if (!s.run) return;
    const st = s.run.steps[s.stepIndex];
    if (clock.elapsed >= st.duration) {
      goStep(s.stepIndex < s.run.steps.length - 1 ? s.stepIndex + 1 : 0);
    }
    setState({ playing: true });
  },
  pause() {
    setState({ playing: false });
  },
  togglePlay() {
    if (state.playing) actions.pause();
    else actions.play();
  },
  next() {
    const s = state;
    if (s.run && s.stepIndex < s.run.steps.length - 1) goStep(s.stepIndex + 1);
  },
  prev() {
    const s = state;
    if (s.run && s.stepIndex > 0) goStep(s.stepIndex - 1);
    else clock.elapsed = 0;
  },
  goto(i: number) {
    goStep(i);
  },
  restart() {
    if (!state.run) return;
    goStep(0);
    setState({ playing: true });
  },
  faster() {
    const i = SPEEDS.indexOf(state.speed);
    setState({ speed: SPEEDS[Math.min(SPEEDS.length - 1, i + 1)] });
  },
  slower() {
    const i = SPEEDS.indexOf(state.speed);
    setState({ speed: SPEEDS[Math.max(0, i - 1)] });
  },
  toggle(key: 'showExplanations' | 'showSQL' | 'autoCamera' | 'showRelations' | 'manual' | 'leftOpen') {
    setState((s) => ({ [key]: !s[key] }) as Partial<State>);
  },
  setMode(mode: Mode) {
    setState({ mode, autoCamera: mode === 'professor', welcome: false });
  },
  camera(preset: CameraPreset) {
    setState((s) => ({ camera: { preset, nonce: s.camera.nonce + 1 } }));
  },
  select(selection: Selection) {
    setState({ selection });
  },
  focusRelation(r: RelationId | null) {
    setState({ focusRelation: r, showRelations: true });
    if (r) actions.camera('relacoes');
  },
  setPolicy(fkPolicy: FkPolicy) {
    setState({ fkPolicy });
  },
  setTab(tab: Tab) {
    setState({ tab, leftOpen: true });
  },
  request(op: OpKind, id?: number) {
    setState((s) => ({
      tab: op === 'INSERT' ? 'cadastro' : 'operacoes',
      leftOpen: true,
      presentation: false,
      opRequest: { op, id, nonce: (s.opRequest?.nonce ?? 0) + 1 },
    }));
  },
  resetDb() {
    clock.elapsed = 0;
    setState((s) => ({ db: initialDb(), run: null, stepIndex: 0, playing: false, selection: null, version: s.version + 1 }));
    actions.toast('info', 'Banco reiniciado', 'Os dados voltaram ao estado inicial.');
  },
  toast(kind: Toast['kind'], title: string, text: string) {
    const id = ++toastSeq;
    setState({ toast: { id, kind, title, text } });
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      if (state.toast?.id === id) setState({ toast: null });
    }, 5500);
  },
  dismissToast() {
    setState({ toast: null });
  },
  closeWelcome() {
    setState({ welcome: false });
  },
  openWelcome() {
    setState({ welcome: true });
  },
  async togglePresentation() {
    const on = !state.presentation;
    setState({ presentation: on });
    try {
      if (on && !document.fullscreenElement) await document.documentElement.requestFullscreen();
      if (!on && document.fullscreenElement) await document.exitFullscreen();
    } catch {
      /* fullscreen pode ser bloqueado (ex.: iframe); o modo apresentação continua ativo */
    }
  },
};

/* Loop de animação da simulação */
let last = typeof performance !== 'undefined' ? performance.now() : 0;
function tick(now: number) {
  const dt = Math.min(100, now - last);
  last = now;
  const s = state;
  if (s.playing && s.run) {
    const st = s.run.steps[s.stepIndex];
    clock.elapsed += dt * s.speed;
    if (clock.elapsed >= st.duration) {
      const lastIdx = s.run.steps.length - 1;
      if (s.manual || s.stepIndex >= lastIdx) {
        clock.elapsed = st.duration;
        setState({ playing: false });
      } else {
        goStep(s.stepIndex + 1);
      }
    }
  }
  requestAnimationFrame(tick);
}

if (typeof window !== 'undefined') {
  requestAnimationFrame(tick);
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && state.presentation) setState({ presentation: false });
  });
}
