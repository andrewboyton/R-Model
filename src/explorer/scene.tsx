/**
 * 3D side of the R-Model explorer: editable groups, the appearance manager that applies
 * tint / opacity / material / wireframe overrides on top of the live model, selection
 * highlighting, camera commands (zoom, pan, orbit, views, fit) and display helpers.
 */
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { GizmoHelper, GizmoViewport, Stars } from "@react-three/drei";
import { ELEMENT_BY_ID, ancestorsOf, descendantsOf } from "./registry";
import type { DisplaySettings, Override, Vec3 } from "./store";

/* ------------------------------------------------------------------ */
/* Context shared by every editable group                               */
/* ------------------------------------------------------------------ */
export interface EditCtxValue {
  ov: Record<string, Override>;
  display: DisplaySettings;
  selected: string | null;
  hidden: Set<string>;
  select: (id: string | null) => void;
  focusOn: (id: string) => void;
  groups: React.MutableRefObject<Map<string, THREE.Object3D>>;
}
export const EditCtx = createContext<EditCtxValue | null>(null);
const useEdit = () => {
  const c = useContext(EditCtx);
  if (!c) throw new Error("EditCtx missing");
  return c;
};

const DEG = Math.PI / 180;

/**
 * Wraps a part of the model so it can be selected, shown/hidden and edited.
 * Transforms rotate and scale about the part's own centre. Entities (Self/Us, Other(s),
 * the Relationship) are moved through the model's own position functions instead, so their
 * connections follow them.
 */
export function Editable({ id, children, pivot }: { id: string; children: React.ReactNode; pivot?: Vec3 }) {
  const ctx = useEdit();
  const outer = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const [pv, setPv] = useState<Vec3 | null>(pivot ?? null);
  const def = ELEMENT_BY_ID[id];
  const o = ctx.ov[id] || {};
  const transformable = !!def && def.groups.includes("transform") && !def.entityTransform;
  useEffect(() => {
    const g = outer.current;
    if (!g) return undefined;
    g.userData.__editId = id;
    ctx.groups.current.set(id, g);
    return () => { ctx.groups.current.delete(id); };
  }, [id, ctx.groups]);
  useFrame(() => {
    if (pv || !transformable || !inner.current) return;
    const b = new THREE.Box3().setFromObject(inner.current);
    if (b.isEmpty()) return;
    const c = b.getCenter(new THREE.Vector3());
    // the pivot is kept in the parent's space, so parts inside a moving entity rotate about their own centre
    if (outer.current && outer.current.parent) outer.current.parent.worldToLocal(c);
    setPv([c.x, c.y, c.z]);
  });
  const p = pv || [0, 0, 0];
  const pos = transformable ? (o.pos || [0, 0, 0]) : [0, 0, 0];
  const rot = transformable ? (o.rot || [0, 0, 0]) : [0, 0, 0];
  const scl = transformable ? (o.scale || [1, 1, 1]) : [1, 1, 1];
  const visible = o.visible !== false && !ctx.hidden.has(id);
  return (
    <group ref={outer} visible={visible}
      position={transformable ? [p[0] + pos[0], p[1] + pos[1], p[2] + pos[2]] : [0, 0, 0]}
      rotation={[rot[0] * DEG, rot[1] * DEG, rot[2] * DEG]} scale={scl as Vec3}
      onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); ctx.select(id); }}
      onDoubleClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); ctx.select(id); ctx.focusOn(id); }}>
      <group ref={inner} position={transformable ? [-p[0], -p[1], -p[2]] : [0, 0, 0]}>{children}</group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Appearance overrides, applied after the model updates each frame     */
/* ------------------------------------------------------------------ */
interface Walk { op: number; tint: THREE.Color | null; amt: number; preset: string; rough: number; metal: number; wire: boolean; dim: boolean }
interface Base {
  bo: number; lo: number; bt: boolean; bw: boolean; bdw: boolean;
  bc: THREE.Color | null; lc: THREE.Color | null;
  br: number; lr: number; bm: number; lm: number;
  uni: Record<string, { b: number | THREE.Color; l: number | THREE.Color }>;
}
const PRESETS: Record<string, [number, number]> = { matte: [0.95, 0], glossy: [0.12, 0.1], metallic: [0.28, 0.9] };
const OP_UNIFORMS = ["uOpacity", "uAlpha", "uIntensity"];
const COL_UNIFORMS = ["uColor", "uColorB"];
const tmpC = new THREE.Color();

