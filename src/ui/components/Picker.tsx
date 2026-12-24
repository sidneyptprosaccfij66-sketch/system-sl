// A drop-down list in the look of the app, for a choice that is too long for the glass switch.
// The focus stays on the button; arrows, Home, End, Enter and Esc work as in a system list.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { prefersReducedMotion } from '../fx/motion';
import { order } from '../fx/movement';
import { Chevron } from './parts';

export interface PickerOption { value: string; label: string; /** Small text on the right. */ hint?: string }

export function Picker({ label, value, options, onChange }: { label: string; value: string; options: PickerOption[]; onChange: (value: string) => void }) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const chosen = Math.max(0, options.findIndex((o) => o.value === value));

  const show = () => { setAt(chosen); setOpen(true); };
  const hide = () => {
    const el = list.current;
    if (!el || prefersReducedMotion()) { setOpen(false); return; }
    el.style.pointerEvents = 'none';
    el.animate([{}, { transform: 'translateY(-6px) scale(.97)', opacity: 0 }], { duration: 130, easing: 'ease-in', fill: 'forwards' }).finished.then(() => setOpen(false), () => setOpen(false));
  };
  const take = (i: number) => { if (options[i].value !== value) onChange(options[i].value); hide(); };

  useEffect(() => {
    if (!open) return;
    // Like a system list: a press outside closes it and does nothing else (no step gets ticked by accident).
    const outside = (e: MouseEvent) => {
      if (root.current?.contains(e.target as Node)) return;
      e.preventDefault(); e.stopPropagation(); hide();
    };
    document.addEventListener('click', outside, true);
    return () => document.removeEventListener('click', outside, true);
  }, [open]);
  useEffect(() => { if (open) list.current?.children[at]?.scrollIntoView({ block: 'nearest' }); }, [open, at]);

  const onKey = (e: KeyboardEvent) => {
    const last = options.length - 1;
    const to = { ArrowDown: Math.min(last, at + 1), ArrowUp: Math.max(0, at - 1), Home: 0, End: last }[e.key];
    if (!open) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); show(); } return; }
    if (to !== undefined) { e.preventDefault(); setAt(to); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); take(at); }
    else if (e.key === 'Escape') { e.preventDefault(); hide(); }
    else if (e.key === 'Tab') hide();
  };

  return (
    <div ref={root} className="n-picker">
      <button type="button" role="combobox" aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}list`} aria-activedescendant={open ? `${id}${at}` : undefined}
        onClick={() => (open ? hide() : show())} onKeyDown={onKey}><span>{options[chosen]?.label}</span><Chevron /></button>
      {open && <ul ref={list} id={`${id}list`} role="listbox" aria-label={label}>
        {options.map((o, i) => (
          <li key={o.value} id={`${id}${i}`} role="option" aria-selected={i === chosen} aria-label={o.label} className={i === at ? 'is-at' : undefined} style={order(i)} onPointerMove={() => { if (i !== at) setAt(i); }} onClick={() => take(i)}>
            <span>{o.label}</span>{o.hint && <small>{o.hint}</small>}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>
          </li>
        ))}
      </ul>}
    </div>
  );
}
