// 기존 앱 본체 (canvas 버전 page.canvas.tsx 에서 이식). 새 기능은 experiments/ 에 추가하세요 — 이 파일은 수정하지 마세요.
import { useState, useMemo, useRef, useEffect } from "react";
import type { ReactNode, CSSProperties, PointerEvent as RPointerEvent } from "react";
import { Page, Section, Text, Properties, Select, Segmented, Button, CodeBlock, Input, LinkCards, Callout, useGrokTheme } from "./ui";
import { ELS, OPTS, ITEMS, UPN, HEART, origSrc, upSrc } from "./data";
import type { Item } from "./data";
import { DeepZoom16, dz16For } from "./DeepZoom16";

function nsfwSrc(it: Item): string {
  const n = String(it.i + 1).padStart(3, "0");
  return import.meta.env.BASE_URL + "images/nsfw/" + n + ".jpg";
}

const FAV_KEY = "imgdogam-favs-v1";
type FavStore = { kind: string; read: () => number[]; write: (a: number[]) => void };

function parseIds(raw: string | null): number[] {
  if (!raw) return [];
  try {
    const a = JSON.parse(raw);
    if (Array.isArray(a)) return a.filter((x) => typeof x === "number" && x >= 0 && x < ITEMS.length);
  } catch (err) { /* ignore */ }
  return [];
}

function openStore(): FavStore {
  const kinds: string[] = [];
  const readers: (() => number[])[] = [];
  const writers: ((s: string) => void)[] = [];
  try {
    const ls = window.localStorage;
    ls.setItem("__imgdogam_t", "1");
    ls.removeItem("__imgdogam_t");
    kinds.push("local");
    readers.push(() => parseIds(ls.getItem(FAV_KEY)));
    writers.push((s) => ls.setItem(FAV_KEY, s));
  } catch (err) { /* blocked */ }
  try {
    const ss = window.sessionStorage;
    ss.setItem("__imgdogam_t", "1");
    ss.removeItem("__imgdogam_t");
    kinds.push("session");
    readers.push(() => parseIds(ss.getItem(FAV_KEY)));
    writers.push((s) => ss.setItem(FAV_KEY, s));
  } catch (err) { /* blocked */ }
  try {
    const nm = window.name;
    if (typeof nm === "string" && (nm === "" || nm.indexOf("imgdogam:") === 0)) {
      kinds.push("name");
      readers.push(() => (window.name.indexOf("imgdogam:") === 0 ? parseIds(window.name.slice(9)) : []));
      writers.push((s) => { window.name = "imgdogam:" + s; });
    }
  } catch (err) { /* blocked */ }
  return {
    kind: kinds.length > 0 ? kinds[0] : "memory",
    read: () => {
      for (let k = 0; k < readers.length; k++) {
        try { const r = readers[k](); if (r.length > 0) return r; } catch (err) { /* next */ }
      }
      return [];
    },
    write: (a) => {
      const s = JSON.stringify(a);
      writers.forEach((w) => { try { w(s); } catch (err) { /* ignore */ } });
    },
  };
}

function fallbackCopy(text: string): void {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand("copy"); } catch (err) { /* ignore */ }
  document.body.removeChild(ta);
}

function copyText(text: string): void {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
      return;
    }
  } catch (err) { /* fall through */ }
  fallbackCopy(text);
}

function CopyBtn({ label, text }: { label: string; text: string }) {
  const [done, setDone] = useState<boolean>(false);
  return (
    <Button
      label={done ? "복사됨" : label}
      variant="quiet"
      onClick={() => {
        copyText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    />
  );
}

function Thumb({ it, nsfw }: { it: Item; nsfw?: boolean }) {
  const theme = useGrokTheme();
  return (
    <div style={{ position: "relative", width: "100%", aspectRatio: `${it.w} / ${it.h}`, overflow: "hidden", background: theme.bg.subtle }}>
      <img src={nsfw ? nsfwSrc(it) : origSrc(it)} alt={it.subj} loading="lazy" decoding="async" draggable={false} style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }} onError={(e) => { if (nsfw) (e.currentTarget as HTMLImageElement).src = origSrc(it); }} />
    </div>
  );
}