function applyMaterial(m: THREE.Material & Record<string, any>, w: Walk, sprite: boolean) {
  const u = m.userData as { __rm?: Base };
  if (!u.__rm) {
    u.__rm = {
      bo: m.opacity, lo: m.opacity, bt: m.transparent, bw: !!m.wireframe, bdw: m.depthWrite,
      bc: m.color ? m.color.clone() : null, lc: m.color ? m.color.clone() : null,
      br: m.roughness ?? 0, lr: m.roughness ?? 0, bm: m.metalness ?? 0, lm: m.metalness ?? 0, uni: {},
    };
  }
  const r = u.__rm;
  const op = w.op * (w.dim ? 0.12 : 1);
  if (m.opacity !== r.lo) r.bo = m.opacity;
  const o = r.bo * op;
  m.opacity = o;
  r.lo = o;
  m.transparent = o < 0.999 ? true : r.bt;
  if ((m as any).isShaderMaterial && m.uniforms) {
    for (const k of OP_UNIFORMS) {
      const un = m.uniforms[k];
      if (!un || typeof un.value !== "number") continue;
      const s = r.uni[k] || (r.uni[k] = { b: un.value, l: un.value });
      if (un.value !== s.l) s.b = un.value;
      un.value = (s.b as number) * op;
      s.l = un.value;
    }
    for (const k of COL_UNIFORMS) {
      const un = m.uniforms[k];
      if (!un || !(un.value instanceof THREE.Color)) continue;
      const s = r.uni[k] || (r.uni[k] = { b: un.value.clone(), l: un.value.clone() });
      if (!un.value.equals(s.l as THREE.Color)) (s.b as THREE.Color).copy(un.value);
      un.value.copy(s.b as THREE.Color);
      if (w.tint) un.value.lerp(w.tint, w.amt);
      (s.l as THREE.Color).copy(un.value);
    }
  }
  if (m.color && r.bc && r.lc && !sprite) {
    if (!m.color.equals(r.lc)) r.bc.copy(m.color);
    tmpC.copy(r.bc);
    if (w.tint) tmpC.lerp(w.tint, w.amt);
    m.color.copy(tmpC);
    r.lc.copy(tmpC);
  }
  if ("roughness" in m && typeof m.roughness === "number") {
    if (m.roughness !== r.lr) r.br = m.roughness;
    if (m.metalness !== r.lm) r.bm = m.metalness;
    const [ro, me] = w.preset === "original" ? [r.br, r.bm] : w.preset === "custom" ? [w.rough, w.metal] : PRESETS[w.preset];
    m.roughness = ro; m.metalness = me;
    r.lr = ro; r.lm = me;
  }
  if ("wireframe" in m && !sprite) m.wireframe = w.wire || r.bw;
}

export function AppearanceManager({ root }: { root: React.RefObject<THREE.Group> }) {
  const ctx = useEdit();
  const wasActive = useRef(false);
  const tints = useMemo(() => new Map<string, THREE.Color>(), []);
  useFrame(() => {
    const g = root.current;
    if (!g) return;
    const d = ctx.display;
    const focus = d.mode === "focus" && ctx.selected;
    const appearanceOv = Object.values(ctx.ov).some((o) => o.opacity !== undefined || o.tint || (o.material && o.material !== "original"));
    const active = appearanceOv || d.transparency > 0 || d.wireframe || d.mode !== "standard";
    if (!active && !wasActive.current) return;
    wasActive.current = active;
    const globalOp = (1 - d.transparency) * (d.mode === "xray" ? 0.35 : 1);
    const start: Walk = { op: globalOp, tint: null, amt: 0.6, preset: "original", rough: 0.5, metal: 0.1, wire: d.wireframe, dim: !!focus };
    const tintOf = (hex: string) => { let c = tints.get(hex); if (!c) { c = new THREE.Color(hex); tints.set(hex, c); } return c; };
    const walk = (obj: THREE.Object3D, w: Walk) => {
      let c = w;
      const id = obj.userData.__editId as string | undefined;
      if (id) {
        const o = ctx.ov[id];
        c = { ...w };
        if (o) {
          if (o.opacity !== undefined) c.op *= o.opacity;
          if (o.tint) { c.tint = tintOf(o.tint); c.amt = o.tintAmount ?? 0.6; }
          if (o.material && o.material !== "original") { c.preset = o.material; c.rough = o.roughness ?? 0.5; c.metal = o.metalness ?? 0.1; }
        }
        if (focus && id === ctx.selected) c.dim = false;
      }
      const anyObj = obj as THREE.Object3D & { material?: THREE.Material | THREE.Material[]; isSprite?: boolean };
      if (anyObj.material) {
        const mats = Array.isArray(anyObj.material) ? anyObj.material : [anyObj.material];
        for (const m of mats) applyMaterial(m as THREE.Material & Record<string, any>, c, !!anyObj.isSprite);
      }
      for (const ch of obj.children) walk(ch, c);
    };
    walk(g, start);
  });
  return null;
}

