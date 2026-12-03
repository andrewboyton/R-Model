/**
 * Interface components for the R-Model explorer: header, the control bar below the viewport,
 * the element hierarchy, the context-aware properties editor, mobile drawers and the
 * portrait rotation notice.
 */
import React, { useEffect, useId, useState } from "react";
import {
  ZoomIn, ZoomOut, ArrowLeft, ArrowRight, ArrowUp, ArrowDown, RotateCcw, RotateCw, ChevronsUp, ChevronsDown,
  Maximize, Home, Undo2, Redo2, Save, History, Eye, EyeOff, Focus, Highlighter, Tag, Spline, Grid3x3, Axis3d,
  PanelLeft, PanelRight, X, ChevronRight, ChevronDown, RefreshCw, Smartphone, Move3d, ListTree, SlidersHorizontal,
  Boxes, Scan, Activity, type LucideIcon,
} from "lucide-react";
import { ELEMENTS, ELEMENT_BY_ID, childrenOf, type ElementDef } from "./registry";
import { OVERRIDE_DEFAULTS, type DisplaySettings, type Override, type Vec3 } from "./store";
import { BACKGROUNDS, LIGHTING_LABELS, type CameraApi, type ViewName } from "./scene";

/* ------------------------------------------------------------------ */
/* Tokens and primitives                                                */
/* ------------------------------------------------------------------ */
export const ui = {
  bg: "#08090d",
  panel: "rgba(16, 18, 26, 0.92)",
  border: "rgba(255,255,255,0.08)",
  fg: "#e8e9ee",
  dim: "rgba(232,233,238,0.6)",
  accent: "#fbbf24",
  accentSoft: "rgba(251,191,36,0.14)",
  hover: "rgba(255,255,255,0.08)",
  active: "rgba(255,255,255,0.14)",
  font: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
};

export const EXPLORER_CSS = `
  .rx-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; background: rgba(255,255,255,0.05);
    border: 1px solid rgba(255,255,255,0.09); color: #e8e9ee; border-radius: 9px; font: 600 11px/1 ${ui.font}; cursor: pointer;
    transition: background .15s ease, border-color .15s ease, color .15s ease; padding: 0 9px; white-space: nowrap; }
  .rx-btn:hover:not(:disabled) { background: rgba(255,255,255,0.11); }
  .rx-btn:focus-visible, .rx-input:focus-visible, .rx-select:focus-visible { outline: 2px solid rgba(251,191,36,0.75); outline-offset: 1px; }
  .rx-btn:disabled { opacity: 0.35; cursor: not-allowed; }
  .rx-btn[aria-pressed="true"] { background: rgba(251,191,36,0.16); border-color: rgba(251,191,36,0.5); color: #fde68a; }
  .rx-select, .rx-input { background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); color: #e8e9ee;
    border-radius: 8px; font: 500 12px ${ui.font}; padding: 0 8px; min-width: 0; }
  .rx-select option { background: #12141c; }
  .rx-range { -webkit-appearance: none; appearance: none; height: 4px; border-radius: 99px; background: rgba(255,255,255,0.14); outline: none; cursor: pointer; }
  .rx-range::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 3px rgba(251,191,36,0.25); }
  .rx-range::-moz-range-thumb { width: 14px; height: 14px; border: none; border-radius: 50%; background: #fff; }
  .rx-range:focus-visible { box-shadow: 0 0 0 2px rgba(251,191,36,0.6); }
  .rx-tree-row:hover { background: rgba(255,255,255,0.05); }
  .rx-scroll::-webkit-scrollbar { width: 8px; height: 8px; } .rx-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.12); border-radius: 8px; }
  @media (prefers-reduced-motion: reduce) { .rx-drawer { transition: none !important; } }
`;

type IconT = LucideIcon;

/** A button that always has an accessible name and a tooltip; shows its text when there is room. */
export function Btn({ icon: Icon, label, onClick, pressed, disabled, showLabel, size = 34, title, wide }: {
  icon?: IconT; label: string; onClick: () => void; pressed?: boolean; disabled?: boolean; showLabel?: boolean; size?: number; title?: string; wide?: boolean;
}) {
  return (
    <button type="button" className="rx-btn" onClick={onClick} disabled={disabled} aria-pressed={pressed === undefined ? undefined : pressed}
      aria-label={showLabel ? undefined : label} title={title || label}
      style={{ height: size, minWidth: size, padding: showLabel || wide ? "0 10px" : 0 }}>
      {Icon && <Icon size={Math.round(size * 0.47)} strokeWidth={1.9} aria-hidden />}
      {(showLabel || !Icon) && <span>{label}</span>}
    </button>
  );
}