function Card({ it, fav, onFav, onOpen, nsfw }: { it: Item; fav: boolean; onFav: (i: number) => void; onOpen: (i: number) => void; nsfw?: boolean }) {
  const theme = useGrokTheme();
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(it.i)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(it.i); } }}
      style={{ border: `1px solid ${theme.border.default}`, borderRadius: 16, overflow: "hidden", cursor: "pointer", background: theme.bg.elevated, display: "flex", flexDirection: "column", minWidth: 0 }}
    >
      <div style={{ position: "relative" }}>
        <Thumb it={it} nsfw={nsfw} />
        <button
          type="button"
          aria-label={fav ? "즐겨찾기 해제" : "즐겨찾기 추가"}
          aria-pressed={fav}
          onClick={(e) => { e.stopPropagation(); onFav(it.i); }}
          onKeyDown={(e) => e.stopPropagation()}
          style={{ position: "absolute", top: 8, right: 8, width: 36, height: 36, borderRadius: 999, border: "none", cursor: "pointer", background: "rgba(0,0,0,0.5)", color: fav ? HEART : "#fff", fontSize: 19, lineHeight: "36px", padding: 0, textAlign: "center" }}
        >
          {fav ? "♥" : "♡"}
        </button>
        {it.i < UPN ? (
          <span style={{ position: "absolute", top: 10, left: 10, padding: "3px 9px", borderRadius: 999, fontSize: 11, background: "rgba(0,0,0,0.55)", color: "#fff" }}>4× 비교</span>
        ) : null}
      </div>
      <div style={{ padding: "12px 14px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ ...theme.font.label, fontWeight: theme.weight.semibold, color: theme.text.primary }}>
          {String(it.i + 1).padStart(3, "0")} · {it.subj}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          {ELS.map((el, k) => (
            <div key={k} style={{ display: "flex", gap: 8, alignItems: "baseline", ...theme.font.caption }}>
              <span style={{ flex: "none", width: 38, color: theme.text.tertiary }}>{el}</span>
              <span style={{ color: theme.text.primary, minWidth: 0 }}>{OPTS[k][it.t[k]][0]}</span>
            </div>
          ))}
        </div>
        <div style={{ ...theme.font.caption, color: theme.text.secondary }}>{it.n}</div>
      </div>
    </div>
  );
}

const VBTN: CSSProperties = {
  background: "rgba(255,255,255,0.14)", color: "#fff", border: "1px solid rgba(255,255,255,0.28)",
  borderRadius: 999, padding: "7px 13px", cursor: "pointer", font: "inherit", fontSize: 13, lineHeight: "18px",
};

