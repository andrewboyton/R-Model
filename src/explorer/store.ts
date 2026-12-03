/**
 * Editor state for the R-Model explorer: per-element overrides, display settings,
 * an undo/redo history of whole-document snapshots, and save/restore to this browser.
 */
import { useCallback, useRef, useState } from "react";

export type Vec3 = [number, number, number];
export type MaterialPreset = "original" | "matte" | "glossy" | "metallic" | "custom";

export interface Override {
  pos?: Vec3;
  rot?: Vec3; // degrees
  scale?: Vec3;
  tint?: string | null;
  tintAmount?: number;
  opacity?: number;
  visible?: boolean;
  material?: MaterialPreset;
  roughness?: number;
  metalness?: number;
  name?: string;
  description?: string;
}

export const OVERRIDE_DEFAULTS: Required<Omit<Override, "tint" | "name" | "description">> & { tint: null } = {
  pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1], tint: null, tintAmount: 0.6, opacity: 1, visible: true,
  material: "original", roughness: 0.5, metalness: 0.1,
};

export type Background = "space" | "midnight" | "slate" | "graphite";
export type Lighting = "studio" | "soft" | "dramatic";
export type DisplayMode = "standard" | "xray" | "focus";

export interface DisplaySettings {
  background: Background;
  grid: boolean;
  axes: boolean;
  lighting: Lighting;
  lightIntensity: number;
  transparency: number; // 0 = opaque model, 0.9 = mostly see-through
  mode: DisplayMode;
  wireframe: boolean;
  labels: boolean;
  connections: boolean;
  autoRotate: boolean;
}

export const DISPLAY_DEFAULTS: DisplaySettings = {
  background: "space", grid: false, axes: false, lighting: "studio", lightIntensity: 1, transparency: 0,
  mode: "standard", wireframe: false, labels: true, connections: true, autoRotate: false,
};

export interface EditorDoc<E> {
  ov: Record<string, Override>;
  display: DisplaySettings;
  entities: E;
  isolate: string | null;
}

interface Snap<E> { doc: EditorDoc<E>; key: string; at: number }

const STORAGE_KEY = "rmodel.explorer.v1";
const COALESCE_MS = 900;

export function loadSaved<E>(): { doc: Partial<EditorDoc<E>>; savedAt: number } | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    return v && v.doc ? v : null;
  } catch {
    return null;
  }
}

export function useEditorDoc<E>(initial: EditorDoc<E>, original: EditorDoc<E>) {
  const [doc, setDocState] = useState<EditorDoc<E>>(initial);
  const docRef = useRef(doc);
  docRef.current = doc;
  const past = useRef<Snap<E>[]>([]);
  const future = useRef<EditorDoc<E>[]>([]);
  const [, bump] = useState(0);
  const [savedDoc, setSavedDoc] = useState<EditorDoc<E> | null>(() => (loadSaved<E>() ? initial : null));
  const [savedAt, setSavedAt] = useState<number | null>(() => { const s = loadSaved<E>(); return s ? s.savedAt : null; });
  const [saveError, setSaveError] = useState<string | null>(null);

  /** Apply a change. Changes with the same key in quick succession (a slider drag) form one undo step. */
  const change = useCallback((fn: (d: EditorDoc<E>) => EditorDoc<E>, key = "edit") => {
    const now = Date.now();
    const top = past.current[past.current.length - 1];
    if (!(top && top.key === key && now - top.at < COALESCE_MS)) {
      past.current.push({ doc: docRef.current, key, at: now });
      if (past.current.length > 200) past.current.shift();
    } else top.at = now;
    future.current = [];
    const next = fn(docRef.current);
    docRef.current = next;
    setDocState(next);
  }, []);

  const undo = useCallback(() => {
    const s = past.current.pop();
    if (!s) return;
    future.current.push(docRef.current);
    docRef.current = s.doc;
    setDocState(s.doc);
    bump((n) => n + 1);
  }, []);
  const redo = useCallback(() => {
    const d = future.current.pop();
    if (!d) return;
    past.current.push({ doc: docRef.current, key: "redo", at: 0 });
    docRef.current = d;
    setDocState(d);
    bump((n) => n + 1);
  }, []);
  const restoreOriginal = useCallback(() => change(() => original, "restore"), [change, original]);

  const save = useCallback(() => {
    try {
      const at = Date.now();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ doc: docRef.current, savedAt: at }));
      setSavedDoc(docRef.current);
      setSavedAt(at);
      setSaveError(null);
      return true;
    } catch {
      setSaveError("This browser would not store the changes (private window or storage blocked).");
      return false;
    }
  }, []);

  const dirty = savedDoc ? doc !== savedDoc : doc !== initial || past.current.length > 0;
  return {
    doc, change, undo, redo, save, restoreOriginal,
    canUndo: past.current.length > 0, canRedo: future.current.length > 0,
    dirty, savedAt, saveError,
  };
}

/** Update one element's override, dropping fields that equal the defaults. */
export function setOverride(ov: Record<string, Override>, id: string, patch: Partial<Override>): Record<string, Override> {
  const cur = { ...(ov[id] || {}), ...patch } as Override & Record<string, unknown>;
  for (const k of Object.keys(cur)) {
    const d = (OVERRIDE_DEFAULTS as Record<string, unknown>)[k];
    const v = cur[k];
    if (v === undefined || (d !== undefined && JSON.stringify(v) === JSON.stringify(d))) delete cur[k];
  }
  const next = { ...ov };
  if (Object.keys(cur).length) next[id] = cur;
  else delete next[id];
  return next;
}