function Group({ title, children, compact, grow = 1 }: { title: string; children: React.ReactNode; compact?: boolean; grow?: number }) {
  return (
    <section aria-label={title} style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0, flex: compact ? undefined : `${grow} 1 0` }}>
      <div style={{ fontSize: 9.5, letterSpacing: "0.16em", textTransform: "uppercase", color: ui.dim }}>{title}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 5, alignItems: "center" }}>{children}</div>
    </section>
  );
}
const Sep = () => <span aria-hidden style={{ width: 1, height: 22, background: "rgba(255,255,255,0.08)", margin: "0 2px" }} />;

function Toggle({ label, checked, onChange, icon: Icon, size }: { label: string; checked: boolean; onChange: (v: boolean) => void; icon?: IconT; size: number }) {
  return <Btn icon={Icon} label={label} pressed={checked} onClick={() => onChange(!checked)} showLabel size={size} />;
}

function SelectField<T extends string>({ label, value, options, onChange, size, hideLabel }: {
  label: string; value: T; options: [T, string][]; onChange: (v: T) => void; size: number; hideLabel?: boolean;
}) {
  const id = useId();
  return (
    <label htmlFor={id} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, color: ui.dim }}>
      {!hideLabel && <span>{label}</span>}
      <select id={id} className="rx-select" value={value} onChange={(e) => onChange(e.target.value as T)} aria-label={hideLabel ? label : undefined} style={{ height: size }}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