/** A gold box around the selected element. */
export function SelectionBox() {
  const ctx = useEdit();
  const helper = useMemo(() => {
    const h = new THREE.BoxHelper(new THREE.Object3D(), 0xfbbf24);
    (h.material as THREE.LineBasicMaterial).transparent = true;
    (h.material as THREE.LineBasicMaterial).opacity = 0.9;
    (h.material as THREE.LineBasicMaterial).depthTest = false;
    h.renderOrder = 999;
    return h;
  }, []);
  useEffect(() => () => { helper.geometry.dispose(); (helper.material as THREE.Material).dispose(); }, [helper]);
  useFrame(() => {
    const g = ctx.selected ? ctx.groups.current.get(ctx.selected) : null;
    if (!g || !g.visible) { helper.visible = false; return; }
    helper.setFromObject(g);
    helper.visible = true;
  });
  return <primitive object={helper} />;
}

/* ------------------------------------------------------------------ */
/* Camera commands                                                      */
/* ------------------------------------------------------------------ */
export type ViewName = "front" | "back" | "left" | "right" | "top" | "bottom" | "iso";
export interface CameraApi {
  zoom: (factor: number) => void;
  pan: (dx: number, dy: number) => void;
  orbit: (dAzimuthDeg: number, dPolarDeg: number) => void;
  view: (name: ViewName) => void;
  fit: (id?: string | null) => void;
  reset: () => void;
}
const VIEW_DIR: Record<ViewName, Vec3> = {
  front: [0, 0, 1], back: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0], top: [0, 1, 0.0001], bottom: [0, -1, 0.0001], iso: [1, 0.75, 1],
};

export function CameraTools({ controls, api, modelRoot, home, minDistance, maxDistance }: {
  controls: React.RefObject<any>;
  api: React.MutableRefObject<CameraApi | null>;
  modelRoot: React.RefObject<THREE.Group>;
  home: { pos: Vec3; target: Vec3 };
  minDistance: number;
  maxDistance: number;
}) {
  const ctx = useEdit();
  const { camera, size } = useThree();
  const anim = useRef<null | { p0: THREE.Vector3; t0v: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3; start: number; dur: number }>(null);
  const reduce = useMemo(() => typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);

  const go = (pos: THREE.Vector3, target: THREE.Vector3) => {
    const c = controls.current;
    if (!c) return;
    anim.current = { p0: camera.position.clone(), t0v: c.target.clone(), p1: pos, t1: target, start: performance.now(), dur: reduce ? 0 : 550 };
  };
  const fitDistance = (radius: number) => {
    const cam = camera as THREE.PerspectiveCamera;
    const vf = (cam.fov * DEG) / 2;
    const hf = Math.atan(Math.tan(vf) * (size.width / Math.max(1, size.height)));
    return THREE.MathUtils.clamp((radius / Math.sin(Math.min(vf, hf))) * 1.02, minDistance, maxDistance);
  };
  const sphereOf = (obj: THREE.Object3D | null | undefined) => {
    const b = new THREE.Box3();
    if (obj) b.setFromObject(obj);
    if (b.isEmpty()) return new THREE.Sphere(new THREE.Vector3(...home.target), 9);
    return b.getBoundingSphere(new THREE.Sphere());
  };

  useEffect(() => {
    api.current = {
      zoom: (f) => {
        const c = controls.current; if (!c) return;
        const off = camera.position.clone().sub(c.target);
        const len = THREE.MathUtils.clamp(off.length() * f, minDistance, maxDistance);
        go(c.target.clone().add(off.setLength(len)), c.target.clone());
      },
      pan: (dx, dy) => {
        const c = controls.current; if (!c) return;
        const dist = camera.position.distanceTo(c.target);
        camera.updateMatrixWorld();
        const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
        const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
        const move = right.multiplyScalar(dx * dist * 0.12).add(up.multiplyScalar(dy * dist * 0.12));
        go(camera.position.clone().add(move), c.target.clone().add(move));
      },
      orbit: (dAz, dPol) => {
        const c = controls.current; if (!c) return;
        const off = camera.position.clone().sub(c.target);
        const s = new THREE.Spherical().setFromVector3(off);
        s.theta += dAz * DEG;
        s.phi = THREE.MathUtils.clamp(s.phi + dPol * DEG, 0.02, Math.PI - 0.02);
        go(c.target.clone().add(new THREE.Vector3().setFromSpherical(s)), c.target.clone());
      },
      view: (name) => {
        const sp = sphereOf(modelRoot.current);
        const dir = new THREE.Vector3(...VIEW_DIR[name]).normalize();
        go(sp.center.clone().add(dir.multiplyScalar(fitDistance(sp.radius))), sp.center.clone());
      },
      fit: (id) => {
        const c = controls.current; if (!c) return;
        const obj = id ? ctx.groups.current.get(id) : modelRoot.current;
        const sp = sphereOf(obj);
        const dir = camera.position.clone().sub(c.target).normalize();
        go(sp.center.clone().add(dir.multiplyScalar(fitDistance(sp.radius))), sp.center.clone());
      },
      reset: () => go(new THREE.Vector3(...home.pos), new THREE.Vector3(...home.target)),
    };
  });

  // Read-only camera state for automated acceptance tests.
  useEffect(() => {
    (window as any).__rmodelCamera = () => {
      const c = controls.current;
      return c ? { position: camera.position.toArray(), target: c.target.toArray(), distance: camera.position.distanceTo(c.target) } : null;
    };
    return () => { delete (window as any).__rmodelCamera; };
  }, [camera, controls]);

  useEffect(() => {
    const c = controls.current;
    if (!c) return undefined;
    const stop = () => { anim.current = null; };
    c.addEventListener("start", stop);
    return () => c.removeEventListener("start", stop);
  }, [controls]);

  useFrame(() => {
    const a = anim.current;
    const c = controls.current;
    if (!a || !c) return;
    const k = a.dur ? Math.min(1, (performance.now() - a.start) / a.dur) : 1;
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    camera.position.lerpVectors(a.p0, a.p1, e);
    c.target.lerpVectors(a.t0v, a.t1, e);
    c.update();
    if (k >= 1) anim.current = null;
  });
  return null;
}