function VCopy({ label, text }: { label: string; text: string }) {
  const [done, setDone] = useState<boolean>(false);
  return (
    <button
      type="button"
      style={VBTN}
      onClick={() => { copyText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}
    >
      {done ? "복사됨" : label}
    </button>
  );
}

type CmpMode = "off" | "slide" | "side";

type ViewerProps = {
  ids: number[]; pos: number; play: boolean; wantFs: boolean; favs: number[];
  onFav: (id: number) => void; onClose: () => void; onPos: (p: number) => void; onPlay: (b: boolean) => void; onPick: (k: number, o: number) => void;
};

function Viewer({ ids, pos, play, wantFs, favs, onFav, onClose, onPos, onPlay, onPick }: ViewerProps) {
  const theme = useGrokTheme();
  const it = ITEMS[ids[pos]];
  const n = ids.length;
  const isFav = favs.indexOf(it.i) >= 0;
  const canCmp = it.i < UPN;
  const ref = useRef<HTMLDivElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ x: number; y: number; on: boolean }>({ x: 0, y: 0, on: false });
  const pressRef = useRef<boolean>(false);
  const uiTimer = useRef<number | null>(null);
  const wheelAt = useRef<number>(0);
  const [fs, setFs] = useState<boolean>(false);
  const [box, setBox] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [info, setInfo] = useState<boolean>(false);
  const [ui, setUi] = useState<boolean>(true);
  const [drag, setDrag] = useState<number>(0);
  const [slide, setSlide] = useState<{ x: number; o: number; t: boolean }>({ x: 0, o: 1, t: false });
  const [cmp, setCmp] = useState<CmpMode>("off");
  const [zoom, setZoom] = useState<boolean>(false);
  const [split, setSplit] = useState<number>(0.5);
  const [org, setOrg] = useState<{ x: number; y: number }>({ x: 50, y: 50 });
  const eff: CmpMode = canCmp ? cmp : "off";
  const dz16 = dz16For(it.i);
  const [dzOpen, setDzOpen] = useState<boolean>(false);

  const canFs = typeof document !== "undefined" && !!document.fullscreenEnabled;

  const bump = () => {
    setUi(true);
    if (uiTimer.current !== null) window.clearTimeout(uiTimer.current);
    uiTimer.current = window.setTimeout(() => setUi(false), 3200);
  };

  const go = (d: number) => {
    if (n < 2) return;
    onPos((pos + d + n) % n);
    setSlide({ x: d * 60, o: 0, t: false });
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setSlide({ x: 0, o: 1, t: true }));
    });
  };
  const goRef = useRef(go);
  goRef.current = go;

  const toggleFs = () => {
    const el = ref.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => undefined);
      } else if (el.requestFullscreen) {
        el.requestFullscreen().catch(() => undefined);
      }
    } catch (err) { /* fullscreen not allowed here */ }
  };
  const toggleFsRef = useRef(toggleFs);
  toggleFsRef.current = toggleFs;
  const cycleCmp = () => {
    if (!canCmp) return;
    setCmp((m) => (m === "off" ? "slide" : m === "slide" ? "side" : "off"));
    setSplit(0.5);
  };
  const keyRef = useRef<(k: string) => void>(() => undefined);
  keyRef.current = (k: string) => {
    if (k === "ArrowRight") goRef.current(1);
    else if (k === "ArrowLeft") goRef.current(-1);
    else if (k === "Escape") onClose();
    else if (k === "i" || k === "I") setInfo((v) => !v);
    else if (k === " ") onPlay(!play);
    else if (k === "f" || k === "F") toggleFsRef.current();
    else if (k === "l" || k === "L" || k === "h" || k === "H") onFav(it.i);
    else if (k === "c" || k === "C") cycleCmp();
    else if (k === "x" || k === "X") { if (dz16) { onPlay(false); setDzOpen(true); } }
    else if (k === "z" || k === "Z") { if (canCmp && cmp !== "off") setZoom((v) => !v); }
    bump();
  };

  // size of the viewer, to fit the image as large as possible
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const measure = () => setBox({ w: root.clientWidth, h: root.clientHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onFs = () => setFs(!!document.fullscreenElement && document.fullscreenElement === ref.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (["ArrowRight", "ArrowLeft", "Escape", " "].indexOf(e.key) >= 0) e.preventDefault();
      keyRef.current(e.key);
    };
    window.addEventListener("keydown", onKey);
    const root = ref.current;
    const onWheel = (e: WheelEvent) => {
      const dr = drawerRef.current;
      if (dr && e.target instanceof Node && dr.contains(e.target)) return;
      e.preventDefault();
      const now = Date.now();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(d) > 20 && now - wheelAt.current > 450) {
        wheelAt.current = now;
        goRef.current(d > 0 ? 1 : -1);
      }
    };
    if (root) root.addEventListener("wheel", onWheel, { passive: false });
    if (root) { try { root.focus({ preventScroll: true }); } catch (err) { /* ignore */ } }
    bump();
    if (wantFs && canFs && root) {
      try { root.requestFullscreen().catch(() => undefined); } catch (err) { /* ignore */ }
    }
    return () => {
      window.removeEventListener("keydown", onKey);
      if (root) root.removeEventListener("wheel", onWheel);
      if (uiTimer.current !== null) window.clearTimeout(uiTimer.current);
      try { if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined); } catch (err) { /* ignore */ }
    };
  }, []);

  useEffect(() => {
    if (!play) return;
    const id = window.setInterval(() => goRef.current(1), 4500);
    return () => window.clearInterval(id);
  }, [play]);

  // preload neighbours so swiping feels instant
  useEffect(() => {
    [1, -1, 2].forEach((d) => {
      if (n < 2) return;
      const nb = ITEMS[ids[(pos + d + n) % n]];
      const im = new window.Image();
      im.src = origSrc(nb);
    });
    if (canCmp) { const im = new window.Image(); im.src = upSrc(it); }
  }, [pos, ids]);

  const ar = it.w / it.h;
  const bw = box.w;
  const bh = box.h;
  const iw = bw > 0 && bh > 0 ? Math.round(ar > bw / bh ? bw : bh * ar) : 0;
  const ih = iw > 0 ? Math.round(iw / ar) : 0;
  const hw = Math.max(0, (bw - 14) / 2);
  const sw2 = bw > 0 && bh > 0 ? Math.round(ar > hw / bh ? hw : bh * ar) : 0;
  const sh2 = sw2 > 0 ? Math.round(sw2 / ar) : 0;
  const showUi = ui || info;
  const kws = it.t.map((o, k) => OPTS[k][o][1]).join(", ");

  const rootStyle: CSSProperties = fs
    ? { position: "fixed", top: 0, left: 0, width: "100%", height: "100%" }
    : { position: "fixed", top: 0, left: 0, right: 0, bottom: 0 };

  const chrome: CSSProperties = { opacity: showUi ? 1 : 0, pointerEvents: showUi ? "auto" : "none", transition: "opacity 0.25s ease" };
  const arrow: CSSProperties = { ...VBTN, position: "absolute", top: "50%", marginTop: -26, width: 52, height: 52, padding: 0, fontSize: 30, lineHeight: "48px", textAlign: "center", ...chrome };

  const zoomLayer: CSSProperties = {
    position: "absolute", left: 0, top: 0, width: "100%", height: "100%",
    transform: zoom ? "scale(3)" : "none", transformOrigin: `${org.x}% ${org.y}%`, transition: "transform 160ms ease",
  };
  const tag: CSSProperties = { position: "absolute", top: 10, padding: "3px 10px", borderRadius: 999, fontSize: 12, background: "rgba(0,0,0,0.6)", color: "#fff", pointerEvents: "none", zIndex: 3 };
  const fracOf = (e: RPointerEvent<HTMLDivElement>) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / Math.max(1, r.width))),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / Math.max(1, r.height))),
    };
  };
  const grabCapture = (e: RPointerEvent<HTMLDivElement>) => {
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.nativeEvent.pointerId); } catch (err) { /* ignore */ }
  };
  const origNode = (<div style={zoomLayer}><Thumb it={it} /></div>);
  const upNode = (
    <div style={zoomLayer}>
      <img src={upSrc(it)} alt={`${it.subj} 4배 업스케일`} decoding="async" draggable={false} style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }} />
    </div>
  );

  const paneHandlers = {
    onPointerDown: (e: RPointerEvent<HTMLDivElement>) => {
      e.stopPropagation(); bump(); grabCapture(e);
      if (zoom) { const f = fracOf(e); setOrg({ x: f.x * 100, y: f.y * 100 }); }
    },
    onPointerMove: (e: RPointerEvent<HTMLDivElement>) => {
      e.stopPropagation(); bump();
      if (zoom) { const f = fracOf(e); setOrg({ x: f.x * 100, y: f.y * 100 }); }
    },
  };

  const heartBtn: CSSProperties = isFav
    ? { ...VBTN, background: "rgba(255,93,125,0.28)", borderColor: HEART, color: "#fff" }
    : VBTN;

  return (
    <div
      ref={ref}
      tabIndex={-1}
      onPointerMove={bump}
      style={{ ...rootStyle, zIndex: 2147483000, background: "#050506", color: "#fff", overflow: "hidden", outline: "none", userSelect: "none" }}
    >

      <div
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 14, touchAction: "none", cursor: eff === "off" ? "grab" : "default" }}
        onDragStart={(e) => e.preventDefault()}
        onPointerDown={(e: RPointerEvent<HTMLDivElement>) => {
          dragRef.current = { x: e.clientX, y: e.clientY, on: true };
          try { (e.currentTarget as HTMLElement).setPointerCapture(e.nativeEvent.pointerId); } catch (err) { /* ignore */ }
          bump();
        }}
        onPointerMove={(e: RPointerEvent<HTMLDivElement>) => {
          if (dragRef.current.on && eff === "off") setDrag(e.clientX - dragRef.current.x);
        }}
        onPointerUp={(e: RPointerEvent<HTMLDivElement>) => {
          const d = dragRef.current;
          if (!d.on) return;
          d.on = false;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          setDrag(0);
          if (eff !== "off") return;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
          else if (Math.abs(dx) < 8 && Math.abs(dy) < 8) setInfo((v) => !v);
        }}
        onPointerCancel={() => { dragRef.current.on = false; setDrag(0); }}
      >
        {iw > 0 && eff === "off" ? (
          <div style={{ width: iw, height: ih, flex: "none", transform: `translateX(${drag + slide.x}px)`, opacity: slide.o, transition: slide.t && drag === 0 ? "transform 240ms ease, opacity 240ms ease" : "none" }}>
            <Thumb it={it} />
          </div>
        ) : null}

        {iw > 0 && eff === "slide" ? (
          <div
            style={{ position: "relative", width: iw, height: ih, flex: "none", overflow: "hidden", cursor: "ew-resize", touchAction: "none" }}
            onPointerDown={(e: RPointerEvent<HTMLDivElement>) => {
              e.stopPropagation(); bump(); grabCapture(e);
              pressRef.current = true;
              const f = fracOf(e);
              setSplit(f.x);
              if (zoom) setOrg({ x: f.x * 100, y: f.y * 100 });
            }}
            onPointerMove={(e: RPointerEvent<HTMLDivElement>) => {
              e.stopPropagation(); bump();
              const f = fracOf(e);
              if (pressRef.current) setSplit(f.x);
              else if (zoom) setOrg({ x: f.x * 100, y: f.y * 100 });
            }}
          >
          </div>
        ) : null}
      </div>
    </div>
  );
}