function RangeField({ label, value, min, max, step, onChange, size, width = 90, format }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; size: number; width?: number; format?: (v: number) => string;
}) {
  const id = useId();
  return (
    <label htmlFor={id} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, color: ui.dim, height: size }}>
      <span>{label}</span>
      <input id={id} className="rx-range" type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ width }} />
      <span style={{ fontVariantNumeric: "tabular-nums", minWidth: 30, color: ui.fg }}>{format ? format(value) : value}</span>
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Header                                                              */
/* ------------------------------------------------------------------ */
export function Header({ compact, view, setView, can3d, undo, redo, canUndo, canRedo, save, dirty, savedAt, saveError, restore, leftOpen, rightOpen, toggleLeft, toggleRight }: {
  compact: boolean; view: "3d" | "2d"; setView: (v: "3d" | "2d") => void; can3d: boolean;
  undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean; save: () => void; dirty: boolean; savedAt: number | null; saveError: string | null;
  restore: () => void; leftOpen: boolean; rightOpen: boolean; toggleLeft: () => void; toggleRight: () => void;
}) {
  const s = compact ? 44 : 32;
  const status = saveError ? saveError : dirty ? "Unsaved changes" : savedAt ? `Saved ${new Date(savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "No changes";
  return (
    <header style={{ display: "flex", alignItems: "center", gap: compact ? 6 : 12, padding: compact ? "4px 8px" : "8px 14px", borderBottom: `1px solid ${ui.border}`, background: "rgba(10,11,16,0.96)", minHeight: compact ? 50 : 52, boxSizing: "border-box" }}>
      {!compact && <Btn icon={PanelLeft} label={leftOpen ? "Hide left panel" : "Show left panel"} pressed={leftOpen} onClick={toggleLeft} size={s} />}
      <div style={{ minWidth: 0, flex: compact ? "0 1 auto" : "0 1 auto" }}>
        <div style={{ fontSize: 9, letterSpacing: "0.22em", color: ui.dim, whiteSpace: "nowrap" }}>THE RELATIONSHIP LAB</div>
        <div style={{ fontSize: compact ? 13 : 15, fontWeight: 650, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>R-Model · Self/Us, Relationship, Other(s)</div>
      </div>
      <div role="status" aria-live="polite" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, color: saveError ? "#fca5a5" : dirty ? "#fde68a" : ui.dim, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>
        <span aria-hidden style={{ width: 7, height: 7, borderRadius: 4, background: saveError ? "#f87171" : dirty ? ui.accent : "#4ade80", flex: "none" }} />
        {compact ? (dirty ? "Unsaved" : "Saved") : status}
      </div>
      <div style={{ flex: 1 }} />
      <div role="group" aria-label="View" style={{ display: "flex", gap: 2, padding: 2, borderRadius: 10, background: "rgba(255,255,255,0.05)" }}>
        <Btn label="3D" onClick={() => setView("3d")} pressed={view === "3d"} disabled={!can3d} size={compact ? 44 : s - 4} wide title={can3d ? "3D model" : "3D needs WebGL, which this device does not support"} />
        <Btn label="2D" onClick={() => setView("2d")} pressed={view === "2d"} size={compact ? 44 : s - 4} wide title="2D diagram (R-Model 2019)" />
      </div>
      <Btn icon={Undo2} label="Undo" onClick={undo} disabled={!canUndo} size={s} title="Undo (Ctrl+Z)" />
      <Btn icon={Redo2} label="Redo" onClick={redo} disabled={!canRedo} size={s} title="Redo (Ctrl+Shift+Z)" />
      <Btn icon={Save} label="Save" onClick={save} showLabel={!compact} size={s} title="Save changes in this browser (Ctrl+S)" />
      <Btn icon={History} label="Restore original" onClick={restore} showLabel={!compact} size={s} title="Restore the original model (undoable)" />
      {!compact && <Btn icon={PanelRight} label={rightOpen ? "Hide right panel" : "Show right panel"} pressed={rightOpen} onClick={toggleRight} size={s} />}
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* Control bar: view and movement · model interaction · display         */
/* ------------------------------------------------------------------ */
export interface TwoDApi { zoom: (f: number) => void; pan: (dx: number, dy: number) => void; reset: () => void }
export interface ControlProps {
  is2D: boolean;
  cam: React.MutableRefObject<CameraApi | null>;
  twoD: React.MutableRefObject<TwoDApi | null>;
  display: DisplaySettings;
  setDisplay: (patch: Partial<DisplaySettings>, key?: string) => void;
  selected: string | null;
  select: (id: string | null) => void;
  ov: Record<string, Override>;
  toggleVisible: (id: string) => void;
  isolate: string | null;
  setIsolate: (id: string | null) => void;
  restoreElement: (id: string) => void;
  paper2d: boolean; setPaper2d: (v: boolean) => void;
  all2d: boolean; setAll2d: (v: boolean) => void;
}

export function MoveControls({ is2D, cam, twoD, display, setDisplay, size }: ControlProps & { size: number }) {
  const z = (f: number) => (is2D ? twoD.current?.zoom(f) : cam.current?.zoom(f));
  const p = (dx: number, dy: number) => (is2D ? twoD.current?.pan(dx, dy) : cam.current?.pan(dx, dy));
  const o = (a: number, b: number) => cam.current?.orbit(a, b);
  const no3d = is2D ? "Rotation is for the 3D model" : undefined;
  return (
    <>
      <Btn icon={ZoomIn} label="Zoom in" onClick={() => z(0.8)} size={size} title="Zoom in (+)" />
      <Btn icon={ZoomOut} label="Zoom out" onClick={() => z(1.25)} size={size} title="Zoom out (−)" />
      <Sep />
      <Btn icon={ArrowLeft} label="Pan left" onClick={() => p(-1, 0)} size={size} title="Pan left (←)" />
      <Btn icon={ArrowRight} label="Pan right" onClick={() => p(1, 0)} size={size} title="Pan right (→)" />
      <Btn icon={ArrowUp} label="Pan up" onClick={() => p(0, 1)} size={size} title="Pan up (↑)" />
      <Btn icon={ArrowDown} label="Pan down" onClick={() => p(0, -1)} size={size} title="Pan down (↓)" />
      <Sep />
      <Btn icon={RotateCcw} label="Rotate left" onClick={() => o(-20, 0)} disabled={is2D} size={size} title={no3d || "Rotate left (Shift+←)"} />
      <Btn icon={RotateCw} label="Rotate right" onClick={() => o(20, 0)} disabled={is2D} size={size} title={no3d || "Rotate right (Shift+→)"} />
      <Btn icon={ChevronsUp} label="Rotate up" onClick={() => o(0, -15)} disabled={is2D} size={size} title={no3d || "Rotate up (Shift+↑)"} />
      <Btn icon={ChevronsDown} label="Rotate down" onClick={() => o(0, 15)} disabled={is2D} size={size} title={no3d || "Rotate down (Shift+↓)"} />
      <Sep />
      <Btn icon={Home} label="Reset view" onClick={() => (is2D ? twoD.current?.reset() : cam.current?.reset())} showLabel size={size} title="Reset view (0)" />
      <Btn icon={Maximize} label="Fit to screen" onClick={() => (is2D ? twoD.current?.reset() : cam.current?.fit(null))} showLabel size={size} title="Fit the whole model to the screen (F)" />
      <SelectField<ViewName | "">
        label="View" hideLabel value="" size={size}
        options={[["", "Views…"], ["front", "Front"], ["back", "Back"], ["left", "Left"], ["right", "Right"], ["top", "Top"], ["bottom", "Bottom"], ["iso", "Isometric"]]}
        onChange={(v) => { if (v && !is2D) cam.current?.view(v as ViewName); }} />
      <Toggle label="Auto-rotate" icon={RefreshCw} checked={display.autoRotate && !is2D} onChange={(v) => setDisplay({ autoRotate: v }, "autoRotate")} size={size} />
    </>
  );
}

export function InteractionControls({ selected, select, ov, toggleVisible, isolate, setIsolate, restoreElement, display, setDisplay, size }: ControlProps & { size: number }) {
  const hiddenSel = selected ? ov[selected]?.visible === false : false;
  return (
    <>
      <SelectField<string>
        label="Select element" hideLabel value={selected || ""} size={size}
        options={[["", "Select element…"], ...ELEMENTS.map((e) => [e.id, `${e.parent ? "  · " : ""}${e.name}`] as [string, string])]}
        onChange={(v) => select(v || null)} />
      <Toggle label="Highlight" icon={Highlighter} checked={display.mode === "focus"} onChange={(v) => setDisplay({ mode: v ? "focus" : "standard" }, "mode")} size={size} />
      <Btn icon={hiddenSel ? Eye : EyeOff} label={hiddenSel ? "Show" : "Hide"} onClick={() => selected && toggleVisible(selected)} disabled={!selected} showLabel size={size} title="Show or hide the selected element" />
      <Btn icon={Focus} label={isolate ? "End isolate" : "Isolate"} pressed={!!isolate} onClick={() => setIsolate(isolate ? null : selected)} disabled={!isolate && !selected} showLabel size={size} title="Show only the selected element (and the parts it belongs to)" />
      <Btn icon={RotateCcw} label="Restore element" onClick={() => selected && restoreElement(selected)} disabled={!selected} showLabel size={size} title="Undo every edit to the selected element" />
      <Toggle label="Labels" icon={Tag} checked={display.labels} onChange={(v) => setDisplay({ labels: v }, "labels")} size={size} />
      <Toggle label="Connections" icon={Spline} checked={display.connections} onChange={(v) => setDisplay({ connections: v }, "connections")} size={size} />
    </>
  );
}

export function DisplayControls({ display, setDisplay, is2D, paper2d, setPaper2d, all2d, setAll2d, size }: ControlProps & { size: number }) {
  if (is2D) {
    return (
      <>
        <Toggle label="Paper" checked={paper2d} onChange={setPaper2d} size={size} />
        <Toggle label="All 30 elements" checked={all2d} onChange={setAll2d} size={size} />
        <span style={{ fontSize: 11, color: ui.dim }}>Lighting, grid and materials apply to the 3D model.</span>
      </>
    );
  }
  return (
    <>
      <SelectField label="Background" hideLabel value={display.background} size={size}
        options={Object.entries(BACKGROUNDS).map(([k, v]) => [k, `${v.label} background`]) as [DisplaySettings["background"], string][]}
        onChange={(v) => setDisplay({ background: v }, "background")} />
      <SelectField label="Lighting" hideLabel value={display.lighting} size={size}
        options={Object.entries(LIGHTING_LABELS).map(([k, v]) => [k, `${v} lighting`]) as [DisplaySettings["lighting"], string][]}
        onChange={(v) => setDisplay({ lighting: v }, "lighting")} />
      <SelectField label="Display mode" hideLabel value={display.mode} size={size}
        options={[["standard", "Standard display"], ["xray", "X-ray display"], ["focus", "Focus on selection"]]}
        onChange={(v) => setDisplay({ mode: v }, "mode")} />
      <Toggle label="Grid" icon={Grid3x3} checked={display.grid} onChange={(v) => setDisplay({ grid: v }, "grid")} size={size} />
      <Toggle label="Axes" icon={Axis3d} checked={display.axes} onChange={(v) => setDisplay({ axes: v }, "axes")} size={size} />
      <Toggle label="Wireframe" icon={Boxes} checked={display.wireframe} onChange={(v) => setDisplay({ wireframe: v }, "wireframe")} size={size} />
      <RangeField label="Light" value={display.lightIntensity} min={0.2} max={2} step={0.05} size={size} width={64} format={(v) => `${Math.round(v * 100)}%`}
        onChange={(v) => setDisplay({ lightIntensity: v }, "lightIntensity")} />
      <RangeField label="Transparency" value={display.transparency} min={0} max={0.9} step={0.05} size={size} width={64} format={(v) => `${Math.round(v * 100)}%`}
        onChange={(v) => setDisplay({ transparency: v }, "transparency")} />
    </>
  );
}

export function ControlBar(p: ControlProps) {
  return (
    <div role="toolbar" aria-label="Model controls" className="rx-scroll" style={{ display: "flex", gap: 18, padding: "10px 14px", borderTop: `1px solid ${ui.border}`, background: "rgba(10,11,16,0.96)", overflowX: "auto", alignItems: "flex-start" }}>
      <Group title="A · View and movement" grow={1.15}><MoveControls {...p} size={30} /></Group>
      <Group title="B · Model interaction" grow={0.95}><InteractionControls {...p} size={30} /></Group>
      <Group title="C · Display" grow={1.1}><DisplayControls {...p} size={30} /></Group>
    </div>
  );
}

/** Mobile: one persistent row of 44 px controls; everything else opens in a drawer. */
export function MobileToolbar(p: ControlProps & { openDrawer: (d: DrawerName) => void }) {
  const z = (f: number) => (p.is2D ? p.twoD.current?.zoom(f) : p.cam.current?.zoom(f));
  return (
    <div role="toolbar" aria-label="Model controls" className="rx-scroll" style={{ display: "flex", gap: 6, padding: "6px max(8px, env(safe-area-inset-right)) calc(6px + env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left))", borderTop: `1px solid ${ui.border}`, background: "rgba(10,11,16,0.97)", overflowX: "auto", alignItems: "center" }}>
      <Btn icon={ZoomIn} label="Zoom in" onClick={() => z(0.8)} size={44} />
      <Btn icon={ZoomOut} label="Zoom out" onClick={() => z(1.25)} size={44} />
      <Btn icon={Home} label="Reset view" onClick={() => (p.is2D ? p.twoD.current?.reset() : p.cam.current?.reset())} size={44} />
      <Btn icon={Maximize} label="Fit to screen" onClick={() => (p.is2D ? p.twoD.current?.reset() : p.cam.current?.fit(null))} size={44} />
      <Btn icon={Move3d} label="Move" onClick={() => p.openDrawer("move")} showLabel size={44} />
      <Btn icon={Scan} label="Element" onClick={() => p.openDrawer("element")} showLabel size={44} />
      <Btn icon={SlidersHorizontal} label="Display" onClick={() => p.openDrawer("display")} showLabel size={44} />
      <Sep />
      <Btn icon={ListTree} label="Explorer" onClick={() => p.openDrawer("explorer")} showLabel size={44} />
      <Btn icon={Focus} label="Edit" onClick={() => p.openDrawer("properties")} showLabel size={44} />
      <Btn icon={Activity} label="Simulate" onClick={() => p.openDrawer("simulate")} showLabel size={44} />
      <Btn icon={Tag} label="Events" onClick={() => p.openDrawer("events")} showLabel size={44} />
    </div>
  );
}

export type DrawerName = "move" | "element" | "display" | "explorer" | "properties" | "simulate" | "events";

export function Drawer({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    if (!open) return undefined;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  return (
    <div className="rx-drawer" role="dialog" aria-modal="false" aria-label={title} hidden={!open}
      style={{ position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: "78%", display: open ? "flex" : "none", flexDirection: "column", background: "rgba(14,16,23,0.98)", borderTop: `1px solid ${ui.border}`, borderRadius: "16px 16px 0 0", zIndex: 40, boxShadow: "0 -12px 40px rgba(0,0,0,0.5)", paddingLeft: "env(safe-area-inset-left)", paddingRight: "env(safe-area-inset-right)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", borderBottom: `1px solid ${ui.border}` }}>
        <div style={{ fontSize: 14, fontWeight: 650, flex: 1 }}>{title}</div>
        <Btn icon={X} label={`Close ${title}`} onClick={onClose} size={44} />
      </div>
      <div className="rx-scroll" style={{ overflowY: "auto", padding: "10px 12px calc(12px + env(safe-area-inset-bottom))" }}>{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Explorer: element hierarchy                                          */
/* ------------------------------------------------------------------ */
export function ExplorerTree({ selected, select, ov, toggleVisible, hidden, focusOn, touch }: {
  selected: string | null; select: (id: string) => void; ov: Record<string, Override>; toggleVisible: (id: string) => void;
  hidden: Set<string>; focusOn: (id: string) => void; touch: boolean;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({ self: true, other: true, relationship: true, connections: false, environment: false });
  const rowH = touch ? 44 : 30;
  const row = (e: ElementDef, depth: number): React.ReactNode => {
    const kids = childrenOf(e.id);
    const isOpen = open[e.id] !== false && open[e.id] !== undefined ? open[e.id] : false;
    const vis = ov[e.id]?.visible !== false;
    const modified = !!ov[e.id] && Object.keys(ov[e.id]).some((k) => k !== "visible");
    const sel = selected === e.id;
    return (
      <li key={e.id} role="treeitem" aria-selected={sel} aria-expanded={kids.length ? isOpen : undefined} style={{ listStyle: "none" }}>
        <div className="rx-tree-row" style={{ display: "flex", alignItems: "center", gap: 4, paddingLeft: 4 + depth * 14, minHeight: rowH, borderRadius: 8, background: sel ? ui.accentSoft : undefined, outline: sel ? `1px solid rgba(251,191,36,0.35)` : undefined }}>
          {kids.length ? (
            <button type="button" className="rx-btn" aria-label={`${isOpen ? "Collapse" : "Expand"} ${e.name}`} onClick={() => setOpen((o) => ({ ...o, [e.id]: !isOpen }))}
              style={{ width: rowH - 6, height: rowH - 6, padding: 0, background: "transparent", border: "none" }}>
              {isOpen ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
            </button>
          ) : <span style={{ width: rowH - 6, flex: "none" }} />}
          <button type="button" onClick={() => select(e.id)} onDoubleClick={() => focusOn(e.id)} title={`${e.type}. Double-click to frame it.`}
            style={{ flex: 1, minWidth: 0, textAlign: "left", background: "none", border: "none", color: vis && !hidden.has(e.id) ? ui.fg : ui.dim, font: `${sel ? 650 : 500} 12px ${ui.font}`, cursor: "pointer", padding: "4px 2px", minHeight: rowH - 4, display: "flex", flexDirection: "column", justifyContent: "center" }}>
            <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{ov[e.id]?.name || e.name}{modified && <span title="Edited" style={{ color: ui.accent }}><span aria-hidden> ●</span><span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}> (edited)</span></span>}</span>
            <span style={{ fontSize: 10, color: ui.dim }}>{e.type}</span>
          </button>
          <button type="button" className="rx-btn" aria-label={vis ? `Hide ${e.name}` : `Show ${e.name}`} title={vis ? "Hide" : "Show"} onClick={() => toggleVisible(e.id)}
            style={{ width: rowH - 4, height: rowH - 4, padding: 0, background: "transparent", border: "none", opacity: vis ? 0.75 : 0.45 }}>
            {vis ? <Eye size={14} aria-hidden /> : <EyeOff size={14} aria-hidden />}
          </button>
        </div>
        {kids.length > 0 && isOpen && <ul role="group" style={{ margin: 0, padding: 0 }}>{kids.map((k) => row(k, depth + 1))}</ul>}
      </li>
    );
  };
  return (
    <nav aria-label="Model explorer">
      <ul role="tree" aria-label="Elements of the model" style={{ margin: 0, padding: 0 }}>{childrenOf(null).map((e) => row(e, 0))}</ul>
      <p style={{ fontSize: 11, color: ui.dim, lineHeight: 1.5, marginTop: 10 }}>Select an element here or in the 3D view. Double-click to frame it. The eye shows or hides it.</p>
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/* Properties editor                                                    */
/* ------------------------------------------------------------------ */
function Section({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section style={{ borderTop: `1px solid ${ui.border}`, paddingTop: 6, marginTop: 8 }}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", background: "none", border: "none", color: ui.fg, font: `650 11px ${ui.font}`, letterSpacing: "0.12em", textTransform: "uppercase", padding: "6px 0", cursor: "pointer" }}>
        {open ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}{title}
      </button>
      {open && <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingBottom: 6 }}>{children}</div>}
    </section>
  );
}

function ResetBtn({ show, onClick, label, touch }: { show: boolean; onClick: () => void; label: string; touch: boolean }) {
  return (
    <button type="button" className="rx-btn" onClick={onClick} aria-label={`Reset ${label}`} title={`Reset ${label}`} disabled={!show}
      style={{ width: touch ? 44 : 26, height: touch ? 44 : 26, padding: 0, flex: "none", visibility: show ? "visible" : "hidden" }}>
      <RotateCcw size={13} aria-hidden />
    </button>
  );
}

function NumberRow({ label, value, min, max, step, onChange, modified, onReset, touch, unit = "" }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; modified: boolean; onReset: () => void; touch: boolean; unit?: string;
}) {
  const id = useId();
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(Math.round(value * 100) / 100)), [value]);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <label htmlFor={id} style={{ width: 16, fontSize: 11, color: modified ? ui.accent : ui.dim, fontWeight: 650 }}>{label}</label>
      <input className="rx-range" type="range" min={min} max={max} step={step} value={value} aria-label={`${label}${unit ? ` (${unit})` : ""} slider`}
        onChange={(e) => onChange(Number(e.target.value))} style={{ flex: 1, minWidth: 40, height: touch ? 24 : 4 }} />
      <input id={id} className="rx-input" type="number" inputMode="decimal" min={min} max={max} step={step} value={text}
        onChange={(e) => { setText(e.target.value); const v = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v))); }}
        style={{ width: 64, height: touch ? 40 : 26 }} />
      <ResetBtn show={modified} onClick={onReset} label={label} touch={touch} />
    </div>
  );
}

export function PropertiesPanel({ id, ov, patch, resetProps, resetElement, focusOn, select, entity, onEntity, domain, touch }: {
  id: string | null; ov: Record<string, Override>;
  patch: (id: string, p: Partial<Override>, key: string) => void;
  resetProps: (id: string, keys: (keyof Override)[]) => void;
  resetElement: (id: string) => void;
  focusOn: (id: string) => void;
  select: (id: string) => void;
  entity?: { name: string; color: string } | null;
  onEntity?: (patch: { name?: string; color?: string }, key: string) => void;
  domain?: React.ReactNode;
  touch: boolean;
}) {
  const [uniform, setUniform] = useState(true);
  if (!id || !ELEMENT_BY_ID[id]) {
    return <p style={{ fontSize: 12, color: ui.dim, lineHeight: 1.6 }}>Select an element in the 3D view, the explorer or the Select menu to edit it. Its properties appear here, and every change shows in the model straight away.</p>;
  }
  const def = ELEMENT_BY_ID[id];
  const o = ov[id] || {};
  const g = (k: keyof Override) => o[k] !== undefined;
  const v3 = (k: "pos" | "rot" | "scale"): Vec3 => (o[k] || OVERRIDE_DEFAULTS[k]) as Vec3;
  const setAxis = (k: "pos" | "rot" | "scale", i: number, val: number) => {
    const cur = [...v3(k)] as Vec3;
    if (k === "scale" && uniform) { patch(id, { scale: [val, val, val] }, `${id}.scale`); return; }
    cur[i] = val;
    patch(id, { [k]: cur }, `${id}.${k}.${i}`);
  };
  const h = touch ? 40 : 28;
  const name = def.domainColour && entity ? entity.name : o.name || def.name;
  const nameId = `${id}-name`, descId = `${id}-desc`;
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 100%", minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 650, lineHeight: 1.3 }}>{name}</div>
          <div style={{ fontSize: 11, color: ui.dim }}>{def.type}{Object.keys(o).length ? " · edited" : ""}</div>
        </div>
        <Btn icon={Maximize} label="Frame" onClick={() => focusOn(id)} showLabel size={touch ? 44 : 28} title="Fit this element to the screen" />
        <Btn icon={RotateCcw} label="Reset element" onClick={() => resetElement(id)} showLabel size={touch ? 44 : 28} disabled={!Object.keys(o).length} />
      </div>

      <Section title="Structure">
        <label htmlFor={nameId} style={{ fontSize: 11, color: ui.dim }}>Name</label>
        <input id={nameId} className="rx-input" value={name} style={{ height: h }}
          onChange={(e) => (def.domainColour && onEntity ? onEntity({ name: e.target.value }, `${id}.name`) : patch(id, { name: e.target.value }, `${id}.name`))} />
        <label htmlFor={descId} style={{ fontSize: 11, color: ui.dim }}>Description</label>
        <textarea id={descId} className="rx-input" value={o.description ?? def.description} rows={3}
          onChange={(e) => patch(id, { description: e.target.value }, `${id}.description`)} style={{ padding: 8, resize: "vertical", lineHeight: 1.45 }} />
        <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 10px", fontSize: 12, alignItems: "baseline" }}>
          <span style={{ color: ui.dim }}>Type</span><span>{def.type}</span>
          <span style={{ color: ui.dim }}>Parent</span>
          <span>{def.parent ? <LinkBtn id={def.parent} select={select} /> : "None (top level)"}</span>
          <span style={{ color: ui.dim }}>Children</span>
          <span style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>{childrenOf(id).length ? childrenOf(id).map((c) => <LinkBtn key={c.id} id={c.id} select={select} />) : "None"}</span>
          <span style={{ color: ui.dim }}>Connections</span>
          <span style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>{def.connections.length ? def.connections.map((c) => <LinkBtn key={c} id={c} select={select} />) : "None"}</span>
        </div>
      </Section>

      {def.groups.includes("transform") && (
        <Section title="Transform">
          <div style={{ fontSize: 11, color: ui.dim }}>Position{def.entityTransform ? " (its connections move with it)" : ""}</div>
          {(["X", "Y", "Z"] as const).map((a, i) => (
            <NumberRow key={`p${a}`} label={a} value={v3("pos")[i]} min={-8} max={8} step={0.05} touch={touch}
              modified={v3("pos")[i] !== 0} onChange={(v) => setAxis("pos", i, v)} onReset={() => setAxis("pos", i, 0)} />
          ))}
          <div style={{ fontSize: 11, color: ui.dim }}>Rotation (degrees)</div>
          {(["X", "Y", "Z"] as const).map((a, i) => (
            <NumberRow key={`r${a}`} label={a} unit="degrees" value={v3("rot")[i]} min={-180} max={180} step={1} touch={touch}
              modified={v3("rot")[i] !== 0} onChange={(v) => setAxis("rot", i, v)} onReset={() => setAxis("rot", i, 0)} />
          ))}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 11, color: ui.dim }}>Scale</span>
            <Toggle label="Uniform" checked={uniform} onChange={setUniform} size={touch ? 44 : 24} />
          </div>
          {(uniform ? (["X"] as const) : (["X", "Y", "Z"] as const)).map((a, i) => (
            <NumberRow key={`s${a}`} label={uniform ? "All" : a} value={v3("scale")[i]} min={0.2} max={3} step={0.05} touch={touch}
              modified={v3("scale")[i] !== 1} onChange={(v) => setAxis("scale", i, v)} onReset={() => (uniform ? patch(id, { scale: [1, 1, 1] }, `${id}.scale`) : setAxis("scale", i, 1))} />
          ))}
        </Section>
      )}

      {def.groups.includes("appearance") && (
        <Section title="Appearance">
          {def.domainColour && entity && onEntity ? (
            <ColourRow label="Colour (part of the model)" value={entity.color} onChange={(c) => onEntity({ color: c }, `${id}.color`)} touch={touch} />
          ) : (
            <>
              <ColourRow label="Tint colour" value={o.tint || "#fbbf24"} onChange={(c) => patch(id, { tint: c }, `${id}.tint`)} touch={touch}
                modified={g("tint")} onReset={() => resetProps(id, ["tint", "tintAmount"])} />
              {o.tint && <NumberRow label="%" value={Math.round((o.tintAmount ?? 0.6) * 100)} min={5} max={100} step={5} touch={touch}
                modified={g("tintAmount")} onChange={(v) => patch(id, { tintAmount: v / 100 }, `${id}.tintAmount`)} onReset={() => resetProps(id, ["tintAmount"])} />}
            </>
          )}
          <div style={{ fontSize: 11, color: ui.dim }}>Opacity</div>
          <NumberRow label="α" value={Math.round((o.opacity ?? 1) * 100)} min={0} max={100} step={1} touch={touch} unit="percent"
            modified={g("opacity")} onChange={(v) => patch(id, { opacity: v / 100 }, `${id}.opacity`)} onReset={() => resetProps(id, ["opacity"])} />
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <SelectField label="Material" value={o.material || "original"} size={h}
              options={[["original", "As modelled"], ["matte", "Matte"], ["glossy", "Glossy"], ["metallic", "Metallic"], ["custom", "Custom surface"]]}
              onChange={(v) => patch(id, { material: v }, `${id}.material`)} />
            <ResetBtn show={g("material") || g("roughness") || g("metalness")} onClick={() => resetProps(id, ["material", "roughness", "metalness"])} label="material" touch={touch} />
          </div>
          {o.material === "custom" && (
            <>
              <div style={{ fontSize: 11, color: ui.dim }}>Surface: roughness and metalness</div>
              <NumberRow label="R" value={o.roughness ?? 0.5} min={0} max={1} step={0.01} touch={touch} modified={g("roughness")}
                onChange={(v) => patch(id, { roughness: v }, `${id}.roughness`)} onReset={() => resetProps(id, ["roughness"])} />
              <NumberRow label="M" value={o.metalness ?? 0.1} min={0} max={1} step={0.01} touch={touch} modified={g("metalness")}
                onChange={(v) => patch(id, { metalness: v }, `${id}.metalness`)} onReset={() => resetProps(id, ["metalness"])} />
            </>
          )}
          <Toggle label={o.visible === false ? "Hidden" : "Visible"} icon={o.visible === false ? EyeOff : Eye} checked={o.visible !== false}
            onChange={(v) => patch(id, { visible: v }, `${id}.visible`)} size={touch ? 44 : 28} />
          <p style={{ fontSize: 10.5, color: ui.dim, margin: 0, lineHeight: 1.5 }}>Tint, opacity and material sit on top of the live model, so the simulation keeps animating underneath. Parts drawn with custom shaders take tint and opacity but not material.</p>
        </Section>
      )}

      {def.groups.includes("domain") && domain && (
        <Section title="R-Model values" defaultOpen={!touch}>{domain}</Section>
      )}
    </div>
  );
}

function LinkBtn({ id, select }: { id: string; select: (id: string) => void }) {
  const e = ELEMENT_BY_ID[id];
  return (
    <button type="button" className="rx-btn" onClick={() => select(id)} style={{ height: 24, fontSize: 11, fontWeight: 500 }} title={`Select ${e ? e.name : id}`}>
      {e ? e.name : id}
    </button>
  );
}

function ColourRow({ label, value, onChange, touch, modified, onReset }: { label: string; value: string; onChange: (c: string) => void; touch: boolean; modified?: boolean; onReset?: () => void }) {
  const id = useId();
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <input id={id} type="color" value={value} onChange={(e) => onChange(e.target.value)}
        style={{ width: touch ? 44 : 34, height: touch ? 44 : 28, padding: 0, border: `1px solid ${ui.border}`, borderRadius: 8, background: "none", cursor: "pointer" }} />
      <label htmlFor={id} style={{ fontSize: 12, flex: 1 }}>{label} <span style={{ color: ui.dim, fontVariantNumeric: "tabular-nums" }}>{modified === false ? "none" : value}</span></label>
      {onReset && <ResetBtn show={!!modified} onClick={onReset} label={label} touch={touch} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Portrait notice and loading                                         */
/* ------------------------------------------------------------------ */
export function RotateNotice({ onContinue }: { onContinue: () => void }) {
  return (
    <div role="alertdialog" aria-labelledby="rx-rotate-t" aria-describedby="rx-rotate-d"
      style={{ position: "fixed", inset: 0, zIndex: 100, background: ui.bg, color: ui.fg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, padding: 24, textAlign: "center", fontFamily: ui.font }}>
      <div style={{ transform: "rotate(90deg)", opacity: 0.85 }}><Smartphone size={56} strokeWidth={1.4} aria-hidden /></div>
      <h1 id="rx-rotate-t" style={{ fontSize: 20, margin: 0 }}>Turn your device sideways</h1>
      <p id="rx-rotate-d" style={{ fontSize: 14, color: ui.dim, maxWidth: 320, lineHeight: 1.5, margin: 0 }}>The R-Model explorer is designed for landscape on phones and tablets, so the model and its controls have room.</p>
      <button type="button" className="rx-btn" onClick={onContinue} style={{ height: 44, padding: "0 16px", fontSize: 13 }}>Continue in portrait</button>
    </div>
  );
}
