"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { filterGroups } from "@/lib/programmes";
import { Chevron, GROUP_CLASS, LIST_CLASS, Tick, optionClass } from "./listbox";
import type { ProgrammeGroup } from "@/lib/types";

const SKIP = "My programme isn't listed / skip";

/** Searchable programme list grouped by school. A fixed-height list with "not listed / skip" first. */
export function ProgrammePicker({
  id,
  groups,
  value,
  disabled,
  onChange,
}: {
  id: string;
  groups: ProgrammeGroup[];
  value: string | null;
  disabled?: boolean;
  onChange: (v: string | null) => void;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const shown = useMemo(() => filterGroups(groups, query), [groups, query]);
  // Flat option list in display order: skip first, then each group's programmes.
  const flat = useMemo(() => [null, ...shown.flatMap((g) => g.programmes)] as (string | null)[], [shown]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  useEffect(() => {
    list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function openList() {
    if (disabled) return;
    setQuery("");
    setActive(Math.max(0, flat.indexOf(value)));
    setOpen(true);
  }

  function pick(v: string | null) {
    onChange(v);
    setOpen(false);
    setQuery("");
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open && (e.key === "ArrowDown" || e.key === "Enter")) {
      e.preventDefault();
      openList();
      return;
    }
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(flat.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(flat[active] ?? null);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  }

  const placeholder = disabled ? "Choose a university first" : "Search your programme";
  let i = 0;
  const option = (v: string | null, label: string) => {
    const idx = i++;
    const selected = v === value;
    return (
      <li
        key={`${idx}-${label}`}
        id={`${listId}-${idx}`}
        data-i={idx}
        role="option"
        aria-selected={selected}
        onMouseDown={(e) => e.preventDefault()}
        onMouseEnter={() => setActive(idx)}
        onClick={() => pick(v)}
        className={optionClass(idx === active, v == null)}
      >
        <span>{label}</span>
        {selected && <Tick />}
      </li>
    );
  };

  return (
    <div ref={wrap} className="relative">
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        autoComplete="off"
        disabled={disabled}
        className="field disabled:opacity-60"
        style={{ paddingRight: "2.25rem" }} // .field's padding beats Tailwind's pr-*: room for the chevron
        placeholder={placeholder}
        value={open ? query : (value ?? "")}
        onFocus={openList}
        onClick={() => !open && openList()}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(e.target.value ? 1 : 0);
          if (!open) setOpen(true);
        }}
        onKeyDown={onKey}
      />
      <Chevron open={open} />
      {open && (
        <ul
          ref={list}
          id={listId}
          role="listbox"
          className={`${LIST_CLASS} right-0`}
        >
          {option(null, SKIP)}
          {shown.map((g) => (
            <li key={g.group} role="presentation">
              <div className={GROUP_CLASS}>
                {g.group}
              </div>
              <ul role="group" aria-label={g.group}>
                {g.programmes.map((p) => option(p, p))}
              </ul>
            </li>
          ))}
          {!shown.length && <li className="px-3 py-2 text-sm text-muted">No match. Pick &ldquo;not listed&rdquo; above.</li>}
        </ul>
      )}
    </div>
  );
}