/* ------------------------------------------------------------------ */
/* Background, lighting, grid and axes                                  */
/* ------------------------------------------------------------------ */
export const BACKGROUNDS: Record<DisplaySettings["background"], { color: string; label: string; stars: boolean }> = {
  space: { color: "#08090d", label: "Deep space", stars: true },
  midnight: { color: "#0b1224", label: "Midnight", stars: false },
  slate: { color: "#1b202a", label: "Slate", stars: false },
  graphite: { color: "#2a2e35", label: "Graphite", stars: false },
};
const LIGHTS: Record<DisplaySettings["lighting"], { amb: number; key: number; fill: number; label: string }> = {
  studio: { amb: 0.45, key: 0.8, fill: 0.3, label: "Studio" },
  soft: { amb: 0.85, key: 0.35, fill: 0.25, label: "Soft" },
  dramatic: { amb: 0.12, key: 1.45, fill: 0.55, label: "Dramatic" },
};
export const LIGHTING_LABELS = Object.fromEntries(Object.entries(LIGHTS).map(([k, v]) => [k, v.label])) as Record<DisplaySettings["lighting"], string>;

export function DisplayHelpers({ display, narrow }: { display: DisplaySettings; narrow: boolean }) {
  const bg = BACKGROUNDS[display.background];
  const L = LIGHTS[display.lighting];
  const k = display.lightIntensity;
  return (
    <>
      <color attach="background" args={[bg.color]} />
      <fog attach="fog" args={[bg.color, 26, 52]} />
      <ambientLight intensity={L.amb * k} />
      <directionalLight position={[6, 8, 6]} intensity={L.key * k} />
      <directionalLight position={[-6, -3, -5]} intensity={L.fill * k} color="#6b7cff" />
      {bg.stars && <Stars radius={70} depth={40} count={1200} factor={2} saturation={0} fade speed={0.3} />}
      {display.grid && <gridHelper args={[40, 40, "#5b6478", "#2a3040"]} position={[0, -8.4, 0]} />}
      {display.axes && <axesHelper args={[3]} />}
      {display.axes && (
        <GizmoHelper alignment="bottom-right" margin={narrow ? [52, 52] : [72, 72]}>
          <GizmoViewport axisColors={["#f87171", "#4ade80", "#60a5fa"]} labelColor="#08090d" />
        </GizmoHelper>
      )}
    </>
  );
}

/** Which elements are hidden by isolation or by the connections toggle. */
export function hiddenSet(isolate: string | null, connections: boolean, all: string[]): Set<string> {
  const out = new Set<string>();
  if (!connections) ["connections"].forEach((id) => out.add(id));
  if (isolate) {
    const keep = new Set([isolate, ...ancestorsOf(isolate), ...descendantsOf(isolate)]);
    for (const id of all) if (!keep.has(id)) out.add(id);
  }
  return out;
}