function cardGrid(list: Item[], favSet: Set<number>, onFav: (i: number) => void, onOpen: (i: number) => void, nsfw?: boolean): ReactNode {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 16 }}>
      {list.map((it) => (<Card key={it.i} it={it} fav={favSet.has(it.i)} onFav={onFav} onOpen={onOpen} nsfw={nsfw} />))}
    </div>
  );
}

export default function App() {
  const theme = useGrokTheme();
  const store = useMemo(() => openStore(), []);
  const [favs, setFavs] = useState<number[]>(() => store.read());
  const [nsfw, setNsfw] = useState<boolean>(false);
  const [f, setF] = useState<number[]>([-1, -1, -1, -1, -1]);
  const [scope, setScope] = useState<string>("all");
  const [view, setView] = useState<string>("grid");
  const [gb, setGb] = useState<number>(1);
  const [viewer, setViewer] = useState<{ ids: number[]; pos: number; play: boolean; wantFs: boolean } | null>(null);
  const [mix, setMix] = useState<number[]>([1, 12, 5, 0, 6]);
  const [subject, setSubject] = useState<string>("");
  const [imp, setImp] = useState<string>("");

  useEffect(() => { store.write(favs); }, [favs]);
  useEffect(() => {
    if (viewer === null) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [viewer === null]);

  const favSet = useMemo(() => new Set<number>(favs), [favs]);
  const toggleFav = (id: number) =>
    setFavs((prev) => (prev.indexOf(id) >= 0 ? prev.filter((x) => x !== id) : [...prev, id]));

  const filtered = useMemo(
    () => ITEMS.filter((it) =>
      f.every((v, k) => v < 0 || it.t[k] === v) &&
      (scope === "all" || (scope === "fav" ? favSet.has(it.i) : it.i < UPN))),
    [f, scope, favSet],
  );
  const activeK = [0, 1, 2, 3, 4].filter((k) => f[k] >= 0);

  const viewIds = useMemo(() => {
    if (view === "group") {
      const out: number[] = [];
      OPTS[gb].forEach((o, oi) => { filtered.forEach((it) => { if (it.t[gb] === oi) out.push(it.i); }); });
      return out;
    }
    return filtered.map((it) => it.i);
  }, [filtered, view, gb]);
  const openAt = (id: number) => {
    const p = viewIds.indexOf(id);
    setViewer({ ids: viewIds.slice(), pos: p < 0 ? 0 : p, play: false, wantFs: false });
  };
  const startShow = () => {
    if (viewIds.length === 0) return;
    setViewer({ ids: viewIds.slice(), pos: 0, play: true, wantFs: true });
  };

  const mixKw = mix.map((o, k) => OPTS[k][o][1]);
  const mixPrompt = (subject.trim() ? subject.trim() + ", " : "") + mixKw.join(", ");

  const setFilter = (k: number, v: string) =>
    setF([0, 1, 2, 3, 4].map((j) => (j === k ? Number(v) : -1)));

  const favText = favs.slice().sort((a, b) => a - b).map((i) => String(i + 1).padStart(3, "0")).join(", ");

  const doImport = () => {
    const ids = imp.split(/[^0-9]+/).map((s) => Number(s)).filter((n) => n > 0 && n <= ITEMS.length).map((n) => n - 1);
    setFavs((prev) => {
      const s = new Set(prev);
      ids.forEach((id) => s.add(id));
      return Array.from(s);
    });
    setImp("");
  };

  const storeNote =
    store.kind === "local" ? "즐겨찾기는 이 브라우저에 저장되어 새로고침해도 남아요."
    : store.kind === "session" ? "즐겨찾기는 이 탭 세션에 저장돼요(탭을 닫으면 사라질 수 있어요)."
    : "즐겨찾기 저장이 제한됩니다.";

  const rowStyle: CSSProperties = { display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" };

  const intro = [
    { label: "1. 화풍·매체", why: "실사인지 유화·애니·3D인지가 그림의 세계 자체를 정합니다. 같은 장면도 매체가 바뀌면 전혀 다른 그림이 되어 가장 큰 비중을 차지해요.", how: "모델(체크포인트)·LoRA·스타일 레퍼런스(--sref)·스타일 프리셋 버튼·작가 태그로 고릅니다. 프롬프트 글자보다 훨씬 강하게 작용하는 장치예요." },
    { label: "2. 조명", why: "빛의 방향·세기·색온도가 입체감과 분위기의 절반을 만듭니다. 같은 얼굴도 렘브란트 조명과 하드 라이트에서 인상이 완전히 달라져요.", how: "주로 프롬프트 키워드(rim light, golden hour, chiaroscuro 등)로 조절합니다." },
    { label: "3. 구도·카메라", why: "클로즈업·앵글·렌즈가 시선이 가는 곳과 인물의 힘 관계, 관객과의 심리적 거리를 정합니다.", how: "화면 비율과 포즈·구도 참고 이미지(ControlNet 등)로 뼈대를 잡고, 프롬프트에 샷·앵글·렌즈 키워드를 더합니다." },
    { label: "4. 색감", why: "팔레트·채도·대비가 감정과 시선의 흐름을 만듭니다. 같은 그림체라도 색감에 따라 몽환적이거나 강렬해져요.", how: "프롬프트(warm color palette, teal and orange 등)로 조절합니다." },
    { label: "5. 그림체·렌더링", why: "선 굵기, 채색 방식, 얼굴 비율, 표면 질감 같은 마무리 디테일로 ‘어떻게 그렸는가’를 결정합니다.", how: "프롬프트 키워드(cel shading, film grain 등)로 조절하고, 애니 특화 사이트는 작가 태그나 LoRA로 그림체를 고정하기도 합니다." },
  ];

  return (
    <Page
      title="이미지 요소 도감"
      subtitle="화풍·조명·구도·색감·그림체를 서로 다르게 섞은 100장으로 각 요소가 이미지에 무엇을 하는지 눈으로 익히는 시각 사전입니다."
      lang="ko"
    >
      <Section heading="이미지를 좌우하는 다섯 요소">
        <Properties
          items={intro.map((x) => ({
            label: x.label,
            value: (
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <div style={{ color: theme.text.primary }}>{x.why}</div>
                <div style={{ color: theme.text.secondary }}>생성 사이트에서는 — {x.how}</div>
              </div>
            ),
          }))}
        />
        <Callout lead="분위기는 따로 있는 요소가 아니에요">
          조명·색감·구도가 합쳐진 결과가 분위기입니다. 아래 100장은 다섯 요소를 매번 다르게 조합했으니, 필터로 한 요소만 고정해 놓고 나머지가 달라도 무엇이 공통으로 보이는지 찾아보세요.
        </Callout>
      </Section>

      <Section heading="이미지 갤러리">
        <div style={{ ...rowStyle, marginBottom: 12, alignItems: "center" }}>
          <Button label="전체화면 슬라이드쇼 시작" variant="primary" icon="play" onClick={startShow} />
          <span style={{ ...theme.font.label, color: theme.text.secondary }}>카드를 누르면 몰입형 뷰어가 열려요. 좌우 스와이프·방향키로 넘기고, 이미지를 탭하면 정보가 나와요. 1~{UPN}번은 뷰어에서 원본/4배 업스케일을 비교할 수 있어요.</span>
        </div>
        <div style={{ ...rowStyle, marginBottom: 12, alignItems: "center" }}>
          <Segmented
            options={[
              { value: "all", label: "전체", count: ITEMS.length },
              { value: "fav", label: "♥ 즐겨찾기", count: favs.length },
              { value: "up", label: "4배 비교 가능", count: UPN },
            ]}
            value={scope}
            onChange={(v: string) => setScope(v)}
          />
          <span style={{ ...theme.font.label, color: theme.text.secondary }}>♥ {favs.length}장 즐겨찾기 · {storeNote}</span>
          {favs.length > 0 ? <CopyBtn label="즐겨찾기 목록 복사" text={favText} /> : null}
          <Button
            label={nsfw ? "NSFW 켜짐" : "NSFW"}
            variant={nsfw ? "primary" : "quiet"}
            onClick={() => setNsfw((v) => !v)}
          />
        </div>
        {store.kind === "memory" || store.kind === "name" ? (
          <div style={{ marginBottom: 12, maxWidth: 520 }}>
            <Input
              label="즐겨찾기 불러오기"
              value={imp}
              onChange={(v: string) => setImp(v)}
              placeholder="복사해 둔 목록 붙여넣기 (예: 001, 005, 012)"
              action={{ label: "불러오기", onClick: doImport }}
            />
          </div>
        ) : null}
        <div style={rowStyle}>
          {ELS.map((el, k) => (
            <div key={k} style={{ flex: "1 1 170px", minWidth: 0 }}>
              <Select
                label={el}
                value={String(f[k])}
                onChange={(v: string) => setFilter(k, v)}
                options={[{ value: "-1", label: "전체" }, ...OPTS[k].map((o, i) => ({ value: String(i), label: o[0] }))]}
              />
            </div>
          ))}
          <Button label="필터 초기화" variant="quiet" onClick={() => setF([-1, -1, -1, -1, -1])} />
        </div>
        <div style={{ ...rowStyle, marginTop: 12 }}>
          <span style={{ ...theme.font.label, color: theme.text.secondary }}>{filtered.length} / {ITEMS.length}장</span>
        </div>
        {filtered.length === 0 ? (
          <div style={{ marginTop: 20 }}>
            <Text>{scope === "fav" ? "아직 즐겨찾기가 없어요. 카드의 ♡를 눌러 담아 보세요." : "조건에 맞는 이미지가 없습니다. 필터를 하나 줄여 보세요."}</Text>
          </div>
        ) : view === "group" ? (
          <div style={{ marginTop: 16 }}>
            {OPTS[gb].map((o, oi) => {
              const mem = filtered.filter((it) => it.t[gb] === oi);
              if (mem.length === 0) return null;
              return (
                <div key={oi} style={{ marginBottom: 28 }}>
                  <div style={{ ...theme.font.label, fontWeight: theme.weight.semibold, marginBottom: 10 }}>{o[0]} <span style={{ color: theme.text.tertiary }}>({mem.length})</span></div>
                  {cardGrid(mem, favSet, toggleFav, openAt, nsfw)}
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ marginTop: 16 }}>
            {cardGrid(filtered, favSet, toggleFav, openAt, nsfw)}
          </div>
        )}
      </Section>

      {viewer ? (
        <Viewer
          ids={viewer.ids}
          pos={viewer.pos}
          play={viewer.play}
          wantFs={viewer.wantFs}
          favs={favs}
          onFav={toggleFav}
          onClose={() => setViewer(null)}
          onPos={(p: number) => setViewer((v) => (v ? { ...v, pos: p } : v))}
          onPlay={(b: boolean) => setViewer((v) => (v ? { ...v, play: b } : v))}
          onPick={(k: number, o: number) => {
            setF([0, 1, 2, 3, 4].map((j) => (j === k ? o : -1)));
            setScope("all");
            setView("grid");
            setViewer(null);
          }}
        />
      ) : null}
    </Page>
  );
}
