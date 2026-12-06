// 작은 UI 컴포넌트 모음 (canvas 런타임 컴포넌트를 대신하는 가벼운 구현).
// 기존 파일이므로 수정하지 마세요. 실험 페이지에서는 import 해서 재사용해도 됩니다.
import { createContext, useContext, useEffect } from "react";
import type { CSSProperties, ReactNode } from "react";

export const theme = {
  bg: { base: "#0d0e11", subtle: "#1b1c21", elevated: "#15161a" },
  border: { default: "#2b2d34" },
  text: { primary: "#ececf1", secondary: "#a6a9b3", tertiary: "#7c7f8a" },
  font: {
    label: { fontSize: 13, lineHeight: "19px" } as CSSProperties,
    caption: { fontSize: 12, lineHeight: "17px" } as CSSProperties,
    mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  },
  weight: { semibold: 600 },
  accent: "#7aa2ff",
};
export function useGrokTheme() { return theme; }

const Depth = createContext(0);

export function Page({ title, summary, width, lang, children }: { title: string; summary?: string; width?: string; lang?: string; children?: ReactNode }) {
  useEffect(() => { document.title = title; if (lang) document.documentElement.lang = lang; }, [title, lang]);
  return (
    <main className={"page" + (width === "wide" ? " page-wide" : "")}>
      <header className="page-head">
        <h1>{title}</h1>
        {summary ? <p className="page-summary">{summary}</p> : null}
      </header>
      {children}
    </main>
  );
}

export function Section({ heading, children }: { heading?: string; children?: ReactNode }) {
  const d = useContext(Depth);
  const H = (d === 0 ? "h2" : "h3") as "h2" | "h3";
  return (
    <Depth.Provider value={d + 1}>
      <section className={d === 0 ? "section" : "section sub"}>
        {heading ? <H className="section-h">{heading}</H> : null}
        {children}
      </section>
    </Depth.Provider>
  );
}

export function Text({ children }: { children?: ReactNode }) { return <p className="text">{children}</p>; }

export function Properties({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="props">
      {items.map((x, k) => (
        <div className="prop" key={k}><dt>{x.label}</dt><dd>{x.value}</dd></div>
      ))}
    </dl>
  );
}

export function Select({ label, value, onChange, options }: { label?: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <label className="field">
      {label ? <span className="field-label">{label}</span> : null}
      <select className="ctl" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function Segmented({ options, value, onChange }: { options: { value: string; label: string; count?: number }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="seg" role="tablist">
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={o.value === value} className={o.value === value ? "on" : ""} onClick={() => onChange(o.value)}>
          {o.label}{typeof o.count === "number" ? <span className="count">{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

const ICONS: Record<string, string> = { play: "▶", refresh: "↻" };
export function Button({ label, variant, icon, onClick }: { label: string; variant?: "primary" | "quiet"; icon?: string; onClick?: () => void }) {
  return (
    <button type="button" className={"btn " + (variant === "primary" ? "btn-primary" : "btn-quiet")} onClick={onClick}>
      {icon && ICONS[icon] ? <span aria-hidden="true">{ICONS[icon]} </span> : null}{label}
    </button>
  );
}

export function CodeBlock({ children }: { children?: ReactNode }) { return <pre className="code">{children}</pre>; }

export function Input({ label, value, onChange, placeholder, action }: { label?: string; value: string; onChange: (v: string) => void; placeholder?: string; action?: { label: string; onClick: () => void } }) {
  return (
    <label className="field">
      {label ? <span className="field-label">{label}</span> : null}
      <span className="input-row">
        <input className="ctl" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && action) action.onClick(); }} />
        {action ? <button type="button" className="btn btn-quiet" onClick={action.onClick}>{action.label}</button> : null}
      </span>
    </label>
  );
}

export function LinkCards({ links }: { links: { title: string; site: string; href: string }[] }) {
  return (
    <div className="links">
      {links.map((l) => (
        <a key={l.href} className="link-card" href={l.href} target="_blank" rel="noreferrer">
          <span className="link-title">{l.title}</span><span className="link-site">{l.site}</span>
        </a>
      ))}
    </div>
  );
}

export function Callout({ lead, children }: { lead?: string; children?: ReactNode }) {
  return <div className="callout">{lead ? <strong>{lead}</strong> : null}<div>{children}</div></div>;
}
