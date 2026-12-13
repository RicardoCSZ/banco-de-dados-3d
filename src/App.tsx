import { useEffect } from 'react';
import { actions, useStore } from './sim/store';
import type { CameraPreset } from './types';
import { Scene3D, TopBar, ToastView, Welcome } from './components/Chrome';
import { LeftPanel } from './components/LeftPanel';
import { RightPanel } from './components/RightPanel';
import { Dock } from './components/Dock';

const CAM_KEYS: Record<string, CameraPreset> = {
  '1': 'overview',
  '2': 'usuario',
  '3': 'aplicacao',
  '4': 'sgbd',
  '5': 'banco',
  '6': 'relacoes',
};

export default function App() {
  const leftOpen = useStore((s) => s.leftOpen);
  const presentation = useStore((s) => s.presentation);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      if (k === ' ') {
        e.preventDefault();
        actions.togglePlay();
      } else if (k === 'ArrowRight') actions.next();
      else if (k === 'ArrowLeft') actions.prev();
      else if (k === 'r' || k === 'R') actions.restart();
      else if (k === '+' || k === '=') actions.faster();
      else if (k === '-' || k === '_') actions.slower();
      else if (k === 'e' || k === 'E') actions.toggle('showExplanations');
      else if (k === 's' || k === 'S') actions.toggle('showSQL');
      else if (k === 'c' || k === 'C') actions.toggle('autoCamera');
      else if (k === 'f' || k === 'F') void actions.togglePresentation();
      else if (k === 'Escape') actions.select(null);
      else if (CAM_KEYS[k]) actions.camera(CAM_KEYS[k]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#040714] font-sans text-slate-100 antialiased">
      <Scene3D />
      <div className="pointer-events-none absolute inset-0">
        <TopBar />
        {!presentation && leftOpen && <LeftPanel />}
        {!presentation && <RightPanel />}
        <Dock />
        <ToastView />
      </div>
      <Welcome />
    </div>
  );
}
