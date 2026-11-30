import { useEffect, useState } from 'react';
import { evalExpr } from '../lib/expr';

/** Pole liczbowe: zatwierdza Enterem lub po wyjściu, przyjmuje wyrażenia (np. 450+2*15). */
export function NumberField({
  value, onCommit, label, unit, step = 1, min, digits = 2, disabled,
}: {
  value: number;
  onCommit: (v: number) => void;
  label?: string;
  unit?: string;
  step?: number;
  min?: number;
  digits?: number;
  disabled?: boolean;
}) {
  const show = (v: number) => String(Number(v.toFixed(digits)));
  const [text, setText] = useState(show(value));
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setText(show(value));
  }, [value, editing]);

  const commit = () => {
    setEditing(false);
    let v: number;
    try {
      v = evalExpr(text);
    } catch {
      return setText(show(value));
    }
    if (!Number.isFinite(v)) return setText(show(value));
    if (min !== undefined) v = Math.max(min, v);
    if (Math.abs(v - value) > 1e-9) onCommit(v);
    setText(show(v));
  };

  return (
    <label className="num-field">
      {label && <span className="lbl">{label}</span>}
      <input
        value={text}
        disabled={disabled}
        onFocus={(e) => {
          setEditing(true);
          e.target.select();
        }}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') {
            setText(show(value));
            setEditing(false);
            (e.target as HTMLInputElement).blur();
          }
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const d = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
            const nv = min !== undefined ? Math.max(min, value + d) : value + d;
            onCommit(nv);
          }
        }}
      />
      {unit && <span className="unit">{unit}</span>}
    </label>
  );
}
