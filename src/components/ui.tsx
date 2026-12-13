import type { ReactNode } from 'react';
import type { OpKind } from '../types';

export const panel = 'rounded-2xl border border-white/10 bg-slate-950/75 shadow-2xl shadow-black/40 backdrop-blur-xl';

export const OP_STYLE: Record<OpKind, { text: string; bg: string; ring: string }> = {
  INSERT: { text: 'text-emerald-300', bg: 'bg-emerald-500', ring: 'ring-emerald-400/50' },
  SELECT: { text: 'text-sky-300', bg: 'bg-sky-500', ring: 'ring-sky-400/50' },
  UPDATE: { text: 'text-amber-300', bg: 'bg-amber-500', ring: 'ring-amber-400/50' },
  DELETE: { text: 'text-rose-300', bg: 'bg-rose-500', ring: 'ring-rose-400/50' },
};

export function Btn({
  children,
  onClick,
  title,
  active,
  disabled,
  variant = 'ghost',
  className = '',
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  title?: string;
  active?: boolean;
  disabled?: boolean;
  variant?: 'ghost' | 'primary' | 'danger' | 'soft';
  className?: string;
  type?: 'button' | 'submit';
}) {
  const base =
    'inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition select-none disabled:cursor-not-allowed disabled:opacity-40';
  const v = {
    ghost: active
      ? 'bg-cyan-400/20 text-cyan-200 ring-1 ring-cyan-300/50'
      : 'bg-white/5 text-slate-200 hover:bg-white/10 ring-1 ring-white/10',
    primary: 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white hover:brightness-110 shadow-lg shadow-cyan-900/40',
    danger: 'bg-rose-600/90 text-white hover:bg-rose-500',
    soft: 'bg-white/10 text-white hover:bg-white/20',
  }[variant];
  return (
    <button type={type} title={title} onClick={onClick} disabled={disabled} className={`${base} ${v} ${className}`}>
      {children}
    </button>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 flex items-baseline justify-between text-xs font-semibold uppercase tracking-wide text-slate-400">
        {label}
        {hint && <span className="text-[10px] font-normal normal-case tracking-normal text-slate-500">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

export const inputCls =
  'w-full rounded-lg border border-white/10 bg-slate-900/80 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20';

const KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'INNER', 'JOIN', 'ON', 'LIKE', 'AND', 'OR', 'AS', 'NULL',
]);

export function SqlCode({ sql, className = '' }: { sql: string; className?: string }) {
  const tokens = sql.split(/('(?:[^']|'')*'|\b\d+\b|\b[A-Za-z_]+\b)/g);
  return (
    <pre className={`overflow-x-auto whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed text-slate-300 ${className}`}>
      {tokens.map((tk, i) => {
        if (!tk) return null;
        if (tk.startsWith("'")) return <span key={i} className="text-emerald-300">{tk}</span>;
        if (/^\d+$/.test(tk)) return <span key={i} className="text-amber-300">{tk}</span>;
        if (KEYWORDS.has(tk)) return <span key={i} className="font-bold text-fuchsia-400">{tk}</span>;
        if (/^[A-Z_]{2,}$/.test(tk)) return <span key={i} className="text-sky-300">{tk}</span>;
        return <span key={i}>{tk}</span>;
      })}
    </pre>
  );
}

export function Badge({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide ${className}`}>{children}</span>;
}
