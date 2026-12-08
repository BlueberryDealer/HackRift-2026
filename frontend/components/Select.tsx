"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Chevron, LIST_CLASS, Tick, optionClass } from "./listbox";

export interface SelectOption {
  value: string; // "" = no answer ("Skip", "Prefer not to say")
  label: string;
}

/** A dropdown that looks like the programme picker (the native <select> can't be styled to match).
 *  Select-only combobox pattern: the button keeps focus; arrows, Home/End, Enter/Space, Esc and
 *  typing a letter all work. `placeholder` shows when the value matches no option. */
export function Select({
  id,
  value,
  options,
  onChange,
  placeholder = "Select…",
  ariaLabel,
  disabled,
  style,
}: {
  id?: string;
  value: string;
  options: SelectOption[];
  onChange: (v: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  style?: React.CSSProperties;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });

  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  useEffect(() => {
    if (open) list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function show() {
    if (disabled) return;
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  }

  function pick(i: number) {
    const o = options[i];
    if (o) onChange(o.value);
    setOpen(false);
  }

  function typeahead(ch: string) {
    const now = Date.now();
    const t = typed.current;
    t.text = now - t.at > 700 ? ch : t.text + ch;
    t.at = now;
    const from = open ? active : Math.max(0, options.findIndex((o) => o.value === value));
    const order = [...options.keys()].map((k) => (from + (t.text.length === 1 ? 1 : 0) + k) % options.length);
    const hit = order.find((i) => options[i].label.toLowerCase().startsWith(t.text));
    if (hit == null) return;
    if (open) setActive(hit);
    else onChange(options[hit].value);
  }

  function onKey(e: React.KeyboardEvent<HTMLButtonElement>) {
    const last = options.length - 1;
    if (e.key.length === 1 && /\S/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      typeahead(e.key.toLowerCase());
      return;
    }
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === "ArrowDown") setActive((i) => Math.min(last, i + 1));
    else if (e.key === "ArrowUp") setActive((i) => Math.max(0, i - 1));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(last);
    else if (e.key === "Enter" || e.key === " ") pick(active);
    else if (e.key === "Escape") setOpen(false);
    else if (e.key === "Tab") {
      setOpen(false);
      return;
    } else return;
    e.preventDefault();
  }

  return (
    <div ref={wrap} className="relative" style={style}>
      <button
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        disabled={disabled}
        className="field relative text-left disabled:opacity-60"
        style={{ paddingRight: "2.25rem" }} // .field's padding beats Tailwind's pr-*: room for the chevron
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
      >
        <span className={`block truncate ${current ? "" : "text-muted"}`}>{current?.label ?? placeholder}</span>
        <Chevron open={open} />
      </button>
      {open && (
        <ul ref={list} id={listId} role="listbox" aria-label={ariaLabel} className={LIST_CLASS}>
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${listId}-${i}`}
              data-i={i}
              role="option"
              aria-selected={o.value === value}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(i)}
              className={optionClass(i === active, o.value === "", true)}
            >
              <span>{o.label}</span>
              {o.value === value && <Tick />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Options from plain strings (value = label), with an optional "no answer" first. */
export const opts = (values: readonly string[], none?: string): SelectOption[] => [
  ...(none ? [{ value: "", label: none }] : []),
  ...values.map((v) => ({ value: v, label: v })),
];
