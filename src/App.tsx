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