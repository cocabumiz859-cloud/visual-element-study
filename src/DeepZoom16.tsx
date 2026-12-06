// 16배 업스케일 딥줌 뷰어 (OpenSeadragon). data/deepzoom16.json 에 등록된 이미지만 열립니다.
// 새 이미지를 추가하려면: public/deepzoom16/NNN.dzi + NNN_files/ 를 넣고 data/deepzoom16.json 에 한 줄 추가.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CSSProperties } from "react";
import type OpenSeadragon from "openseadragon";
import dz from "../data/deepzoom16.json";

type DzItem = { num: string; width: number; height: number; model: string };
const LIST: DzItem[] = (dz as { items: DzItem[] }).items;
const asset = (p: string) => import.meta.env.BASE_URL + p;

/** 0부터 세는 이미지 인덱스(it.i)에 16배 딥줌이 있으면 정보를 돌려줍니다. */
export function dz16For(i: number): DzItem | null {
  const num = String(i + 1).padStart(3, "0");
  return LIST.find((d) => d.num === num) || null;
}

const BTN: CSSProperties = {
  background: "rgba(255,255,255,0.12)", color: "#fff", border: "1px solid rgba(255,255,255,0.25)",
  borderRadius: 999, padding: "8px 14px", fontSize: 14, cursor: "pointer",
};

export function DeepZoom16({ item, title, onClose }: { item: DzItem; title: string; onClose: () => void }) {
  const host = useRef<HTMLDivElement | null>(null);
  const osd = useRef<OpenSeadragon.Viewer | null>(null);
  const [pct, setPct] = useState<string>("");
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!host.current) return;
    let dead = false;
    let v: OpenSeadragon.Viewer | null = null;
    // OpenSeadragon 은 16배 창을 열 때만 불러옵니다 (메인 번들 크기 유지).
    import("openseadragon").then(({ default: OSD }) => {
    if (dead || !host.current) return;
    v = OSD({
      element: host.current,
      tileSources: asset(`deepzoom16/${item.num}.dzi`),
      showNavigationControl: false,
      showNavigator: true,
      navigatorPosition: "BOTTOM_RIGHT",
      maxZoomPixelRatio: 2,
      visibilityRatio: 0.5,
      immediateRender: false,
      crossOriginPolicy: false,
      gestureSettingsMouse: { clickToZoom: false, dblClickToZoom: true },
    });
    const vv = v;
    const upd = () => {
      try {
        const z = vv.viewport.viewportToImageZoom(vv.viewport.getZoom(true));
        setPct(`${Math.round(z * 100)}%`);
      } catch { /* not ready */ }
    };
    vv.addHandler("animation", upd);
    vv.addHandler("open", upd);
    osd.current = v;
    });
    return () => { dead = true; if (v) v.destroy(); osd.current = null; };
  }, [item.num]);

  useEffect(() => {
    // 뷰어(App)의 단축키보다 먼저 받아서, Esc 는 16배 창만 닫습니다.
    const onKey = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.key === "Escape" || e.key === "x" || e.key === "X") closeRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const zoom = (f: number) => { const v = osd.current; if (v) { v.viewport.zoomBy(f); v.viewport.applyConstraints(); } };
  const actual = () => {
    const v = osd.current;
    if (v) v.viewport.zoomTo(v.viewport.imageToViewportZoom(1));
  };
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  const mount = (typeof document !== "undefined" && (document.fullscreenElement as HTMLElement | null)) || document.body;

  return createPortal(
    <div
      role="dialog" aria-label="16배 업스케일 딥줌"
      onPointerDown={stop} onPointerUp={stop} onPointerMove={stop} onClick={stop} onWheel={stop} onTouchStart={stop} onTouchEnd={stop}
      style={{ position: "fixed", inset: 0, zIndex: 2147483000, background: "#0b0b0d", display: "flex", flexDirection: "column" }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, padding: "10px 14px", color: "#fff", fontSize: 14 }}>
        <strong style={{ fontSize: 15 }}>{item.num} · 16배</strong>
        <span style={{ color: "rgba(255,255,255,0.7)" }}>{title} · {item.width}×{item.height}px · {item.model} 두 번(4배→16배) · 현재 {pct}</span>
        <span style={{ flex: 1 }} />
        <button type="button" style={BTN} onClick={() => zoom(1.6)}>＋ 확대</button>
        <button type="button" style={BTN} onClick={() => zoom(1 / 1.6)}>－ 축소</button>
        <button type="button" style={BTN} onClick={actual}>실제 픽셀(100%)</button>
        <button type="button" style={BTN} onClick={() => osd.current?.viewport.goHome()}>전체 보기</button>
        <button type="button" style={BTN} onClick={onClose}>✕ 닫기 (Esc)</button>
      </div>
      <div ref={host} data-testid="dz16" style={{ flex: 1, minHeight: 0 }} />
      <div style={{ padding: "6px 14px 10px", fontSize: 12, color: "rgba(255,255,255,0.5)" }}>
        휠·핀치로 확대, 드래그로 이동, 더블클릭 확대. 보이는 부분의 타일만 불러와요. 16배는 AI가 지어낸 디테일 위에 한 번 더 지어낸 결과라 원본과 다를 수 있어요.
      </div>
    </div>,
    mount,
  );
}
