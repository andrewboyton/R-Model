/**
 * R-Model 2026 — Interactive 3D Model
 * -----------------------------------
 * Conceptualises every element of the R-Model design baseline (BL-1.0, v0.15.0,
 * © 2026 Andrew Boyton) as a working part of a live 3D model, and runs the
 * seventeen Rules of Relationship (R-Model, Andrew Boyton 2026).
 *
 * Panels of the drawing, as 3D entities
 *   Self/Us, Other(s)   translucent cells with the full anatomy: H | L (Hope / Liberty), outward arrow,
 *                       Viciousness (P | A cap) and Victim, the centre-row spine D – Personality –
 *                       xIntelligence (M) – Identity (P) – Processor (Th Em Bh / Experience) –
 *                       State (Di Do Be / Feelings) – EoS (EEoS | PEoS | IEoS), the central axis,
 *                       Vulnerability ⊃ Value ⊃ Vitality, the four V's (Values, Vision, Victory,
 *                       Vocabulary), DNA / Essence and the Vital-Base. Anticlockwise circulation.
 *                       Other(s) is drawn lighter than Self/Us, as in the baseline.
 *   Relationship        the third, living entity: solid and dotted rings, the Self / Other(s) Venn,
 *                       Tsu, To and E (E4), the vital base divider, S / R and Status + : −, and the
 *                       faded overlay: the Relationship's own anatomy.
 *   The In-Between      the space between Self/Us and Other(s), bounded by the Intention (out) /
 *                       Perception (in) / Reality dividers at the tangents.
 *   Connectors          S (stimulus) and R (response) between the Relationship's E and each EoS, and
 *                       between the top Event box and each boundary.
 *   Environment (E2)    Environments: Physical and Cultural, enclosing everything.
 *   Catalogues          30 Reciprocal Relational Elements (24 positive, 6 negative), 17 Social,
 *                       Biological and Psychological Hungers, 9 Discomfort Responses.
 *
 * Stack: React 18/19, three, @react-three/fiber, @react-three/drei
 */

import { useSpeech, VOICE_PRESETS } from "./speech.js";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Html } from "@react-three/drei";
import { Editable, EditCtx, AppearanceManager, SelectionBox, CameraTools, DisplayHelpers, hiddenSet } from "./explorer/scene";
import { Header, ControlBar, MobileToolbar, Drawer, ExplorerTree, PropertiesPanel, RotateNotice, MoveControls, InteractionControls, DisplayControls, EXPLORER_CSS, ui as UI } from "./explorer/ui";
import { useEditorDoc, loadSaved, setOverride, DISPLAY_DEFAULTS } from "./explorer/store";
import { ELEMENTS } from "./explorer/registry";
import * as THREE from "three";
import { ELEMENT_VOICES as EV, HUNGER_VOICES as HV, DISCOMFORT_VOICES as DV, VOICE_REFS, pickBy, voiceCoverage } from "./voiceLibrary.mjs";
import { createDyad, step as engineStep, setValues as engineSetValues, setHungers as engineSetHungers, PRESETS, OP, C_MATRIX, HUNGER_DEFS as ENG_HUNGERS,
  lifeEvent as engineLifeEvent, setStrain as engineSetStrain, advance as engineAdvance, ensureAllo, ATTRACTORS, LIFE_EVENTS, STRAINS, EGO, EGO_NAME, LIFE_POSITION,
  ensureTea, teaState, STRUCTURING, POTENCY, LIFE_OPTIONS,
  ensureWare, setAdaptation, ADAPTATIONS, CHANNEL, CHANNEL_NAME,
  ensureHealth, healthState, setAlternatives, ELEMENT_HEALTH, SYNERGIES, CONFLICTS, CASCADE, REFS,
  ensureQi, qiState, qiPattern, setCF, PHASES, PHASE_KEYS, SHENG, KE, ELEMENT_PHASE, HUNGER_PHASE, DISCOMFORT_PHASE, V_PHASE, opLabel } from "./rmodelEngine.mjs";

/* ------------------------------------------------------------------ */
/* Constants & helpers                                                 */
/* ------------------------------------------------------------------ */

const BG = "#08090d";
const UP = new THREE.Vector3(0, 1, 0);
const { damp, clamp } = THREE.MathUtils;
const IDS = ["self", "other"];
const counterpart = (id) => (id === "self" ? "other" : "self");
const nameOf = (id) => (id === "self" ? "Self/Us" : "Other(s)");
const rand = (a, b) => a + Math.random() * (b - a);
const mean = (arr) => arr.reduce((s, x) => s + x, 0) / arr.length;
const smooth = (a, b, x) => {
  const k = clamp((x - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};
const pct = (x) => `${Math.round(clamp(x, 0, 1) * 100)}%`;
const nowSec = () => performance.now() / 1000;
const fmtClock = (s) => `${String(Math.floor(Math.max(0, s) / 60)).padStart(2, "0")}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}`;
const VALENCE_COLOR = { 1: "#fde68a", [-1]: "#f87171" };

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---- Element catalogues, verbatim from the baseline register ---- */

const RRE = [
  ["Ca", "Care"], ["Co", "Communication"], ["Ci", "Contracting"], ["Cn", "Connection"], ["Cb", "Contribution"],
  ["Cm", "Commitment"], ["Cf", "Confrontation"], ["Ct", "Contentment"], ["Ce", "Censoring"], ["Cr", "Creation"],
  ["Cu", "Curing"], ["Cg", "Congruence"], ["Cp", "Contemplation"], ["Cd", "Consideration"], ["Cl", "Controling"],
  ["Ch", "Choice"], ["Cs", "Curiousity"], ["Cnd", "Candour"], ["Cls", "Closure"], ["Chr", "Coherence"],
  ["Chs", "Cohesion"], ["Cmf", "Comfort"], ["Cmn", "Community"], ["Cnf", "Confirmation"],
  ["Cmp", "Comparison"], ["Cpt", "Contempt"], ["Crp", "Corruption"], ["Cld", "Closedown"], ["Cnt", "Countering"], ["Crt", "Criticism"],
].map(([code, name], i) => ({ n: i + 1, code, name, key: name.toLowerCase(), pol: i < 24 ? 1 : -1 }));
const POS = RRE.filter((r) => r.pol > 0).map((r) => r.key);
const NEG = RRE.filter((r) => r.pol < 0).map((r) => r.key);
const RRE_BY_KEY = Object.fromEntries(RRE.map((r) => [r.key, r]));

const HUNGERS = [
  ["Sm", "Stimulus", "#93c5fd"], ["Ctc", "Contact", "#fdba74"], ["Sr", "Structure", "#a7f3d0"], ["Sf", "Safety", "#86efac"],
  ["Sl", "Stillness", "#bae6fd"], ["Rc", "Recognition", "#fde68a"], ["Bg", "Belonging", "#fcd34d"], ["Sx", "Sexual", "#f9a8d4"],
  ["Js", "Justice", "#c7d2fe"], ["Au", "Autonomy", "#c4b5fd"], ["Ic", "Incident", "#e9d5ff"], ["Ms", "Mastery", "#fca5a5"],
  ["Pl", "Play", "#fdba74"], ["Ex", "Expression", "#f0abfc"], ["Mn", "Meaning", "#99f6e4"], ["Tr", "Transcendence", "#fef3c7"],
  ["St", "Status", "#e5e7eb"],
].map(([code, name, color], i) => ({ n: i + 1, code, name, key: name.toLowerCase(), color }));

const DISCOMFORT = [
  ["Dhm", "Dehumanisation"], ["Dss", "Dissociation"], ["Dnl", "Denial"], ["Dct", "Discounting"], ["Dfl", "Deflection"],
  ["Dsn", "Dissonance"], ["Dbl", "Disbelief"], ["Dtn", "Distance"], ["Dsy", "Destroy"],
].map(([code, name], i) => ({ n: i + 1, code, name }));
// Severity bands used when the Discomfort node overflows (the model's choice; the baseline does not order them)
const DISCOMFORT_BANDS = [
  ["Deflection", "Discounting", "Disbelief", "Denial"],
  ["Distance", "Dissonance", "Dissociation"],
  ["Dehumanisation", "Destroy"],
];

const CORE = [
  { key: "awareness", label: "Awareness", hint: "Rule 1" },
  { key: "trustSelf", label: "Trust self/us (Tsu)", hint: "Rule 15" },
  { key: "trustOther", label: "Trust others (To)", hint: "S/R flow" },
];
const VITAL = [
  { key: "vulnerability", label: "Vulnerability" },
  { key: "value", label: "Value", hint: "recognised worth" },
  { key: "vitality", label: "Vitality", hint: "source of Physis" },
];
const VEES = [
  { key: "values", label: "Values" },
  { key: "vision", label: "Vision" },
  { key: "victory", label: "Victory" },
  { key: "vocabulary", label: "Vocabulary" },
];
const ALL_KEYS = [...CORE, ...VITAL, ...VEES].map((d) => d.key).concat(RRE.map((r) => r.key));

const SELF_RRE = [78, 72, 64, 74, 70, 75, 55, 66, 40, 68, 60, 66, 62, 72, 35, 70, 76, 68, 58, 64, 66, 70, 60, 68, 22, 10, 8, 18, 20, 16];
const OTHER_RRE = [60, 48, 45, 52, 46, 40, 50, 48, 52, 50, 44, 46, 42, 50, 48, 55, 52, 44, 40, 46, 48, 50, 52, 45, 40, 22, 12, 35, 30, 32];
const rreValues = (arr) => Object.fromEntries(RRE.map((r, i) => [r.key, arr[i]]));

const INITIAL_SELF = {
  id: "self",
  name: "Self/Us",
  values: { awareness: 78, trustSelf: 72, trustOther: 66, vulnerability: 55, value: 70, vitality: 72, values: 72, vision: 66, victory: 60, vocabulary: 70, ...rreValues(SELF_RRE) },
  color: "#ffd6a5",
  tone: "#8e949c",
  boxTone: "#a3a9b1",
};
const INITIAL_OTHER = {
  id: "other",
  name: "Other(s)",
  values: { awareness: 50, trustSelf: 52, trustOther: 48, vulnerability: 62, value: 50, vitality: 58, values: 58, vision: 45, victory: 50, vocabulary: 52, ...rreValues(OTHER_RRE) },
  color: "#7dd3fc",
  tone: "#c3c8cf",
  boxTone: "#d6dae0",
};

/* Scenario B profiles: an internalising-prone Self/Us and an externalising-prone Other(s) */
const B_SELF = { ...INITIAL_SELF.values, awareness: 45, trustSelf: 30, value: 28, trustOther: 55, vulnerability: 75, vitality: 45, contemplation: 35, closedown: 55, censoring: 60, comparison: 60, criticism: 18, countering: 18, controling: 20, contempt: 12, connection: 65 };
const B_OTHER = { ...INITIAL_OTHER.values, awareness: 35, trustSelf: 72, value: 55, trustOther: 25, contemplation: 25, countering: 70, criticism: 70, controling: 75, contempt: 55, corruption: 35, closedown: 40, connection: 45, vocabulary: 35, candour: 30 };

const randomEntityValues = () =>
  Object.fromEntries(ALL_KEYS.map((k) => [k, RRE_BY_KEY[k] && RRE_BY_KEY[k].pol < 0 ? Math.round(rand(5, 55)) : Math.round(rand(25, 90))]));

/* ---- Geometry of the scene ---- */

const R_ENT = 1.8;   // Self/Us and Other(s) boundary radius
const R_REL = 1.62;  // Relationship boundary radius
const HOME = { self: [-3.45, 0, 0], other: [3.45, 0, 0] };
const DIR = { self: 1, other: -1 }; // local +x of Self/Us (and −x of Other(s)) faces the Relationship
const REST_DISTANCE = 6.9;
const REST_GAP = REST_DISTANCE - 2 * R_ENT;
const GAP_MAX = 9;
const TOP_EVENT_Y = 3.15;

/* Connected autonomy: shared, mutable, read by every component that needs positions */
const autonomy = { amount: 0.5, t: 0, push: { self: 0, other: 0 } };
const AUTONOMY_RHYTHM = { self: { w: 0.19, phase: 0 }, other: { w: 0.15, phase: 2.2 } };

function excursion(id, t) {
  const { w, phase } = AUTONOMY_RHYTHM[id];
  const c = 0.5 - 0.5 * Math.cos(t * w + phase);
  return c * c * (3 - 2 * c);
}

/** Explorer edits to the entities, applied through the position functions so their connections follow them. */
const EDIT = { pos: {}, rot: {}, scale: {} };
const DEG2RAD = Math.PI / 180;
function addEditOffset(id, target) {
  const o = EDIT.pos[id];
  if (o) { target.x += o[0]; target.y += o[1]; target.z += o[2]; }
  return target;
}
function applyEditXf(obj, id) {
  const r = EDIT.rot[id];
  obj.rotation.x = r ? r[0] * DEG2RAD : 0;
  obj.rotation.z = r ? r[2] * DEG2RAD : 0;
  if (r) obj.rotation.y += r[1] * DEG2RAD;
  const sc = EDIT.scale[id];
  obj.scale.set(sc ? sc[0] : 1, sc ? sc[1] : 1, sc ? sc[2] : 1);
}

/** Each entity roams away and returns on its own rhythm; a Distance response pushes it further. */
function entityPosition(entityOrId, t, target) {
  const id = typeof entityOrId === "string" ? entityOrId : entityOrId.id;
  const [x, y, z] = HOME[id];
  const e = Math.max(excursion(id, t) * autonomy.amount, autonomy.push[id] || 0);
  if (id === "self") target.set(x - e * 1.7, y + e * 0.6 * Math.sin(t * 0.13), z - e * (1.4 + 0.6 * Math.sin(t * 0.07 + 1)));
  else target.set(x + e * 1.7 + Math.sin(t * 0.31) * 0.06, y - e * 0.5 * Math.cos(t * 0.11) + Math.sin(t * 0.6) * 0.08, z - e * (1.2 + 0.6 * Math.sin(t * 0.09 + 2)));
  return addEditOffset(id, target);
}

const _r1 = new THREE.Vector3(), _r2 = new THREE.Vector3();
const _f1 = new THREE.Vector3(), _f2 = new THREE.Vector3(), _fd = new THREE.Vector3();
/** The Relationship lives in the In-Between, midway between Self/Us and Other(s). */
function relationshipCentre(t, out) {
  entityPosition("self", t, _r1);
  entityPosition("other", t, _r2);
  return addEditOffset("relationship", out.lerpVectors(_r1, _r2, 0.5));
}
/** Unit direction from an entity towards the Relationship. */
function facing(id, t, out) {
  entityPosition(id, t, _f1);
  relationshipCentre(t, _f2);
  return out.subVectors(_f2, _f1).normalize();
}
/** EoS sits on the boundary, facing the Relationship (the tangent of the drawing). */
function eosPoint(id, t, out) {
  facing(id, t, _fd);
  entityPosition(id, t, out);
  return out.addScaledVector(_fd, R_ENT);
}
function topEventPoint(t, out) {
  relationshipCentre(t, out);
  out.y = TOP_EVENT_Y;
  return out;
}
function boundaryTop(id, t, out) {
  entityPosition(id, t, out);
  out.y += R_ENT * 0.98;
  return out;
}
/** Rotation about y so the entity's relationship-facing side points at the Relationship. */
function facingAngle(id, t) {
  facing(id, t, _fd);
  return id === "self" ? Math.atan2(-_fd.z, _fd.x) : Math.atan2(_fd.z, -_fd.x);
}

function autonomyStatus(id, t) {
  if ((autonomy.push[id] || 0) > 0.25) return "keeping distance";
  const e = excursion(id, t);
  const trend = excursion(id, t + 0.5) - e;
  if (autonomy.amount < 0.05 || e < 0.12) return "close";
  if (e > 0.88) return "away";
  return trend > 0 ? "moving away" : "returning";
}

/* ------------------------------------------------------------------ */
/* Relational measures                                                 */
/* ------------------------------------------------------------------ */

const ownPositive = (v) => mean(POS.map((k) => v[k])) / 100;

/** Co-created measures from a's and b's values. w is a's weight (0.5 = fully co-created). */
function relationalMetrics(a, b, field, w = 0.5) {
  const g = (k) => Math.pow(Math.max(a[k], 0.5) / 100, w) * Math.pow(Math.max(b[k], 0.5) / 100, 1 - w);
  const ar = (k) => (w * a[k] + (1 - w) * b[k]) / 100;
  const pos = mean(POS.map(g));
  const neg = mean(NEG.map(ar));
  const trust = g("trustOther");
  const awareness = g("awareness");
  const connection = g("connection");
  const commitment = g("commitment");
  const health = (0.5 * pos + 0.2 * trust + 0.15 * awareness + 0.15 * connection) * (1 - 0.55 * neg);
  const f = 0.2 + 0.8 * field;
  const vitality = clamp(health * f * 1.25, 0, 1);
  return {
    pos, neg, trust, awareness, connection, commitment, health, vitality,
    co: (k) => (RRE_BY_KEY[k] && RRE_BY_KEY[k].pol < 0 ? ar(k) : g(k)),
    radius: 0.012 + Math.pow(connection, 1.4) * 0.1 * (0.5 + 0.5 * f),
    glow: 0.15 + awareness * 0.95 * f,
    speed: 0.05 + trust * 0.5 * f,
    brittle: clamp(Math.pow(1 - trust, 1.3) * 0.7 + neg * 0.9, 0, 1) * (1 - 0.35 * f),
    pulseRate: 0.25 + vitality * 1.6,
    active: 0.1 + vitality * 0.9,
    size: 0.6 + vitality * 1.4,
  };
}

/* Rule 6 — Alignment of the four V's: shared reality, direction, health, balance */
function alignment(a, b) {
  return 1 - mean(VEES.map(({ key }) => Math.abs(a[key] - b[key]))) / 100;
}
function alignmentLabel(a) {
  if (a >= 0.8) return "Aligned";
  if (a >= 0.65) return "Sufficiently aligned";
  if (a >= 0.45) return "Drifting";
  return "Misaligned";
}

/* Rule 7 — Reciprocity of contribution across the positive Reciprocal Relational Elements */
function reciprocity(self, other) {
  const a = ownPositive(self.values) * 100, b = ownPositive(other.values) * 100;
  const hi = Math.max(a, b, 1), lo = Math.min(a, b);
  const ratio = lo / hi;
  const sufficient = ratio >= 0.5 && lo >= 20;
  const factor = smooth(0.25, 0.6, ratio) * smooth(8, 22, lo);
  let label;
  if (a < 20 && b < 20) label = "Low contribution";
  else if (ratio >= 0.85) label = "Equal";
  else if (ratio >= 0.5) label = "Unequal but mutual";
  else label = a > b ? "Not mutual enough: Self/Us carries it" : "Not mutual enough: Other(s) carries it";
  return { ratio, factor, sufficient, label, a, b };
}

/* Rule 15 — relationship with self: Trust self/us and Value */
const selfRelation = (v) => (v.trustSelf + v.value) / 200;
/* Rule 8 — Mutual Responsibility */
const responsibility = (v) => (0.35 * v.awareness + 0.35 * v.commitment + 0.15 * v.candour + 15 * selfRelation(v)) / 100;
/* Rule 12 — capacity to stay regulated */
const regulation = (v) => (v.awareness + v.trustSelf + v.contemplation) / 300;
const capacity = (v, resilience) => 0.25 + 0.6 * regulation(v) + 0.2 * resilience;
/* Rule 13 — Physis from Vitality, Value and the self's own positive elements, plus the Relationship's support */
function physisStrength(v, field, support = 0) {
  const own = (0.55 * v.vitality + 0.2 * v.value) / 100 + 0.25 * ownPositive(v);
  return clamp(own * (0.35 + 0.65 * (0.2 + 0.8 * field)) + 0.3 * support, 0, 1);
}

function vitalityLabel(v) {
  if (v < 0.3) return "Dormant";
  if (v < 0.5) return "Stirring";
  if (v < 0.72) return "Awakening";
  return "Thriving";
}
function symphysisLabel(v) {
  if (v < 0.25) return "Seeding";
  if (v < 0.5) return "Rooting";
  if (v < 0.75) return "Intertwining";
  return "Grown together";
}

/** The Relationship's vitality: co-created elements, reciprocity, alignment, the triad, rupture, existence. */
function relationshipState(self, other, field, S) {
  const m = relationalMetrics(self.values, other.values, field, 0.5);
  const rec = reciprocity(self, other);
  const align = alignment(self.values, other.values);
  const srS = selfRelation(self.values), srO = selfRelation(other.values);
  const triad = Math.sqrt(srS * srO);
  const base = m.vitality * (0.75 + 0.25 * rec.factor) * (0.8 + 0.2 * align) * (0.7 + 0.3 * triad);
  const emergent = srS >= 0.6 && srO >= 0.6 && base >= 0.42;
  const exists = S ? S.exists : 1;
  const penalty = S ? S.rupturePenalty : 1;
  const vitality = clamp(base * (emergent ? 1.18 : 1) * penalty, 0, 1) * exists;
  return { m, rec, align, triad, srS, srO, base, emergent, vitality };
}

function inBetweenLabel(S) {
  if (S.gap < REST_GAP + 0.35) return autonomy.amount < 0.05 ? "Closed to rest" : "Close";
  if (S.gapTrend > 0.04) return "Widening";
  if (S.gapTrend < -0.04) return "Narrowing";
  return "Held apart";
}

/* ------------------------------------------------------------------ */
/* Simulation state                                                    */
/* ------------------------------------------------------------------ */

const initHungers = () => Object.fromEntries(HUNGERS.map((h) => [h.key, 0.5]));
const initAnat = () => ({
  physis: 0.5, hope: 0.5, victim: 0, vicious: 0, stress: 0, state: "Be", mode: "Th",
  ext: 0, int: 0, memory: 0, vit: 0.5, value: 0.5, vuln: 0.5, V: { values: 0.5, vision: 0.5, victory: 0.5, vocabulary: 0.5 },
  identity: 0.5, selfRel: 0.5, discomfort: null,
});

function createSim() {
  return {
    t: 0, init: false, mutual: 1, exists: 1, vitality: 0.4, R: null,
    life: { phase: "living", startT: 0, endT: 0, ending: 0, cause: "", lowSince: null, unawareSince: null, count: 1 },
    symphysis: 0.3, reunions: 0, apart: false, flash: 0, stretch: 0, gap: REST_GAP, gapTrend: 0,
    touchPhase: 0, touchStart: -99, touchPending: false, touches: 0,
    resilience: 0, ruptures: 0, repairs: 0, rupture: null, rupturePenalty: 1, misalignSince: null,
    stress: { self: 0, other: 0 }, regressed: { self: false, other: false },
    uncertainty: { self: 0.5, other: 0.5 },
    obs: { self: { steady: 1, total: 2 }, other: { steady: 1, total: 2 } },
    hungers: { self: initHungers(), other: initHungers() },
    growth: { self: {}, other: {} },
    support: 0,
    anat: { self: initAnat(), other: initAnat(), rel: initAnat() },
    mode: { self: "Th", other: "Th" },
    lastStim: { self: -99, other: -99 },
    dissocUntil: { self: -99, other: -99 },
    eventLoad: { self: 0, other: 0 },
    discomfortGlow: Object.fromEntries(DISCOMFORT.map((d) => [d.name, 0])),
    discomfortWho: {},
    discomfortCount: 0,
    sharedMemory: 0,
    topFlash: { self: 0, other: 0 },
    states: { self: "", other: "", rel: "" },
    pending: { self: null, other: null, rel: null },
    transitions: [],
    lastRelChange: -99,
    ripple: { self: -99, other: -99 },
    reactive: 0, regulated: 0,
    pulse: { self: 0, other: 0, between: 0 },
    shake: { self: 0, other: 0 },
    env: { physical: 0.6, cultural: 0.6 },
    levels: { rre: {}, hunger: {} },
    eng: null,
    routeFlash: { self: { vital: 0, bypass: 0 }, other: { vital: 0, bypass: 0 } },
    cFlash: {},
  };
}

function beginEnding(S, t, cause) {
  if (S.life.phase !== "living") return;
  Object.assign(S.life, { phase: "ending", endT: t, ending: 0, cause });
}

/** A new relationship between the same Self/Us and Other(s); what each grew carries forward (Rule 9). */
function beginNewRelationship(S) {
  const count = S.life.count + 1;
  S.life = { phase: "living", startT: S.t, endT: 0, ending: 0, cause: "", lowSince: null, unawareSince: null, count };
  Object.assign(S, {
    symphysis: 0.15, reunions: 0, rupture: null, rupturePenalty: 1, resilience: 0, ruptures: 0, repairs: 0,
    uncertainty: { self: 0.6, other: 0.6 }, reactive: 0, regulated: 0, flash: 1, sharedMemory: 0,
    obs: { self: { steady: 1, total: 2 }, other: { steady: 1, total: 2 } },
  });
}

function startRupture(S, t, cause, intensity) {
  if (S.life.phase !== "living" || S.exists < 0.3) return;
  if (S.rupture) {
    S.rupture.intensity = Math.max(S.rupture.intensity, intensity);
    return;
  }
  S.ruptures += 1;
  S.rupture = {
    id: `${t}-${S.ruptures}`, seed: Math.floor(Math.random() * 1e9), start: t, cause, intensity, stage: "Rupture",
    recogniseAt: {}, respDelay: {}, recognised: { self: null, other: null }, responsible: { self: null, other: null },
    repairStart: null, repairP: 0, recoverStart: null, recoverP: 0,
  };
  S.shake.self += 0.4;
  S.shake.other += 0.4;
}

function takeResponsibility(S, id) {
  const rp = S.rupture;
  if (!rp) return;
  if (!rp.recognised[id]) rp.recognised[id] = S.t;
  if (!rp.responsible[id]) rp.responsible[id] = S.t;
}

/* ------------------------------------------------------------------ */
/* Events: EV1 from the Relationship's E, EV2 from the top Event box   */
/* ------------------------------------------------------------------ */

function chooseDiscomfort(intensity, stress, regressed, count, seed) {
  const s = intensity * (1 + stress) * (regressed ? 1.5 : 1);
  let band = s < 0.6 ? 0 : s < 1.05 ? 1 : 2;
  if (regressed) band = Math.max(band, 1);
  const pool = DISCOMFORT_BANDS[band];
  return { name: pool[Math.floor((seed * 7 + count) % pool.length)], band };
}

function createEvent({ type, valence, intensity, target, self, other, t0, S }) {
  const targets = type === "EV1" ? ["self", "other"] : target === "both" ? ["self", "other"] : [target];
  const ents = { self, other };
  const travel = type === "EV1" ? 1.0 : 1.4;
  const responses = {};
  const predictions = {};
  targets.forEach((id, i) => {
    const v = ents[id].values;
    const reg = regulation(v);
    const latency = 0.5 + (1 - v.awareness / 100) * 1.3;
    const threshold = (valence < 0 ? 0.35 + 0.35 * intensity : 0.25 + 0.2 * intensity) - 0.15 * S.resilience;
    const regressed = S.regressed[id] || S.stress[id] > capacity(v, S.resilience);
    const steady = !regressed && reg >= threshold;
    let kind, mode, discomfort = null;
    if (valence < 0) {
      if (steady) { kind = "Regulated"; mode = "Th"; }
      else {
        discomfort = chooseDiscomfort(intensity, S.stress[id], regressed, S.discomfortCount + i, id === "self" ? 3 : 5);
        kind = discomfort.name;
        mode = regressed || discomfort.band === 2 ? "Bh" : "Em";
      }
    } else if (steady) { kind = "Open"; mode = "Th"; }
    else { kind = regressed ? "Guarded (regressed)" : "Guarded"; mode = regressed ? "Bh" : "Em"; }
    responses[id] = { kind, steady, regressed, mode, discomfort, reach: travel, respond: travel + latency, arrive: travel + latency + 1.0 };
    // Rule 11: the counterpart predicts this response from Memory (what it has observed)
    const obsId = counterpart(id);
    const o = S.obs[id];
    const est = o.steady / o.total;
    const predSteady = est >= 0.5;
    const conf = Math.abs(est - 0.5) * 2 * (0.5 + (0.5 * ents[obsId].values.awareness) / 100);
    predictions[id] = {
      observer: obsId,
      predicted: predSteady ? (valence < 0 ? "Regulated" : "Open") : valence < 0 ? "a Discomfort Response" : "Guarded",
      correct: predSteady === steady,
      conf,
    };
  });
  if (targets.some((id) => responses[id].discomfort)) S.discomfortCount += 1;
  return {
    id: Math.random().toString(36).slice(2, 10),
    type, valence, intensity, target: type === "EV1" ? "both" : target,
    targets, responses, predictions, t0, res: S.resilience,
  };
}

/** Peak change to an entity's values once its response lands. */
function eventImpact(e, id) {
  const r = e.responses[id];
  const I = e.intensity * 100;
  const amp = r.regressed ? 1.6 : 1;
  if (e.valence < 0) {
    const k = (r.steady ? 0.45 : 1.2) * amp * (1 - 0.5 * e.res);
    const band = r.discomfort ? r.discomfort.band : 0;
    return {
      trustOther: -0.18 * I * k,
      comfort: -0.12 * I * k,
      connection: r.steady ? 0 : -0.15 * I * amp,
      confirmation: -0.08 * I * k,
      awareness: r.steady ? 0.06 * I : -0.06 * I,
      contempt: r.steady ? 0 : 0.08 * I * (1 + band),
      criticism: r.steady ? 0 : 0.1 * I * (0.5 + band * 0.5),
      countering: r.steady ? 0 : 0.06 * I,
      closedown: r.discomfort && ["Distance", "Dissociation", "Denial"].includes(r.discomfort.name) ? 0.12 * I : 0,
      commitment: e.type === "EV1" && !r.steady ? -0.1 * I : 0,
      value: r.steady ? 0 : -0.05 * I,
    };
  }
  const k = r.steady ? 1 : r.regressed ? 0.2 : 0.4;
  return {
    trustOther: 0.12 * I * k,
    connection: 0.16 * I * k,
    comfort: 0.1 * I * k,
    confirmation: 0.1 * I * k,
    care: 0.08 * I * k,
    awareness: 0.05 * I * k,
    commitment: e.type === "EV1" ? 0.12 * I * k : 0,
    value: 0.05 * I * k,
  };
}

function computeModifiers(events, t) {
  const mod = { self: {}, other: {} };
  events.forEach((e) => {
    e.targets.forEach((id) => {
      const age = t - e.t0 - e.responses[id].arrive;
      if (age < 0) return;
      const w = Math.exp(-age / 18);
      if (w < 0.01) return;
      const imp = eventImpact(e, id);
      for (const k in imp) mod[id][k] = (mod[id][k] || 0) + imp[k] * w;
    });
  });
  return mod;
}

const applyModifiers = (entity, ...mods) => ({
  ...entity,
  values: Object.fromEntries(Object.entries(entity.values).map(([k, v]) => [k, clamp(Math.round(v + mods.reduce((s, m) => s + (m[k] || 0), 0)), 0, 100)])),
});

function describeEvent(e) {
  const sign = e.valence > 0 ? "+" : "−";
  const where = e.type === "EV1" ? "inside the Relationship (E)" : `external (top E), on ${e.target === "both" ? "Self/Us and Other(s)" : nameOf(e.target)}`;
  const resp = e.targets.map((id) => `${nameOf(id)}: ${e.responses[id].kind}${e.responses[id].discomfort ? " (Discomfort Response)" : ""}`).join(" · ");
  const pred = e.targets.map((id) => {
    const p = e.predictions[id];
    return `${nameOf(p.observer)} expected ${p.predicted} ${p.correct ? "✓" : "✗"}`;
  }).join(" · ");
  return { title: `${e.type} ${sign}`, where, resp, pred };
}

/* ------------------------------------------------------------------ */
/* Relational engine: every element and every rule, every frame         */
/* ------------------------------------------------------------------ */

function RelationalEngine({ sim, inputs }) {
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3() }), []);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const S = sim.current;
    const t = state.clock.elapsedTime;
    S.t = t;
    autonomy.t = t;
    const { self, other, field } = inputs.current;
    const ents = { self, other };
    const L = S.life;
    const living = L.phase === "living";
    const envMean = (S.env.physical + S.env.cultural) / 2;

    // Distance responses wear off
    IDS.forEach((id) => (autonomy.push[id] = damp(autonomy.push[id] || 0, 0, 0.14, dt)));

    // Rule 1 — Mutual Awareness
    S.mutual = smooth(10, 20, Math.min(self.values.awareness, other.values.awareness));

    // Rule 4 — All relationships end
    if (living) {
      if (S.mutual < 0.05) {
        if (L.unawareSince == null) L.unawareSince = t;
        else if (t - L.unawareSince > 15) beginEnding(S, t, "Mutual Awareness was lost");
      } else L.unawareSince = null;
      if (S.vitality < 0.1 && S.mutual > 0.05) {
        if (L.lowSince == null) L.lowSince = t;
        else if (t - L.lowSince > 30) beginEnding(S, t, "The Relationship faded");
      } else L.lowSince = null;
    } else if (L.phase === "ending") {
      L.ending = clamp((t - L.endT) / 6, 0, 1);
      if (L.ending >= 1) L.phase = "ended";
    }
    const lifeF = L.phase === "living" ? 1 : L.phase === "ending" ? 1 - L.ending : 0;
    S.exists = damp(S.exists, S.mutual * lifeF, 2.5, dt);

    // Rule 10 — Rupture, Repair, Recovery, Reconciliation for Resilience (Rule 8 gates repair)
    let penalty = 1;
    const rp = S.rupture;
    if (rp && living) {
      IDS.forEach((id) => {
        const v = ents[id].values;
        if (rp.recogniseAt[id] == null) rp.recogniseAt[id] = 1 + (1 - v.awareness / 100) * 6;
        if (!rp.recognised[id] && v.awareness >= 25 && t - rp.start >= rp.recogniseAt[id]) rp.recognised[id] = t;
      });
      const both = rp.recognised.self && rp.recognised.other;
      if (both) {
        IDS.forEach((id) => {
          const resp = responsibility(ents[id].values);
          if (rp.respDelay[id] == null) rp.respDelay[id] = 1 + (1 - resp) * 5;
          const from = Math.max(rp.recognised.self, rp.recognised.other);
          if (!rp.responsible[id] && resp >= 0.3 && t - from >= rp.respDelay[id]) rp.responsible[id] = t;
        });
      }
      if (!both) rp.stage = "Rupture";
      else if (!(rp.responsible.self && rp.responsible.other)) rp.stage = "Recognise";
      else {
        if (rp.repairStart == null) rp.repairStart = t;
        rp.repairP = clamp((t - rp.repairStart) / 3, 0, 1);
        if (rp.repairP < 1) rp.stage = "Repair";
        else {
          if (rp.recoverStart == null) rp.recoverStart = t;
          rp.recoverP = clamp((t - rp.recoverStart) / 6, 0, 1);
          rp.stage = rp.recoverP < 1 ? "Recover" : "Reconcile";
        }
      }
      if (rp.stage === "Rupture" || rp.stage === "Recognise") penalty = 0.62;
      else if (rp.stage === "Repair") penalty = 0.62 + 0.13 * rp.repairP;
      else penalty = 0.75 + 0.25 * rp.recoverP;
    }
    S.rupturePenalty = damp(S.rupturePenalty, penalty, 2, dt);

    // Rules 3, 6, 7, 15 — the Relationship's vitality; Rule 13 — its support
    const R = relationshipState(self, other, field, S);
    S.vitality = R.vitality;
    S.R = R;
    S.support = R.vitality;

    // The In-Between and Rule 5 — Symphysis with connected autonomy
    const pa = entityPosition("self", t, tmp.a);
    const pb = entityPosition("other", t, tmp.b);
    const distance = pa.distanceTo(pb);
    const excess = Math.max(0, distance - REST_DISTANCE);
    S.stretch = clamp(excess / 3.5, 0, 1);
    const close = 1 - S.stretch;
    const gap = Math.max(0, distance - 2 * R_ENT);
    S.gapTrend = damp(S.gapTrend, (gap - S.gap) / Math.max(dt, 1e-3), 3, dt);
    S.gap = gap;
    if (living && S.exists > 0.5) {
      S.symphysis = clamp(S.symphysis + dt * 0.006 * (R.vitality - 0.3), 0, 1);
      if (!S.apart && excess > 0.8) S.apart = true;
      if (S.apart && excess < 0.35) {
        S.apart = false;
        S.symphysis = clamp(S.symphysis + 0.025 + 0.03 * R.vitality, 0, 1);
        S.reunions += 1;
        S.sharedMemory += 1;
        S.pulse.between += 1;
        S.flash = 1;
        IDS.forEach((id) => {
          S.hungers[id].structure = Math.min(1, S.hungers[id].structure + 0.1);
          S.hungers[id].contact = Math.min(1, S.hungers[id].contact + 0.12);
          S.hungers[id].belonging = Math.min(1, S.hungers[id].belonging + 0.08);
        });
      }
    } else if (excess < 0.35) S.apart = false;
    S.flash = damp(S.flash, 0, 1.5, dt);

    if (rp && rp.stage === "Reconcile" && excess < 0.6 && living) {
      S.resilience = clamp(S.resilience + 0.06 + 0.06 * rp.intensity, 0, 1);
      S.repairs += 1;
      S.sharedMemory += 1;
      S.symphysis = clamp(S.symphysis + 0.03, 0, 1);
      S.pulse.between += 1.2;
      S.flash = 1;
      S.rupture = null;
    }

    // Rule 6 — sustained misalignment ruptures the Relationship
    if (living && S.exists > 0.5 && R.align < 0.45 && !S.rupture) {
      if (S.misalignSince == null) S.misalignSince = t;
      else if (t - S.misalignSince > 12) {
        startRupture(S, t, "Sustained misalignment of the four V's", 0.6);
        S.misalignSince = null;
      }
    } else S.misalignSince = null;

    // Per entity: hungers, stress and Discomfort, uncertainty, influence, anatomy
    IDS.forEach((id) => {
      const v = ents[id].values;
      const o = ents[counterpart(id)].values;
      const H = S.hungers[id];
      const ex = S.exists;
      const m = R.m;
      const co = (k) => m.co(k);
      const incoming = relationalMetrics(o, v, field, 0.65).vitality * ex;
      S.eventLoad[id] = damp(S.eventLoad[id], 0, 0.12, dt);
      const A = S.anat[id];

      // Rule 14 — Social, Biological and Psychological Hungers
      const targets = {
        stimulus: 0.15 + 0.85 * incoming,
        contact: 0.05 + 0.95 * co("connection") * close * ex,
        structure: 0.1 + 0.9 * ex * (living ? 1 : 0) * (0.5 * co("contracting") + 0.5 * co("commitment")) * (0.7 + 0.3 * Math.min(1, S.reunions / 3)),
        safety: clamp(0.1 + 0.9 * ex * (0.6 * m.trust + 0.4 * (1 - m.neg)) + (S.env.physical - 0.5) * 0.3, 0, 1),
        stillness: 0.1 + 0.8 * (0.5 * co("contemplation") + 0.5 * co("comfort")) * (1 - clamp(S.eventLoad[id], 0, 1)),
        recognition: 0.1 + 0.85 * ex * (0.6 * (o.awareness / 100) + 0.4 * co("confirmation")),
        belonging: clamp(0.05 + 0.9 * ex * (0.5 * co("community") + 0.5 * co("cohesion")) + (S.env.cultural - 0.5) * 0.3, 0, 1),
        sexual: 0.05 + 0.9 * ex * close * ((co("connection") + co("comfort") + m.trust) / 3),
        justice: 0.1 + 0.85 * ex * (0.6 * R.rec.factor + 0.4 * co("candour")),
        autonomy: 0.15 + 0.6 * autonomy.amount + 0.25 * (v.choice / 100),
        incident: 0.08,
        mastery: 0.1 + 0.85 * ((0.4 * v.creation + 0.3 * v.contribution + 0.3 * v.victory) / 100),
        play: 0.1 + 0.85 * ex * (0.5 * co("curiousity") + 0.5 * co("creation")),
        expression: 0.1 + 0.85 * ex * (0.6 * co("communication") + 0.4 * co("candour")),
        meaning: 0.1 + 0.85 * (0.5 * R.align + 0.5 * co("coherence")) * (0.5 + 0.5 * ex),
        transcendence: 0.05 + 0.9 * A.hope,
        status: clamp(0.1 + 0.8 * ex * (0.5 * co("confirmation") + 0.5 * co("consideration")) - 0.3 * ((o.comparison + o.contempt) / 200), 0, 1),
      };
      HUNGERS.forEach(({ key }) => {
        H[key] = clamp(damp(H[key], targets[key], key === "incident" ? 0.06 : 0.05, dt), 0, 1);
      });
      const hungerMean = mean(HUNGERS.map(({ key }) => H[key]));

      // Rule 12 — stress in the Discomfort node; regression above capacity
      const ruptureStress = S.rupture && !S.rupture.repairStart ? 0.01 : 0;
      const envStress = Math.max(0, 0.5 - envMean) * 0.008;
      S.stress[id] = clamp(S.stress[id] - (S.stress[id] * dt) / 25 + dt * (0.004 * (1 - hungerMean) + ruptureStress + envStress), 0, 1.5);
      const cap = capacity(v, S.resilience);
      if (!S.regressed[id] && S.stress[id] > cap) {
        S.regressed[id] = true;
        S.shake[id] += 0.5;
      } else if (S.regressed[id] && S.stress[id] < cap * 0.8) S.regressed[id] = false;

      // Rule 11 — uncertainty: Perception (in) against Reality
      const ubase = clamp(0.75 - (0.35 * v.trustOther) / 100 - (0.25 * v.awareness) / 100 - 0.15 * S.resilience, 0.05, 0.95);
      S.uncertainty[id] = clamp(damp(S.uncertainty[id], S.exists > 0.3 ? ubase : 1, 0.04, dt), 0, 1);

      // Rule 9 — Mutual Influence
      if (living && S.exists > 0.5) {
        const g = R.vitality - 0.33;
        POS.concat(VEES.map((d) => d.key)).forEach((k) => {
          const toward = Math.max(0, (o[k] - v[k]) / 100);
          const d = g > 0 ? 0.22 * g * (0.4 + toward) : 0.05 * g;
          S.growth[id][k] = clamp((S.growth[id][k] || 0) + d * dt, -15, 25);
        });
      }

      // Anatomy, read by the 3D cell
      const physis = physisStrength(v, field, S.support);
      const victim = clamp(0.75 * Math.min(S.stress[id], 1) + 0.45 * ((o.contempt + o.criticism) / 200), 0, 1);
      const vicious = clamp(0.6 * ((v.contempt + v.criticism + v.countering) / 300) + (S.regressed[id] ? 0.35 : 0) + 0.2 * Math.min(S.stress[id], 1), 0, 1);
      A.physis = damp(A.physis, physis * (S.regressed[id] ? 0.6 : 1), 2, dt);
      A.victim = damp(A.victim, victim, 2, dt);
      A.vicious = damp(A.vicious, vicious, 2, dt);
      A.hope = damp(A.hope, A.physis * (1 - 0.7 * Math.max(A.victim, A.vicious)), 2, dt);
      A.stress = S.stress[id];
      A.state = S.regressed[id] || t < S.dissocUntil[id] || S.stress[id] > 0.85 ? "Di" : t - S.lastStim[id] < 4 ? "Do" : "Be";
      A.mode = S.mode[id];
      A.memory = S.obs[id].total + S.obs[counterpart(id)].total - 4;
      A.vit = v.vitality / 100;
      A.value = v.value / 100;
      A.vuln = v.vulnerability / 100;
      VEES.forEach(({ key }) => (A.V[key] = v[key] / 100));
      A.identity = (selfRelation(v) + responsibility(v)) / 2;
      A.selfRel = selfRelation(v);
    });

    // The Relationship's own anatomy (the faded overlay, Rule 3)
    const RA = S.anat.rel;
    RA.vit = R.vitality;
    RA.value = 0.62; // Rule 16: the Relationship's worth does not depend on performance
    RA.vuln = clamp(1 - R.m.trust * (1 - R.m.neg), 0, 1);
    RA.physis = R.vitality;
    RA.victim = clamp(R.m.neg + (S.rupture ? 0.4 : 0), 0, 1) * S.exists;
    RA.vicious = clamp(R.m.neg * 0.8 + (S.regressed.self || S.regressed.other ? 0.3 : 0), 0, 1) * S.exists;
    RA.hope = R.vitality * (1 - 0.6 * R.m.neg);
    RA.state = S.rupture ? "Di" : t - Math.max(S.lastStim.self, S.lastStim.other) < 4 ? "Do" : "Be";
    RA.mode = S.mode.self === S.mode.other ? S.mode.self : "Em";
    RA.memory = Math.round(S.sharedMemory);
    RA.identity = S.symphysis;
    VEES.forEach(({ key }) => (RA.V[key] = (self.values[key] + other.values[key]) / 200));
    RA.selfRel = R.triad;

    // Catalogue levels
    RRE.forEach((r) => (S.levels.rre[r.key] = R.m.co(r.key)));
    HUNGERS.forEach((h) => (S.levels.hunger[h.key] = (S.hungers.self[h.key] + S.hungers.other[h.key]) / 2));
    DISCOMFORT.forEach((d) => (S.discomfortGlow[d.name] = damp(S.discomfortGlow[d.name], 0, 0.15, dt)));
    IDS.forEach((id) => (S.topFlash[id] = damp(S.topFlash[id], 0, 1.2, dt)));
    for (const k in S.cFlash) S.cFlash[k] = damp(S.cFlash[k], 0, 0.45, dt);
    IDS.forEach((id) => {
      S.routeFlash[id].vital = damp(S.routeFlash[id].vital, 0, 0.5, dt);
      S.routeFlash[id].bypass = damp(S.routeFlash[id].bypass, 0, 0.5, dt);
    });

    // Rule 2 — the Relationship touches those within it and those who observe it
    S.touchPhase += dt * (0.2 + 0.45 * R.vitality) * (S.exists > 0.2 ? 1 : 0);
    if (S.touchPhase >= 1) {
      S.touchPhase -= 1;
      S.touchStart = t;
      S.touchPending = true;
    }
    if (S.touchPending && t - S.touchStart > 1.4) {
      S.touchPending = false;
      S.pulse.self += 0.3 * S.exists;
      S.pulse.other += 0.3 * S.exists;
      S.touches += 1;
    }

    // Rule 17 — Transition between states
    const entState = (id) => (S.regressed[id] ? "Regressed" : S.stress[id] > 0.45 ? "Strained" : S.anat[id].physis >= 0.6 ? "Flourishing" : "Steady");
    const relState = L.phase === "ended" ? "Ended" : L.phase === "ending" ? "Ending" : S.mutual < 0.05 ? "Not existing" : S.rupture ? "Ruptured" : vitalityLabel(R.vitality);
    const next = { self: entState("self"), other: entState("other"), rel: relState };
    const RANK = { Regressed: 0, Strained: 1, Steady: 2, Flourishing: 3 };
    if (!S.init) {
      S.states = next;
      S.init = true;
    } else {
      ["rel", "self", "other"].forEach((key) => {
        const val = next[key];
        if (val === S.states[key]) { S.pending[key] = null; return; }
        if (!S.pending[key] || S.pending[key].val !== val) { S.pending[key] = { val, since: t }; return; }
        if (t - S.pending[key].since < 1.5) return;
        const from = S.states[key];
        S.states[key] = val;
        S.pending[key] = null;
        let role;
        if (key === "rel") {
          role = "The Relationship transformed";
          S.lastRelChange = t;
          S.pulse.between += 0.8;
        } else {
          const up = RANK[val] > RANK[from];
          if (t - S.lastRelChange < 3) role = "transformed together with the Relationship";
          else if (up && R.vitality >= 0.5) role = "enabled by the Relationship";
          else if (!up && (R.vitality < 0.35 || S.rupture)) role = "constrained by the Relationship";
          else role = "accompanied by the Relationship";
          S.ripple[key] = t;
        }
        S.transitions.unshift({ id: `${t}-${key}`, t, who: key === "rel" ? "Relationship" : nameOf(key), from, to: val, role });
        S.transitions = S.transitions.slice(0, 24);
      });
    }
  });

  return null;
}

/* ------------------------------------------------------------------ */
/* Shaders                                                             */
/* ------------------------------------------------------------------ */

const BEZIER_GLSL = /* glsl */ `
  uniform vec3 uP0; uniform vec3 uP1; uniform vec3 uP2; uniform vec3 uP3;
  vec3 bez(float t) { float u = 1.0 - t; return u*u*u*uP0 + 3.0*u*u*t*uP1 + 3.0*u*t*t*uP2 + t*t*t*uP3; }
  vec3 bezD(float t) { float u = 1.0 - t; return 3.0*u*u*(uP1 - uP0) + 6.0*u*t*(uP2 - uP1) + 3.0*t*t*(uP3 - uP2); }
  void bezFrame(float t, out vec3 T, out vec3 N, out vec3 B) {
    T = normalize(bezD(t) + vec3(1e-5));
    vec3 up = abs(T.z) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0);
    N = normalize(cross(T, up));
    B = normalize(cross(T, N));
  }
`;

const tubeVertex = /* glsl */ `
  ${BEZIER_GLSL}
  uniform float uRadius; uniform float uPulse; uniform float uVitality;
  varying float vT; varying vec3 vN; varying vec3 vV;
  void main() {
    float t = position.y + 0.5;
    vec3 T, N, B; bezFrame(t, T, N, B);
    float taper = 0.35 + 0.65 * pow(max(sin(3.14159265 * t), 0.0), 0.5);
    float breath = 1.0 + 0.4 * uVitality * sin(t * 14.0 - uPulse);
    vec3 radial = N * position.x + B * position.z;
    vec4 wp = modelMatrix * vec4(bez(t) + radial * uRadius * taper * breath, 1.0);
    vT = t; vN = normalize(mat3(modelMatrix) * radial); vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const tubeFragment = /* glsl */ `
  uniform vec3 uColorA; uniform vec3 uColorB;
  uniform float uFlow; uniform float uGlow; uniform float uBrittle; uniform float uVitality; uniform float uTime;
  varying float vT; varying vec3 vN; varying vec3 vV;
  float hash(float n) { return fract(sin(n) * 43758.5453123); }
  void main() {
    vec3 col = mix(uColorA, uColorB, smoothstep(0.05, 0.95, vT));
    float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
    float pulses = pow(0.5 + 0.5 * sin((vT - uFlow) * 24.0), 7.0);
    float energy = pulses * (0.35 + 0.65 * uVitality);
    float seg = floor(vT * 30.0);
    float flick = hash(seg * 1.37 + floor(uTime * (1.5 + 7.0 * uBrittle)) * 17.13);
    float intact = mix(1.0, step(uBrittle * 0.9, flick), uBrittle);
    float ends = smoothstep(0.0, 0.07, vT) * smoothstep(1.0, 0.9, vT);
    float alpha = (0.14 + 0.55 * fres + 0.9 * energy) * uGlow * intact * ends;
    vec3 c = col * (0.6 + 1.6 * energy + 0.8 * fres) * (0.6 + uGlow);
    gl_FragColor = vec4(c, clamp(alpha, 0.0, 1.0));
  }
`;

const particleVertex = /* glsl */ `
  ${BEZIER_GLSL}
  attribute float aPhase; attribute vec2 aJitter; attribute float aSize; attribute float aRank;
  uniform float uFlow; uniform float uPulse; uniform float uRadius; uniform float uSize;
  uniform float uPixelRatio; uniform float uActive; uniform float uScatter; uniform float uTime;
  varying float vT; varying float vAlpha;
  void main() {
    float t = fract(aPhase + uFlow * (0.7 + 0.6 * aSize));
    vec3 T, N, B; bezFrame(t, T, N, B);
    float swirl = aJitter.x * 6.2831 + uPulse * 0.3 + uScatter * sin(uTime * 1.7 + aPhase * 40.0);
    float body = max(sin(3.14159265 * t), 0.0);
    float rr = uRadius * (0.3 + 1.6 * aJitter.y) * (0.35 + 0.65 * body);
    rr += uScatter * 0.4 * aJitter.y * (0.3 + 0.7 * body);
    vec3 p = bez(t) + (N * cos(swirl) + B * sin(swirl)) * rr;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vT = t;
    vAlpha = smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.85, t) * step(aRank, uActive);
    gl_PointSize = uSize * aSize * uPixelRatio * (200.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

const particleFragment = /* glsl */ `
  uniform vec3 uColorA; uniform vec3 uColorB; uniform float uOpacity;
  varying float vT; varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float soft = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(mix(uColorA, uColorB, vT) * 1.6, soft * soft * vAlpha * uOpacity);
  }
`;

const haloVertex = /* glsl */ `
  varying vec3 vN; varying vec3 vV; varying vec3 vL;
  void main() {
    vL = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const haloFragment = /* glsl */ `
  uniform vec3 uColor; uniform float uIntensity;
  varying vec3 vN; varying vec3 vV;
  void main() {
    float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 3.0);
    gl_FragColor = vec4(uColor * 1.4, f * uIntensity);
  }
`;

const shellFragment = /* glsl */ `
  uniform vec3 uColor; uniform float uIntensity; uniform float uFill;
  varying vec3 vN; varying vec3 vV;
  void main() {
    float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
    gl_FragColor = vec4(uColor, (uFill + f * 0.55) * uIntensity);
  }
`;

const coreFragment = /* glsl */ `
  uniform vec3 uColor; uniform vec3 uColorB; uniform float uIntensity;
  varying vec3 vN; varying vec3 vV;
  void main() {
    float facing = abs(dot(normalize(vN), normalize(vV)));
    vec3 col = mix(uColor, uColorB, 0.5 + 0.5 * vN.x);
    gl_FragColor = vec4(col * 1.5, (0.25 + 0.75 * pow(facing, 2.0)) * uIntensity);
  }
`;

/* Three-band glyphs: DNA / Essence (vertical bands) and EoS (horizontal bands) */
const bandFragment = /* glsl */ `
  uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; uniform float uAxis; uniform float uOpacity;
  varying vec3 vN; varying vec3 vV; varying vec3 vL;
  void main() {
    float s = uAxis > 0.5 ? vL.y : vL.x;
    vec3 c = s > 0.33 ? uA : (s < -0.33 ? uC : uB);
    float edge = 0.55 + 0.45 * abs(dot(normalize(vN), normalize(vV)));
    gl_FragColor = vec4(c * edge, uOpacity);
  }
`;

/* ------------------------------------------------------------------ */
/* Labels (canvas sprites) and hover information                        */
/* ------------------------------------------------------------------ */

const LabelsCtx = createContext({ show: true });
const texCache = new Map();
function textTexture(text, { color = "#e8e9ee", weight = 600, size = 44, glow = null, bg = null } = {}) {
  const key = [text, color, weight, size, glow, bg].join("|");
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  const font = `${weight} ${size}px Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width + size * 0.7);
  const h = Math.ceil(size * 1.45);
  c.width = w;
  c.height = h;
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (bg) {
    ctx.fillStyle = bg;
    const r = h * 0.3;
    ctx.beginPath();
    ctx.moveTo(r, 0); ctx.lineTo(w - r, 0); ctx.quadraticCurveTo(w, 0, w, r); ctx.lineTo(w, h - r); ctx.quadraticCurveTo(w, h, w - r, h);
    ctx.lineTo(r, h); ctx.quadraticCurveTo(0, h, 0, h - r); ctx.lineTo(0, r); ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.fill();
  }
  if (glow) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = size * 0.45;
  }
  ctx.fillStyle = color;
  ctx.fillText(text, w / 2, h / 2 + size * 0.04);
  ctx.shadowBlur = 0;
  ctx.fillText(text, w / 2, h / 2 + size * 0.04);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const out = { tex, aspect: w / h };
  texCache.set(key, out);
  return out;
}

function Label({ text, position, height = 0.11, color, weight, glow, bg, opacity = 1, rotation = 0, always = false, matRef }) {
  const { show } = useContext(LabelsCtx);
  const { tex, aspect } = useMemo(() => textTexture(text, { color, weight, glow, bg }), [text, color, weight, glow, bg]);
  if (!show && !always) return null;
  return (
    <sprite position={position} scale={[height * aspect, height, 1]} renderOrder={30} raycast={() => null}>
      <spriteMaterial ref={matRef} map={tex} transparent depthWrite={false} depthTest={false} opacity={opacity} rotation={rotation} toneMapped={false} />
    </sprite>
  );
}

/* A small bus so any 3D part can publish what it is to the hover card */
const hoverBus = { set: () => {}, current: null };
const hov = (info) => ({
  onPointerOver: () => { hoverBus.current = info; hoverBus.set(info); },
  onPointerOut: () => { if (hoverBus.current === info) { hoverBus.current = null; hoverBus.set(null); } },
});

/* ------------------------------------------------------------------ */
/* Concept information for every drawn element                          */
/* ------------------------------------------------------------------ */

const mk = (title, key, model, live) => ({ title, key, model, live });
function anatomyInfo(owner) {
  const who = owner === "rel" ? "the Relationship" : nameOf(owner);
  const A = (S) => S.anat[owner];
  return {
    boundary: mk(owner === "rel" ? "Relationship boundary" : `${nameOf(owner)} boundary`, null,
      owner === "rel" ? "The Relationship, the third living entity. It cannot be touched, yet it touches those within it and those who observe it."
        : "Circulation runs anticlockwise around the boundary ring. Its speed and brightness show relationship with self (Trust self/us and Value).",
      (S) => `Relationship with self ${pct(A(S).selfRel)}`),
    hl: mk("H | L", "Hope / Liberty", `Where Physis leaves ${who}. Bright when life force passes freely up the axis; dims when it is caught in Victim or Viciousness.`, (S) => `Hope ${pct(A(S).hope)}`),
    out: mk("Outward arrow · Physis", null, `Physis, the life force generated by the Essence, rises up the central axis, out through H | L, beyond ${who}, and dissipates above.`, (S) => `Physis ${pct(A(S).physis)}`),
    vicious: mk("Viciousness (P | A)", "P | A = Passive (withholding) | Active (aggressive)",
      "A shadow attractor. When free energy bypasses the Vital-Base and blame points outward, Viciousness lights. Passive withholds: Closedown, Censoring, cold Contempt, Comparison. Active attacks: Criticism, Countering, Contempt, Controling.",
      (S) => (S.eng && S.eng.agents[owner] ? `Passive ${pct(S.eng.agents[owner].shadow.viciousP)} · Active ${pct(S.eng.agents[owner].shadow.viciousA)}` : `Viciousness ${pct(A(S).vicious)}`)),
    victim: mk("Victim", null, "Nested in Viciousness. The shadow attractor when the error is turned inward: low Trust self/us, low Value, one-down Status. Lights as the other's negative elements are received and held.",
      (S) => `Victim ${pct(Math.max(A(S).victim, S.eng && S.eng.agents[owner] ? S.eng.agents[owner].shadow.victim : 0))}`),
    d: mk("D", "Discomfort", "Free energy collects here. When it exceeds the Vital-Base threshold θ, the signal bypasses the Vital-Base and D answers with one of the nine Discomfort Responses, each a precision filter.",
      (S) => `Stress ${pct(A(S).stress)}${S.eng && S.eng.agents[owner] ? ` · F/θ ${S.eng.agents[owner].last.ratio.toFixed(2)}` : ""}${A(S).discomfort ? ` · last: ${A(S).discomfort}` : ""}`),
    personality: mk("Personality", null, "The stable pattern of the self. It shapes which Discomfort Responses come first.", null),
    xint: mk(owner === "rel" ? "Memory" : "xIntelligence (M)", "M = Memory", owner === "rel" ? "The Relationship's memory of shared events, returns and repairs (the baseline reads Memory here, Q-02)." : "Holds memory of the other's past responses, used to predict them (Rule 11).", (S) => `Memory ${A(S).memory}`),
    identity: mk("Identity (P)", "P = Purpose", `The centre of ${who}, on the axis between Vulnerability below and Hope / Liberty above.`, (S) => `Integrity ${pct(A(S).identity)}`),
    processor: mk("Processor · Thinking, Feeling, Behaving", "Th = Thinking · Fe = Feeling (key: Em) · Bh = Behaving · footer: Experience",
      "Turns each stimulus into Experience in the person's own Ware sequence: Open door first (easiest contact), then Target door (where change happens), then Trap door (most defended). The rings show the doors: green open, amber target, red trap. The cells light in order as a stimulus is processed.",
      (S) => (S.eng && S.eng.agents[owner] && S.eng.agents[owner].ware ? `${S.eng.agents[owner].ware.doors.map((c) => CHANNEL_NAME[c]).join(" → ")} · leading with ${CHANNEL_NAME[S.eng.agents[owner].ware.lead]}` : `Leading with ${A(S).mode}`)),
    state: mk("State", "Di = Dissociative · Do = Doing · Be = Being · footer: Feelings", "Being when settled, Doing while an event is processed, Dissociative under overwhelming stress or after Dissociation.", (S) => `Now ${A(S).state}`),
    eos: mk("Experience of Self", "EEoS = past external experiences of self · PEoS = present experience of self · IEoS = past internal experience",
      "Where S (stimulus) arrives from the Relationship's E and R (response) leaves. External events light EEoS, internal events IEoS.", (S) => `EEoS ${A(S).ext} · PEoS ${pct(A(S).physis)} · IEoS ${A(S).int}`),
    values: mk("Values", null, "Radiates from Vitality. Rule 6: alignment of the four V's is shared reality and health.", (S) => pct(A(S).V.values)),
    vision: mk("Vision", null, "Radiates from Vitality. Rule 6: shared direction.", (S) => pct(A(S).V.vision)),
    victory: mk("Victory", null, "Radiates from Vitality. Feeds the Mastery hunger.", (S) => pct(A(S).V.victory)),
    vocabulary: mk("Vocabulary", null, "Radiates from Vitality. Rule 6: shared reality of meaning.", (S) => pct(A(S).V.vocabulary)),
    vuln: mk("Vulnerability", null, "Outer nested circle; its base sits on the boundary.", (S) => pct(A(S).vuln)),
    value: mk("Value", null, owner === "rel" ? "The Relationship's worth: steady, independent of performance (Rule 16)." : "The recognised worth of the self. With Trust self/us it forms the relationship with self (Rule 15).", (S) => pct(A(S).value)),
    vitality: mk("Vitality", null, "Innermost circle, the core life energy and main source of Physis.", (S) => pct(A(S).vit)),
    essence: mk("DNA / Essence", "Present DNA | Essence | Past DNA", "Generates Physis up the central axis.", null),
    vitalbase: mk("Vital-Base", "Alignment buffer of the V-elements", "The foundation under the self. Its integrity is the precision of the self's priors and sets the regulatory threshold θ. A stimulus whose free energy stays under θ is metabolised here (it glows green-gold in the Simulate tab); above θ it bypasses into D.",
      (S) => (S.eng && S.eng.agents[owner] ? `θ ${S.eng.agents[owner].last.theta.toFixed(2)} · last route ${S.eng.agents[owner].last.route}` : null)),
  };
}

const INFO = {
  self: anatomyInfo("self"),
  other: anatomyInfo("other"),
  rel: anatomyInfo("rel"),
  venn: mk("Self and Other(s) within the Relationship", null, "Two dotted circles. Their overlap grows with Symphysis, while each keeps its own circle (connection and distinction, Rule 5).", (S) => `Symphysis ${pct(S.symphysis)}`),
  tsu: mk("Tsu", "Trust self/us", "Each side's trust in itself, held in the Relationship.", null),
  to: mk("To", "Trust others", "Each side's trust in the other; sets how fast S and R flow.", null),
  relE: mk("E (E4)", "E = Event", "The Relationship's Event. EV1 events inside the Relationship start here and send S to each Experience of Self; responses R return here.", null),
  vitalBaseDivider: mk("Vital base", null, "The Relationship's own vital base, across its lower half.", null),
  status: mk("Status + : −", null, "The Relationship's polarity, from its vitality and its negative elements.", null),
  topE: mk("E", "E = Event", "EV2 external events start here, from the Environment, and send S to Self/Us and Other(s); responses R return here.", null),
  divider: mk("Intention (out) · Perception (in) · Reality", null, "The tangent where a self meets the Relationship. Intention goes out above; Perception comes in below, set against Reality. The gap between them is uncertainty (Rule 11).", (S) => `Uncertainty · Self/Us ${pct(S.uncertainty.self)} · Other(s) ${pct(S.uncertainty.other)}`),
  inBetween: mk("The In-Between", null, "The space, gap or distance between Self/Us and Other(s). The Relationship lives here. Connected autonomy widens and narrows it. It glows brighter with Shared Time: moments when both were in Being and actually met.", (S) => `${inBetweenLabel(S)} · ${S.gap.toFixed(1)}`),
  env: mk("E2 · Environments: Physical and Cultural", null, "Encloses Self/Us, the Relationship and Other(s). Set in the Field tab: a hostile environment raises stress and brings harsher external events; a supportive one feeds Safety and Belonging.", (S) => `Physical ${pct(S.env.physical)} · Cultural ${pct(S.env.cultural)}`),
  sensed: mk("The Relationship as sensed", "One ghost per person",
    "Each person senses the Relationship through their own doors: what they think about us, how us feels, what we do together. The ghost's size is how alive it feels to them; the further it drifts from the real Relationship, the bigger the gap between what they sense and what is there.",
    (S) => (S.eng && S.eng.agents.self.ware ? `Self/Us senses ${pct(S.eng.agents.self.ware.sense.overall)} · Other(s) senses ${pct(S.eng.agents.other.ware.sense.overall)} · actual ${pct(S.eng.field.S_rel ?? 0.5)}` : null)),
  pac: mk("Ego states (P · A · C)", "CP / NP = Critical / Nurturing Parent · A = Adult · AC / FC = Adapted / Free Child",
    "Transactional Analysis layer. Each C-Matrix response is sent from an ego state; the lit state is the one now in charge. Complementary Adult–Adult or Nurturing–Free Child transactions co-regulate; crossed ones cause acute friction; ulterior ones (games) drain chronically.", null),
  corral: mk("Life position (OK Corral)", "I = I'm OK axis · U = You're OK axis",
    "Up is I'm OK, right is You're OK. Top right, I'm OK, You're OK, is co-regulation. Top left, I'm OK, You're Not OK, is the defensive stance that injures the partner. Bottom right, I'm Not OK, You're OK, is the depressive stance. Bottom left, I'm Not OK, You're Not OK, is futility.", null),
  energy: mk("Mind · Mood · Soma · Energy", "Mi = clarity vs rumination · Mo = mood · So = somatic body · En = energy",
    "How the relationship is landing in this person right now. Every element received and sent moves these four; Mind also follows Adult capacity and uncertainty, Mood follows felt valence, endorphin tone and social pain, Soma follows allostatic load and vagal tone, Energy follows the Vitality reserve.",
    (S) => (S.eng && S.eng.health ? null : null)),
  liberty: mk("Liberty (the L of H | L)", "Agency: the space to choose one's own response",
    "Brighter with Adult capacity, energy, Trust self/us, Choice and Permission; dimmed by control, coercion, Comparison and automatic defence. When it is lost, an early Life Option runs instead.", null),
  heart: mk("Heart · HRV", "Heart rate and heart-rate variability",
    "Vagal tone sets the rhythm: a high-vagal heart beats slower with more beat-to-beat variability; under load it speeds up and becomes metronomic. Feeds blood pressure, hypertension and cardiac risk.", null),
  load: mk("Allostatic load", "Vagal tone · HPA dysregulation · inflammation · blood pressure",
    "The halo grows and reddens with cumulative allostatic load. Inflammation feeds back into rejection sensitivity (the neuro-immune loop) and depletes Adult capacity.", null),
  statusGauge: mk("Status (+ : −)", null, "A homeostatic gauge of each side's felt Status. Confirmation and Consideration raise it; Contempt, Criticism and Comparison lower it. Asymmetry between the two sides feeds runaway loops. The gauge under the Relationship is the dyad's.",
    (S) => (S.eng ? `Self/Us ${S.eng.agents.self.status.toFixed(2)} · Other(s) ${S.eng.agents.other.status.toFixed(2)} · asymmetry ${(S.eng.field.asym ?? 0).toFixed(2)}` : "")),
  worth: mk("Inherent worth", null, "A steady light at the heart of the Relationship. It never dims with vitality, rupture or outcome, and remains after an ending (Rule 16).", null),
};

/* ------------------------------------------------------------------ */
/* 3D: building blocks                                                 */
/* ------------------------------------------------------------------ */

function Box({ position, size, color, emissive, opacity, info, mref, children }) {
  return (
    <group position={position}>
      <mesh {...(info ? hov(info) : {})}>
        <boxGeometry args={size} />
        <meshStandardMaterial ref={mref} color={color} emissive={emissive} emissiveIntensity={0.1} roughness={0.55} metalness={0.05} transparent opacity={opacity} />
      </mesh>
      {children}
    </group>
  );
}

function Ball({ position, r, color, emissive, opacity, info, mref }) {
  return (
    <mesh position={position} {...(info ? hov(info) : {})}>
      <sphereGeometry args={[r, 24, 24]} />
      <meshStandardMaterial ref={mref} color={color} emissive={emissive} emissiveIntensity={0.15} roughness={0.5} transparent opacity={opacity} depthWrite={opacity > 0.8} />
    </mesh>
  );
}

/** A thin bar between two local points, optionally with an arrowhead at b. */
function Bar({ a, b, r = 0.012, color, opacity = 0.8, arrow = false, mref, info }) {
  const { pos, quat, len } = useMemo(() => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const d = new THREE.Vector3().subVectors(B, A);
    const l = d.length();
    return { pos: A.clone().addScaledVector(d, 0.5), quat: new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), len: l };
  }, [a[0], a[1], a[2], b[0], b[1], b[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <group position={pos} quaternion={quat}>
      <mesh {...(info ? hov(info) : {})}>
        <cylinderGeometry args={[r, r, arrow ? len - r * 6 : len, 8]} />
        <meshBasicMaterial ref={mref} color={color} transparent opacity={opacity} toneMapped={false} />
      </mesh>
      {arrow && (
        <mesh position={[0, len / 2 - r * 3, 0]} raycast={() => null}>
          <coneGeometry args={[r * 3, r * 6, 10]} />
          <meshBasicMaterial color={color} transparent opacity={opacity} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

/** Dotted circle in the local XY plane. */
function DottedCircle({ radius, count = 60, size = 0.022, color = "#e8e9ee", opacity = 0.7, groupRef }) {
  const pts = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      arr[i * 3] = Math.cos(a) * radius;
      arr[i * 3 + 1] = Math.sin(a) * radius;
    }
    return arr;
  }, [radius, count]);
  return (
    <group ref={groupRef}>
      <points raycast={() => null}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[pts, 3]} />
        </bufferGeometry>
        <pointsMaterial color={color} size={size} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
      </points>
    </group>
  );
}

/** Band glyph (DNA/Essence: vertical bands; EoS: horizontal bands). */
function BandGlyph({ position, r, axis, colors, opacity = 1, info, uniformsRef }) {
  const uniforms = useMemo(() => ({
    uA: { value: new THREE.Color(colors[0]) }, uB: { value: new THREE.Color(colors[1]) }, uC: { value: new THREE.Color(colors[2]) },
    uAxis: { value: axis === "y" ? 1 : 0 }, uOpacity: { value: opacity },
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (uniformsRef) uniformsRef.current = uniforms; }, [uniforms, uniformsRef]);
  return (
    <mesh position={position} scale={r} {...(info ? hov(info) : {})} renderOrder={12}>
      <sphereGeometry args={[1, 32, 32]} />
      <shaderMaterial uniforms={uniforms} vertexShader={haloVertex} fragmentShader={bandFragment} transparent depthWrite={false} depthTest={false} toneMapped={false} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/* 3D: the anatomy of a self (also faded inside the Relationship)       */
/* ------------------------------------------------------------------ */

/**
 * Lays out the drawing's anatomy in the local XY plane, scaled by R, with the relationship-facing side
 * at local x = dir. Positions follow the baseline drawing (centre row at the centre, H | L at the top,
 * the nested Vulnerability / Value / Vitality circles resting on the base).
 */
function Anatomy({ owner, R, dir, tone, boxTone, accent, sim, faded = false }) {
  const op = faded ? 0.22 : 0.92;
  const info = INFO[owner];
  const P = (u, v, z = 0) => [u * R * dir, v * R, z];
  const refs = useRef({});
  const r = (k) => (el) => (refs.current[k] = el);
  const band = useRef(null);
  const doorRefs = useRef({});
  const essenceU = useRef(null);
  const showLabels = !faded;

  useFrame((state) => {
    const S = sim.current;
    const A = S.anat[owner];
    const m = refs.current;
    const k = faded ? 0.5 : 1;
    const set = (key, v) => { if (m[key]) m[key].emissiveIntensity = v * k; };
    const rf = owner !== "rel" ? S.routeFlash[owner] : { vital: 0, bypass: 0 };
    const sh = owner !== "rel" && S.eng ? S.eng.agents[owner].shadow : { victim: 0, viciousA: 0, viciousP: 0 };
    set("d", 0.1 + 1.6 * Math.min(A.stress, 1) + 1.8 * rf.bypass);
    set("victim", 0.05 + 1.4 * Math.max(A.victim, sh.victim) + 0.6 * rf.bypass);
    set("vicious", 0.05 + 1.2 * Math.max(A.vicious, sh.viciousA, sh.viciousP) + 0.4 * rf.bypass);
    set("vicP", 0.05 + 1.8 * sh.viciousP);
    set("vicA", 0.05 + 1.8 * sh.viciousA);
    set("hl", 0.1 + 1.6 * A.hope);
    set("identity", 0.1 + 0.8 * A.identity);
    set("xint", 0.08 + 0.5 * Math.min(1, A.memory / 12));
    const wa = owner !== "rel" && S.wareAnim ? S.wareAnim[owner] : null;
    const age = wa ? nowSec() - wa.t0 : 99;
    ["Th", "Em", "Bh"].forEach((c) => {
      let v = A.mode === c ? 1.0 : 0.05;
      if (wa && age < 3) {
        const i = wa.order.indexOf(c);
        const local = age - i * 0.55;
        if (local >= 0 && local < 0.9) v = Math.max(v, 2.4 * (1 - local / 0.9) + 0.4);
      }
      set(`proc${c}`, v);
    });
    if (doorRefs.current && owner !== "rel" && S.eng && S.eng.agents[owner].ware) {
      const doors = S.eng.agents[owner].ware.doors;
      ["Th", "Em", "Bh"].forEach((c) => {
        const m = doorRefs.current[c];
        if (!m) return;
        const rank = doors.indexOf({ Th: "T", Em: "F", Bh: "B" }[c]);
        m.color.set(["#86efac", "#fbbf24", "#ef4444"][rank]);
        const hit = wa && age < 2.5 && wa.contact === c;
        m.opacity = hit ? 0.6 + 0.4 * Math.abs(Math.sin(age * 9)) : 0.55;
      });
    }
    ["Di", "Do", "Be"].forEach((c) => set(`state${c}`, A.state === c ? 1.6 : 0.05));
    set("vuln", 0.05 + 0.5 * A.vuln + 1.2 * rf.vital);
    set("value", 0.05 + 0.6 * A.value + 1.2 * rf.vital);
    set("vit", 0.1 + 1.4 * A.vit * (0.6 + 0.4 * Math.sin(state.clock.elapsedTime * (1 + 2 * A.vit))) + 1.2 * rf.vital);
    VEES.forEach(({ key }) => set(`V_${key}`, 0.05 + 1.1 * A.V[key]));
    set("base", 0.08 + 0.7 * (A.vit + A.value) / 2 + 1.8 * rf.vital);
    if (m.axisLow) m.axisLow.opacity = (0.2 + 0.7 * A.vit) * (faded ? 0.5 : 1);
    if (m.axisUp) m.axisUp.opacity = (0.15 + 0.75 * A.hope) * (faded ? 0.5 : 1);
    if (band.current) {
      const b = band.current;
      b.uA.value.setScalar(0.15 + 0.85 * Math.min(1, A.ext / 6));
      b.uB.value.set(accent).multiplyScalar(0.4 + 0.8 * A.physis);
      b.uC.value.setScalar(0.15 + 0.85 * Math.min(1, A.int / 6));
    }
  });

  const cellColor = "#2a2e35";
  const bx = 0.17 * R;

  return (
    <group>
      {/* Central axis: Essence → Vitality → Value → Vulnerability → Identity (lower), Identity → Victim/Viciousness → H | L (upper) */}
      <Bar a={P(0, -0.96)} b={P(0, 0)} r={0.03 * R} color={accent} opacity={0.6} mref={r("axisLow")} />
      <Bar a={P(0, 0)} b={P(0, 0.84)} r={0.024 * R} color={accent} opacity={0.6} arrow mref={r("axisUp")} />

      {/* H | L and outward arrow */}
      <Ball position={P(0, 0.9)} r={0.075 * R} color={tone} emissive="#fde68a" opacity={op} info={info.hl} mref={r("hl")} />
      {!faded && <Bar a={P(0, 0.97)} b={P(0, 1.16)} r={0.012 * R} color="#e8e9ee" opacity={0.8} arrow info={info.out} />}
      {showLabels && <Label text="H" position={P(0, 0.93, 0.15)} height={0.06 * R} color="#0b0c10" weight={800} />}
      {showLabels && <Label text="L" position={P(0, 0.87, 0.15)} height={0.06 * R} color="#0b0c10" weight={800} />}

      {/* Viciousness with P | A cap, Victim nested in its lower part */}
      <Ball position={P(0, 0.53)} r={0.17 * R} color={tone} emissive="#f472b6" opacity={op * 0.55} info={info.vicious} mref={r("vicious")} />
      <Ball position={P(0, 0.44)} r={0.085 * R} color="#5b6068" emissive="#f87171" opacity={op * 0.9} info={info.victim} mref={r("victim")} />
      <mesh position={P(0, 0.665)} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.09 * R, 0.09 * R, 0.008 * R, 24]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={faded ? 0.15 : 0.6} />
      </mesh>
      {!faded && <Ball position={P(-0.11, 0.665, 0.04)} r={0.028 * R} color="#5b6068" emissive="#f9a8d4" opacity={1} info={info.vicious} mref={r("vicP")} />}
      {!faded && <Ball position={P(0.11, 0.665, 0.04)} r={0.028 * R} color="#5b6068" emissive="#ef4444" opacity={1} info={info.vicious} mref={r("vicA")} />}
      {showLabels && <Label text="P" position={P(-0.11, 0.725, 0.2)} height={0.045 * R} color="#f9a8d4" weight={800} />}
      {showLabels && <Label text="|" position={P(0, 0.665, 0.2)} height={0.05 * R} color="#e8e9ee" />}
      {showLabels && <Label text="A" position={P(0.11, 0.725, 0.2)} height={0.045 * R} color="#f87171" weight={800} />}
      {showLabels && <Label text="Viciousness" position={P(0.32, 0.6, 0.1)} height={0.055 * R} color="#cbd0d8" />}
      {showLabels && <Label text="Victim" position={P(0.24, 0.42, 0.1)} height={0.05 * R} color="#cbd0d8" />}

      {/* Centre-row spine: D – Personality – xIntelligence (M) – Identity (P) – Processor – State – EoS */}
      <Bar a={P(-1.0, 0)} b={P(1.0, 0)} r={0.018 * R} color={boxTone} opacity={faded ? 0.12 : 0.45} />
      <Ball position={P(-1.0, 0)} r={0.07 * R} color="#1d2026" emissive="#f87171" opacity={faded ? 0.25 : 1} info={info.d} mref={r("d")} />
      {showLabels && <Label text="D" position={P(-1.0, 0, 0.2)} height={0.07 * R} color="#ffffff" weight={800} />}

      <Box position={P(-0.76, 0)} size={[bx, bx, bx]} color={boxTone} emissive={accent} opacity={op} info={info.personality} />
      {showLabels && <Label text="Personality" position={P(-0.76, -0.15, 0.2)} height={0.05 * R} />}

      <Box position={P(-0.41, 0)} size={[bx, bx, bx]} color={boxTone} emissive={accent} opacity={op} info={info.xint} mref={r("xint")}>
        <mesh position={[0, -0.07 * R, 0.09 * R]} raycast={() => null}>
          <boxGeometry args={[0.06 * R, 0.05 * R, 0.01 * R]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={faded ? 0.2 : 0.7} />
        </mesh>
      </Box>
      {showLabels && <Label text="xIntelligence" position={P(-0.41, 0.14, 0.2)} height={0.05 * R} />}
      {showLabels && <Label text="M" position={P(-0.41, -0.07, 0.2)} height={0.045 * R} color="#0b0c10" weight={800} />}

      <Box position={P(0, 0)} size={[bx, bx, bx]} color={boxTone} emissive={accent} opacity={op} info={info.identity} mref={r("identity")}>
        <mesh position={[0, -0.07 * R, 0.09 * R]} raycast={() => null}>
          <boxGeometry args={[0.06 * R, 0.05 * R, 0.01 * R]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={faded ? 0.2 : 0.7} />
        </mesh>
      </Box>
      {showLabels && <Label text="Identity" position={P(0.19, 0.12, 0.2)} height={0.05 * R} />}
      {showLabels && <Label text="P" position={P(0, -0.07, 0.2)} height={0.045 * R} color="#0b0c10" weight={800} />}

      {[["proc", 0.39, ["Th", "Em", "Bh"], "Processor", "Experience", info.processor], ["state", 0.78, ["Di", "Do", "Be"], "State", "Feelings", info.state]].map(([key, u, cells, head, foot, inf]) => (
        <group key={key}>
          <Box position={P(u, 0)} size={[0.27 * R, 0.2 * R, 0.1 * R]} color={boxTone} emissive={accent} opacity={op * 0.5} info={inf} />
          {cells.map((c, i) => (
            <Box key={c} position={P(u + (i - 1) * 0.085 * dir, 0, 0.06)} size={[0.07 * R, 0.07 * R, 0.07 * R]} color={cellColor} emissive={accent} opacity={faded ? 0.25 : 1} info={inf} mref={r(`${key}${c}`)} />
          ))}
          {showLabels && cells.map((c, i) => <Label key={c} text={c === "Em" ? "Fe" : c} position={P(u + (i - 1) * 0.085 * dir, 0, 0.25)} height={0.045 * R} color="#ffffff" weight={700} />)}
          {key === "proc" && !faded && cells.map((c, i) => (
            <mesh key={`door-${c}`} position={P(u + (i - 1) * 0.085 * dir, 0, 0.07)} raycast={() => null}>
              <torusGeometry args={[0.05 * R, 0.006 * R, 6, 24]} />
              <meshBasicMaterial ref={(el) => (doorRefs.current[c] = el)} color="#ffffff" transparent opacity={0.5} toneMapped={false} />
            </mesh>
          ))}
          {showLabels && <Label text={head} position={P(u, 0.14, 0.2)} height={0.05 * R} />}
          {showLabels && <Label text={foot} position={P(u, -0.14, 0.2)} height={0.045 * R} color="#aab0b9" />}
        </group>
      ))}

      {/* Experience of Self on the boundary, facing the Relationship */}
      {!faded && <BandGlyph position={P(1.0, 0)} r={0.09 * R} axis="y" colors={["#9aa0a8", accent, "#9aa0a8"]} info={info.eos} uniformsRef={band} />}
      {showLabels && <Label text="EEoS" position={P(1.0, 0.16, 0.2)} height={0.04 * R} color="#cbd0d8" />}
      {showLabels && <Label text="PEoS · IEoS" position={P(1.0, -0.16, 0.2)} height={0.04 * R} color="#cbd0d8" />}

      {/* Nested Vulnerability ⊃ Value ⊃ Vitality, resting on the base */}
      <Ball position={P(0, -0.67)} r={0.31 * R} color={tone} emissive={accent} opacity={op * 0.22} info={info.vuln} mref={r("vuln")} />
      <Ball position={P(0, -0.77)} r={0.21 * R} color={tone} emissive={accent} opacity={op * 0.32} info={info.value} mref={r("value")} />
      <Ball position={P(0, -0.86)} r={0.12 * R} color={tone} emissive={accent} opacity={op * 0.75} info={info.vitality} mref={r("vit")} />
      {showLabels && <Label text="Vulnerability" position={P(0, -0.44, 0.35)} height={0.048 * R} />}
      {showLabels && <Label text="Value" position={P(0, -0.63, 0.35)} height={0.048 * R} />}
      {showLabels && <Label text="Vitality" position={P(0, -0.8, 0.4)} height={0.048 * R} color="#ffffff" />}

      {/* The four V's radiating from Vitality */}
      {[["values", -0.41, -0.34], ["vision", -0.56, -0.62], ["victory", 0.41, -0.34], ["vocabulary", 0.56, -0.62]].map(([key, u, v]) => (
        <group key={key}>
          <Bar a={P(0, -0.86)} b={P(u * 0.86, v * 0.95)} r={0.012 * R} color={tone} opacity={faded ? 0.12 : 0.45} arrow />
          <Ball position={P(u, v)} r={0.07 * R} color={tone} emissive={accent} opacity={op} info={info[key]} mref={r(`V_${key}`)} />
          {showLabels && <Label text={key[0].toUpperCase() + key.slice(1)} position={P(u, v - 0.11, 0.2)} height={0.048 * R} />}
        </group>
      ))}

      {/* DNA / Essence, at the base of Vitality */}
      <BandGlyph position={P(0, -0.965)} r={0.05 * R} axis="x" colors={dir > 0 ? ["#9aa0a8", "#ffffff", "#6b7280"] : ["#6b7280", "#ffffff", "#9aa0a8"]} opacity={faded ? 0.35 : 1} info={info.essence} uniformsRef={essenceU} />

      {/* Vital-Base */}
      <Box position={P(0, -1.16)} size={[0.48 * R, 0.09 * R, 0.12 * R]} color={boxTone} emissive={accent} opacity={op} info={info.vitalbase} mref={r("base")} />
      {showLabels && <Label text="Vital-Base" position={P(0, -1.16, 0.2)} height={0.05 * R} color="#0b0c10" weight={700} />}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* 3D: Physis rising beyond the self                                   */
/* ------------------------------------------------------------------ */

const PHYSIS_HEIGHT = 2.6;
const physisVertex = /* glsl */ `
  uniform float uHeight; uniform float uSpread;
  varying float vY; varying vec3 vN; varying vec3 vV;
  void main() {
    float y = position.y / uHeight + 0.5;
    vec3 p = position;
    float w = 1.0 + uSpread * pow(y, 1.6);
    p.x *= w; p.z *= w; p.y = y * uHeight;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vY = y; vN = normalize(mat3(modelMatrix) * vec3(position.x, 0.0, position.z)); vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const physisFragment = /* glsl */ `
  uniform vec3 uColor; uniform float uStrength; uniform float uTime; uniform float uSpeed;
  varying float vY; varying vec3 vN; varying vec3 vV;
  void main() {
    float core = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
    float flow = 0.5 + 0.5 * pow(0.5 + 0.5 * sin(vY * 22.0 - uTime * uSpeed), 3.0);
    float fade = pow(1.0 - smoothstep(0.0, 1.0, vY), 1.7) * smoothstep(0.0, 0.04, vY);
    vec3 c = mix(vec3(1.0), uColor, smoothstep(0.0, 0.55, vY));
    gl_FragColor = vec4(c * 1.7, clamp(core * flow * fade * uStrength, 0.0, 1.0));
  }
`;

function Physis({ owner, color, sim, y }) {
  const uniforms = useMemo(() => ({
    uColor: { value: new THREE.Color(color) }, uStrength: { value: 0 }, uTime: { value: 0 }, uSpeed: { value: 2 },
    uHeight: { value: PHYSIS_HEIGHT }, uSpread: { value: 5 },
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => void uniforms.uColor.value.set(color), [color, uniforms]);
  const geo = useMemo(() => new THREE.CylinderGeometry(0.04, 0.04, PHYSIS_HEIGHT, 14, 60, true), []);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame((state) => {
    const S = sim.current;
    const A = S.anat[owner];
    const sh = owner === "rel" ? 0 : S.shake[owner] || 0;
    const flick = sh > 0.05 ? 1 - Math.min(sh, 1) * 0.6 * Math.random() : 1;
    const h = owner === "rel" ? A.hope * S.exists : A.hope;
    uniforms.uStrength.value = (0.1 + 0.9 * h) * flick;
    uniforms.uTime.value = state.clock.elapsedTime;
    uniforms.uSpeed.value = 1.5 + 4 * h;
    uniforms.uSpread.value = 3 + 5 * h;
  });
  return (
    <mesh geometry={geo} position={[0, y + PHYSIS_HEIGHT / 2, 0]} frustumCulled={false} raycast={() => null} renderOrder={8}>
      <shaderMaterial uniforms={uniforms} vertexShader={physisVertex} fragmentShader={physisFragment} transparent depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/* 3D: Self/Us and Other(s) cells                                      */
/* ------------------------------------------------------------------ */

/* Allostasis glyphs beside each cell: P–A–C stack, OK Corral, heart, load halo */
function AlloGlyphs({ id, sim, dir }) {
  const mats = useRef({});
  const dot = useRef();
  const quad = useRef({});
  const heart = useRef();
  const beat = useRef({ next: 0, pulse: 0 });
  const haloU = useMemo(() => ({ uColor: { value: new THREE.Color("#fbbf24") }, uIntensity: { value: 0 } }), []);
  const tmp = useMemo(() => ({ a: new THREE.Color("#fbbf24"), b: new THREE.Color("#ef4444") }), []);
  const x0 = -dir * (R_ENT + 0.62);
  const tank = useRef();
  const quad4 = useRef({});
  const tankMat = useRef();
  const lib = useRef();
  const tankCol = useMemo(() => ({ lo: new THREE.Color("#ef4444"), mid: new THREE.Color("#fbbf24"), hi: new THREE.Color("#86efac") }), []);
  useFrame((state, delta) => {
    const S = sim.current;
    if (!S.eng) return;
    ensureAllo(S.eng);
    const X = S.eng.agents[id].allo;
    for (const e of EGO) if (mats.current[e]) mats.current[e].emissiveIntensity = 0.05 + 2.2 * X.ego[e] + (X.egoNow === e ? 0.6 : 0);
    if (dot.current) dot.current.position.set(clamp(X.U, -1, 1) * 0.2, clamp(X.I, -1, 1) * 0.2 - 0.32, 0.05);
    const q = `${X.I >= 0 ? "I+" : "I−"}${X.U >= 0 ? "U+" : "U−"}`;
    for (const k in quad.current) if (quad.current[k]) quad.current[k].opacity = k === q ? 0.75 : 0.12;
    const t = state.clock.elapsedTime, b = beat.current;
    const hr = 60 + 60 * (1 - X.vagal);
    if (t >= b.next) { b.pulse = 1; b.next = t + (60 / hr) * (1 + (Math.random() - 0.5) * X.vagal * 0.6); }
    b.pulse = damp(b.pulse, 0, 9, delta);
    if (heart.current) heart.current.scale.setScalar(0.07 * (1 + 0.6 * b.pulse));
    tmp.a.set("#fbbf24");
    haloU.uColor.value.copy(tmp.a).lerp(tmp.b, clamp(X.inflam * 1.5, 0, 1));
    haloU.uIntensity.value = Math.max(0, X.load - 0.12) * 1.8;
    ensureTea(S.eng);
    const T = S.eng.agents[id].tea;
    ensureHealth(S.eng);
    const Hh = S.eng.agents[id].health;
    for (const k of ["mind", "mood", "soma", "energy"]) {
      const m = quad4.current[k];
      if (m) { const v = Math.max(0.001, Hh[k]); m.scale.y = v; m.position.y = 0.2 + 0.45 * v; }
    }
    if (lib.current) lib.current.opacity = 0.15 + 0.85 * T.agency;
  });
  const disc = (key, y, start, len, color) => (
    <mesh key={key} position={[x0, y, 0]} {...hov(INFO.pac)}>
      <circleGeometry args={[0.16, 32, start, len]} />
      <meshStandardMaterial ref={(el) => (mats.current[key] = el)} color="#1d2026" emissive={color} emissiveIntensity={0.2} side={THREE.DoubleSide} />
    </mesh>
  );
  const quads = [["I+U+", 1, 1], ["I+U−", -1, 1], ["I−U+", 1, -1], ["I−U−", -1, -1]];
  return (
    <group>
      {disc("CP", 0.98, Math.PI / 2, Math.PI, "#ef4444")}
      {disc("NP", 0.98, -Math.PI / 2, Math.PI, "#86efac")}
      {disc("A", 0.62, 0, Math.PI * 2, "#7dd3fc")}
      {disc("AC", 0.26, Math.PI / 2, Math.PI, "#f9a8d4")}
      {disc("FC", 0.26, -Math.PI / 2, Math.PI, "#fde68a")}
      <Label text="P" position={[x0 - 0.28, 0.98, 0.05]} height={0.11} weight={800} />
      <Label text="A" position={[x0 - 0.28, 0.62, 0.05]} height={0.11} weight={800} />
      <Label text="C" position={[x0 - 0.28, 0.26, 0.05]} height={0.11} weight={800} />
      <Label text="CP · NP" position={[x0, 1.22, 0.05]} height={0.065} color="#9aa0a8" />
      <Label text="AC · FC" position={[x0, 0.02, 0.05]} height={0.065} color="#9aa0a8" />
      <group position={[x0, 0, 0]}>
        {quads.map(([k, ux, iy]) => (
          <mesh key={k} position={[ux * 0.1, iy * 0.1 - 0.32, 0]} {...hov(INFO.corral)}>
            <planeGeometry args={[0.18, 0.18]} />
            <meshBasicMaterial ref={(el) => (quad.current[k] = el)} color={k === "I+U+" ? "#86efac" : k === "I+U−" ? "#f87171" : k === "I−U+" ? "#93c5fd" : "#a78bfa"} transparent opacity={0.12} side={THREE.DoubleSide} />
          </mesh>
        ))}
        <mesh ref={dot} raycast={() => null}>
          <sphereGeometry args={[0.03, 12, 12]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
        <Label text="I'm OK ↑ · You're OK →" position={[0, -0.6, 0.05]} height={0.06} color="#9aa0a8" />
        <mesh ref={heart} position={[0, -0.84, 0]} {...hov(INFO.heart)}>
          <sphereGeometry args={[1, 16, 16]} />
          <meshBasicMaterial color="#ef4444" toneMapped={false} />
        </mesh>
        <Label text="HR · HRV" position={[0, -1.0, 0.05]} height={0.06} color="#9aa0a8" />
      </group>
      <group position={[x0 + (dir > 0 ? -0.42 : 0.42), 0, 0]}>
        {[["mind", "Mi", "#7dd3fc"], ["mood", "Mo", "#f9a8d4"], ["soma", "So", "#86efac"], ["energy", "En", "#fbbf24"]].map(([k, lab, col], i) => (
          <group key={k} position={[(i - 1.5) * 0.085 * (dir > 0 ? -1 : 1), 0, 0]}>
            <mesh position={[0, 0.65, 0]} {...hov(INFO.energy)}>
              <boxGeometry args={[0.065, 0.92, 0.04]} />
              <meshBasicMaterial color="#ffffff" transparent opacity={0.08} />
            </mesh>
            <mesh ref={(el) => (quad4.current[k] = el)} position={[0, 0.65, 0.03]} raycast={() => null}>
              <boxGeometry args={[0.05, 0.9, 0.03]} />
              <meshBasicMaterial color={col} toneMapped={false} />
            </mesh>
            <Label text={lab} position={[0, 0.08, 0.05]} height={0.05} color="#9aa0a8" />
          </group>
        ))}
      </group>
      <mesh position={[0, R_ENT * 0.9, 0.02]} {...hov(INFO.liberty)}>
        <torusGeometry args={[0.075 * R_ENT * 1.7, 0.012, 8, 48]} />
        <meshBasicMaterial ref={lib} color="#c4b5fd" transparent opacity={0.6} toneMapped={false} />
      </mesh>
      <mesh scale={R_ENT * 1.12} {...hov(INFO.load)}>
        <sphereGeometry args={[1, 32, 32]} />
        <shaderMaterial uniforms={haloU} vertexShader={haloVertex} fragmentShader={haloFragment} transparent depthWrite={false} side={THREE.BackSide} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* 3D: Five Elements (Wu Xing) wheel and the flow of Qi                  */
/* ------------------------------------------------------------------ */
const WX_R = 0.5;
const PH_ANG = Object.fromEntries(["fire", "earth", "metal", "water", "wood"].map((p, i) => [p, Math.PI / 2 - (i * 2 * Math.PI) / 5]));
const wxPos = (p, r = WX_R) => [Math.cos(PH_ANG[p]) * r, Math.sin(PH_ANG[p]) * r, 0];
const qb = (q) => clamp(1 - Math.abs(q - 0.6) / 0.4, 0, 1);
const elementsOfPhase = (p) => RRE.filter((r) => ELEMENT_PHASE[r.n][0] === p).map((r) => `${r.name} ${r.n}`).join(", ");
const PHASE_INFO = Object.fromEntries(IDS.map((id) => [id, Object.fromEntries(PHASE_KEYS.map((p) => {
  const P = PHASES[p];
  return [p, mk(`${P.name} ${P.cn} · ${nameOf(id)}`, P.organs.join(" · "),
    `${P.role}. Emotion: ${P.emotion}; in balance, ${P.balanced.toLowerCase()}. Virtue: ${P.virtue}. Spirit: ${P.spirit}. ${P.season}, ${P.climate.toLowerCase()}; colour ${P.colour.toLowerCase()}, sound ${P.sound.toLowerCase()}, odour ${P.odour.toLowerCase()}. Feeds ${PHASES[SHENG[p]].name} (Sheng); checks ${PHASES[KE[p]].name} (Ke). Elements: ${elementsOfPhase(p)}.`,
    (S) => { const q = S.eng && S.eng.agents[id].qi; return q ? `Qi ${Math.round(q.lv[p] * 100)} · ${qiPattern(q, p)} · stagnation ${Math.round(q.stag[p] * 100)}${q.cf === p ? " · Causative Factor" : ""}` : ""; })];
}))]));
const WHEEL_INFO = mk("Qi · Five Elements (Wu Xing)", "Sheng circle · Ke star",
  "Qi in five phases. The circle is the generating cycle (Sheng): Wood feeds Fire, Fire feeds Earth, Earth feeds Metal, Metal feeds Water, Water feeds Wood; beads move faster with more harmony. The star is the controlling cycle (Ke): each phase checks the one two steps on. Node size is Qi; brightness is balance; trembling is stagnation; the ring marks the Causative Factor.",
  (S) => { if (!S.eng || !S.eng.qi) return ""; const q = qiState(S.eng); return `Harmony: Self/Us ${pct(q.self.harmony)} · Other(s) ${pct(q.other.harmony)}`; });

function WuXingWheel({ id, sim }) {
  const nodes = useRef({});
  const mats = useRef({});
  const keMats = useRef({});
  const cfRing = useRef();
  const beads = useRef([]);
  const flash = useRef({});
  const circleGeo = useMemo(() => new THREE.BufferGeometry().setFromPoints(Array.from({ length: 97 }, (_, i) => new THREE.Vector3(Math.cos((i / 96) * Math.PI * 2) * WX_R, Math.sin((i / 96) * Math.PI * 2) * WX_R, -0.01))), []);
  const keGeo = useMemo(() => Object.fromEntries(PHASE_KEYS.map((p) => [p, new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...wxPos(p, WX_R * 0.86)), new THREE.Vector3(...wxPos(KE[p], WX_R * 0.86))])])), []);
  useEffect(() => () => { circleGeo.dispose(); Object.values(keGeo).forEach((g) => g.dispose()); }, [circleGeo, keGeo]);
  useFrame((state, delta) => {
    const S = sim.current;
    const D = S.eng;
    if (!D) return;
    ensureQi(D);
    const Q = D.agents[id].qi;
    const t = state.clock.elapsedTime;
    if (!S.qiNodes) S.qiNodes = { self: {}, other: {} };
    const A = S.qiAnim, age = A ? nowSec() - A.t0 : 99, f = A ? A.flow : null;
    // Flashes: initiated (sender), impacted and replied (receiver)
    const fl = flash.current;
    PHASE_KEYS.forEach((p) => { fl[p] = damp(fl[p] || 0, 0, 3, delta); });
    if (f && age < 3.8) {
      if (f.initiated && f.initiated.by === id && age < 0.5) fl[f.initiated.phase] = 1;
      if (f.impact && f.impact.on === id && age > 1.1 && age < 1.5) fl[f.impact.phase] = 1;
      if (f.reply && f.reply.by === id && age > 2.6 && age < 3.0) fl[f.reply.phase] = 1;
    }
    PHASE_KEYS.forEach((p, i) => {
      const m = nodes.current[p];
      if (!m) return;
      S.qiNodes[id][p] = m;
      const st = Q.stag[p];
      const [x, y] = wxPos(p);
      m.position.set(x + Math.sin(t * 17 + i) * 0.018 * st, y + Math.cos(t * 13 + i) * 0.018 * st, 0);
      m.scale.setScalar((0.045 + 0.085 * Q.lv[p]) * (1 + 0.5 * fl[p]));
      if (mats.current[p]) mats.current[p].emissiveIntensity = 0.25 + 1.5 * qb(Q.lv[p]) * (1 - 0.6 * st) + 2 * fl[p];
    });
    // Ke star: faint, flashing red where an attack overacts (or orange where the phase insults back)
    PHASE_KEYS.forEach((p) => {
      const mt = keMats.current[p];
      if (!mt) return;
      let o = 0.1, col = "#9aa0a8";
      if (f && f.impact && f.impact.on === id && age > 1.1 && age < 2.9 && (f.impact.kind === "overact" || f.impact.kind === "insult") && f.impact.phase === p) {
        o = 0.95 * (1 - Math.abs(age - 1.6) / 1.4); col = f.impact.kind === "overact" ? "#ef4444" : "#fb923c";
      }
      if (f && f.reply && f.reply.by === id && f.reply.relation === "ke" && age > 2.6 && age < 3.8 && KE[f.reply.phase] === (f.impact && f.impact.phase) && p === f.reply.phase) { o = 0.9; col = "#fcd34d"; }
      mt.opacity = Math.max(0.1, o);
      mt.color.set(col);
    });
    if (cfRing.current) {
      const [x, y] = wxPos(Q.cf);
      cfRing.current.position.set(x, y, 0);
      cfRing.current.rotation.z = t * 0.6;
      cfRing.current.scale.setScalar(0.12 + 0.085 * Q.lv[Q.cf]);
    }
    // Sheng beads circulate clockwise; speed and brightness follow harmony
    const lv = PHASE_KEYS.map((p) => Q.lv[p]);
    const mu = lv.reduce((a, b) => a + b, 0) / 5;
    const sd = Math.sqrt(lv.reduce((a, b) => a + (b - mu) ** 2, 0) / 5);
    const stg = PHASE_KEYS.reduce((a, p) => a + Q.stag[p], 0) / 5;
    const harm = clamp(PHASE_KEYS.reduce((a, p) => a + qb(Q.lv[p]), 0) / 5 - 1.5 * sd - 0.5 * stg, 0, 1);
    if (!S.qiPhase) S.qiPhase = { self: 0, other: 0 };
    S.qiPhase[id] += delta * (0.1 + 0.6 * harm);
    beads.current.forEach((b, k) => {
      if (!b) return;
      const a = Math.PI / 2 - ((k / 10) * Math.PI * 2 + S.qiPhase[id]);
      b.position.set(Math.cos(a) * WX_R, Math.sin(a) * WX_R, 0);
      b.material.opacity = 0.2 + 0.7 * harm;
    });
  });
  return (
    <group position={[0, -R_ENT * 2.02, 0.35]}>
      <mesh {...hov(WHEEL_INFO)}>
        <circleGeometry args={[WX_R * 1.25, 40]} />
        <meshBasicMaterial color="#0d0f14" transparent opacity={0.55} depthWrite={false} />
      </mesh>
      <line geometry={circleGeo} raycast={() => null}>
        <lineBasicMaterial color="#9aa0a8" transparent opacity={0.35} toneMapped={false} />
      </line>
      {PHASE_KEYS.map((p) => (
        <line key={`ke-${p}`} geometry={keGeo[p]} raycast={() => null}>
          <lineBasicMaterial ref={(el) => (keMats.current[p] = el)} color="#9aa0a8" transparent opacity={0.1} depthWrite={false} toneMapped={false} />
        </line>
      ))}
      {Array.from({ length: 10 }, (_, k) => (
        <mesh key={k} ref={(el) => (beads.current[k] = el)} raycast={() => null}>
          <sphereGeometry args={[0.014, 8, 8]} />
          <meshBasicMaterial color="#e8e9ee" transparent opacity={0.5} toneMapped={false} />
        </mesh>
      ))}
      {PHASE_KEYS.map((p) => (
        <mesh key={p} ref={(el) => (nodes.current[p] = el)} position={wxPos(p)} {...hov(PHASE_INFO[id][p])}>
          <sphereGeometry args={[1, 20, 20]} />
          <meshStandardMaterial ref={(el) => (mats.current[p] = el)} color="#15171c" emissive={PHASES[p].color} emissiveIntensity={0.8} roughness={0.4} />
        </mesh>
      ))}
      <mesh ref={cfRing} raycast={() => null}>
        <torusGeometry args={[1, 0.06, 6, 40]} />
        <meshBasicMaterial color="#fde68a" transparent opacity={0.8} toneMapped={false} />
      </mesh>
      {PHASE_KEYS.map((p) => <Label key={`l-${p}`} text={PHASES[p].name} position={wxPos(p, WX_R * 1.42)} height={0.06} color={PHASES[p].color} />)}
      <Label text="Qi · Wu Xing" position={[0, -WX_R * 1.55, 0.02]} height={0.065} color="#9aa0a8" />
    </group>
  );
}

/** One element's passage: initiated in the sender's phase, travelling to the receiver's phase, then the invited phases. */
function QiFlow({ sim }) {
  const bead = useRef();
  const beadMat = useRef();
  const rings = useRef([]);
  const v = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), p: new THREE.Vector3(), c1: new THREE.Color(), c2: new THREE.Color() }), []);
  useFrame(({ camera }) => {
    const S = sim.current;
    const A = S.qiAnim;
    const hide = () => { if (bead.current) bead.current.visible = false; rings.current.forEach((r) => r && (r.visible = false)); };
    if (!A || !S.qiNodes) return hide();
    const age = nowSec() - A.t0, f = A.flow;
    if (bead.current) bead.current.visible = false;
    if (f.initiated && f.impact && age < 1.25) {
      const from = S.qiNodes[f.initiated.by] && S.qiNodes[f.initiated.by][f.initiated.phase];
      const to = S.qiNodes[f.impact.on] && S.qiNodes[f.impact.on][f.impact.phase];
      if (from && to) {
        from.getWorldPosition(v.a); to.getWorldPosition(v.b);
        v.c.copy(v.a).add(v.b).multiplyScalar(0.5); v.c.y -= 1.4; v.c.z += 0.8;
        const u = clamp(age / 1.2, 0, 1), w = 1 - u;
        v.p.set(0, 0, 0).addScaledVector(v.a, w * w).addScaledVector(v.c, 2 * w * u).addScaledVector(v.b, u * u);
        bead.current.position.copy(v.p);
        bead.current.scale.setScalar(0.07 + 0.03 * Math.sin(age * 20));
        v.c1.set(PHASES[f.initiated.phase].color); v.c2.set(PHASES[f.impact.phase].color);
        beadMat.current.color.copy(v.c1).lerp(v.c2, u);
        bead.current.visible = true;
      }
    }
    const inv = f.invited && f.impact ? f.invited.phases : [];
    rings.current.forEach((r, k) => {
      if (!r) return;
      const p = inv[k];
      const node = p && S.qiNodes[f.impact.on] && S.qiNodes[f.impact.on][p];
      if (!node || age < 1.4 || age > 3.9) { r.visible = false; return; }
      node.getWorldPosition(v.a);
      r.position.copy(v.a);
      r.quaternion.copy(camera.quaternion);
      const ph = (age - 1.4) * 2.2 + k * 0.4;
      r.scale.setScalar(0.14 + 0.06 * Math.sin(ph * 3));
      r.material.color.set(PHASES[p].color);
      r.material.opacity = 0.85 * Math.min(1, (3.9 - age) / 0.6);
      r.visible = true;
    });
  });
  return (
    <group>
      <mesh ref={bead} visible={false} raycast={() => null} renderOrder={30}>
        <sphereGeometry args={[1, 16, 16]} />
        <meshBasicMaterial ref={beadMat} color="#ffffff" toneMapped={false} />
      </mesh>
      {[0, 1, 2].map((k) => (
        <mesh key={k} ref={(el) => (rings.current[k] = el)} visible={false} raycast={() => null} renderOrder={30}>
          <torusGeometry args={[1, 0.08, 6, 40]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.8} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

const HUNGER_ORBIT = 1.32;

function EntityCell({ entity, sim, isSelected, onSelect, onHover }) {
  const id = entity.id;
  const dir = DIR[id];
  const root = useRef();
  const body = useRef();
  const circ = useRef();
  const sats = useRef([]);
  const ripple = useRef();
  const chip = useRef();
  const regress = useRef(1);
  const chev = useRef(0);
  const shellU = useMemo(() => ({ uColor: { value: new THREE.Color(entity.color) }, uIntensity: { value: 0.6 }, uFill: { value: 0.03 } }), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => void shellU.uColor.value.set(entity.color), [entity.color, shellU]);
  const ringMat = useRef();

  useFrame((state, delta) => {
    const S = sim.current;
    const t = state.clock.elapsedTime;
    entityPosition(id, t, root.current.position);
    root.current.rotation.y = facingAngle(id, t);
    applyEditXf(root.current, id);
    const A = S.anat[id];
    S.pulse[id] = damp(S.pulse[id], 0, 4, delta);
    const sh = (S.shake[id] = damp(S.shake[id], 0, 2.5, delta));
    regress.current = damp(regress.current, S.regressed[id] ? 0.9 : 1, 3, delta);
    body.current.position.set((Math.random() - 0.5) * 0.12 * sh, (Math.random() - 0.5) * 0.12 * sh, 0);
    body.current.scale.setScalar(regress.current * (1 + 0.04 * S.pulse[id]));
    shellU.uIntensity.value = 0.45 + 0.5 * A.physis + 0.3 * S.pulse[id];
    // Anticlockwise circulation; speed and brightness = relationship with self (Rule 15)
    chev.current += delta * (0.2 + 0.9 * A.selfRel);
    if (circ.current) circ.current.rotation.z = chev.current * dir;
    if (ringMat.current) ringMat.current.opacity = 0.25 + 0.6 * A.selfRel;
    // Hungers orbit (Rule 14)
    const H = S.hungers[id];
    HUNGERS.forEach((h, i) => {
      const m = sats.current[i];
      if (!m) return;
      const a = (i / HUNGERS.length) * Math.PI * 2 + t * 0.12;
      m.position.set(Math.cos(a) * R_ENT * HUNGER_ORBIT, -0.15 + Math.sin(a * 3 + t) * 0.05, Math.sin(a) * R_ENT * HUNGER_ORBIT);
      m.scale.setScalar(0.025 + 0.05 * H[h.key]);
      m.material.opacity = 0.2 + 0.8 * H[h.key];
    });
    // Transition ripple (Rule 17)
    const age = t - S.ripple[id];
    const on = age >= 0 && age < 1.6;
    ripple.current.visible = on;
    if (on) {
      ripple.current.scale.setScalar(R_ENT * (1.05 + 0.6 * (age / 1.6)));
      ripple.current.material.opacity = 0.7 * (1 - age / 1.6);
    }
    if (chip.current) chip.current.opacity = damp(chip.current.opacity, S.regressed[id] ? 1 : 0, 3, delta);
  });

  return (
    <group ref={root} position={HOME[id]}>
      <group
        ref={body}
        onClick={(e) => { e.stopPropagation(); onSelect(id); }}
        onPointerOver={() => onHover(id)}
        onPointerOut={() => onHover((h) => (h === id ? null : h))}
      >
        <mesh {...hov(INFO[id].boundary)}>
          <sphereGeometry args={[R_ENT, 64, 64]} />
          <shaderMaterial uniforms={shellU} vertexShader={haloVertex} fragmentShader={shellFragment} transparent depthWrite={false} side={THREE.FrontSide} />
        </mesh>
        <mesh raycast={() => null}>
          <torusGeometry args={[R_ENT, 0.012, 8, 160]} />
          <meshBasicMaterial ref={ringMat} color={entity.tone} transparent opacity={0.6} toneMapped={false} />
        </mesh>
        <group ref={circ}>
          {[0.25, 0.75, 1.25, 1.75].map((q) => {
            const a = q * Math.PI;
            return (
              <mesh key={q} position={[Math.cos(a) * R_ENT, Math.sin(a) * R_ENT, 0]} rotation={[0, 0, a + (dir > 0 ? 0 : Math.PI)]} raycast={() => null}>
                <coneGeometry args={[0.06, 0.16, 3]} />
                <meshBasicMaterial color={entity.tone} toneMapped={false} />
              </mesh>
            );
          })}
        </group>
        {isSelected && (
          <mesh raycast={() => null}>
            <torusGeometry args={[R_ENT * 1.06, 0.01, 8, 160]} />
            <meshBasicMaterial color={entity.color} transparent opacity={0.8} toneMapped={false} />
          </mesh>
        )}
        <Anatomy owner={id} R={R_ENT} dir={dir} tone={entity.tone} boxTone={entity.boxTone} accent={entity.color} sim={sim} />
      </group>

      <Physis owner={id} color={entity.color} sim={sim} y={R_ENT * 1.16} />
      <Editable id={`${id}.glyphs`}><AlloGlyphs id={id} sim={sim} dir={dir} /></Editable>
      <Editable id={`${id}.qi`}><WuXingWheel id={id} sim={sim} /></Editable>

      {HUNGERS.map((h, i) => (
        <mesh key={h.key} ref={(el) => (sats.current[i] = el)} raycast={() => null}>
          <sphereGeometry args={[1, 12, 12]} />
          <meshBasicMaterial color={h.color} transparent opacity={0.6} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}

      <mesh ref={ripple} rotation={[Math.PI / 2, 0, 0]} visible={false} raycast={() => null}>
        <torusGeometry args={[1, 0.015, 8, 96]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0} depthWrite={false} toneMapped={false} />
      </mesh>

      <Label text={id === "self" ? "SELF/US" : "OTHER(S)"} position={[0, -R_ENT * 1.45, 0]} height={0.26} color={entity.color} weight={800} glow={entity.color} always />
      {entity.name !== "Self/Us" && entity.name !== "Other(s)" && <Label text={entity.name} position={[0, -R_ENT * 1.6, 0]} height={0.16} always />}
      <Label text="Regressed · earlier pattern" position={[0, R_ENT * 1.05, 0.4]} height={0.15} bg="rgba(18,20,28,0.85)" color="#e8e9ee" opacity={0} always matRef={chip} />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* 3D: S / R connectors (living arcs)                                   */
/* ------------------------------------------------------------------ */

function bezPoint(p0, p1, p2, p3, t, out) {
  const u = 1 - t;
  return out.set(0, 0, 0).addScaledVector(p0, u * u * u).addScaledVector(p1, 3 * u * u * t).addScaledVector(p2, 3 * u * t * t).addScaledVector(p3, t * t * t);
}
function bezTangent(p0, p1, p2, p3, t, out, tmp) {
  const u = 1 - t;
  out.set(0, 0, 0);
  tmp.subVectors(p1, p0); out.addScaledVector(tmp, 3 * u * u);
  tmp.subVectors(p2, p1); out.addScaledVector(tmp, 6 * u * t);
  tmp.subVectors(p3, p2); out.addScaledVector(tmp, 3 * t * t);
  return out.normalize();
}

/**
 * A living arc between two moving points. S arcs carry the stimulus from the Relationship's E to an
 * Experience of Self; R arcs carry the response back. Uncertainty (Rule 11) spreads S into haze.
 */
function LivingArc({ from, to, metrics, colors, bend, sim, scatterKey, label }) {
  const goal = useRef(metrics);
  goal.current = metrics;
  const live = useRef({ radius: 0.01, glow: 0.05, speed: 0.04, brittle: 1, vitality: 0, active: 0, pulseRate: 0.3, size: 0.6, flow: 0, pulse: 0, scatter: 0 });
  const uniforms = useMemo(() => {
    const shared = {
      uP0: { value: new THREE.Vector3() }, uP1: { value: new THREE.Vector3() }, uP2: { value: new THREE.Vector3() }, uP3: { value: new THREE.Vector3() },
      uColorA: { value: new THREE.Color() }, uColorB: { value: new THREE.Color() },
      uTime: { value: 0 }, uFlow: { value: 0 }, uPulse: { value: 0 }, uVitality: { value: 0 }, uRadius: { value: 0.02 },
    };
    return {
      tube: { ...shared, uGlow: { value: 0.1 }, uBrittle: { value: 1 } },
      points: { ...shared, uSize: { value: 1 }, uPixelRatio: { value: 1 }, uActive: { value: 0 }, uOpacity: { value: 0 }, uScatter: { value: 0 } },
      shared,
    };
  }, []);
  useEffect(() => {
    uniforms.shared.uColorA.value.set(colors[0]);
    uniforms.shared.uColorB.value.set(colors[1]);
  }, [colors[0], colors[1], uniforms]); // eslint-disable-line react-hooks/exhaustive-deps
  const tubeGeo = useMemo(() => new THREE.CylinderGeometry(1, 1, 1, 12, 90, true), []);
  const pointGeo = useMemo(() => {
    const n = 90;
    const g = new THREE.BufferGeometry();
    const phase = new Float32Array(n), size = new Float32Array(n), rank = new Float32Array(n), jitter = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      phase[i] = Math.random(); size[i] = rand(0.4, 1.2); rank[i] = Math.random();
      jitter[i * 2] = Math.random(); jitter[i * 2 + 1] = Math.random();
    }
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    g.setAttribute("aRank", new THREE.BufferAttribute(rank, 1));
    g.setAttribute("aJitter", new THREE.BufferAttribute(jitter, 2));
    return g;
  }, []);
  useEffect(() => () => { tubeGeo.dispose(); pointGeo.dispose(); }, [tubeGeo, pointGeo]);
  const arrow = useRef();
  const lab = useRef();
  const tmp = useMemo(() => ({ dir: new THREE.Vector3(), tan: new THREE.Vector3(), aux: new THREE.Vector3() }), []);

  useFrame((state, delta) => {
    const S = sim.current;
    const ex = S.exists;
    const t = state.clock.elapsedTime;
    const m = goal.current;
    const L = live.current;
    const u = uniforms.shared;
    L.radius = damp(L.radius, m.radius, 3, delta);
    L.glow = damp(L.glow, m.glow, 3, delta);
    L.speed = damp(L.speed, m.speed, 2, delta);
    L.brittle = damp(L.brittle, m.brittle, 2.5, delta);
    L.vitality = damp(L.vitality, m.vitality, 2.5, delta);
    L.active = damp(L.active, m.active, 2, delta);
    L.pulseRate = damp(L.pulseRate, m.pulseRate, 2, delta);
    L.size = damp(L.size, m.size, 3, delta);
    L.scatter = damp(L.scatter, scatterKey ? S.uncertainty[scatterKey] : 0, 2, delta);
    L.flow += delta * L.speed;
    L.pulse += delta * L.pulseRate * Math.PI * 2;
    const p0 = from(t, u.uP0.value);
    const p3 = to(t, u.uP3.value);
    tmp.dir.subVectors(p3, p0);
    const len = tmp.dir.length();
    const h = len * 0.22 * bend;
    u.uP1.value.copy(p0).addScaledVector(tmp.dir, 0.25).addScaledVector(UP, h / 0.75);
    u.uP2.value.copy(p0).addScaledVector(tmp.dir, 0.75).addScaledVector(UP, h / 0.75);
    u.uTime.value = t; u.uFlow.value = L.flow; u.uPulse.value = L.pulse; u.uVitality.value = L.vitality; u.uRadius.value = L.radius;
    uniforms.tube.uGlow.value = L.glow * ex;
    uniforms.tube.uBrittle.value = L.brittle;
    uniforms.points.uActive.value = L.active;
    uniforms.points.uSize.value = L.size;
    uniforms.points.uOpacity.value = (0.3 + 0.7 * L.vitality) * ex;
    uniforms.points.uScatter.value = L.scatter;
    uniforms.points.uPixelRatio.value = state.gl.getPixelRatio();
    if (arrow.current) {
      bezPoint(u.uP0.value, u.uP1.value, u.uP2.value, u.uP3.value, 0.86, arrow.current.position);
      bezTangent(u.uP0.value, u.uP1.value, u.uP2.value, u.uP3.value, 0.86, tmp.tan, tmp.aux);
      arrow.current.quaternion.setFromUnitVectors(UP, tmp.tan);
      arrow.current.scale.setScalar(0.07 + L.radius);
      arrow.current.material.opacity = (0.4 + 0.5 * L.glow) * ex;
      arrow.current.visible = ex > 0.02;
    }
    if (lab.current) {
      bezPoint(u.uP0.value, u.uP1.value, u.uP2.value, u.uP3.value, 0.5, lab.current.position);
      lab.current.position.y += 0.18 * Math.sign(bend);
    }
  });

  return (
    <group>
      <mesh geometry={tubeGeo} frustumCulled={false} renderOrder={1} raycast={() => null}>
        <shaderMaterial uniforms={uniforms.tube} vertexShader={tubeVertex} fragmentShader={tubeFragment} transparent depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <points geometry={pointGeo} frustumCulled={false} renderOrder={2} raycast={() => null}>
        <shaderMaterial uniforms={uniforms.points} vertexShader={particleVertex} fragmentShader={particleFragment} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </points>
      <mesh ref={arrow} raycast={() => null} renderOrder={3}>
        <coneGeometry args={[1, 2.2, 3]} />
        <meshBasicMaterial color={colors[1]} transparent opacity={0.8} depthWrite={false} toneMapped={false} />
      </mesh>
      <group ref={lab}>
        <Label text={label} height={0.17} color="#e8e9ee" weight={800} always />
      </group>
    </group>
  );
}

/* The top Event box with its S and R lines to each boundary (EV2) */
function TopEvent({ sim, self, other }) {
  const box = useRef();
  const lines = useMemo(() => ["S-self", "R-self", "S-other", "R-other"].map((k) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: "#e8e9ee", transparent: true, opacity: 0.35, toneMapped: false }));
    l.frustumCulled = false;
    l.raycast = () => null;
    l.userData.key = k;
    return l;
  }), []);
  useEffect(() => () => lines.forEach((l) => { l.geometry.dispose(); l.material.dispose(); }), [lines]);
  const heads = useRef({});
  const labs = useRef({});
  const tmp = useMemo(() => ({ e: new THREE.Vector3(), b: new THREE.Vector3(), d: new THREE.Vector3() }), []);
  const cols = { self: self.color, other: other.color };

  useFrame((state) => {
    const S = sim.current;
    const t = state.clock.elapsedTime;
    topEventPoint(t, tmp.e);
    box.current.position.copy(tmp.e);
    box.current.rotation.y = t * 0.3;
    lines.forEach((l) => {
      const [kind, id] = l.userData.key.split("-");
      boundaryTop(id, t, tmp.b);
      tmp.b.x += (id === "self" ? 1 : -1) * 0.55;
      const off = kind === "S" ? 0.09 : -0.09;
      const from = kind === "S" ? tmp.e : tmp.b;
      const to = kind === "S" ? tmp.b : tmp.e;
      const arr = l.geometry.attributes.position.array;
      arr[0] = from.x; arr[1] = from.y + off; arr[2] = from.z;
      arr[3] = to.x; arr[4] = to.y + off; arr[5] = to.z;
      l.geometry.attributes.position.needsUpdate = true;
      const flash = S.topFlash[id];
      l.material.opacity = 0.22 + 0.7 * flash;
      l.material.color.set(flash > 0.1 ? cols[id] : "#e8e9ee");
      const hd = heads.current[l.userData.key];
      if (hd) {
        tmp.d.subVectors(to, from).normalize();
        hd.position.copy(to).addScaledVector(tmp.d, -0.12);
        hd.position.y += off;
        hd.quaternion.setFromUnitVectors(UP, tmp.d);
        hd.material.opacity = 0.35 + 0.6 * flash;
      }
      const lb = labs.current[l.userData.key];
      if (lb) {
        lb.position.lerpVectors(from, to, 0.35);
        lb.position.y += off * 2.4;
      }
    });
  });

  return (
    <group>
      <group ref={box}>
        <mesh {...hov(INFO.topE)}>
          <boxGeometry args={[0.32, 0.32, 0.32]} />
          <meshStandardMaterial color="#111318" emissive="#e8e9ee" emissiveIntensity={0.15} roughness={0.4} />
        </mesh>
      </group>
      <TopELabel />
      {lines.map((l) => <primitive key={l.userData.key} object={l} />)}
      {lines.map((l) => (
        <mesh key={`h-${l.userData.key}`} ref={(el) => (heads.current[l.userData.key] = el)} raycast={() => null}>
          <coneGeometry args={[0.05, 0.14, 8]} />
          <meshBasicMaterial color="#e8e9ee" transparent opacity={0.4} toneMapped={false} />
        </mesh>
      ))}
      {lines.map((l) => (
        <group key={`l-${l.userData.key}`} ref={(el) => (labs.current[l.userData.key] = el)}>
          <Label text={l.userData.key[0]} height={0.13} color="#cbd0d8" weight={800} always />
        </group>
      ))}
    </group>
  );
}

function TopELabel() {
  const g = useRef();
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame((state) => {
    topEventPoint(state.clock.elapsedTime, tmp);
    g.current.position.copy(tmp);
  });
  return (
    <group ref={g}>
      <Label text="E" position={[0, 0, 0.3]} height={0.2} color="#ffffff" weight={800} always />
    </group>
  );
}

/* Intention (out) / Perception (in) / Reality dividers at each tangent */
function StatusGauge({ sim, id, position, height = 0.14 }) {
  const mats = useRef([]);
  useFrame(() => {
    const S = sim.current;
    const s = S.eng ? (id === "dyad" ? S.eng.field.status : S.eng.agents[id].status) : 0;
    const g = s > 0.15 ? 0 : s < -0.15 ? 2 : 1;
    mats.current.forEach((m, i) => { if (m) m.opacity = i === g ? 1 : 0.28; });
  });
  return (
    <group position={position}>
      {["+", ":", "−"].map((g, i) => (
        <Label key={g} text={g} position={[(i - 1) * 0.15, 0, 0]} height={height} weight={800} color={i === 0 ? "#86efac" : i === 2 ? "#f87171" : "#e8e9ee"} always matRef={(el) => (mats.current[i] = el)} />
      ))}
      <mesh {...hov(INFO.statusGauge)}>
        <boxGeometry args={[0.5, 0.2, 0.05]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

function Dividers({ sim }) {
  const groups = useRef({});
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const dashed = useMemo(() => IDS.map(() => {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, R_ENT * 1.0, 0), new THREE.Vector3(0, -R_ENT * 1.0, 0)]);
    const l = new THREE.Line(g, new THREE.LineDashedMaterial({ color: "#cbd0d8", dashSize: 0.1, gapSize: 0.08, transparent: true, opacity: 0.55, toneMapped: false }));
    l.computeLineDistances();
    l.raycast = () => null;
    return l;
  }), []);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    IDS.forEach((id) => {
      const g = groups.current[id];
      if (!g) return;
      eosPoint(id, t, tmp);
      g.position.set(tmp.x, 0, tmp.z);
    });
  });
  return (
    <group>
      {IDS.map((id, i) => {
        const s = id === "self" ? -1 : 1;
        return (
          <group key={id} ref={(el) => (groups.current[id] = el)}>
            <primitive object={dashed[i]} />
            <mesh {...hov(INFO.divider)}>
              <boxGeometry args={[0.08, R_ENT * 2, 0.08]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
            <StatusGauge sim={sim} id={id} position={[0, R_ENT * 1.1, 0]} />
            <Label text="Intention (out)" position={[s * 0.5, R_ENT * 0.55, 0]} height={0.11} color="#cbd0d8" />
            <Label text="Perception (in)" position={[s * 0.52, -R_ENT * 0.62, 0]} height={0.11} color="#cbd0d8" />
            <Label text="Reality" position={[-s * 0.3, -R_ENT * 0.74, 0]} height={0.11} color="#9aa0a8" />
          </group>
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* 3D: the Relationship                                                */
/* ------------------------------------------------------------------ */

const MAX_SEAMS = 8;
const CRACK_POINTS = 26;
function jaggedPath(seed) {
  const rng = mulberry32(seed);
  const a = new THREE.Vector3(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1).normalize();
  const b = new THREE.Vector3(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1).cross(a).normalize();
  const c = a.clone().cross(b);
  const pts = [];
  for (let i = 0; i < CRACK_POINTS; i++) {
    const th = (i / (CRACK_POINTS - 1) - 0.5) * 2.3;
    const p = a.clone().multiplyScalar(Math.cos(th)).addScaledVector(b, Math.sin(th));
    p.addScaledVector(c, (rng() - 0.5) * 0.24).normalize().multiplyScalar(1.03);
    pts.push(p);
  }
  return pts;
}
function makeLine(color) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(CRACK_POINTS * 3), 3));
  const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }));
  l.frustumCulled = false;
  l.raycast = () => null;
  l.visible = false;
  return l;
}

const VITAL_BASE_POINTS = new Float32Array(Array.from({ length: 40 }, (_, i) => [(-0.86 + (i / 39) * 1.72) * R_REL, 0, 0]).flat());

/**
 * The Relationship: rings, the Self / Other(s) Venn, Tsu, To, E (E4), vital base, S / R, Status,
 * and its own faded anatomy. Rules 2, 3, 4, 10 and 16 are drawn here.
 */
function RelationshipBody({ self, other, sim, status, polarity, attractor = 0, potency = "" }) {
  const root = useRef();
  const inner = useRef();
  const core = useRef();
  const halo = useRef();
  const ripple = useRef();
  const vennL = useRef();
  const vennR = useRef();
  const live = useRef({ v: 0, phase: 0, seams: 0, crackId: null });
  const tmp = useMemo(() => ({ c: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), red: new THREE.Color("#f87171"), gold: new THREE.Color("#fcd34d") }), []);
  const coreU = useMemo(() => ({ uColor: { value: new THREE.Color() }, uColorB: { value: new THREE.Color() }, uIntensity: { value: 0.5 } }), []);
  const haloU = useMemo(() => ({ uColor: { value: new THREE.Color() }, uIntensity: { value: 0.5 } }), []);
  const shellU = useMemo(() => ({ uColor: { value: new THREE.Color("#e8e9ee") }, uIntensity: { value: 0.5 }, uFill: { value: 0.02 } }), []);
  const crack = useMemo(() => makeLine("#f87171"), []);
  const seams = useMemo(() => Array.from({ length: MAX_SEAMS }, () => makeLine("#fcd34d")), []);
  useEffect(() => () => [crack, ...seams].forEach((l) => { l.geometry.dispose(); l.material.dispose(); }), [crack, seams]);
  useEffect(() => {
    coreU.uColor.value.set(self.color);
    coreU.uColorB.value.set(other.color);
    haloU.uColor.value.set(self.color).lerp(new THREE.Color(other.color), 0.5);
  }, [self.color, other.color, coreU, haloU]);

  useFrame((state, delta) => {
    const S = sim.current;
    const t = state.clock.elapsedTime;
    const L = live.current;
    const ex = S.exists;
    relationshipCentre(t, tmp.c);
    root.current.position.copy(tmp.c);
    entityPosition("self", t, tmp.a);
    entityPosition("other", t, tmp.b);
    tmp.b.sub(tmp.a);
    root.current.rotation.y = Math.atan2(-tmp.b.z, tmp.b.x);
    applyEditXf(root.current, "relationship");
    const mis = S.R ? 1 - S.R.align : 0;
    inner.current.position.set(Math.sin(t * 1.3) * 0.18 * mis, Math.cos(t * 1.7) * 0.14 * mis, 0);
    L.v = damp(L.v, S.vitality, 2.5, delta);
    S.pulse.between = damp(S.pulse.between, 0, 3, delta);
    const pulse = Math.min(S.pulse.between, 1.5) * ex;
    L.phase += delta * (0.5 + 1.8 * L.v) * Math.PI * 0.5;
    const ending = S.life.phase === "ending" ? S.life.ending : S.life.phase === "ended" ? 1 : 0;
    const breath = 1 + Math.sin(L.phase) * (0.04 + 0.08 * L.v);
    const r = (0.16 + 0.22 * L.v) * breath * (1 + 0.2 * pulse) * (1 + 0.8 * ending);
    core.current.scale.setScalar(Math.max(r, 0.001));
    core.current.rotation.y += delta * (0.1 + 0.6 * L.v);
    halo.current.scale.setScalar(R_REL * (0.98 + 0.03 * Math.sin(L.phase)));
    coreU.uIntensity.value = (0.25 + 0.75 * L.v + 0.35 * pulse) * ex;
    haloU.uIntensity.value = (0.1 + 0.5 * L.v + 0.4 * pulse) * ex;
    shellU.uIntensity.value = 0.25 + 0.75 * ex;
    core.current.visible = ex > 0.01;
    // Venn overlap grows with Symphysis (Rule 5)
    const sep = R_REL * (0.36 - 0.24 * S.symphysis);
    if (vennL.current) vennL.current.position.x = -sep;
    if (vennR.current) vennR.current.position.x = sep;
    // Rupture crack → gold stitching → seam (Rule 10)
    const rp = S.rupture;
    if (rp && ex > 0.01) {
      if (L.crackId !== rp.id) {
        const pts = jaggedPath(rp.seed);
        const arr = crack.geometry.attributes.position.array;
        pts.forEach((p, i) => { arr[i * 3] = p.x * R_REL; arr[i * 3 + 1] = p.y * R_REL; arr[i * 3 + 2] = p.z * R_REL; });
        crack.geometry.attributes.position.needsUpdate = true;
        L.crackId = rp.id;
      }
      crack.visible = true;
      const k = rp.stage === "Repair" ? rp.repairP : rp.stage === "Recover" || rp.stage === "Reconcile" ? 1 : 0;
      crack.material.color.copy(tmp.red).lerp(tmp.gold, k);
      crack.material.opacity = (k < 1 ? 0.55 + 0.45 * Math.abs(Math.sin(t * 6)) : 0.95) * ex;
    } else crack.visible = false;
    if (S.repairs < L.seams) { seams.forEach((s) => (s.visible = false)); L.seams = 0; }
    while (L.seams < Math.min(S.repairs, MAX_SEAMS)) {
      seams[L.seams].geometry.attributes.position.array.set(crack.geometry.attributes.position.array);
      seams[L.seams].geometry.attributes.position.needsUpdate = true;
      seams[L.seams].visible = true;
      L.seams += 1;
    }
    seams.forEach((s) => (s.material.opacity = 0.85 * Math.max(ex, 0.3)));
    // Touch ripple facing the observer (Rule 2)
    const age = t - S.touchStart;
    if (age >= 0 && age < 1.4 && ex > 0.05) {
      ripple.current.visible = true;
      ripple.current.quaternion.copy(state.camera.quaternion);
      ripple.current.scale.setScalar(R_REL * (0.4 + 1.6 * (age / 1.4)));
      ripple.current.material.opacity = (1 - age / 1.4) * 0.3 * ex;
    } else ripple.current.visible = false;
  });

  return (
    <group ref={root}>
      <mesh {...hov(INFO.rel.boundary)}>
        <sphereGeometry args={[R_REL, 48, 48]} />
        <shaderMaterial uniforms={shellU} vertexShader={haloVertex} fragmentShader={shellFragment} transparent depthWrite={false} />
      </mesh>
      {/* dark solid ring + dotted ring just inside */}
      <mesh raycast={() => null}>
        <torusGeometry args={[R_REL, 0.022, 8, 160]} />
        <meshBasicMaterial color="#c4c9d1" transparent opacity={0.85} toneMapped={false} />
      </mesh>
      <DottedCircle radius={R_REL * 0.95} count={90} size={0.03} opacity={0.6} />
      {/* converging arrowheads at each Experience of Self */}
      {[-1, 1].map((s) => [0.22, -0.22].map((dy) => (
        <mesh key={`${s}${dy}`} position={[s * R_REL * 0.98, dy, 0]} rotation={[0, 0, dy > 0 ? Math.PI : 0]} raycast={() => null}>
          <coneGeometry args={[0.06, 0.18, 3]} />
          <meshBasicMaterial color="#c4c9d1" toneMapped={false} />
        </mesh>
      )))}
      <Label text="S" position={[0, R_REL * 1.06, 0]} height={0.17} color="#e8e9ee" weight={800} always />
      <Label text="R" position={[0, -R_REL * 1.07, 0]} height={0.17} color="#e8e9ee" weight={800} always />

      <group ref={inner}>
        {/* The Relationship's own anatomy (faded overlay, Rule 3) */}
        <group scale={0.92}>
          <Anatomy owner="rel" R={R_REL} dir={1} tone="#9aa0a8" boxTone="#b8bdc5" accent="#e8e9ee" sim={sim} faded />
        </group>
        {/* Venn: Self and Other(s) */}
        <group {...hov(INFO.venn)}>
          <DottedCircle groupRef={vennL} radius={R_REL * 0.5} count={70} size={0.026} color={self.color} opacity={0.75} />
          <DottedCircle groupRef={vennR} radius={R_REL * 0.5} count={70} size={0.026} color={other.color} opacity={0.75} />
          <mesh>
            <circleGeometry args={[R_REL * 0.85, 32]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
        <Label text="Self" position={[-R_REL * 0.42, R_REL * 0.36, 0.1]} height={0.13} color={self.color} />
        <Label text="Other(s)" position={[R_REL * 0.46, R_REL * 0.36, 0.1]} height={0.13} color={other.color} />
        {/* Tsu, To, E */}
        {[["Tsu", -0.08, 0.06, INFO.tsu], ["To", 0.08, 0.06, INFO.to]].map(([code, u, v, inf]) => (
          <group key={code} position={[u * R_REL, v * R_REL, 0.3]}>
            <mesh {...hov(inf)}>
              <boxGeometry args={[0.2, 0.15, 0.06]} />
              <meshStandardMaterial color="#0b0c10" emissive="#e8e9ee" emissiveIntensity={0.08} />
            </mesh>
            <Label text={code} position={[0, 0, 0.05]} height={0.08} color="#ffffff" weight={800} always />
          </group>
        ))}
        <group position={[0, -0.05 * R_REL, 0.32]}>
          <mesh {...hov(INFO.relE)}>
            <boxGeometry args={[0.17, 0.15, 0.06]} />
            <meshStandardMaterial color="#0b0c10" emissive="#fde68a" emissiveIntensity={0.15} />
          </mesh>
          <Label text="E" position={[0, 0, 0.05]} height={0.09} color="#ffffff" weight={800} always />
          <Label text="E4" position={[0, -0.16, 0.05]} height={0.07} color="#9aa0a8" />
        </group>
        {/* the living core and inherent worth (Rules 3, 16) */}
        <mesh ref={core} raycast={() => null} position={[0, 0, 0.1]}>
          <icosahedronGeometry args={[1, 3]} />
          <shaderMaterial uniforms={coreU} vertexShader={haloVertex} fragmentShader={coreFragment} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} wireframe />
        </mesh>
        <mesh position={[0, 0, 0.42]} renderOrder={11} {...hov(INFO.worth)}>
          <sphereGeometry args={[0.045, 16, 16]} />
          <meshBasicMaterial color="#fff6dc" depthTest={false} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0, 0.42]} renderOrder={11} scale={0.13} raycast={() => null}>
          <sphereGeometry args={[1, 20, 20]} />
          <meshBasicMaterial color="#fde68a" transparent opacity={0.22} depthTest={false} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
        {/* vital base divider */}
        <group position={[0, -R_REL * 0.5, 0.05]}>
          <points raycast={() => null}>
            <bufferGeometry>
              <bufferAttribute attach="attributes-position" args={[VITAL_BASE_POINTS, 3]} />
            </bufferGeometry>
            <pointsMaterial color="#e8e9ee" size={0.025} transparent opacity={0.7} toneMapped={false} />
          </points>
          <mesh {...hov(INFO.vitalBaseDivider)}>
            <boxGeometry args={[R_REL * 1.6, 0.06, 0.06]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          <Label text="Vital base" position={[0, 0, 0.05]} height={0.07} color="#e8e9ee" bg="rgba(0,0,0,0.85)" />
        </group>
        <primitive object={crack} />
        {seams.map((s, i) => <primitive key={i} object={s} />)}
      </group>

      <mesh ref={halo} raycast={() => null}>
        <sphereGeometry args={[1, 32, 32]} />
        <shaderMaterial uniforms={haloU} vertexShader={haloVertex} fragmentShader={haloFragment} transparent depthWrite={false} side={THREE.BackSide} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <mesh ref={ripple} visible={false} raycast={() => null}>
        <torusGeometry args={[1, 0.01, 8, 128]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0} depthWrite={false} toneMapped={false} />
      </mesh>

      <Physis owner="rel" color="#e8e9ee" sim={sim} y={R_REL * 1.12} />

      <Label text="RELATIONSHIP" position={[0, -R_REL * 1.42, 0]} height={0.22} color="#e8e9ee" weight={800} always />
      <Label text={status} position={[0, -R_REL * 1.6, 0]} height={0.13} color="#cbd0d8" always />
      {potency && <Label text={potency} position={[0, -R_REL * 2.12, 0]} height={0.1} color="#c4b5fd" always />}
      <Label text={ATTRACTORS[attractor]} position={[0, -R_REL * 1.98, 0]} height={0.13} weight={700} color={["#86efac", "#fde68a", "#fb923c", "#f87171"][attractor]} always />
      <group position={[0, -R_REL * 1.76, 0]}>
        <mesh {...hov(INFO.status)}>
          <boxGeometry args={[0.5, 0.18, 0.05]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        {["+", ":", "−"].map((g, i) => (
          <Label key={g} text={g} position={[(i - 1) * 0.16, 0, 0]} height={0.16} weight={800} color={polarity === i ? "#ffffff" : "#5b6068"} always />
        ))}
      </group>
      <Label text="© Andrew Boyton" position={[0, -R_REL * 0.82, 0.2]} height={0.06} color="#5b6068" />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* 3D: The In-Between (space between the boundaries) and Symphysis      */
/* ------------------------------------------------------------------ */

const spaceVertex = /* glsl */ `
  varying vec2 vUv; varying vec3 vN; varying vec3 vV;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const spaceFragment = /* glsl */ `
  uniform vec3 uColorA; uniform vec3 uColorB; uniform float uTime; uniform float uShared;
  varying vec2 vUv; varying vec3 vN; varying vec3 vV;
  void main() {
    float along = vUv.y;
    float ends = smoothstep(0.0, 0.08, along) * smoothstep(1.0, 0.92, along);
    float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
    float drift = 0.75 + 0.25 * sin(along * 16.0 - uTime * 0.5 + vUv.x * 6.2831);
    vec3 c = mix(mix(uColorA, uColorB, along), vec3(0.85, 0.88, 0.95), 0.6);
    gl_FragColor = vec4(c, (0.02 + 0.1 * rim) * ends * drift * (0.5 + 1.8 * uShared));
  }
`;

function InBetweenSpace({ self, other, sim }) {
  const field = useRef();
  const ruler = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
    const l = new THREE.Line(g, new THREE.LineDashedMaterial({ color: "#e8e9ee", dashSize: 0.18, gapSize: 0.12, transparent: true, opacity: 0.45, toneMapped: false }));
    l.frustumCulled = false;
    l.raycast = () => null;
    return l;
  }, []);
  useEffect(() => () => { ruler.geometry.dispose(); ruler.material.dispose(); }, [ruler]);
  const label = useRef();
  const hit = useRef();
  const uniforms = useMemo(() => ({ uColorA: { value: new THREE.Color() }, uColorB: { value: new THREE.Color() }, uTime: { value: 0 }, uShared: { value: 0.4 } }), []);
  useEffect(() => {
    uniforms.uColorA.value.set(self.color);
    uniforms.uColorB.value.set(other.color);
  }, [self.color, other.color, uniforms]);
  const geo = useMemo(() => new THREE.CylinderGeometry(R_ENT * 0.9, R_ENT * 0.9, 1, 48, 1, true), []);
  useEffect(() => () => geo.dispose(), [geo]);
  const tmp = useMemo(() => ({ s0: new THREE.Vector3(), s1: new THREE.Vector3(), dir: new THREE.Vector3() }), []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    eosPoint("self", t, tmp.s0);
    eosPoint("other", t, tmp.s1);
    tmp.dir.subVectors(tmp.s1, tmp.s0);
    const gap = Math.max(0.001, tmp.dir.length());
    tmp.dir.normalize();
    field.current.position.lerpVectors(tmp.s0, tmp.s1, 0.5);
    field.current.quaternion.setFromUnitVectors(UP, tmp.dir);
    field.current.scale.set(1, gap, 1);
    uniforms.uTime.value = t;
    if (sim && sim.current.eng && sim.current.eng.tea) uniforms.uShared.value = damp(uniforms.uShared.value, sim.current.eng.tea.shared, 2, 0.016);
    const y = -3.75;
    const r = ruler.geometry.attributes.position.array;
    r[0] = tmp.s0.x; r[1] = y; r[2] = tmp.s0.z;
    r[3] = tmp.s1.x; r[4] = y; r[5] = tmp.s1.z;
    ruler.geometry.attributes.position.needsUpdate = true;
    ruler.computeLineDistances();
    hit.current.position.set((tmp.s0.x + tmp.s1.x) / 2, y, (tmp.s0.z + tmp.s1.z) / 2);
    hit.current.scale.set(gap, 1, 1);
    label.current.position.set((tmp.s0.x + tmp.s1.x) / 2, y - 0.2, (tmp.s0.z + tmp.s1.z) / 2);
  });

  return (
    <group>
      <mesh ref={field} geometry={geo} raycast={() => null} renderOrder={0}>
        <shaderMaterial uniforms={uniforms} vertexShader={spaceVertex} fragmentShader={spaceFragment} transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <primitive object={ruler} />
      <mesh ref={hit} {...hov(INFO.inBetween)}>
        <boxGeometry args={[1, 0.2, 0.2]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <group ref={label}>
        <Label text="THE IN-BETWEEN" height={0.15} color="#cbd0d8" weight={700} always />
      </group>
    </group>
  );
}

/* The Relationship as each person senses it: a ghost that drifts from the real one as the sensing gap grows */
function SensedRelationship({ self, other, sim }) {
  const refs = useRef({});
  const labs = useRef({});
  const uni = useMemo(() => Object.fromEntries(IDS.map((id) => [id, { uColor: { value: new THREE.Color() }, uIntensity: { value: 0.4 }, uFill: { value: 0.02 } }])), []);
  useEffect(() => { uni.self.uColor.value.set(self.color); uni.other.uColor.value.set(other.color); }, [self.color, other.color, uni]);
  const tmp = useMemo(() => ({ c: new THREE.Vector3(), e: new THREE.Vector3() }), []);
  useFrame((state) => {
    const S = sim.current;
    if (!S.eng) return;
    ensureWare(S.eng);
    const t = state.clock.elapsedTime;
    relationshipCentre(t, tmp.c);
    IDS.forEach((id) => {
      const m = refs.current[id];
      if (!m) return;
      const sense = S.eng.agents[id].ware.sense;
      entityPosition(id, t, tmp.e);
      const k = 0.1 + 0.45 * Math.min(1, Math.abs(sense.gap) * 1.6);
      m.position.lerpVectors(tmp.c, tmp.e, k);
      m.position.y += (id === "self" ? 0.12 : -0.12) + Math.sin(t * 0.7 + (id === "self" ? 0 : 2)) * 0.05;
      m.scale.setScalar(R_REL * (0.55 + 0.55 * sense.overall));
      uni[id].uIntensity.value = 0.25 + 0.35 * S.exists;
      const l = labs.current[id];
      if (l) { l.position.copy(m.position); l.position.y += R_REL * (0.55 + 0.55 * sense.overall) + 0.12; }
    });
  });
  return (
    <group>
      {IDS.map((id) => (
        <group key={id}>
          <mesh ref={(el) => (refs.current[id] = el)} renderOrder={1} {...hov(INFO.sensed)}>
            <sphereGeometry args={[1, 40, 40]} />
            <shaderMaterial uniforms={uni[id]} vertexShader={haloVertex} fragmentShader={shellFragment} transparent depthWrite={false} />
          </mesh>
          <group ref={(el) => (labs.current[id] = el)}>
            <Label text={`as ${nameOf(id)} senses it`} height={0.09} color={id === "self" ? self.color : other.color} />
          </group>
        </group>
      ))}
    </group>
  );
}

const STRAND_POINTS = 120;
const BEADS = 40;
function Symphysis({ self, other, sim }) {
  const beads = useRef();
  const live = useRef({ twist: 0 });
  const tmp = useMemo(() => ({
    a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), p: new THREE.Vector3(), q: new THREE.Vector3(),
    tan: new THREE.Vector3(), n1: new THREE.Vector3(), n2: new THREE.Vector3(), dummy: new THREE.Object3D(),
    colA: new THREE.Color(), colB: new THREE.Color(), mix: new THREE.Color(), white: new THREE.Color("#ffffff"),
  }), []);
  const strands = useMemo(() => [0, 1].map(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(STRAND_POINTS * 3), 3));
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    l.frustumCulled = false;
    l.raycast = () => null;
    return l;
  }), []);
  useEffect(() => () => strands.forEach((l) => { l.geometry.dispose(); l.material.dispose(); }), [strands]);
  useEffect(() => {
    strands[0].material.color.set(self.color);
    strands[1].material.color.set(other.color);
  }, [self.color, other.color, strands]);

  useFrame((state, delta) => {
    const S = sim.current;
    const t = state.clock.elapsedTime;
    const ex = S.exists;
    const release = S.life.phase === "ended" ? 1 : S.life.phase === "ending" ? S.life.ending : 0;
    entityPosition("self", t, tmp.a).y -= R_ENT * 0.965;
    entityPosition("other", t, tmp.b).y -= R_ENT * 0.965;
    const Sy = S.symphysis;
    const stretch = S.stretch;
    live.current.twist += delta * (0.25 + 0.6 * Sy);
    tmp.c.lerpVectors(tmp.a, tmp.b, 0.5);
    tmp.c.y -= 1.55 - 0.4 * stretch;
    tmp.c.z += 0.3;
    const turns = 2.5 + 8 * Sy;
    const radius = (0.05 + 0.18 * Sy) * (1 - 0.55 * stretch);
    const beadBase = (0.016 + 0.045 * Sy) * (1 - 0.4 * stretch) * (1 + 0.6 * S.flash);
    tmp.colA.set(self.color);
    tmp.colB.set(other.color);
    let bead = 0;
    for (let k = 0; k < 2; k++) {
      const arr = strands[k].geometry.attributes.position.array;
      for (let i = 0; i < STRAND_POINTS; i++) {
        const u = i / (STRAND_POINTS - 1);
        const v = 1 - u;
        tmp.p.set(0, 0, 0).addScaledVector(tmp.a, v * v).addScaledVector(tmp.c, 2 * v * u).addScaledVector(tmp.b, u * u);
        tmp.tan.set(0, 0, 0).addScaledVector(tmp.c, 2 * v).addScaledVector(tmp.a, -2 * v).addScaledVector(tmp.b, 2 * u).addScaledVector(tmp.c, -2 * u).normalize();
        tmp.n1.set(0, 0, 1).cross(tmp.tan).normalize();
        tmp.n2.crossVectors(tmp.tan, tmp.n1);
        const taper = Math.pow(Math.sin(Math.PI * u), 0.6);
        const ang = u * turns * Math.PI * 2 + live.current.twist + k * Math.PI;
        tmp.q.copy(tmp.p).addScaledVector(tmp.n1, Math.cos(ang) * radius * taper).addScaledVector(tmp.n2, Math.sin(ang) * radius * taper);
        if (release > 0) {
          const mid = Math.sin(Math.PI * u);
          tmp.q.lerp(u < 0.5 ? tmp.a : tmp.b, release * mid * 0.55);
          tmp.q.y -= release * 1.6 * mid * mid;
        }
        arr[i * 3] = tmp.q.x; arr[i * 3 + 1] = tmp.q.y; arr[i * 3 + 2] = tmp.q.z;
        if (i % 3 === 1 && bead < BEADS * 2 && beads.current) {
          const bud = 1 + 1.4 * Sy * Math.pow(0.5 + 0.5 * Math.sin(u * 37 + k * 2), 6);
          tmp.dummy.position.copy(tmp.q);
          tmp.dummy.scale.setScalar(beadBase * bud * (0.35 + 0.65 * taper) * ex);
          tmp.dummy.updateMatrix();
          beads.current.setMatrixAt(bead, tmp.dummy.matrix);
          if (k === 0) tmp.mix.copy(tmp.colA).lerp(tmp.colB, u * Sy * 0.6);
          else tmp.mix.copy(tmp.colB).lerp(tmp.colA, v * Sy * 0.6);
          tmp.mix.lerp(tmp.white, 0.5 * S.flash);
          beads.current.setColorAt(bead, tmp.mix);
          bead++;
        }
      }
      strands[k].geometry.attributes.position.needsUpdate = true;
      strands[k].material.opacity = ((0.25 + 0.65 * Sy) * (1 - 0.3 * stretch) + 0.4 * S.flash) * ex;
      strands[k].visible = ex > 0.01;
    }
    if (beads.current) {
      beads.current.instanceMatrix.needsUpdate = true;
      if (beads.current.instanceColor) beads.current.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group>
      <primitive object={strands[0]} />
      <primitive object={strands[1]} />
      <instancedMesh ref={beads} args={[undefined, undefined, BEADS * 2]} frustumCulled={false} raycast={() => null}>
        <sphereGeometry args={[1, 10, 10]} />
        <meshBasicMaterial toneMapped={false} transparent opacity={0.9} depthWrite={false} />
      </instancedMesh>
    </group>
  );
}

/* Commitment and Contribution tokens: EoS → the Relationship's E (deposit) → the other's EoS */
const MAX_TOKENS = 24;
function CommitmentFlow({ source, target, field, lane, sim, ledger }) {
  const mesh = useRef();
  const tokens = useMemo(() => Array.from({ length: MAX_TOKENS }, () => ({ active: false, s: 0, dwell: 0, spin: Math.random() * 6 })), []);
  const timer = useRef(0.6);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), hub: new THREE.Vector3() }), []);
  const st = useRef({ c: 0, field: 0 });
  st.current.c = (source.values.commitment + source.values.contribution) / 200;
  st.current.field = field;
  useEffect(() => {
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    for (let i = 0; i < MAX_TOKENS; i++) mesh.current.setMatrixAt(i, dummy.matrix);
    mesh.current.instanceMatrix.needsUpdate = true;
  }, [dummy]);

  useFrame((frame, delta) => {
    const S = sim.current;
    const t = frame.clock.elapsedTime;
    const { c } = st.current;
    const f = 0.2 + 0.8 * st.current.field;
    eosPoint(source.id, t, tmp.a);
    eosPoint(target.id, t, tmp.b);
    relationshipCentre(t, tmp.hub);
    const canInvest = S.exists > 0.3 && S.life.phase === "living";
    timer.current += delta * (!canInvest || c < 0.03 ? 0 : 0.12 + c * c * 1.6 * f);
    if (timer.current >= 1) {
      timer.current -= 1;
      const free = tokens.find((k) => !k.active);
      if (free) Object.assign(free, { active: true, s: 0, dwell: 0 });
    }
    const speed = 0.35 + 0.3 * f;
    const base = 0.05 + 0.06 * c;
    tokens.forEach((k, i) => {
      if (!k.active) {
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        mesh.current.setMatrixAt(i, dummy.matrix);
        return;
      }
      if (k.dwell > 0) k.dwell -= delta;
      else {
        const prev = k.s;
        k.s += delta * speed;
        if (prev < 1 && k.s >= 1) {
          k.s = 1;
          k.dwell = 0.4;
          S.pulse.between += 0.2 + 0.4 * c;
          ledger.current[source.id].deposited += 1;
        }
        if (k.s >= 2) {
          k.active = false;
          S.pulse[target.id] += 0.5;
          ledger.current[source.id].received += 1;
          S.hungers[target.id].recognition = Math.min(1, S.hungers[target.id].recognition + 0.03);
        }
      }
      const seg = k.s <= 1 ? k.s : k.s - 1;
      if (k.s <= 1) dummy.position.lerpVectors(tmp.a, tmp.hub, seg);
      else dummy.position.lerpVectors(tmp.hub, tmp.b, seg);
      dummy.position.z += lane * Math.sin(Math.PI * seg);
      dummy.position.y -= 0.25 * Math.sin(Math.PI * seg);
      const edge = clamp(Math.min(k.s / 0.15, (2 - k.s) / 0.15), 0, 1);
      k.spin += delta * 2.2;
      dummy.rotation.set(k.spin * 0.6, k.spin, 0);
      dummy.scale.setScalar(base * edge * (k.s > 1 ? 0.6 : 1) * (k.dwell > 0 ? 1.35 : 1));
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, MAX_TOKENS]} frustumCulled={false} raycast={() => null} renderOrder={4}>
      <octahedronGeometry args={[1, 0]} />
      <meshBasicMaterial color={source.color} toneMapped={false} />
    </instancedMesh>
  );
}

/* ------------------------------------------------------------------ */
/* 3D: element catalogues as hexagons                                   */
/* ------------------------------------------------------------------ */

const HEX_R = 0.3;
const hexGeo = new THREE.CylinderGeometry(HEX_R, HEX_R, 0.07, 6).rotateX(Math.PI / 2);
const hexEdges = new THREE.EdgesGeometry(hexGeo);

function Hexagon({ item, position, negative, getLevel, info, accent = "#f5efe2", dot }) {
  const fill = useRef();
  const edge = useRef();
  useFrame(() => {
    const lv = clamp(getLevel(item), 0, 1);
    if (fill.current) fill.current.emissiveIntensity = negative ? 0.05 + 1.1 * lv : 0.04 + 0.5 * lv;
    if (edge.current) edge.current.opacity = 0.25 + 0.75 * lv;
  });
  return (
    <group position={position}>
      <mesh geometry={hexGeo} {...hov(info)}>
        <meshStandardMaterial ref={fill} color={negative ? "#0a0b0e" : "#1d2128"} emissive={negative ? "#f87171" : accent} emissiveIntensity={0.2} roughness={0.5} />
      </mesh>
      <lineSegments geometry={hexEdges} raycast={() => null}>
        <lineBasicMaterial ref={edge} color={negative ? "#f87171" : accent} transparent opacity={0.6} toneMapped={false} />
      </lineSegments>
      <Label text={item.code} position={[0, 0.02, 0.06]} height={0.13} color="#ffffff" weight={800} always />
      <Label text={String(item.n)} position={[HEX_R * 0.78, HEX_R * 0.62, 0.06]} height={0.07} color="#9aa0a8" />
      {dot && (
        <mesh position={[-HEX_R * 0.74, HEX_R * 0.6, 0.06]} raycast={() => null}>
          <circleGeometry args={[0.04, 16]} />
          <meshBasicMaterial color={dot} toneMapped={false} />
        </mesh>
      )}
      <Label text={item.name} position={[0, -HEX_R * 1.25, 0.05]} height={0.075} color="#cbd0d8" />
    </group>
  );
}

const RRE_INFO = Object.fromEntries(RRE.map((r) => [r.key, mk(`${r.name} (${r.code})`, `Reciprocal Relational Element ${r.n} · ${r.pol > 0 ? "positive" : "negative"} · ${r.n % 2 ? `odd: a policy (Intention out), pairs with ${RRE[r.n].name} ${r.n + 1}` : `even: an outcome (Perception in), pairs with ${RRE[r.n - 2].name} ${r.n - 1}`}`,
  (() => {
    const h = ELEMENT_HEALTH[r.n];
    const sg = (v) => (v > 0.15 ? "+" : v < -0.15 ? "−" : "·");
    return `Sounds like: “${EV[r.n].said[0]}” Lands as: ${EV[r.n].land.emotions.join(" → ").toLowerCase()}. Five Elements: ${PHASES[ELEMENT_PHASE[r.n][0]].name}. ${ELEMENT_PHASE[r.n][1]} ${r.pol > 0 ? `Supports: ${h.supports} ` : ""}Overdone or in shadow: ${h.excess} Received: mind ${sg(h.R.mind)} mood ${sg(h.R.mood)} body ${sg(h.R.soma)} energy ${sg(h.R.energy)}. ${h.aligns.length ? `Aligns with ${h.aligns.map((n) => RRE[n - 1].name).join(", ")}. ` : ""}Conflicts with ${h.conflicts.map((n) => RRE[n - 1].name).join(", ")}.${h.antidote ? ` Antidote: ${h.antidote.map((n) => RRE[n - 1].name).join(" and ")}.` : ""}`;
  })(),
  (S) => `co-created ${pct(S.levels.rre[r.key] || 0)}`)]));
const HUNGER_INFO = Object.fromEntries(HUNGERS.map((h) => [h.key, mk(`${h.name} (${h.code})`, `Hunger Element ${h.n} · Social, Biological and Psychological Hungers`,
  `Fed by the Relationship, its elements and events. Unmet hungers add stress. Also orbits each cell as a small light. Five Elements: ${PHASES[HUNGER_PHASE[h.key]].name}; when unmet it drains that phase's Qi.`,
  (S) => `Self/Us ${pct(S.hungers.self[h.key])} · Other(s) ${pct(S.hungers.other[h.key])}`)]));
const DISCOMFORT_INFO = Object.fromEntries(DISCOMFORT.map((d) => [d.name, mk(`${d.name} (${d.code})`, `Discomfort Response ${d.n}`,
  `Lights when the Discomfort node (D) of Self/Us or Other(s) answers a negative event with this response. Five Elements: ${PHASES[DISCOMFORT_PHASE[d.name]].name} out of balance.`,
  (S) => (S.discomfortWho[d.name] ? `Last used by ${S.discomfortWho[d.name]}` : "Not used yet"))]));

/** Active alignments (gold) and conflicts (red) drawn between their elements on the C-Matrix. */
function PairLinks({ sim, pos }) {
  const MAX = 8;
  const lines = useMemo(() => Array.from({ length: MAX }, () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(30 * 3), 3));
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: "#fcd34d", transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    l.frustumCulled = false; l.raycast = () => null; l.renderOrder = 20;
    return l;
  }), []);
  useEffect(() => () => lines.forEach((l) => { l.geometry.dispose(); l.material.dispose(); }), [lines]);
  useFrame((state) => {
    const D = sim.current.eng;
    const act = D && D.health ? [...D.health.active.syn.map((x) => ({ ...x, syn: true })), ...D.health.active.con.map((x) => ({ ...x, syn: false }))] : [];
    lines.forEach((l, k) => {
      const a = act[k];
      if (!a) { l.visible = false; return; }
      const p0 = pos(a.pair[0] - 1), p1 = pos(a.pair[1] - 1);
      const arr = l.geometry.attributes.position.array;
      for (let i = 0; i < 30; i++) {
        const u = i / 29;
        arr[i * 3] = p0[0] + (p1[0] - p0[0]) * u;
        arr[i * 3 + 1] = p0[1] + (p1[1] - p0[1]) * u + Math.sin(Math.PI * u) * (a.syn ? 0.5 : -0.5) + (a.syn ? 0.35 : -0.35);
        arr[i * 3 + 2] = -0.5;
      }
      l.geometry.attributes.position.needsUpdate = true;
      l.material.color.set(a.syn ? "#fcd34d" : "#f87171");
      l.material.opacity = 0.55 + 0.35 * Math.sin(state.clock.elapsedTime * 3 + k);
      l.visible = true;
    });
  });
  return <group>{lines.map((l, i) => <primitive key={i} object={l} />)}</group>;
}

function Catalogues({ sim, part = "all" }) {
  const show = (k) => part === "all" || part === k;
  const levelRre = useCallback((r) => Math.max(sim.current.levels.rre[r.key] ?? 0, sim.current.cFlash[r.key] ?? 0), [sim]);
  const levelHunger = useCallback((h) => sim.current.levels.hunger[h.key] ?? 0, [sim]);
  const levelDisc = useCallback((d) => sim.current.discomfortGlow[d.name] ?? 0, [sim]);
  const step = 0.66;
  const rrePos = (i) => [(Math.floor(i / 2) - 7) * step * 1.05, i % 2 === 0 ? 6.0 : 5.25, -0.6];
  const hunPos = (i) => [(i - (HUNGERS.length - 1) / 2) * step, i % 2 === 0 ? -5.35 : -4.82, -0.6];
  const disPos = (i) => [(i - (DISCOMFORT.length - 1) / 2) * step, i % 2 === 0 ? -7.08 : -6.55, -0.6];
  return (
    <group>
      {show("cmatrix") && (
        <group>
          <Label text="Reciprocal Relational Elements · C-Matrix" position={[0, 6.62, -0.6]} height={0.17} color="#e8e9ee" weight={700} always />
          <Label text="odd · policy · Intention (out)" position={[5.95, 6.0, -0.6]} height={0.1} color="#9aa0a8" always />
          <Label text="even · outcome · Perception (in)" position={[6.05, 5.25, -0.6]} height={0.1} color="#9aa0a8" always />
          {RRE.map((r, i) => <Hexagon key={r.key} item={r} position={rrePos(i)} negative={r.pol < 0} getLevel={levelRre} info={RRE_INFO[r.key]} dot={PHASES[ELEMENT_PHASE[r.n][0]].color} />)}
          <PairLinks sim={sim} pos={rrePos} />
        </group>
      )}
      {show("hungers") && (
        <group>
          <Label text="Social, Biological and Psychological Hungers" position={[0, -4.3, -0.6]} height={0.15} color="#e8e9ee" weight={700} always />
          {HUNGERS.map((h, i) => <Hexagon key={h.key} item={h} position={hunPos(i)} getLevel={levelHunger} info={HUNGER_INFO[h.key]} accent={h.color} dot={PHASES[HUNGER_PHASE[h.key]].color} />)}
        </group>
      )}
      {show("discomfort") && (
        <group>
          <Label text="Social, Biological and Psychological Discomfort Responses" position={[0, -6.0, -0.6]} height={0.15} color="#e8e9ee" weight={700} always />
          {DISCOMFORT.map((d, i) => <Hexagon key={d.code} item={d} position={disPos(i)} negative getLevel={levelDisc} info={DISCOMFORT_INFO[d.name]} dot={PHASES[DISCOMFORT_PHASE[d.name]].color} />)}
        </group>
      )}
    </group>
  );
}

/* Frame (G01) and Environment (E2) */
function roundedRect(w, h, r, n = 12) {
  const pts = [];
  const corner = (cx, cy, a0) => {
    for (let i = 0; i <= n; i++) {
      const a = a0 + (i / n) * (Math.PI / 2);
      pts.push(new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0));
    }
  };
  corner(w / 2 - r, h / 2 - r, 0);
  corner(-w / 2 + r, h / 2 - r, Math.PI / 2);
  corner(-w / 2 + r, -h / 2 + r, Math.PI);
  corner(w / 2 - r, -h / 2 + r, (3 * Math.PI) / 2);
  pts.push(pts[0].clone());
  return pts;
}
function Frame() {
  const lines = useMemo(() => [[24.2, 14.8, 0.9, true, 0.22], [23.9, 14.5, 0.8, false, 0.4], [23.6, 14.2, 0.7, true, 0.22]].map(([w, h, r, dashed, op]) => {
    const g = new THREE.BufferGeometry().setFromPoints(roundedRect(w, h, r));
    const mat = dashed
      ? new THREE.LineDashedMaterial({ color: "#9aa0a8", dashSize: 0.18, gapSize: 0.12, transparent: true, opacity: op, toneMapped: false })
      : new THREE.LineBasicMaterial({ color: "#9aa0a8", transparent: true, opacity: op, toneMapped: false });
    const l = new THREE.Line(g, mat);
    if (dashed) l.computeLineDistances();
    l.raycast = () => null;
    return l;
  }), []);
  const capsule = useMemo(() => {
    const g = new THREE.BufferGeometry().setFromPoints(roundedRect(0.62, 7.4, 0.3));
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: "#cbd0d8", transparent: true, opacity: 0.6, toneMapped: false }));
    l.raycast = () => null;
    return l;
  }, []);
  return (
    <group position={[0, -0.5, -1.8]}>
      {lines.map((l, i) => <primitive key={i} object={l} />)}
      <group position={[-11.25, 0.4, 0]}>
        <primitive object={capsule} />
        <mesh {...hov(INFO.env)}>
          <planeGeometry args={[0.62, 7.4]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.03} depthWrite={false} />
        </mesh>
        <Label text="E2" position={[0, 3.35, 0.05]} height={0.2} color="#ffffff" weight={800} always />
        <Label text="Environments: Physical and Cultural" position={[0, 0, 0.05]} height={0.2} color="#e8e9ee" rotation={Math.PI / 2} always />
      </group>
      <Label text="© Copyright 2026 Andrew Boyton" position={[9.6, -6.9, 0.05]} height={0.14} color="#9aa0a8" always />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* 3D: events in time                                                  */
/* ------------------------------------------------------------------ */

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitEdges = new THREE.EdgesGeometry(unitBox);
function EventCube({ groupRef, label, color }) {
  const { tex, aspect } = useMemo(() => textTexture(label, { color: "#ffffff", weight: 800, size: 64, glow: color }), [label, color]);
  return (
    <group ref={groupRef}>
      <mesh geometry={unitBox} raycast={() => null} renderOrder={6}>
        <meshPhysicalMaterial color={color} emissive={color} emissiveIntensity={0.35} roughness={0.15} clearcoat={1} transparent opacity={0.32} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <lineSegments geometry={unitEdges} raycast={() => null} renderOrder={7}>
        <lineBasicMaterial color={color} transparent opacity={0.95} toneMapped={false} />
      </lineSegments>
      <sprite scale={[0.8, 0.8 / aspect, 1]} renderOrder={8} raycast={() => null}>
        <spriteMaterial map={tex} transparent depthWrite={false} depthTest={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

/**
 * EV1: from the Relationship's E, S travels to each Experience of Self; the stimulus is processed
 * along the spine to Identity and back; R returns to E.
 * EV2: from the top Event box, S travels to the boundary; processing; R returns to the top E.
 */
function EventVisual({ event, self, other, sim }) {
  const ents = { self, other };
  const color = VALENCE_COLOR[event.valence];
  const fired = useRef({});
  const cube = useRef();
  const wave = useRef();
  const pulses = useRef({});
  const proc = useRef({});
  const orbs = useRef({});
  const chips = useRef({});
  const chipText = useRef({});
  const tmp = useMemo(() => ({ src: new THREE.Vector3(), end: new THREE.Vector3(), id: new THREE.Vector3(), mix: new THREE.Color(), warn: new THREE.Color("#f87171") }), []);

  useFrame((state) => {
    const S = sim.current;
    const t = state.clock.elapsedTime;
    const age = nowSec() - event.t0;
    if (event.type === "EV1") relationshipCentre(t, tmp.src);
    else topEventPoint(t, tmp.src);
    const endT = Math.max(...event.targets.map((id) => event.responses[id].arrive)) + 0.8;
    if (cube.current) {
      cube.current.position.copy(tmp.src);
      cube.current.position.y += event.type === "EV1" ? 0.62 : 0.5;
      const s = clamp(age / 0.3, 0, 1) * (1 - clamp((age - endT) / 0.6, 0, 1));
      cube.current.scale.setScalar(Math.max(0.001, s * (0.42 + 0.15 * event.intensity)));
      cube.current.rotation.set(age * 0.45, age * 0.75, 0);
    }
    if (wave.current) {
      const k = clamp(age / 1.0, 0, 1.4);
      wave.current.position.copy(tmp.src);
      wave.current.quaternion.copy(state.camera.quaternion);
      wave.current.scale.setScalar(0.3 + 2.6 * k);
      wave.current.material.opacity = clamp(1 - k / 1.4, 0, 1) * (0.5 + 0.5 * event.intensity);
    }
    if (!fired.current.origin && age > 0) {
      fired.current.origin = true;
      if (event.type === "EV1") S.pulse.between += 0.8 * event.intensity;
    }

    event.targets.forEach((id) => {
      const r = event.responses[id];
      const dir = DIR[id];
      if (event.type === "EV1") eosPoint(id, t, tmp.end);
      else { boundaryTop(id, t, tmp.end); tmp.end.x += dir * 0.55; }
      entityPosition(id, t, tmp.id);
      // S: stimulus travelling to the entity
      const p = pulses.current[id];
      if (p) {
        const k = age / r.reach;
        p.visible = k >= 0 && k <= 1;
        if (p.visible) {
          p.position.lerpVectors(tmp.src, tmp.end, k);
          p.position.y += Math.sin(Math.PI * k) * 0.35;
          p.scale.setScalar(0.07 + 0.05 * event.intensity);
        }
      }
      if (!fired.current[`reach-${id}`] && age >= r.reach) {
        fired.current[`reach-${id}`] = true;
        S.pulse[id] += 0.8;
        S.lastStim[id] = S.t;
        S.eventLoad[id] = Math.min(1.5, S.eventLoad[id] + 0.5);
        if (event.type === "EV2") { S.anat[id].ext += 1; S.topFlash[id] = 1; }
        else S.anat[id].int += 1;
        if (!r.steady) S.shake[id] += 0.6 + event.intensity;
        const envMean = (S.env.physical + S.env.cultural) / 2;
        if (event.valence < 0) S.stress[id] = Math.min(1.5, S.stress[id] + event.intensity * (r.steady ? 0.35 : 0.6) * (1 - 0.4 * S.resilience) * (1.3 - 0.6 * envMean));
        else S.stress[id] = Math.max(0, S.stress[id] - 0.15 * event.intensity);
        S.hungers[id].incident = Math.min(1, S.hungers[id].incident + 0.3 * event.intensity);
        S.hungers[id].stimulus = Math.min(1, S.hungers[id].stimulus + 0.1 * event.intensity);
      }
      // Processing along the spine: entry point → Identity → entry point
      const pr = proc.current[id];
      if (pr) {
        const k = (age - r.reach) / (r.respond - r.reach);
        pr.visible = k >= 0 && k <= 1;
        if (pr.visible) {
          const inward = k < 0.5 ? k * 2 : (1 - k) * 2;
          pr.position.lerpVectors(tmp.end, tmp.id, inward);
          pr.scale.setScalar(0.06 + 0.04 * Math.sin(k * Math.PI));
          pr.material.color.set(r.mode === "Th" ? "#a7f3d0" : r.mode === "Em" ? "#fdba74" : "#f87171");
        }
      }
      if (!fired.current[`respond-${id}`] && age >= r.respond) {
        fired.current[`respond-${id}`] = true;
        S.mode[id] = r.mode;
        if (r.discomfort) {
          const nm = r.discomfort.name;
          S.discomfortGlow[nm] = 1;
          S.discomfortWho[nm] = nameOf(id);
          S.anat[id].discomfort = nm;
          if (nm === "Distance") autonomy.push[id] = Math.max(autonomy.push[id] || 0, 0.9 + 0.4 * event.intensity);
          if (nm === "Dissociation") S.dissocUntil[id] = S.t + 8;
        }
      }
      // R: response travelling back to the source
      const orb = orbs.current[id];
      if (orb) {
        const k = (age - r.respond) / (r.arrive - r.respond);
        orb.visible = k >= 0 && k <= 1;
        if (orb.visible) {
          orb.position.lerpVectors(tmp.end, tmp.src, k);
          orb.position.y -= Math.sin(Math.PI * k) * 0.35;
          if (!r.steady) {
            orb.position.x += (Math.random() - 0.5) * 0.2;
            orb.position.y += (Math.random() - 0.5) * 0.2;
          }
          const flicker = r.steady ? 1 : 0.55 + 0.45 * Math.random();
          orb.scale.setScalar((0.09 + 0.07 * event.intensity) * flicker * (r.regressed ? 1.8 : 1));
          tmp.mix.set(ents[id].color);
          if (!r.steady) tmp.mix.lerp(tmp.warn, 0.55);
          orb.material.color.copy(tmp.mix);
        }
      }
      if (!fired.current[`arrive-${id}`] && age >= r.arrive) {
        fired.current[`arrive-${id}`] = true;
        if (event.type === "EV1") {
          S.pulse.between += (event.valence > 0 ? 0.7 : 0.35) * (r.steady ? 1 : 0.5) * S.exists;
          S.sharedMemory += 0.5;
        } else S.topFlash[id] = 1;
        if (S.exists > 0.2) {
          if (event.valence < 0 && !r.steady) S.symphysis = clamp(S.symphysis - 0.04 * event.intensity, 0, 1);
          else if (event.valence > 0 && r.steady) S.symphysis = clamp(S.symphysis + 0.02 * event.intensity, 0, 1);
          const pd = event.predictions[id];
          if (pd) S.uncertainty[pd.observer] = clamp(S.uncertainty[pd.observer] + (pd.correct ? -0.12 * pd.conf - 0.03 : 0.15), 0, 1);
        }
        S.obs[id].total += 1;
        if (r.steady) { S.obs[id].steady += 1; S.regulated += 1; } else S.reactive += 1;
        if (event.valence < 0 && !r.steady) startRupture(S, S.t, `${event.type}: ${r.kind} by ${nameOf(id)}`, event.intensity);
      }
      // Status chip over the entity
      const ch = chips.current[id];
      const tx = chipText.current[id];
      if (ch && tx) {
        ch.position.copy(tmp.id);
        ch.position.y += R_ENT * 1.28;
        let text = "";
        if (age >= r.reach && age < r.respond) text = `${event.type} · S received · processing`;
        else if (age >= r.respond && age < r.arrive + 1.6) text = `${event.type} · R: ${r.kind}`;
        if (tx.textContent !== text) {
          tx.textContent = text;
          tx.style.opacity = text ? "1" : "0";
        }
      }
    });
  });

  return (
    <group>
      <EventCube groupRef={cube} label={event.label || event.type} color={color} />
      {event.type === "EV1" && (
        <mesh ref={wave} raycast={() => null}>
          <torusGeometry args={[1, 0.018, 8, 96]} />
          <meshBasicMaterial color={color} transparent opacity={0.8} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
      {event.targets.map((id) => (
        <group key={id}>
          <mesh ref={(el) => (pulses.current[id] = el)} visible={false} raycast={() => null}>
            <sphereGeometry args={[1, 14, 14]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
          <mesh ref={(el) => (proc.current[id] = el)} visible={false} raycast={() => null} renderOrder={13}>
            <sphereGeometry args={[1, 12, 12]} />
            <meshBasicMaterial color="#ffffff" depthTest={false} toneMapped={false} />
          </mesh>
          <mesh ref={(el) => (orbs.current[id] = el)} visible={false} raycast={() => null}>
            <sphereGeometry args={[1, 14, 14]} />
            <meshBasicMaterial color={ents[id].color} toneMapped={false} />
          </mesh>
          <group ref={(el) => (chips.current[id] = el)}>
            <Html center distanceFactor={11} style={{ pointerEvents: "none" }}>
              <div ref={(el) => (chipText.current[id] = el)} style={{ ...styles.glass, padding: "4px 10px", borderRadius: 999, fontSize: 11, whiteSpace: "nowrap", opacity: 0, transition: "opacity 0.25s ease", borderColor: color }} />
            </Html>
          </group>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Camera focus                                                        */
/* ------------------------------------------------------------------ */

const FOCI = {
  whole: { pos: [0, 0.2, 19.5], target: [0, -0.4, 0], label: "Whole model" },
  self: { pos: [-3.45, 0.3, 6.6], target: [-3.45, 0, 0], label: "Self/Us" },
  relationship: { pos: [0, 0.2, 6.2], target: [0, 0, 0], label: "Relationship" },
  other: { pos: [3.45, 0.3, 6.6], target: [3.45, 0, 0], label: "Other(s)" },
  rre: { pos: [0, 5.6, 11.5], target: [0, 5.6, -0.6], label: "Reciprocal elements" },
  lower: { pos: [0, -5.8, 11.5], target: [0, -5.8, -0.6], label: "Hungers and discomfort" },
};
function CameraRig({ focus, controls, nonce }) {
  const { camera } = useThree();
  const active = useRef(false);
  const goal = useRef({ pos: new THREE.Vector3(), target: new THREE.Vector3() });
  useEffect(() => {
    const f = FOCI[focus];
    if (!f || nonce === 0) return;
    goal.current.pos.set(...f.pos);
    goal.current.target.set(...f.target);
    active.current = true;
  }, [focus, nonce]);
  useFrame((_, delta) => {
    if (!active.current || !controls.current) return;
    camera.position.lerp(goal.current.pos, 1 - Math.exp(-3.5 * delta));
    controls.current.target.lerp(goal.current.target, 1 - Math.exp(-3.5 * delta));
    controls.current.update();
    if (camera.position.distanceTo(goal.current.pos) < 0.02) active.current = false;
  });
  useEffect(() => {
    const c = controls.current;
    if (!c) return undefined;
    const stop = () => (active.current = false);
    c.addEventListener("start", stop);
    return () => c.removeEventListener("start", stop);
  }, [controls]);
  return null;
}

/* ------------------------------------------------------------------ */
/* Rules of Relationship                                               */
/* ------------------------------------------------------------------ */

const RULES = [
  { n: 1, title: "Mutual Awareness", text: "A relationship exists only when Self is aware of Other, and Other is aware of Self.",
    model: "The Relationship, its S and R arcs, Commitment tokens and Symphysis exist only while both Awareness values are above about 15. Lower either to watch the Relationship disappear." },
  { n: 2, title: "The Relationship Exists", text: "A relationship between Self and Other exists as a phenomenological construct. It cannot be touched, yet it touches those within it and those who observe it.",
    model: "The Relationship cannot be selected or edited; hover it to see. Touch ripples spread from it across the In-Between to Self/Us and Other(s), and turn to face you, the observer." },
  { n: 3, title: "The Relationship Is a Living Thing", text: "A relationship is a living entity that emerges between Self and Other, with its own needs, patterns, strengths, and vulnerabilities.",
    model: "As in the drawing's faded overlay, the Relationship carries its own anatomy: Memory, Identity, Processor, State, the four V's, Vulnerability, Value, Vitality and its own Physis. The Relationship tab reads out its needs, strengths, vulnerabilities and patterns." },
  { n: 4, title: "All Relationships End", text: "All relationships end.",
    model: "End it from the Relationship tab, or it ends when mutual Awareness is lost for 15 seconds or vitality fades for 30. Symphysis parts and the Relationship dissolves; Self/Us, Other(s) and the In-Between remain, and the light of its worth stays." },
  { n: 5, title: "Symphysis", text: "A healthy relationship enables Self, Other, and the Relationship to grow together with connected autonomy, preserving both connection and distinction.",
    model: "Strands between the Essences grow, and the Self and Other(s) circles inside the Relationship overlap more, as it thrives and with each return. Connected autonomy widens and narrows the In-Between. With no autonomy, distinction is at risk." },
  { n: 6, title: "Alignment", text: "Healthy relationships require sufficient alignment between Self and Other to maintain shared reality, direction, health, balance, and sustainability.",
    model: "Alignment compares the four V's radiating from each Vitality: Values, Vision, Victory and Vocabulary. Misalignment unsettles the Relationship and weakens it; 12 seconds of strong misalignment causes a rupture." },
  { n: 7, title: "Reciprocity", text: "Healthy relationships depend upon reciprocity. While contributions need not be equal, they must be sufficiently mutual to maintain the health, balance, and sustainability of the relationship.",
    model: "Contribution is each side's level across the 24 positive Reciprocal Relational Elements. The smaller must be at least half the larger, and at least 20." },
  { n: 8, title: "Mutual Responsibility", text: "A relationship requires Self and Other to take responsibility for their actions, impact, contribution, and the relationship itself.",
    model: "Responsibility comes from Awareness, Commitment, Candour and relationship with self. Repair after rupture waits until both have taken responsibility; you can prompt either side." },
  { n: 9, title: "Mutual Influence", text: "Healthy relationships influence both Self and Other. Each grows and changes through the relationship.",
    model: "While the Relationship is healthy, each side's positive elements and four V's slowly grow, partly towards the other's strengths. The inspector shows the growth." },
  { n: 10, title: "Rupture, Repair, Recovery, and Reconciliation for Resilience", text: "Relationships experience rupture. Healthy relationships recognise, repair, recover, and learn from rupture, building resilience through the process.",
    model: "A Discomfort Response or regression to a negative event, or lasting misalignment, cracks the Relationship. Recognise → Repair → Recover → Reconcile; each cycle leaves a gold seam and builds resilience. In the Simulate tab, Contemplation 13, Curiousity 17 and Contracting 3 together reset homeostasis." },
  { n: 11, title: "Reducing Uncertainty", text: "The human brain is a prediction engine. In relationships, people continuously anticipate intentions, emotions and outcomes based on incomplete information.",
    model: "Each side predicts the other's response from Memory (M). Wrong predictions widen the gap between Perception (in) and Reality, shown as haze on the S arc; right ones narrow it. In the Simulate tab this is the sensory prediction error εs, and a belief is updated only when the error is metabolised through the Vital-Base." },
  { n: 12, title: "Regression Under Stress", text: "Under stress, Self, Other, or both can regress into earlier patterns, creating a misalignment between the present stimulus and the response.",
    model: "Stress collects in D (Discomfort). Above capacity the self regresses: Victim and Viciousness light, State turns Dissociative, the Processor leads with Behaviours, and the response is out of proportion to the stimulus. In the Simulate tab: when free energy F exceeds the Vital-Base threshold θ, the signal bypasses the Vital-Base into a Discomfort Response and the Victim / Viciousness (P | A) attractors." },
  { n: 13, title: "Relationships Support Life", text: "Humans depend upon relationships for survival, regulation, growth, and development. Relationships function as a life support system for Self and Other.",
    model: "The Relationship feeds each side's Physis, the life force rising from the Essence through H | L. When the Relationship weakens or ends, Physis dips." },
  { n: 14, title: "Relationships Fulfil Psychological Hungers", text: "We form relationships as a means to satisfy core psychological hungers: stimulus hunger (for sensory input), recognition hunger (to be seen and valued), contact hunger (for physical touch), sexual hunger, structure hunger (for meaningful time), and incident hunger (for novelty). By recognising these hungers, we engage in relationships that support growth, balance, and mutual fulfillment.",
    model: "All 17 Hunger Elements of the 2026 design are live, fed by the Relationship, its elements and events, and shown as hexagons and as small lights orbiting each cell. Unmet hungers add stress." },
  { n: 15, title: "The Triadic Relationship Structure", text: "In any relationship between Self and Other, three relationships exist: Self's relationship with Self, Other's relationship with their Self, and the relationship between Self and Other. The integrity and growth of the core relationship depend on all three being acknowledged and nurtured. Thus, the sum of these three relationships is greater than their parts: one plus one plus one equals five. In this way, each individual must be whole within themselves for the relationship to thrive.",
    model: "Relationship with self is Trust self/us (Tsu) with Value, shown by the anticlockwise circulation of each boundary. When all three relationships are strong, the Relationship gains more than its parts: 1 + 1 + 1 = 5." },
  { n: 16, title: "Relationships have Inherent Worth", text: "The relationship between Self and Other has value independent of its utility, productivity, performance, or outcomes. The worth of the relationship arises from the existence of connection itself. Connection is a fundamental aspect of human being, not merely a means to an end.",
    model: "The Relationship's Value circle and the light at its heart stay steady whatever its vitality, rupture or outcome, and remain after it ends." },
  { n: 17, title: "Transition", text: "The Relationship provides Self and Other with the opportunity to transition between distinct life states and relationship states. A transition occurs when the state of Self, the state of Other, and/or the state of the Relationship changes from one condition to another. The Relationship may therefore enable, constrain, accompany, or be transformed by such change. Transition concerns movement between states, rather than the state itself.",
    model: "Self/Us and Other(s) move between Flourishing, Steady, Strained and Regressed; the Relationship between its own states. Each change ripples and is logged with the Relationship's role." },
];

const STATUS = {
  holds: { label: "Holding", color: "#86efac" },
  risk: { label: "At risk", color: "#fcd34d" },
  broken: { label: "Not met", color: "#f87171" },
  active: { label: "Active", color: "#c4b5fd" },
  ended: { label: "Ended", color: "#9ca3af" },
};

function livingProfile(S, R) {
  const els = POS.map((k) => ({ label: RRE_BY_KEY[k].name, v: R.m.co(k) }));
  const needs = els.filter((e) => e.v < 0.5).sort((a, b) => a.v - b.v).slice(0, 4).map((e) => e.label);
  const strengths = els.filter((e) => e.v >= 0.62).sort((a, b) => b.v - a.v).slice(0, 4).map((e) => e.label);
  const negs = NEG.map((k) => ({ label: RRE_BY_KEY[k].name, v: R.m.co(k) })).filter((e) => e.v >= 0.3).sort((a, b) => b.v - a.v).map((e) => e.label);
  const vulnerabilities = [];
  if (negs.length) vulnerabilities.push(`Negative elements: ${negs.join(", ")}`);
  if (R.m.trust < 0.45) vulnerabilities.push("Low trust (To)");
  if (R.align < 0.65) vulnerabilities.push("Misalignment of the four V's");
  if (!R.rec.sufficient) vulnerabilities.push("Reciprocity not sufficiently mutual");
  if (S.rupture) vulnerabilities.push("Unrepaired rupture");
  if (Math.min(R.srS, R.srO) < 0.4) vulnerabilities.push("A partner is not whole within themselves");
  if (S.regressed.self || S.regressed.other) vulnerabilities.push("Regression under stress");
  const patterns = [];
  if (S.reunions >= 2) patterns.push(`Moves apart and returns (${S.reunions} returns)`);
  if (S.repairs >= 1) patterns.push(`Repairs after rupture (${S.repairs})`);
  if (S.ruptures - S.repairs >= 2) patterns.push("Repeated unresolved rupture");
  if (S.reactive > S.regulated + 1) patterns.push("Discomfort Responses dominate");
  else if (S.regulated >= 2) patterns.push("Regulated responses to events");
  const used = DISCOMFORT.filter((d) => S.discomfortWho[d.name]).map((d) => d.name);
  if (used.length) patterns.push(`Discomfort seen: ${used.join(", ")}`);
  return { needs, strengths, vulnerabilities, patterns };
}

function ruleStatuses({ S, R, self, other, ledgerTotal }) {
  const L = S.life;
  const ended = L.phase !== "living";
  const exists = S.exists > 0.15;
  const age = (L.phase === "living" ? S.t : L.endT) - L.startT;
  const profile = livingProfile(S, R);
  const respS = responsibility(self.values), respO = responsibility(other.values);
  const growthSum = (id) => Math.round(Object.values(S.growth[id]).reduce((s, x) => s + x, 0));
  const hungerMean = (id) => mean(HUNGERS.map(({ key }) => S.hungers[id][key]));
  const lowest = (id) => HUNGERS.reduce((lo, h) => (S.hungers[id][h.key] < S.hungers[id][lo.key] ? h : lo), HUNGERS[0]);
  const fmtSigned = (n) => (n >= 0 ? `+${n}` : `${n}`);
  const last = S.transitions[0];
  const out = {};
  if (S.mutual >= 0.95) out[1] = ["holds", `Both aware · Self/Us ${self.values.awareness} · Other(s) ${other.values.awareness}`];
  else {
    const who = self.values.awareness <= other.values.awareness ? "Self/Us" : "Other(s)";
    out[1] = S.mutual > 0.05 ? ["risk", `${who}'s Awareness is fading`] : ["broken", `No relationship: ${who} is not aware`];
  }
  out[2] = exists ? ["active", `Untouchable · ${S.touches} touches felt`] : ["ended", "Nothing exists to touch"];
  out[3] = !exists ? ["ended", "Not living"] : [profile.vulnerabilities.length >= 2 ? "risk" : "holds", `Needs ${profile.needs[0] || "nothing pressing"} · Strength ${profile.strengths[0] || "none yet"}`];
  out[4] = L.phase === "living" ? ["active", `Living · age ${fmtClock(age)}`] : L.phase === "ending" ? ["risk", `Ending: ${L.cause}`] : ["ended", `Ended after ${fmtClock(age)}: ${L.cause}`];
  if (!exists) out[5] = ["ended", "No growing together without a Relationship"];
  else if (autonomy.amount < 0.08) out[5] = ["risk", `${symphysisLabel(S.symphysis)} · no autonomy: distinction at risk`];
  else out[5] = [S.symphysis >= 0.5 ? "holds" : "active", `${symphysisLabel(S.symphysis)} ${pct(S.symphysis)} · ${S.reunions} returns · In-Between ${inBetweenLabel(S).toLowerCase()}`];
  out[6] = [R.align >= 0.65 ? "holds" : R.align >= 0.45 ? "risk" : "broken", `${alignmentLabel(R.align)} · ${pct(R.align)}`];
  out[7] = [R.rec.sufficient ? "holds" : R.rec.a < 20 && R.rec.b < 20 ? "broken" : "risk", `${R.rec.label} · ${ledgerTotal} tokens invested`];
  if (S.rupture && (S.rupture.stage === "Rupture" || S.rupture.stage === "Recognise")) {
    out[8] = ["risk", `Repair waits on ${IDS.filter((id) => !S.rupture.responsible[id]).map(nameOf).join(" and ")}`];
  } else out[8] = [respS >= 0.3 && respO >= 0.3 ? "holds" : "risk", `Self/Us ${pct(respS)} · Other(s) ${pct(respO)}`];
  out[9] = [!ended && S.vitality > 0.33 ? "holds" : "active", `Grown · Self/Us ${fmtSigned(growthSum("self"))} · Other(s) ${fmtSigned(growthSum("other"))}${!ended && S.vitality <= 0.33 ? " · paused" : ""}`];
  out[10] = S.rupture ? ["risk", `Rupture · ${S.rupture.stage}`] : ["holds", `Resilience ${pct(S.resilience)} · ${S.repairs} of ${S.ruptures} repaired`];
  const uMax = Math.max(S.uncertainty.self, S.uncertainty.other);
  out[11] = [uMax < 0.4 ? "holds" : uMax < 0.65 ? "risk" : "broken", `Self/Us ${pct(S.uncertainty.self)} · Other(s) ${pct(S.uncertainty.other)}`];
  const regressed = IDS.filter((id) => S.regressed[id]).map(nameOf);
  out[12] = regressed.length ? ["broken", `${regressed.join(" and ")} regressed`] : [Math.max(S.stress.self, S.stress.other) > 0.45 ? "risk" : "holds", `Discomfort · Self/Us ${pct(S.stress.self)} · Other(s) ${pct(S.stress.other)}`];
  out[13] = [S.support > 0.35 ? "holds" : ended ? "ended" : "risk", `Relationship adds ${Math.round(S.support * 30)}% to Physis`];
  const lowS = lowest("self"), lowO = lowest("other");
  const minMean = Math.min(hungerMean("self"), hungerMean("other"));
  const anyLow = S.hungers.self[lowS.key] < 0.3 || S.hungers.other[lowO.key] < 0.3;
  out[14] = [minMean < 0.25 ? "broken" : anyLow ? "risk" : "holds", `Fed · Self/Us ${pct(hungerMean("self"))} · Other(s) ${pct(hungerMean("other"))} · hungriest: ${lowS.name}`];
  out[15] = R.emergent && exists ? ["holds", "1 + 1 + 1 = 5 · all three relationships strong"] : ["risk", `Self–Self ${pct(R.srS)} · Other–Other ${pct(R.srO)} · Between ${pct(S.vitality)}`];
  out[16] = ["active", L.phase === "ended" ? "Its worth remains after the ending" : "Inherent, independent of performance"];
  out[17] = last ? ["active", `${last.who}: ${last.from} → ${last.to}`] : ["active", "No transitions yet"];
  return { out, profile };
}

/* ------------------------------------------------------------------ */
/* HUD                                                                 */
/* ------------------------------------------------------------------ */

function Slider({ id, label, hint, value, onChange, accent = "#ffd6a5", disabled, note, compact }) {
  return (
    <label htmlFor={id} style={{ display: "block", marginBottom: compact ? 7 : 12, opacity: disabled ? 0.7 : 1 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: compact ? 11 : 12, marginBottom: compact ? 3 : 6, gap: 8 }}>
        <span style={{ minWidth: 0 }}>
          {label}
          {hint && <span style={{ opacity: 0.45, marginLeft: 6 }}>{hint}</span>}
        </span>
        <span style={{ fontVariantNumeric: "tabular-nums", opacity: 0.8, whiteSpace: "nowrap" }}>
          {note && <span style={{ color: "#fde68a", marginRight: 6 }}>{note}</span>}
          {Math.round(value)}
        </span>
      </div>
      <input id={id} className="rm-range" type="range" min={0} max={100} step={1} value={value} disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))} style={{ "--accent": accent, "--fill": `${value}%` }} />
    </label>
  );
}

function Meter({ label, sub, value, from, to, labelFn = vitalityLabel, compact }) {
  return (
    <div style={{ marginBottom: compact ? 8 : 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: compact ? 11 : 12, marginBottom: 5, gap: 8 }}>
        <span style={{ minWidth: 0 }}>
          <strong style={{ fontWeight: 600 }}>{label}</strong>
          {sub && <span style={{ opacity: 0.5, marginLeft: 6 }}>{sub}</span>}
        </span>
        <span style={{ fontVariantNumeric: "tabular-nums", opacity: 0.8, whiteSpace: "nowrap" }}>{labelFn ? `${labelFn(value)} · ` : ""}{pct(value)}</span>
      </div>
      <div style={styles.barTrack}>
        <div style={{ ...styles.barFill, width: `${clamp(value, 0, 1) * 100}%`, background: `linear-gradient(90deg, ${from}, ${to})` }} />
      </div>
    </div>
  );
}

function Chip({ status }) {
  const s = STATUS[status];
  return <span style={{ ...styles.chip, color: s.color, borderColor: `${s.color}55`, background: `${s.color}14` }}>{s.label}</span>;
}
const SectionLabel = ({ children }) => <div style={styles.sectionLabel}>{children}</div>;

/* ------------------------------------------------------------------ */
/* Simulate tab: the Active Inference engine, turn by turn              */
/* ------------------------------------------------------------------ */

function eventFromTraces(type, valence, intensity, traces, label, res = 0) {
  const travel = type === "EV1" ? 1.0 : 1.4;
  const responses = {}, predictions = {};
  traces.forEach((tr) => {
    const id = tr.actor;
    const steady = tr.route === "Vital-Base";
    const respond = travel + 0.5 + 0.6 * Math.min(tr.inference.ratio, 2);
    responses[id] = {
      kind: steady ? `Vital-Base → ${tr.response.emitted.name} ${tr.response.emitted.n}` : `${tr.defense.name} → ${tr.response.emitted.name} ${tr.response.emitted.n}`,
      steady, regressed: !!(tr.defense && tr.defense.band === 2), mode: tr.processor,
      discomfort: tr.defense ? { name: tr.defense.name, band: tr.defense.band } : null,
      reach: travel, respond, arrive: respond + 1.0,
    };
    predictions[id] = { observer: counterpart(id), predicted: tr.inference.expected >= 0 ? "a positive signal" : "a negative signal", correct: tr.inference.eps_s < 0.3, conf: 0.5 };
  });
  return { id: Math.random().toString(36).slice(2, 10), type, label, valence, intensity, target: traces.length > 1 ? "both" : traces[0].actor, targets: traces.map((t) => t.actor), responses, predictions, t0: nowSec(), res };
}

const Code = ({ n }) => (
  <span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>
    <span style={{ fontFamily: "ui-monospace, Menlo, monospace", opacity: 0.55, marginRight: 3 }}>{OP[n].code}</span>{OP[n].name} {n}
  </span>
);

function MiniBar({ label, value, color, max = 1, note }) {
  return (
    <div style={{ marginBottom: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, marginBottom: 3, gap: 8 }}>
        <span>{label}</span>
        <span style={{ opacity: 0.75, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{note ?? value.toFixed(2)}</span>
      </div>
      <div style={{ ...styles.barTrack, height: 4 }}>
        <div style={{ ...styles.barFill, width: `${clamp(value / max, 0, 1) * 100}%`, background: color }} />
      </div>
    </div>
  );
}

const gaugeOf = (s) => (s > 0.15 ? "+" : s < -0.15 ? "−" : ":");

function TraceView({ tr, onApply }) {
  const f = tr.inference, r = tr.response, st = tr.stimulus, fd = tr.field;
  const bypass = tr.route === "Bypass";
  const chips = (rows) => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
      {rows.map(([k, v]) => <span key={k} style={styles.miniChip}>{k} {v}</span>)}
    </div>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={styles.subCardTight}>
        <SectionLabel>Turn {tr.t} · {nameOf(tr.actor)} · S → R</SectionLabel>
        <div style={{ fontSize: 11, lineHeight: 1.6 }}>
          <div><strong>S</strong> from {st.source}
            {st.intended && <> · sent <Code n={st.intended.n} /></>}
            {st.perceived && st.misread && <> · perceived <Code n={st.perceived.n} /> <span style={{ color: "#fca5a5" }}>misread</span></>}
          </div>
          <div><strong>Route</strong>{" "}
            <span style={{ color: bypass ? "#f87171" : "#86efac", fontWeight: 600 }}>{bypass ? `Bypass → ${tr.defense.name} ${tr.defense.n}` : "through the Vital-Base"}</span>
            {" "}· Processor {tr.processor} · State {tr.state}
          </div>
          {bypass && <div style={{ opacity: 0.6 }}>{tr.defense.effect}</div>}
          {tr.processing && <div><strong>Processing</strong> {tr.processing[tr.actor].sequence}{tr.processing.contact ? <> · reached through <span style={{ color: { open: "#86efac", target: "#fbbf24", trap: "#f87171" }[tr.processing.contact.door] }}>{tr.processing.contact.channel} ({tr.processing.contact.door} door)</span></> : null} · misalignment {tr.processing.misalignment}</div>}
          <div><strong>R</strong> <Code n={r.emitted.n} /> <span style={{ opacity: 0.6 }}>({r.emitted.role}{r.shadowUse ? ", shadow use" : ""} · pair {r.pair.policy.n}–{r.pair.outcome.n}) · I {r.intensity}</span>
            {r.perceivedAs.misread && <> · perceived as <Code n={r.perceivedAs.n} /> <span style={{ color: "#fca5a5" }}>misread</span></>}
          </div>
        </div>
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Free energy</SectionLabel>
        <MiniBar label={`F ${f.F} against θ ${f.theta}`} value={f.ratio} max={2.5} color={f.ratio > 1 ? "#f87171" : "#86efac"} note={`F/θ ${f.ratio} · P(bypass) ${f.pBypass}`} />
        {chips([["εs", f.eps_s], ["risk", f.risk], ["εi", f.eps_i], ["εσ", f.eps_status], ["π VB", f.precision.vitalBase], ["blanket", f.permeability]])}
        {tr.hungers.length > 0 && <div style={{ fontSize: 10, opacity: 0.7, marginTop: 6 }}>Hungers in error: {tr.hungers.map((h) => `${h.name} ${h.n}`).join(" · ")}</div>}
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Shadow attractors · {nameOf(tr.actor)}</SectionLabel>
        <MiniBar label="Victim" value={tr.shadow.victim} color="#f87171" />
        <MiniBar label="Viciousness · Passive (withholding)" value={tr.shadow.viciousP} color="#f9a8d4" />
        <MiniBar label="Viciousness · Active (aggressive)" value={tr.shadow.viciousA} color="#ef4444" />
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Shared field · Status {tr.status.gauge}</SectionLabel>
        <div style={{ fontSize: 11, marginBottom: 6, fontVariantNumeric: "tabular-nums" }}>
          Self/Us {gaugeOf(tr.status.self)} {tr.status.self} · Other(s) {gaugeOf(tr.status.other)} {tr.status.other} · asymmetry {tr.status.asymmetry}
        </div>
        <MiniBar label="S_rel · relational sustainability" value={fd.S_rel} color="#fde68a" />
        {chips([["V-align", fd.V_alignment], ["K", fd.K_shared], ["e dyad", fd.eDyad], ["Rc", fd.reciprocity], ["F̄", fd.Fbar], ["Λ lock", fd.lambda.lock], ["Λ asym", fd.lambda.asym], ["Λ cascade", fd.lambda.cascade], ["repair", fd.repair]])}
      </div>
      {tr.flags.length > 0 && (
        <div style={{ ...styles.subCardTight, borderColor: "rgba(253,230,138,0.3)" }}>
          {tr.flags.map((x) => <div key={x} style={{ fontSize: 11, lineHeight: 1.5 }}>{x}</div>)}
        </div>
      )}
      {tr.interventions && (
        <div style={styles.subCardTight}>
          <SectionLabel>C-Matrix interventions</SectionLabel>
          <div style={{ fontSize: 10, opacity: 0.6, marginBottom: 6 }}>Tested by counterfactual roll-out: who emits it next, the gain in S_rel, and how the other would respond.</div>
          {tr.interventions.map((i) => (
            <div key={`${i.by}-${i.n}`} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 11, marginBottom: 5 }}>
              <span style={{ minWidth: 0 }}>{i.by}: <Code n={i.n} /><br /><span style={{ opacity: 0.6 }}>ΔS_rel {i.gain > 0 ? "+" : ""}{i.gain} · then {i.nextResponse}</span></span>
              <button className="rm-btn" style={{ ...styles.miniBtn, flex: "none" }} onClick={() => onApply(i)}>Apply</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SimulateTab({ S, runTurn, runPreset, resetDyad }) {
  const [to, setTo] = useState("self");
  const [source, setSource] = useState("other");
  const [op, setOp] = useState(30);
  const [val, setVal] = useState(-1);
  const [hk, setHk] = useState("recognition");
  const [inten, setInten] = useState(0.7);
  const [force, setForce] = useState(0);
  const [copied, setCopied] = useState(false);
  const D = S.eng;
  const hist = D.history;
  const last = hist[hist.length - 1];
  const nextTo = last ? counterpart(last.actor) : "other";
  const build = () => (source === "other" ? { to, source, op: Number(op), intensity: inten }
    : source === "hunger" ? { to, source, key: hk, delta: inten * 0.6 } : { to, source, valence: Number(val), intensity: inten });
  const fo = force ? { forceOp: Number(force) } : {};
  const sel = { ...styles.select, padding: "5px 6px", fontSize: 11, width: "100%" };
  const copy = () => {
    try {
      navigator.clipboard.writeText(JSON.stringify(last, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (e) { /* clipboard unavailable */ }
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ fontSize: 11, opacity: 0.7, lineHeight: 1.5 }}>
        Simulation Mode. Each turn runs the Active Inference engine: S arrives, Perception (in), prediction error and free energy F, routing through the Vital-Base or around it into a Discomfort Response, a C-Matrix response R, then the shared field.
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Scenarios</SectionLabel>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {PRESETS.map((p) => <button key={p.id} className="rm-btn" style={{ ...styles.btn, padding: "5px 9px", fontSize: 11 }} title={p.text} onClick={() => runPreset(p)}>{p.label}</button>)}
        </div>
      </div>
      {!last && <div style={{ fontSize: 11, opacity: 0.55 }}>No turns yet. Choose a scenario or build a turn.</div>}
      {last && <TraceView tr={last} onApply={(i) => runTurn({ to: i.by === "Self/Us" ? "self" : "other", source: "pending" }, { forceOp: i.n })} />}
      <div style={styles.subCardTight}>
        <SectionLabel>Build a turn</SectionLabel>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 8 }}>
          <label style={{ fontSize: 10, opacity: 0.8 }}>S arrives at
            <select aria-label="S arrives at" value={to} onChange={(e) => setTo(e.target.value)} style={sel}>
              <option value="self">Self/Us</option><option value="other">Other(s)</option>
            </select>
          </label>
          <label style={{ fontSize: 10, opacity: 0.8 }}>Source
            <select aria-label="Source" value={source} onChange={(e) => setSource(e.target.value)} style={sel}>
              <option value="other">Signal from the other</option>
              <option value="relationship">EV1 · Relationship</option>
              <option value="environment">EV2 · Environment</option>
              <option value="hunger">Unmet Hunger</option>
            </select>
          </label>
          {source === "other" && (
            <label style={{ fontSize: 10, opacity: 0.8, gridColumn: "1 / -1" }}>C-Matrix signal sent
              <select aria-label="C-Matrix signal" value={op} onChange={(e) => setOp(e.target.value)} style={sel}>
                {C_MATRIX.map((o) => <option key={o.n} value={o.n}>{o.n} · {o.name} ({o.code}) · {o.parity}</option>)}
              </select>
            </label>
          )}
          {(source === "relationship" || source === "environment") && (
            <label style={{ fontSize: 10, opacity: 0.8, gridColumn: "1 / -1" }}>Valence
              <select aria-label="Valence" value={val} onChange={(e) => setVal(e.target.value)} style={sel}>
                <option value={-1}>Negative</option><option value={1}>Positive</option>
              </select>
            </label>
          )}
          {source === "hunger" && (
            <label style={{ fontSize: 10, opacity: 0.8, gridColumn: "1 / -1" }}>Hunger
              <select aria-label="Hunger" value={hk} onChange={(e) => setHk(e.target.value)} style={sel}>
                {ENG_HUNGERS.map((h) => <option key={h.key} value={h.key}>{h.n} · {h.name} ({h.code})</option>)}
              </select>
            </label>
          )}
          <label style={{ fontSize: 10, opacity: 0.8, gridColumn: "1 / -1" }}>Response
            <select aria-label="Response" value={force} onChange={(e) => setForce(e.target.value)} style={sel}>
              <option value={0}>Let the engine choose</option>
              {C_MATRIX.map((o) => <option key={o.n} value={o.n}>Force {o.n} · {o.name}</option>)}
            </select>
          </label>
        </div>
        <Slider id="sim-intensity" label="Intensity" value={inten * 100} onChange={(v) => setInten(v / 100)} accent="#e8e9ee" compact />
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button className="rm-btn" style={{ ...styles.btn, ...styles.primaryBtn, padding: "6px 10px", fontSize: 11 }} onClick={() => runTurn(build(), fo)}>Run turn</button>
          <button className="rm-btn" disabled={!last} style={{ ...styles.btn, padding: "6px 10px", fontSize: 11, opacity: last ? 1 : 0.4 }} onClick={() => runTurn({ to: nextTo, source: "pending" }, fo)}>{nameOf(nextTo)} responds</button>
          <button className="rm-btn" style={{ ...styles.btn, padding: "6px 10px", fontSize: 11 }} onClick={resetDyad}>Reset</button>
          {last && <button className="rm-btn" style={{ ...styles.btn, padding: "6px 10px", fontSize: 11 }} onClick={copy}>{copied ? "Copied" : "Copy JSON"}</button>}
        </div>
      </div>
      {hist.length > 1 && (
        <div style={styles.subCardTight}>
          <SectionLabel>Turn log</SectionLabel>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 10, lineHeight: 1.5 }}>
            {hist.slice(-8).reverse().map((t) => (
              <div key={t.t} style={{ display: "grid", gridTemplateColumns: "26px 1fr", gap: 6 }}>
                <span style={{ opacity: 0.5, fontVariantNumeric: "tabular-nums" }}>t{t.t}</span>
                <span>{nameOf(t.actor)} · {t.route === "Vital-Base" ? "Vital-Base" : `${t.defense.name}`} → {t.response.emitted.name} {t.response.emitted.n} · S_rel {t.field.S_rel} · {t.status.gauge}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Allostasis tab: life events, biology, attractor states, bifurcation  */
/* ------------------------------------------------------------------ */

const ATTR_COLOR = ["#86efac", "#fde68a", "#fb923c", "#f87171"];
const RISK_LABEL = {
  hypertension: "Hypertension", atherosclerosis_chd: "Atherosclerosis / CHD", myocardial_infarction: "Myocardial infarction (acute)", takotsubo: "Takotsubo cardiomyopathy (acute)",
  depression: "Depression", nssi: "NSSI", suicidal: "Suicidal ideation / acts",
  coercive_control: "Coercive control", ipv: "Intimate partner violence", stalking: "Stalking", separation_lethality_flag: "Separation-triggered lethality flag", dual_harm: "Dual harm",
};
const RISK_GROUPS = [["Somatic", ["hypertension", "atherosclerosis_chd", "myocardial_infarction", "takotsubo"]],
  ["Internalising", ["depression", "nssi", "suicidal"]], ["Externalising", ["coercive_control", "ipv", "stalking", "separation_lethality_flag"]], ["Dual", ["dual_harm"]]];

function AgentAllo({ D, id }) {
  const X = D.agents[id].allo;
  const egoTop = EGO.reduce((a, b) => (X.ego[b] > X.ego[a] ? b : a), "A");
  const q = `${X.I >= 0 ? "I+" : "I−"}${X.U >= 0 ? "U+" : "U−"}`;
  const bar = (label, v, color, note) => <MiniBar key={label} label={label} value={clamp(v, 0, 1)} color={color} note={note} />;
  const anyRisk = Object.values(X.risk || {}).some((r) => r.value >= 0.5);
  return (
    <div style={styles.subCardTight}>
      <SectionLabel>{nameOf(id)} · {EGO_NAME[X.egoNow]} now · {q} {LIFE_POSITION[q]}</SectionLabel>
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 8 }}>
        {EGO.map((e) => <span key={e} style={{ ...styles.miniChip, outline: e === egoTop ? "1px solid rgba(255,255,255,0.4)" : "none" }}>{e} {X.ego[e].toFixed(2)}</span>)}
      </div>
      {bar("Adult capacity · vlPFC braking", X.adult, "#7dd3fc", `${X.adult.toFixed(2)} · spillover ${X.spill.toFixed(2)} · crossover ${X.crossover.toFixed(2)}`)}
      {bar("Social pain · dACC / anterior insula", X.socialPain, "#f9a8d4")}
      {bar("μ-opioid tone", X.opioid, "#a7f3d0")}
      {bar("Rejection sensitivity", X.rs, "#fca5a5")}
      {bar("Vagal tone · HRV", X.vagal, "#86efac")}
      {bar("Cortisol (acute)", X.cortisol, "#fde68a")}
      {bar("HPA dysregulation", X.hpa, "#fb923c")}
      {bar("Inflammation · IL-6, TNF-α, hs-CRP", X.inflam, "#f87171")}
      {bar("Blood pressure", X.bp, "#fda4af")}
      {bar("Allostatic load", X.load, "#ef4444")}
      <div style={{ fontSize: 10, opacity: 0.6, margin: "4px 0 8px" }}>
        Strains · debt {X.strains.debt.toFixed(2)} · caregiving {Math.max(X.strains.caregiving, X.careAuto).toFixed(2)}{X.careAuto > X.strains.caregiving ? " (from the partner's decline)" : ""} · parenting {X.strains.parenting.toFixed(2)}
      </div>
      <SectionLabel>Bifurcation{X.trajectory ? ` · ${X.trajectory}` : ""}</SectionLabel>
      {bar("Internalising · Joiner TB × PB, depression", X.Rint, "#93c5fd", `${X.Rint.toFixed(2)} · TB ${X.TB.toFixed(2)} · PB ${X.PB.toFixed(2)}`)}
      {bar("Externalising · shame → rage (Dutton)", X.Rext, "#ef4444", `${X.Rext.toFixed(2)} · shame ${X.shame.toFixed(2)}`)}
      {RISK_GROUPS.map(([g, keys]) => (
        <div key={g} style={{ marginTop: 6 }}>
          <div style={{ fontSize: 10, opacity: 0.55, marginBottom: 3 }}>{g} endpoints · now / peak</div>
          {keys.map((k) => {
            const r = X.risk[k];
            if (!r) return null;
            return (
              <div key={k} title={`${r.mediator} · basis: ${r.basis}`} style={{ display: "flex", justifyContent: "space-between", gap: 6, fontSize: 10, lineHeight: 1.6 }}>
                <span style={{ color: r.value >= 0.5 ? "#fca5a5" : undefined }}>{RISK_LABEL[k]} <span style={{ opacity: 0.45 }}>{r.basis}</span></span>
                <span style={{ fontVariantNumeric: "tabular-nums", opacity: 0.8 }}>{r.value.toFixed(2)} / {(X.peak[k] ?? 0).toFixed(2)}</span>
              </div>
            );
          })}
        </div>
      ))}
      {anyRisk && (
        <div style={{ marginTop: 8, fontSize: 10, lineHeight: 1.5, padding: 8, borderRadius: 8, background: "rgba(248,113,113,0.1)", border: "1px solid rgba(248,113,113,0.3)" }}>
          Simulated risk weights, not a clinical prediction. In a real case this pattern calls for professional assessment: suicide risk assessment, and specialist domestic abuse risk assessment (DASH / MARAC in the UK). UK support: Samaritans 116 123 · National Domestic Abuse Helpline 0808 2000 247.
        </div>
      )}
    </div>
  );
}

function AllostasisTab({ S, fireLifeEvent, engAdvance, scenarioA, scenarioB, resetDyad, restore }) {
  const [who, setWho] = useState("self");
  const [inten, setInten] = useState(0.8);
  const [, force] = useState(0);
  const D = S.eng;
  ensureAllo(D);
  const Y = D.allo;
  const last = D.history[D.history.length - 1];
  const tx = last && last.allostasis ? last.allostasis.transaction : null;
  const sel = { ...styles.select, padding: "5px 6px", fontSize: 11 };
  const small = { ...styles.btn, padding: "5px 8px", fontSize: 11 };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ fontSize: 11, opacity: 0.7, lineHeight: 1.5 }}>
        Relational Allostasis. Life events and every transaction run through ego states, social pain, the autonomic, HPA and immune systems into allostatic load, the dyad's attractor state and, at State 3, an internalising, externalising or dual-harm trajectory.
      </div>
      <div style={{ ...styles.subCardTight, borderColor: `${ATTR_COLOR[Y.state]}55` }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: ATTR_COLOR[Y.state] }}>{ATTRACTORS[Y.state]}</div>
        <div style={{ fontSize: 10, opacity: 0.6, marginTop: 2 }}>Day {D.day} · turn {D.t}{tx ? ` · last transaction ${tx.type} ${tx.pair}${tx.buffering ? " (co-regulating)" : ""}` : ""}</div>
        <div style={{ display: "flex", gap: 3, margin: "8px 0" }}>
          {ATTRACTORS.map((a, i) => <div key={a} style={{ flex: 1, height: 4, borderRadius: 2, background: i <= Y.state ? ATTR_COLOR[i] : "rgba(255,255,255,0.1)" }} />)}
        </div>
        <div style={{ fontSize: 10, lineHeight: 1.55, opacity: 0.8 }}>
          {Y.log.slice(-5).reverse().map((l, i) => (
            <div key={i}>{l.event ? `day ${l.day} · ${l.event}` : `day ${l.day} · t${l.t} · ${ATTRACTORS[l.from].split(" · ")[0]} → ${ATTRACTORS[l.to].split(" · ")[0]} · ${l.reason}`}</div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 6 }}>
          {Object.entries(Y.horsemen).map(([k, v]) => <span key={k} style={{ ...styles.miniChip, color: v > 0.3 ? "#fca5a5" : undefined }}>{k} {v.toFixed(2)}</span>)}
        </div>
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Validation walkthroughs</SectionLabel>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <button className="rm-btn" style={small} onClick={scenarioA} title="Job loss buffered by Adult–Adult co-regulation">A · Buffering</button>
          <button className="rm-btn" style={small} onClick={scenarioB} title="Loads internalising-prone Self/Us and externalising-prone Other(s) profiles">B · Bifurcation</button>
          <button className="rm-btn" style={small} onClick={restore}>Restore baseline</button>
        </div>
        <div style={{ fontSize: 10, opacity: 0.55, marginTop: 6 }}>B loads two scenario profiles into Self/Us and Other(s); Restore baseline puts the originals back.</div>
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Acute life shocks</SectionLabel>
        <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 6 }}>
          <select aria-label="Event happens to" value={who} onChange={(e) => setWho(e.target.value)} style={sel}>
            <option value="self">Self/Us</option><option value="other">Other(s)</option>
          </select>
          <span style={{ fontSize: 10, opacity: 0.6 }}>is hit by</span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 6 }}>
          {Object.entries(LIFE_EVENTS).map(([k, ev]) => <button key={k} className="rm-btn" style={small} onClick={() => fireLifeEvent(who, k, inten)}>{ev.label}</button>)}
        </div>
        <Slider id="shock-intensity" label="Shock intensity" value={inten * 100} onChange={(v) => setInten(v / 100)} accent="#f87171" compact />
        <SectionLabel>Chronic strains</SectionLabel>
        {IDS.map((id) => (
          <div key={id} style={{ marginBottom: 4 }}>
            <div style={{ fontSize: 10, opacity: 0.7, marginBottom: 4 }}>{nameOf(id)}</div>
            {Object.entries(STRAINS).map(([k, label]) => (
              <Slider key={k} id={`strain-${id}-${k}`} label={label} value={D.agents[id].allo.strains[k] * 100} compact accent="#fb923c"
                onChange={(v) => { D.agents[id].allo.strains[k] = v / 100; force((n) => n + 1); }} />
            ))}
          </div>
        ))}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <span style={{ fontSize: 10, opacity: 0.6, alignSelf: "center" }}>Time passes:</span>
          {[[1, "1 day"], [7, "1 week"], [28, "4 weeks"]].map(([d, l]) => <button key={d} className="rm-btn" style={small} onClick={() => engAdvance(d)}>{l}</button>)}
          <button className="rm-btn" style={small} onClick={resetDyad}>Reset</button>
        </div>
      </div>
      <AgentAllo D={D} id="self" />
      <AgentAllo D={D} id="other" />
      <div style={{ fontSize: 10, opacity: 0.5, lineHeight: 1.5 }}>
        Bases: "rule" is a model rule; "mechanism" a mechanistic hypothesis with experimental support; "correlational" a probabilistic weight from observational evidence. Weights are illustrative and uncalibrated.
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Time · Energy · Agency tab                                           */
/* ------------------------------------------------------------------ */

function AgentTea({ D, id }) {
  const T = D.agents[id].tea;
  const bar = (label, v, color, note) => <MiniBar key={label} label={label} value={clamp(v, 0, 1)} color={color} note={note} />;
  return (
    <div style={styles.subCardTight}>
      <SectionLabel>{nameOf(id)}{T.option ? ` · ${LIFE_OPTIONS[T.option]}` : ""}</SectionLabel>
      {bar("Energy · Vitality reserve", T.energy, T.energy < 0.25 ? "#ef4444" : T.energy < 0.5 ? "#fbbf24" : "#86efac")}
      {bar("Charge → Tension (held)", T.tension, "#fb923c", `charge ${T.charge.toFixed(2)} · tension ${T.tension.toFixed(2)}`)}
      {bar("Flexibility (integration)", T.flex, "#a7f3d0")}
      {bar("Liberty · agency", T.agency, "#c4b5fd")}
      {bar("Autonomy inside the relationship", T.autonomy, "#93c5fd")}
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap", margin: "4px 0 8px" }}>
        {[["Permission", T.permission], ["Protection", T.protection], ["Potency", T.potency]].map(([k, v]) => <span key={k} style={{ ...styles.miniChip, color: v < 0.35 ? "#fca5a5" : undefined }}>{k} {v.toFixed(2)}</span>)}
      </div>
      {bar("Investment · gives", T.give, "#fde68a")}
      {bar("Investment · feels received", T.get, "#fde68a", `${T.get.toFixed(2)} · equity strain ${T.equityStrain.toFixed(2)}`)}
      <div style={{ fontSize: 10, opacity: 0.6, lineHeight: 1.5, marginBottom: 6 }}>
        Feels Care most fully as {T.prefs.map((n) => OP[n].name).join(", ")}; other currencies count half. Sunk cost {T.sunk.toFixed(2)}.
      </div>
      {bar("Care received (load-bearing)", T.careIn, "#f9a8d4")}
      {bar("Commitment received (load-bearing)", T.commitIn, "#f9a8d4")}
      <div style={{ fontSize: 10, opacity: 0.6 }}>Felt time {T.feltRatio.toFixed(2)}× clock · turns since Being {T.sinceBeing} · returns {T.returns}</div>
    </div>
  );
}

function TimeEnergyTab({ S, runTurn, runScript, engAdvance, resetDyad }) {
  const D = S.eng;
  ensureTea(D);
  const Y = D.tea;
  const small = { ...styles.btn, padding: "5px 8px", fontSize: 11 };
  const P = (to, f) => () => runTurn({ to, source: "pending" }, f ? { forceOp: f } : {});
  const scripts = [
    ["Currency mismatch", "Self/Us gives Care, Comfort and Consideration; Other(s) answers only with Coherence. Both can feel they give more.",
      () => { resetDyad(); runScript([() => runTurn({ to: "other", source: "other", op: 1, intensity: 0.7 }, { forceOp: 20 }), ...Array.from({ length: 7 }, (_, k) => [P("self", [1, 22, 14][k % 3]), P("other", 20)]).flat()], 1700); }],
    ["Control erodes Liberty", "Other(s) controls, counters and compares; watch Self/Us's Liberty, autonomy and energy.",
      () => { resetDyad(); runScript([() => runTurn({ to: "self", source: "other", op: 15, intensity: 0.6 }), ...Array.from({ length: 7 }, (_, k) => [P("other", [15, 29, 25, 15][k % 4]), P("self")]).flat(), () => engAdvance(7)], 1700); }],
    ["Repair before recovery", "Contracting straight after Contempt lands weakly; the same repair after a day of recovery lands.",
      () => { resetDyad(); runScript([() => runTurn({ to: "self", source: "other", op: 26, intensity: 1 }), P("other"), P("self", 3), () => engAdvance(1), P("other"), P("self", 13), P("other", 17), P("self", 3)], 2000); }],
    ["A full Potency cycle", "Comfort reaches out, Connection holds it, play and Creation discharge, Contentment and rest, then growth.",
      () => { resetDyad(); runScript([() => runTurn({ to: "other", source: "other", op: 4, intensity: 0.6 }, { forceOp: 22 }), P("self", 4), P("other", 10), P("self", 8), P("other", 8), P("self", 4), () => engAdvance(1)], 1900); }],
  ];
  const balanceColor = { Symphysis: "#86efac", Fusion: "#fbbf24", Fragmentation: "#93c5fd" }[Y.balance];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ fontSize: 11, opacity: 0.7, lineHeight: 1.5 }}>
        Time, energy and agency, from Love, Lust and Leadership. Every exchange spends or returns energy, takes clock time and felt time, may or may not become shared time, and either widens or narrows each person's room to choose.
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Time · turn {D.t} · day {D.day}</SectionLabel>
        <MiniBar label="Shared time · did they actually meet" value={Y.shared} color="#7dd3fc" />
        <MiniBar label="Temporal trust · uneven seasons are not drift" value={Y.temporalTrust} color="#a7f3d0" />
        <div style={{ fontSize: 10, opacity: 0.6, margin: "6px 0 4px" }}>How time is structured (Berne){Y.lastStructure ? ` · last: ${Y.lastStructure}` : ""}</div>
        {STRUCTURING.map((k) => <MiniBar key={k} label={k} value={Y.structuring[k]} color={k === "Intimacy" ? "#f9a8d4" : k === "Games" ? "#f87171" : k === "Withdrawal" ? "#9aa0a8" : "#cbd0d8"} />)}
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Potency cycle · {Y.potencyCycles} completed</SectionLabel>
        <div style={{ display: "flex", gap: 4, marginBottom: 8 }}>
          {POTENCY.map((p, i) => (
            <div key={p} style={{ flex: 1, textAlign: "center" }}>
              <div style={{ height: 4, borderRadius: 2, background: i <= Y.potency ? "#c4b5fd" : "rgba(255,255,255,0.1)" }} />
              <div style={{ fontSize: 9, marginTop: 3, opacity: i === Y.potency ? 1 : 0.5 }}>{p}</div>
            </div>
          ))}
        </div>
        <div style={{ fontSize: 11 }}>Connected autonomy: <strong style={{ color: balanceColor }}>{Y.balance}</strong> <span style={{ opacity: 0.55 }}>(between Fusion and Fragmentation)</span></div>
        <MiniBar label="Fatigue · small unrepaired stresses" value={Y.fatigue} color="#fb923c" note={`${Y.fatigue.toFixed(2)} · cracks ${Y.cracks} · near misses ${Y.nearMisses}`} />
        <MiniBar label="Corrosion · repeated negative elements" value={Y.corrosion} color="#f87171" />
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Try</SectionLabel>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {scripts.map(([label, title, fn]) => <button key={label} className="rm-btn" style={small} title={title} onClick={fn}>{label}</button>)}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
          <span style={{ fontSize: 10, opacity: 0.6, alignSelf: "center" }}>Time passes:</span>
          {[[1, "1 day"], [7, "1 week"]].map(([d, l]) => <button key={d} className="rm-btn" style={small} onClick={() => engAdvance(d)}>{l}</button>)}
          <button className="rm-btn" style={small} onClick={resetDyad}>Reset</button>
        </div>
      </div>
      <AgentTea D={D} id="self" />
      <AgentTea D={D} id="other" />
      <div style={{ fontSize: 10, opacity: 0.5, lineHeight: 1.5 }}>Connected autonomy (Field tab) sets how much room the relationship gives each person to roam.</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sensing tab: Thinking, Feeling, Behaving and the Ware sequence        */
/* ------------------------------------------------------------------ */

const DOOR_COLOR = { open: "#86efac", target: "#fbbf24", trap: "#f87171" };
const FIRST_OP = { T: 18, F: 1, B: 5 };

function AgentSensing({ D, id, onChange }) {
  const W = D.agents[id].ware;
  const sense = W.sense;
  const actual = D.field.S_rel ?? 0.5;
  return (
    <div style={styles.subCardTight}>
      <SectionLabel>{nameOf(id)}</SectionLabel>
      <select aria-label={`${nameOf(id)} adaptation`} value={W.inferred ? "" : W.adaptation} onChange={(e) => onChange(id, e.target.value || null)} style={{ ...styles.select, padding: "5px 6px", fontSize: 11, width: "100%", marginBottom: 8 }}>
        <option value="">Inferred from values ({W.adaptation !== "custom" ? ADAPTATIONS[W.adaptation].label : "custom"})</option>
        {Object.entries(ADAPTATIONS).map(([k, a]) => <option key={k} value={k}>{a.label} · {a.doors.map((c) => CHANNEL_NAME[c]).join(" → ")}</option>)}
      </select>
      <div style={{ display: "flex", gap: 4, marginBottom: 8 }}>
        {W.doors.map((c, i) => {
          const door = ["open", "target", "trap"][i];
          return (
            <div key={c} style={{ flex: 1, padding: "5px 6px", borderRadius: 8, border: `1px solid ${DOOR_COLOR[door]}66`, background: W.contact === c ? `${DOOR_COLOR[door]}22` : "transparent" }}>
              <div style={{ fontSize: 9, letterSpacing: "0.12em", textTransform: "uppercase", color: DOOR_COLOR[door] }}>{door}</div>
              <div style={{ fontSize: 11, fontWeight: 600 }}>{CHANNEL_NAME[c]}</div>
            </div>
          );
        })}
      </div>
      <div style={{ fontSize: 10, opacity: 0.65, marginBottom: 8 }}>
        Leading with {CHANNEL_NAME[W.lead]}{W.contact ? ` · last reached through ${CHANNEL_NAME[W.contact]} (${["open", "target", "trap"][W.pos]} door)` : ""}
      </div>
      <SectionLabel>The relationship as {nameOf(id)} senses it</SectionLabel>
      <MiniBar label="Thinking · what I think about us" value={sense.T} color="#7dd3fc" />
      <MiniBar label="Feeling · how us feels" value={sense.F} color="#f9a8d4" />
      <MiniBar label="Behaving · what we do together" value={sense.B} color="#fde68a" />
      <MiniBar label="Overall, weighted through the open door" value={sense.overall} color="#e8e9ee" note={`${sense.overall.toFixed(2)} · actual ${actual.toFixed(2)} · gap ${sense.gap >= 0 ? "+" : ""}${sense.gap.toFixed(2)}`} />
    </div>
  );
}

function SensingTab({ S, runTurn, runScript, resetDyad }) {
  const D = S.eng;
  ensureWare(D);
  const [, force] = useState(0);
  const [to, setTo] = useState("other");
  const small = { ...styles.btn, padding: "5px 8px", fontSize: 11 };
  const onChange = (id, key) => { setAdaptation(D, id, key); force((n) => n + 1); };
  const W = D.agents[to].ware;
  const last = D.ware.last;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ fontSize: 11, opacity: 0.7, lineHeight: 1.5 }}>
        Each person processes a stimulus through Thinking, Feeling and Behaving in their own order (Paul Ware's sequence): the open door takes contact most easily, the target door is where change happens, the trap door is where they are most defended. Reaching someone through their trap door costs more and is resisted. When the two are in different channels or states, the relationship is misaligned, and misalignment disrupts it further.
      </div>
      <div style={styles.subCardTight}>
        <MiniBar label="Misalignment · doors, channels and states" value={D.ware.misalign} color="#f87171" />
        {last && <div style={{ fontSize: 10, opacity: 0.65 }}>Last R: {nameOf(last.from)} sent {CHANNEL_NAME[last.outChannel]}, which met {nameOf(counterpart(last.from))}'s <span style={{ color: DOOR_COLOR[last.door] }}>{last.door} door</span>.</div>}
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Reach someone through each door</SectionLabel>
        <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 8 }}>
          <select aria-label="Reach" value={to} onChange={(e) => setTo(e.target.value)} style={{ ...styles.select, padding: "4px 6px", fontSize: 11 }}>
            <option value="other">Reach Other(s)</option><option value="self">Reach Self/Us</option>
          </select>
          <span style={{ fontSize: 10, opacity: 0.6 }}>with the same intensity, one door at a time</span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {W.doors.map((c, i) => {
            const door = ["open", "target", "trap"][i];
            return <button key={c} className="rm-btn" style={{ ...small, borderColor: `${DOOR_COLOR[door]}88` }} onClick={() => runTurn({ to, source: "other", op: FIRST_OP[c], intensity: 0.65 })}>{door}: {CHANNEL_NAME[c]} ({OP[FIRST_OP[c]].name})</button>;
          })}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
          <button className="rm-btn" style={small} title="The same hard message, first through the trap door, then (after a reset) through the open door" onClick={() => {
            const trap = W.doors[2], open = W.doors[0];
            const hard = { T: 30, F: 26, B: 15 };
            resetDyad();
            runScript([() => runTurn({ to, source: "other", op: hard[trap], intensity: 0.75 }), () => runTurn({ to: counterpart(to), source: "pending" }), () => runTurn({ to, source: "pending" }),
              () => resetDyad(), () => runTurn({ to, source: "other", op: { T: 18, F: 1, B: 6 }[open], intensity: 0.75 }), () => runTurn({ to: counterpart(to), source: "pending" }), () => runTurn({ to, source: "pending" })], 2100);
          }}>Wrong door, then right door</button>
          <button className="rm-btn" style={small} onClick={resetDyad}>Reset</button>
        </div>
      </div>
      <AgentSensing D={D} id="self" onChange={onChange} />
      <AgentSensing D={D} id="other" onChange={onChange} />
      <div style={{ fontSize: 10, opacity: 0.5, lineHeight: 1.5 }}>Door orders follow Ware (1983) and Joines & Stewart (2002); the inferred adaptation is a guess from each person's element values and can be overridden.</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Elements tab: alignment, conflict, ending; mind, mood, body, energy   */
/* ------------------------------------------------------------------ */

const IMPACT_COL = { mind: "#7dd3fc", mood: "#f9a8d4", soma: "#86efac", energy: "#fbbf24" };
function ImpactDots({ imp }) {
  return (
    <span style={{ display: "inline-flex", gap: 2 }} title={`mind ${imp.mind} · mood ${imp.mood} · body ${imp.soma} · energy ${imp.energy}`}>
      {["mind", "mood", "soma", "energy"].map((k) => (
        <span key={k} style={{ width: 8, height: 8, borderRadius: 2, background: imp[k] >= 0 ? IMPACT_COL[k] : "#ef4444", opacity: 0.25 + 0.75 * Math.min(1, Math.abs(imp[k]) * 1.4) }} />
      ))}
    </span>
  );
}

function ElementsTab({ S, runTurn, runScript, engAdvance, resetDyad }) {
  const D = S.eng;
  ensureHealth(D);
  const [open, setOpen] = useState(null);
  const [, force] = useState(0);
  const Y = D.health;
  const small = { ...styles.btn, padding: "5px 8px", fontSize: 11 };
  const P = (to, f) => () => runTurn({ to, source: "pending" }, f ? { forceOp: f } : {});
  const demos = [
    ["Thriving: alignments", "Kind honesty, responsive disclosure, gratitude, safe haven.",
      () => { resetDyad(); runScript([() => runTurn({ to: "other", source: "other", op: 1, intensity: 0.6 }, { forceOp: 18 }), P("self", 1), P("other", 17), P("self", 18), P("other", 5), P("self", 24), P("other", 4), P("self", 22)], 1800); }],
    ["Demand–withdraw", "Self/Us presses to talk; Other(s) closes down.",
      () => { resetDyad(); runScript([() => runTurn({ to: "other", source: "other", op: 2, intensity: 0.6 }, { forceOp: 28 }), ...Array.from({ length: 5 }, () => [P("self", 2), P("other", 28)]).flat()], 1700); }],
    ["Four Horsemen to ending", "Criticism, defensiveness, contempt and stonewalling; Other(s) has attractive alternatives.",
      () => { resetDyad(); setAlternatives(S.eng, "other", 0.6); runScript([() => runTurn({ to: "other", source: "other", op: 30, intensity: 0.7 }, { forceOp: 29 }),
        ...[30, 2, 26, 2, 30, 2].map((n, k) => [P("self", n), P("other", [29, 28, 28, 28, 26, 28][k])]).flat(), () => engAdvance(7)], 1700); }],
  ];
  const agent = (id) => {
    const H = D.agents[id].health;
    return (
      <div key={id} style={styles.subCardTight}>
        <SectionLabel>{nameOf(id)}{H.left ? " · has left" : ""}</SectionLabel>
        <MiniBar label="Mind · clarity vs rumination" value={H.mind} color={IMPACT_COL.mind} />
        <MiniBar label="Mood" value={H.mood} color={IMPACT_COL.mood} />
        <MiniBar label="Soma · somatic body" value={H.soma} color={IMPACT_COL.soma} />
        <MiniBar label="Energy" value={H.energy} color={IMPACT_COL.energy} />
        <MiniBar label="Commitment (investment model)" value={H.commitment} color={H.commitment < 0.3 ? "#ef4444" : "#e8e9ee"} note={`${H.commitment.toFixed(2)} · satisfaction ${H.satisfaction.toFixed(2)} · investment ${H.investment.toFixed(2)}`} />
        <Slider id={`alt-${id}`} label="Quality of alternatives" value={H.alternatives * 100} onChange={(v) => { setAlternatives(D, id, v / 100); force((n) => n + 1); }} accent="#c4b5fd" compact />
      </div>
    );
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ fontSize: 11, opacity: 0.7, lineHeight: 1.5 }}>
        How each element aligns with others to keep the Relationship, Self/Us and Other(s) healthy, how elements conflict into unhealth and endings, and what each does to Mind, Mood, Soma and Energy. Hover any hexagon for its analysis.
      </div>
      <div style={styles.subCardTight}>
        <MiniBar label="Positive : negative exchanges (stable ≥ 5 : 1)" value={Math.min(1, Y.ratio / 6)} color={Y.ratio >= 5 ? "#86efac" : Y.ratio >= 1 ? "#fbbf24" : "#ef4444"} note={`${Y.ratio.toFixed(1)} : 1`} />
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, margin: "6px 0" }}>
          {Y.active.syn.map((x) => <span key={x.name} style={{ ...styles.miniChip, color: "#fcd34d" }}>{x.name}</span>)}
          {Y.active.con.map((x) => <span key={x.name} style={{ ...styles.miniChip, color: "#fca5a5" }}>{x.name}</span>)}
          {!Y.active.syn.length && !Y.active.con.length && <span style={{ fontSize: 10, opacity: 0.5 }}>No alignment or conflict pattern in the last six exchanges.</span>}
        </div>
        <div style={{ fontSize: 10, opacity: 0.6, margin: "6px 0 3px" }}>Distance-and-isolation cascade · {Y.cascade} of 5 markers</div>
        <div style={{ display: "flex", gap: 3 }}>
          {CASCADE.map((c, i) => <div key={c} title={c} style={{ flex: 1, height: 4, borderRadius: 2, background: i < Y.cascade ? "#ef4444" : "rgba(255,255,255,0.1)" }} />)}
        </div>
        {Y.ended && <div style={{ marginTop: 8, fontSize: 11, color: "#fca5a5" }}>The relationship has ended: {nameOf(Y.ended.by)} left (commitment {Y.ended.commitment}).</div>}
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Try</SectionLabel>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {demos.map(([l, t, fn]) => <button key={l} className="rm-btn" style={small} title={t} onClick={fn}>{l}</button>)}
          <button className="rm-btn" style={small} onClick={() => engAdvance(7)}>1 week passes</button>
          <button className="rm-btn" style={small} onClick={resetDyad}>Reset</button>
        </div>
      </div>
      {agent("self")}
      {agent("other")}
      <div style={styles.subCardTight}>
        <SectionLabel>The 30 elements · received impact on mind, mood, body, energy</SectionLabel>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {RRE.map((r) => {
            const h = ELEMENT_HEALTH[r.n];
            const isOpen = open === r.n;
            return (
              <div key={r.n} style={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                <button className="rm-btn" onClick={() => setOpen(isOpen ? null : r.n)} aria-expanded={isOpen}
                  style={{ display: "flex", width: "100%", alignItems: "center", gap: 6, background: "none", border: "none", color: "#e8e9ee", padding: "4px 0", cursor: "pointer", fontFamily: "inherit", fontSize: 11 }}>
                  <span style={{ width: 18, opacity: 0.5, fontVariantNumeric: "tabular-nums", textAlign: "right" }}>{r.n}</span>
                  <span style={{ flex: 1, textAlign: "left", color: r.pol < 0 ? "#fca5a5" : undefined }}>{r.name}</span>
                  <span style={{ opacity: 0.6, fontVariantNumeric: "tabular-nums", width: 28 }}>{Math.round((S.levels.rre[r.key] || 0) * 100)}</span>
                  <ImpactDots imp={h.R} />
                </button>
                {isOpen && (
                  <div style={{ fontSize: 10, lineHeight: 1.55, padding: "0 0 8px 24px", opacity: 0.85 }}>
                    {r.pol > 0 && <div><strong>Supports:</strong> {h.supports}</div>}
                    <div><strong>{r.pol > 0 ? "Overdone:" : "Harm:"}</strong> {h.excess}</div>
                    {r.pol > 0 && <div><strong>Missing:</strong> {h.deficit}</div>}
                    {h.aligns.length > 0 && <div><strong>Aligns with:</strong> {h.aligns.map((n) => RRE[n - 1].name).join(", ")}</div>}
                    <div><strong>Conflicts with:</strong> {h.conflicts.map((n) => RRE[n - 1].name).join(", ")}</div>
                    {h.antidote && <div><strong>Antidote:</strong> {h.antidote.map((n) => RRE[n - 1].name).join(" and ")}</div>}
                    <div style={{ opacity: 0.6, marginTop: 3 }}>{h.refs.map((k) => REFS[k]).join(" · ")}</div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div style={{ fontSize: 10, opacity: 0.5, marginTop: 6 }}>Squares: mind, mood, body, energy for the receiver; colour = helps, red = harms, brightness = strength.</div>
      </div>
    </div>
  );
}

const REL_COL = { resonance: "#e8e9ee", sheng: "#86efac", mother: "#93c5fd", restrained: "#cbd5e1", ke: "#fcd34d", overact: "#ef4444", insult: "#fb923c", escalate: "#f87171", outside: "#9aa0a8" };
const IMPACT_TEXT = {
  nourish: (f) => `nourishes ${PHASES[f.phase].name} and passes on to ${PHASES[f.target].name} (Sheng)`,
  overact: (f) => `rouses ${PHASES[f.phase].name} and overacts on ${PHASES[f.target].name} (Cheng): it stirs ${PHASES[f.target].emotion.split(" (")[0].toLowerCase()} and drains ${PHASES[f.target].name}'s Qi`,
  insult: (f) => `rouses ${PHASES[f.phase].name}, but a strong ${PHASES[f.target].name} insults back (Wu)`,
  touch: (f) => `touches ${PHASES[f.phase].name} lightly`,
  hunger: (f) => `an unmet hunger drains ${PHASES[f.phase].name}`,
};
function PhaseChip({ p, children }) {
  return <span style={{ ...styles.miniChip, color: PHASES[p].color, border: `1px solid ${PHASES[p].color}55` }}>{children ?? PHASES[p].name}</span>;
}
function QiTab({ S, runTurn, runScript, engAdvance, resetDyad }) {
  const D = S.eng;
  ensureQi(D);
  const [openP, setOpenP] = useState("wood");
  const [, force] = useState(0);
  const q = qiState(D);
  const f = D.qi.flow;
  const small = { ...styles.btn, padding: "5px 8px", fontSize: 11 };
  const P = (to, fo) => () => runTurn({ to, source: "pending" }, fo ? { forceOp: fo } : {});
  const demos = [
    ["Generating cycle (Sheng)", "Contracting (Wood) → Connection (Fire) → Care (Earth) → Confirmation (Metal) → Commitment (Water) → Creation (Wood).",
      () => { resetDyad(); runScript([() => runTurn({ to: "other", source: "other", op: 3, intensity: 0.6 }, { forceOp: 4 }), P("self", 1), P("other", 24), P("self", 6), P("other", 10), P("self", 17)], 2400); }],
    ["Criticism overacts on Earth", "Wood in excess overacts on the receiver's Earth: worry rises and the reply collapses into appeasing.",
      () => { resetDyad(); runScript([() => runTurn({ to: "other", source: "other", op: 30, intensity: 0.8 }, { forceOp: 14 }), P("self", 30), P("other", 1), P("self", 30), P("other", 14)], 2400); }],
    ["Metal checks Wood", "Criticism met with Candour, then a new agreement and closure: the controlling cycle used well.",
      () => { resetDyad(); runScript([() => runTurn({ to: "other", source: "other", op: 30, intensity: 0.7 }, { forceOp: 18 }), P("self", 3), P("other", 24), P("self", 19)], 2400); }],
    ["Held anger: stagnation", "Criticism met with Censoring and Closedown: feeling is held in, and Qi stagnates.",
      () => { resetDyad(); runScript([() => runTurn({ to: "other", source: "other", op: 30, intensity: 0.8 }, { forceOp: 9 }), P("self", 30), P("other", 28), P("self", 15), P("other", 9), P("self", 30), P("other", 28)], 2200); }],
    ["Engine chooses", "Start with Criticism and let both people answer from their own Qi.",
      () => { resetDyad(); runScript([() => runTurn({ to: "other", source: "other", op: 30, intensity: 0.8 }), P("self"), P("other"), P("self"), P("other"), P("self")], 2400); }],
  ];
  const step = (k, title, body, color) => (
    <div style={{ display: "flex", gap: 8, marginBottom: 6 }}>
      <span style={{ width: 16, height: 16, borderRadius: 8, background: color || "rgba(255,255,255,0.12)", color: "#08090d", fontSize: 10, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none" }}>{k}</span>
      <div style={{ fontSize: 11, lineHeight: 1.5 }}><strong>{title}</strong> {body}</div>
    </div>
  );
  const agent = (id) => {
    const a = q[id];
    const Q = D.agents[id].qi;
    const emo = PHASE_KEYS.map((p) => [p, Q.emo[p]]).sort((x, y) => y[1] - x[1])[0];
    return (
      <div key={id} style={styles.subCardTight}>
        <SectionLabel>{nameOf(id)} · Qi</SectionLabel>
        <label style={{ fontSize: 10, opacity: 0.7, display: "block", marginBottom: 3 }} htmlFor={`cf-${id}`}>Causative Factor (constitutional element)</label>
        <select id={`cf-${id}`} value={a.cfSet ? a.cf : ""} onChange={(e) => { setCF(D, id, e.target.value || null); force((n) => n + 1); }} style={{ ...styles.select, padding: "5px 6px", fontSize: 11, width: "100%", marginBottom: 8 }}>
          <option value="">Inferred from the elements: {PHASES[a.cf].name}</option>
          {PHASE_KEYS.map((p) => <option key={p} value={p}>{PHASES[p].name}</option>)}
        </select>
        {PHASE_KEYS.map((p) => {
          const ph = a.phases[p];
          return <MiniBar key={p} label={`${PHASES[p].name} · ${PHASES[p].organs.slice(0, 2).join(" / ")}${a.cf === p ? " · CF" : ""}`} value={ph.level}
            color={PHASES[p].color} note={`${ph.level.toFixed(2)} · ${ph.pattern}${ph.stagnation > 0.2 ? ` · stuck ${ph.stagnation.toFixed(2)}` : ""}`} />;
        })}
        <MiniBar label="Harmony of the five phases" value={a.harmony} color="#e8e9ee" />
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 4 }}>
          {[["hun", "Hun", "wood"], ["shen", "Shen", "fire"], ["yi", "Yi", "earth"], ["po", "Po", "metal"], ["zhi", "Zhi", "water"]].map(([k, l, p]) => (
            <span key={k} title={PHASES[p].spirit} style={{ ...styles.miniChip, color: PHASES[p].color }}>{l} {Math.round(a.spirits[k] * 100)}</span>
          ))}
        </div>
        <div style={{ fontSize: 10, opacity: 0.7, marginTop: 6 }}>Strongest emotion now: <span style={{ color: PHASES[emo[0]].color }}>{PHASES[emo[0]].emotion.split(" (")[0]}</span> ({emo[1].toFixed(2)})</div>
      </div>
    );
  };
  const Ph = PHASES[openP];
  const mapped = RRE.filter((r) => ELEMENT_PHASE[r.n][0] === openP);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ fontSize: 11, opacity: 0.7, lineHeight: 1.5 }}>
        Five Element acupuncture: Qi moves through Wood, Fire, Earth, Metal and Water in Self/Us and Other(s). Every element belongs to a phase. Watch the wheel under each person: an element is initiated in the sender's phase, travels to the receiver's phase, impacts it through the Sheng and Ke cycles, and invites the reply phases (rings).
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Last exchange through the Five Elements</SectionLabel>
        {!f && <div style={{ fontSize: 11, opacity: 0.6 }}>Run a demo or a turn to see an element pass through the phases.</div>}
        {f && f.initiated && step(1, "Initiated.", <>{nameOf(f.initiated.by)} sends {opLabel(f.initiated.n)} from <PhaseChip p={f.initiated.phase} />, fed by its mother <PhaseChip p={f.initiated.mother} />; drawn from {f.initiated.from}.</>, PHASES[f.initiated.phase].color)}
        {f && f.impact && step(2, "Impacted.", <>On {nameOf(f.impact.on)}{f.impact.outside ? ` (an ${f.impact.outside} event)` : ""}: {(IMPACT_TEXT[f.impact.kind] || IMPACT_TEXT.touch)(f.impact)}.{f.impact.shift ? <> Misread: sent as {PHASES[f.impact.shift].name}, landed as {PHASES[f.impact.phase].name}.</> : null}{f.impact.held ? <> Held in: {PHASES[f.impact.phase].name} stagnates.</> : null}</>, PHASES[f.impact.phase].color)}
        {f && f.invited && step(3, "Invited.", <>{f.invited.phases.map((p) => <PhaseChip key={p} p={p} />)} <span style={{ opacity: 0.75 }}>· most invited: {f.invited.top.map((n) => opLabel(n)).join(", ")}</span></>, "#e8e9ee")}
        {f && f.reply && step(4, "Replied.", <>{nameOf(f.reply.by)} answers {opLabel(f.reply.n)} from <PhaseChip p={f.reply.phase} />: <span style={{ color: REL_COL[f.reply.relation] }}>{f.reply.label}</span>{f.reply.followedInvite === false ? " (not the invited phase)" : ""}.</>, PHASES[f.reply.phase].color)}
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Try</SectionLabel>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {demos.map(([l, t, fn]) => <button key={l} className="rm-btn" style={small} title={t} onClick={fn}>{l}</button>)}
          <button className="rm-btn" style={small} onClick={() => engAdvance(3)}>3 days pass</button>
          <button className="rm-btn" style={small} onClick={resetDyad}>Reset</button>
        </div>
      </div>
      {agent("self")}
      {agent("other")}
      <div style={styles.subCardTight}>
        <SectionLabel>Phases and the elements mapped to them</SectionLabel>
        <div style={{ display: "flex", gap: 4, marginBottom: 8 }} role="tablist">
          {PHASE_KEYS.map((p) => (
            <button key={p} role="tab" aria-selected={openP === p} className="rm-btn" onClick={() => setOpenP(p)}
              style={{ ...small, flex: 1, padding: "5px 2px", color: PHASES[p].color, borderColor: openP === p ? PHASES[p].color : undefined, background: openP === p ? "rgba(255,255,255,0.08)" : undefined }}>{PHASES[p].name}</button>
          ))}
        </div>
        <div style={{ fontSize: 11, lineHeight: 1.55 }}>
          <div style={{ color: Ph.color, fontWeight: 700 }}>{Ph.name} {Ph.cn} · {Ph.role}</div>
          <div><strong>Officials:</strong> {Ph.officials.join("; ")}</div>
          <div><strong>Emotion:</strong> {Ph.emotion} · in balance: {Ph.balanced.toLowerCase()}</div>
          <div><strong>Virtue:</strong> {Ph.virtue} · <strong>Spirit:</strong> {Ph.spirit}</div>
          <div style={{ opacity: 0.8 }}>{Ph.season} · {Ph.climate} · colour {Ph.colour} · sound {Ph.sound} · odour {Ph.odour} · {Ph.sense} · {Ph.tissue}</div>
          <div style={{ opacity: 0.8 }}>Organ clock: {Ph.clock}</div>
          <div style={{ marginTop: 4 }}><strong>Sheng:</strong> fed by {PHASES[Object.keys(SHENG).find((k) => SHENG[k] === openP)].name}, feeds {PHASES[SHENG[openP]].name} · <strong>Ke:</strong> checks {PHASES[KE[openP]].name}, checked by {PHASES[Object.keys(KE).find((k) => KE[k] === openP)].name}</div>
          <div style={{ marginTop: 6 }}><strong>C-Matrix elements</strong></div>
          {mapped.map((r) => <div key={r.n} style={{ display: "flex", gap: 6 }}><span style={{ width: 92, flex: "none", color: r.pol < 0 ? "#fca5a5" : undefined }}>{r.name} {r.n}</span><span style={{ opacity: 0.75 }}>{ELEMENT_PHASE[r.n][1]}</span></div>)}
          <div style={{ marginTop: 6 }}><strong>Hungers:</strong> {HUNGERS.filter((h) => HUNGER_PHASE[h.key] === openP).map((h) => h.name).join(", ") || "—"}</div>
          <div><strong>Discomfort Responses:</strong> {DISCOMFORT.filter((d) => DISCOMFORT_PHASE[d.name] === openP).map((d) => d.name).join(", ") || "—"}</div>
          <div><strong>V elements:</strong> {Object.keys(V_PHASE).filter((k) => V_PHASE[k] === openP).map((k) => k[0].toUpperCase() + k.slice(1)).join(", ") || "—"}</div>
        </div>
      </div>
      <div style={{ fontSize: 10, opacity: 0.55, lineHeight: 1.5 }}>
        Sheng (generating): Wood → Fire → Earth → Metal → Water → Wood. Ke (controlling): Wood → Earth → Water → Fire → Metal → Wood. A traditional, interpretive map of patterns; not a physiological measurement. Coloured dots on every hexagon show its phase.
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Voices: the researched phrasebank                                    */
/* ------------------------------------------------------------------ */
const TEB = [["thoughts", "Thoughts", "#e8e9ee"], ["emotions", "Emotions", "#f9a8d4"], ["body", "Body", "#fde68a"]];
function VoicesTab({ S, runTurn }) {
  const tts = useSpeech();
  const [cat, setCat] = useState("pos");
  const [sel, setSel] = useState({ pos: 1, neg: 30, hun: "belonging", dis: "Distance" });
  const cov = useMemo(() => voiceCoverage(), []);
  const small = { ...styles.btn, padding: "5px 8px", fontSize: 11 };
  const cats = [["pos", "Positive elements"], ["neg", "Negative elements"], ["hun", "Hungers"], ["dis", "Discomfort"]];
  const items = cat === "pos" ? RRE.filter((r) => r.pol > 0).map((r) => [r.n, `${r.name} ${r.n}`])
    : cat === "neg" ? RRE.filter((r) => r.pol < 0).map((r) => [r.n, `${r.name} ${r.n}`])
    : cat === "hun" ? HUNGERS.map((h) => [h.key, h.name]) : DISCOMFORT.map((d) => [d.name, d.name]);
  const cur = sel[cat];
  const speak = (lines) => { if (tts.available) tts.speak(lines.map((t) => ({ text: t, voice: "buttery" }))).catch(() => {}); };
  const Block = ({ title, data, scale, note }) => (
    <div style={{ ...styles.subCardTight, padding: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, gap: 6 }}>
        <SectionLabel>{title}</SectionLabel>
        {tts.available && <button className="rm-btn" style={{ ...small, padding: "2px 7px", fontSize: 10 }} onClick={() => speak(TEB.flatMap(([k]) => data[k] || []))} aria-label={`Hear ${title}`}>▶ Hear</button>}
      </div>
      {note && <div style={{ fontSize: 10, opacity: 0.6, marginBottom: 6 }}>{note}</div>}
      {TEB.map(([k, l, c]) => data[k] && (
        <div key={k} style={{ display: "flex", gap: 8, marginBottom: 4, fontSize: 11, lineHeight: 1.5 }}>
          <span style={{ width: 58, flex: "none", fontSize: 9, letterSpacing: "0.1em", textTransform: "uppercase", color: c, paddingTop: 2 }}>{l}</span>
          <span style={{ fontStyle: "italic" }}>{data[k].map((t, i) => <span key={i}>{scale && data[k].length > 1 ? <span style={{ fontStyle: "normal", opacity: 0.45, fontSize: 9 }}>{["mild", "medium", "strong"][Math.round((i / (data[k].length - 1)) * 2)]} </span> : null}{t}{i < data[k].length - 1 ? " · " : ""}</span>)}</span>
        </div>
      ))}
    </div>
  );
  const Said = ({ lines }) => (
    <div style={{ ...styles.subCardTight, padding: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
        <SectionLabel>Said aloud</SectionLabel>
        {tts.available && <button className="rm-btn" style={{ ...small, padding: "2px 7px", fontSize: 10 }} onClick={() => speak(lines)} aria-label="Hear what is said">▶ Hear</button>}
      </div>
      {lines.map((t, i) => <div key={i} style={{ fontSize: 12, lineHeight: 1.5, color: "#bfdbfe" }}>“{t}”</div>)}
    </div>
  );
  const Refs = ({ keys }) => <div style={{ fontSize: 10, opacity: 0.55, lineHeight: 1.5 }}>Basis: {keys.map((k) => VOICE_REFS[k].split(".")[0] + ` (${(VOICE_REFS[k].match(/\((\d{4})/) || [, ""])[1]})`).join("; ")}</div>;
  let body = null;
  if (cat === "pos" || cat === "neg") {
    const e = EV[cur];
    body = (
      <>
        {Said({ lines: e.said })}
        {Block({ title: `When ${e.name} lands`, data: e.land, scale: true, note: "Inside the person receiving it, from mild to strong." })}
        {Block({ title: `Sending ${e.name}`, data: e.send, note: "Inside the person who sends it." })}
        {e.absent && Block({ title: `When ${e.name} is missing`, data: e.absent, note: "What a lack of it sounds and feels like over time." })}
        <button className="rm-btn" style={small} onClick={() => runTurn({ to: "self", source: "other", op: e === EV[cur] ? Number(cur) : 1, intensity: 0.7 })}>Send {e.name} to Self/Us in the model</button>
        {Refs({ keys: e.refs })}
      </>
    );
  } else if (cat === "hun") {
    const h = HV[cur];
    body = (
      <>
        {Said({ lines: h.said })}
        {Block({ title: "When the hunger is unmet", data: h.unmet })}
        {Block({ title: "When the hunger is met", data: h.met })}
        {Refs({ keys: h.refs })}
      </>
    );
  } else {
    const d = DV[cur];
    body = (
      <>
        {Said({ lines: d.said })}
        {Block({ title: `Inside ${cur}`, data: d })}
        {Refs({ keys: d.refs })}
      </>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ fontSize: 11, opacity: 0.7, lineHeight: 1.5 }}>
        The words behind every element, hunger and discomfort response: what people say aloud, tell themselves, feel, and notice in the body. The inner voice draws on this phrasebank ({cov.lines} lines across {cov.elements} elements, {cov.hungers} hungers and {cov.discomforts} discomfort responses).
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 4 }} role="tablist">
        {cats.map(([k, l]) => <button key={k} role="tab" aria-selected={cat === k} className="rm-btn" onClick={() => setCat(k)} style={{ ...small, padding: "5px 2px", ...(cat === k ? styles.primaryBtn : null) }}>{l}</button>)}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
        {items.map(([k, l]) => (
          <button key={k} className="rm-btn" onClick={() => setSel((x) => ({ ...x, [cat]: k }))} aria-pressed={cur === k}
            style={{ ...small, padding: "3px 7px", fontSize: 10, background: cur === k ? "rgba(253,230,138,0.16)" : undefined, borderColor: cur === k ? "#fde68a" : undefined }}>{l}</button>
        ))}
      </div>
      {body}
      <div style={{ fontSize: 10, opacity: 0.5, lineHeight: 1.5 }}>Written examples modelled on published research and clinical phrase lists, in everyday British speech; not verbatim quotations. Body sensations follow bodily-maps research: anger as heat in the head and arms, fear in the chest, sadness as heaviness, shame as a hot face and wanting to shrink, love as warmth through the body.</div>
    </div>
  );
}

function RulesTab({ statuses }) {
  const [open, setOpen] = useState(null);
  const counts = Object.values(statuses).reduce((acc, [st]) => ({ ...acc, [st]: (acc[st] || 0) + 1 }), {});
  return (
    <div>
      <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 10, lineHeight: 1.5 }}>Rules of Relationship · R-Model, Andrew Boyton 2026. Each rule is live; select one to read it.</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        {["holds", "active", "risk", "broken", "ended"].filter((k) => counts[k]).map((k) => (
          <span key={k} style={{ fontSize: 10, opacity: 0.85 }}><span style={{ ...styles.dot, background: STATUS[k].color }} />{counts[k]} {STATUS[k].label.toLowerCase()}</span>
        ))}
      </div>
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        {RULES.map((r) => {
          const [st, readout] = statuses[r.n];
          const isOpen = open === r.n;
          return (
            <li key={r.n} style={{ ...styles.ruleRow, borderColor: isOpen ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.06)" }}>
              <button className="rm-btn" style={styles.ruleBtn} onClick={() => setOpen(isOpen ? null : r.n)} aria-expanded={isOpen}>
                <span style={styles.ruleNum}>{r.n}</span>
                <span style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
                  <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 600 }}>{r.title}</span>
                    <Chip status={st} />
                  </span>
                  <span style={{ display: "block", fontSize: 11, opacity: 0.7, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>{readout}</span>
                </span>
              </button>
              {isOpen && (
                <div style={{ padding: "0 10px 10px 40px", fontSize: 11, lineHeight: 1.55 }}>
                  <div style={{ opacity: 0.92 }}>{r.text}</div>
                  <div style={{ marginTop: 8, opacity: 0.65 }}><strong style={{ fontWeight: 600 }}>In the model: </strong>{r.model}</div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* The Model tab: every element of the drawing, grouped as in the baseline register */
function ModelTab({ S, onFocus }) {
  const A = S.anat;
  const groups = [
    { title: "Self/Us and Other(s)", focus: ["self", "other"], rows: [
      ["Boundary · anticlockwise circulation", `Relationship with self · ${pct(A.self.selfRel)} · ${pct(A.other.selfRel)}`],
      ["H | L · Hope / Liberty and outward arrow", `Hope · ${pct(A.self.hope)} · ${pct(A.other.hope)}`],
      ["Viciousness (P | A) and Victim", `Viciousness ${pct(A.self.vicious)} / ${pct(A.other.vicious)} · Victim ${pct(A.self.victim)} / ${pct(A.other.victim)}`],
      ["D · Discomfort", `Stress · ${pct(A.self.stress)} · ${pct(A.other.stress)}`],
      ["Personality · xIntelligence (M) · Identity (P)", `Memory · ${A.self.memory} · ${A.other.memory}`],
      ["Processor · Th Fe Bh → Experience (Ware sequence)", S.eng && S.eng.agents.self.ware ? `Self/Us ${S.eng.agents.self.ware.doors.join("→")} · Other(s) ${S.eng.agents.other.ware.doors.join("→")}` : ""],
      ["State · Di Do Be → Feelings", `Now · ${A.self.state} · ${A.other.state}`],
      ["Experience of Self · EEoS | PEoS | IEoS", `External ${A.self.ext} / ${A.other.ext} · internal ${A.self.int} / ${A.other.int}`],
      ["Vulnerability ⊃ Value ⊃ Vitality", `Vitality · ${pct(A.self.vit)} · ${pct(A.other.vit)}`],
      ["Values · Vision · Victory · Vocabulary", `Alignment ${pct(S.R ? S.R.align : 0)}`],
      ["DNA / Essence → Physis", `Physis · ${pct(A.self.physis)} · ${pct(A.other.physis)}`],
      ["Vital-Base", "Foundation under each cell"],
    ] },
    { title: "Relationship", focus: ["relationship"], rows: [
      ["Solid and dotted rings · S and R", `Vitality ${pct(S.vitality)}`],
      ["Venn: Self and Other(s)", `Overlap grows with Symphysis · ${pct(S.symphysis)}`],
      ["Tsu · To · E (E4)", "Trust self/us · Trust others · the Relationship's Event"],
      ["Faded overlay: the Relationship's own anatomy", `Memory ${Math.round(A.rel.memory)} · State ${A.rel.state}`],
      ["Vital base divider · Status + : −", "Polarity under the Relationship"],
    ] },
    { title: "In-Between, connectors and environment", focus: ["whole"], rows: [
      ["The In-Between", `${inBetweenLabel(S)} · ${S.gap.toFixed(1)}`],
      ["Intention (out) · Perception (in) · Reality", `Uncertainty · ${pct(S.uncertainty.self)} · ${pct(S.uncertainty.other)}`],
      ["S and R between E and each Experience of Self", "Living arcs; EV1 events travel here"],
      ["Top Event box E with S and R to each boundary", "EV2 external events travel here"],
      ["E2 · Environments: Physical and Cultural", `Physical ${pct(S.env.physical)} · Cultural ${pct(S.env.cultural)}`],
      ["Symphysis strands between the Essences", `${symphysisLabel(S.symphysis)}`],
    ] },
    { title: "Catalogues", focus: ["rre", "lower"], rows: [
      ["C-Matrix · 30 Reciprocal Relational Elements", "Odd = policy (Intention out) on top, its even outcome (Perception in) below; lit by co-created level and each simulated turn"],
      ["17 Social, Biological and Psychological Hungers", "Lit by how fed Self/Us and Other(s) are"],
      ["9 Discomfort Responses", "Light when D answers a negative event"],
    ] },
  ];
  return (
    <div>
      <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 10, lineHeight: 1.5 }}>
        Every element of the R-Model 2026 design (baseline BL-1.0), modelled live. Hover any part in the scene to see what it is and what it shows now.
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
        {Object.entries(FOCI).map(([k, f]) => (
          <button key={k} className="rm-btn" style={{ ...styles.btn, padding: "5px 9px", fontSize: 11 }} onClick={() => onFocus(k)}>{f.label}</button>
        ))}
      </div>
      {groups.map((g) => (
        <div key={g.title} style={{ ...styles.subCardTight, marginBottom: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
            <SectionLabel>{g.title}</SectionLabel>
            <span style={{ display: "flex", gap: 4 }}>
              {g.focus.map((f) => <button key={f} className="rm-btn" style={styles.miniBtn} onClick={() => onFocus(f)}>View {FOCI[f].label.split(" ")[0]}</button>)}
            </span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            {g.rows.map(([name, live]) => (
              <div key={name} style={{ fontSize: 11, lineHeight: 1.45 }}>
                <div style={{ fontWeight: 600 }}>{name}</div>
                <div style={{ opacity: 0.65, fontVariantNumeric: "tabular-nums" }}>{live}</div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function KeyTab({ S }) {
  const keyRows = [
    ["E", "Event"], ["H | L", "Hope / Liberty"], ["D", "Discomfort"], ["Tsu", "Trust self/us"], ["To", "Trust others"],
    ["DNA / Essence", "Present DNA / Essence / Past DNA"], ["EEoS | PEoS | IEoS", "Past external experiences of self / Present experience of self / Past internal experience"],
    ["Th", "Thinking"], ["Fe", "Feeling (key: Em = Emotions)"], ["Bh", "Behaving"], ["Di", "Dissociative"], ["Do", "Doing"], ["Be", "Being"], ["P", "Purpose"], ["M", "Memory"], ["P | A", "Passive | Active (Viciousness)"],
  ];
  const list = (items, level, neg) => (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "3px 10px", fontSize: 11 }}>
      {items.map((it) => (
        <div key={it.code} style={{ display: "flex", justifyContent: "space-between", gap: 6, minWidth: 0 }}>
          <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            <span style={{ fontFamily: "ui-monospace, Menlo, monospace", opacity: 0.6, marginRight: 4 }}>{it.code}</span>
            <span style={{ color: neg && neg(it) ? "#fca5a5" : undefined }}>{it.name}</span>
          </span>
          <span style={{ opacity: 0.6, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{level(it)}</span>
        </div>
      ))}
    </div>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={styles.subCardTight}>
        <SectionLabel>Key</SectionLabel>
        <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 10px", fontSize: 11 }}>
          {keyRows.map(([c, m]) => (<React.Fragment key={c}><span style={{ fontWeight: 700 }}>{c}</span><span style={{ opacity: 0.75 }}>{m}</span></React.Fragment>))}
        </div>
        <div style={{ fontSize: 10, opacity: 0.5, marginTop: 8 }}>P | A is read as Passive | Active Viciousness, following the v0.15.0 simulation brief. E2 / E4 are not yet defined in the key (open question Q-09).</div>
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Reciprocal Relational Elements · co-created</SectionLabel>
        {list(RRE, (r) => Math.round((S.levels.rre[r.key] || 0) * 100), (r) => r.pol < 0)}
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Hungers · mean fed</SectionLabel>
        {list(HUNGERS, (h) => Math.round((S.levels.hunger[h.key] || 0) * 100))}
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Discomfort Responses · last used by</SectionLabel>
        {list(DISCOMFORT, (d) => S.discomfortWho[d.name] || "—", () => true)}
      </div>
    </div>
  );
}

const STAGES = ["Rupture", "Recognise", "Repair", "Recover", "Reconcile"];
function RepairTracker({ S, onResponsibility }) {
  const rp = S.rupture;
  if (!rp) {
    return (
      <div style={{ fontSize: 11, opacity: 0.75, lineHeight: 1.6 }}>
        No rupture now. Resilience {pct(S.resilience)} · {S.repairs} of {S.ruptures} ruptures repaired.
        {S.repairs > 0 && <> Each repair has left a gold seam on the Relationship.</>}
      </div>
    );
  }
  const idx = STAGES.indexOf(rp.stage);
  return (
    <div>
      <div style={{ fontSize: 11, marginBottom: 8, lineHeight: 1.5 }}><span style={{ color: "#f87171", fontWeight: 600 }}>Rupture</span><span style={{ opacity: 0.7 }}> · {rp.cause}</span></div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 4, marginBottom: 8 }}>
        {STAGES.map((s, i) => (
          <div key={s} style={{ textAlign: "center" }}>
            <div style={{ height: 4, borderRadius: 2, background: i < idx ? "#fcd34d" : i === idx ? "#f8fafc" : "rgba(255,255,255,0.12)" }} />
            <div style={{ fontSize: 9, marginTop: 4, opacity: i <= idx ? 0.95 : 0.45 }}>{s}</div>
          </div>
        ))}
      </div>
      <div style={{ fontSize: 11, lineHeight: 1.6, opacity: 0.85 }}>
        {IDS.map((id) => (
          <div key={id} style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
            <span style={{ minWidth: 0 }}><strong style={{ fontWeight: 600 }}>{nameOf(id)}</strong> {rp.recognised[id] ? "recognised" : "not yet recognised"} · {rp.responsible[id] ? "responsible" : "not yet responsible"}</span>
            {!rp.responsible[id] && (
              <button className="rm-btn" style={{ ...styles.btn, padding: "4px 8px", fontSize: 11, whiteSpace: "nowrap", flex: "none" }} onClick={() => onResponsibility(id)} aria-label={`${nameOf(id)} takes responsibility`}>Take responsibility</button>
            )}
          </div>
        ))}
        {rp.stage === "Reconcile" && <div style={{ opacity: 0.7, marginTop: 4 }}>Reconciles when Self/Us and Other(s) next come together.</div>}
      </div>
    </div>
  );
}

function RelationshipTab({ S, R, self, other, profile, onEnd, onBegin, onResponsibility }) {
  const L = S.life;
  const age = (L.phase === "living" ? S.t : L.endT) - L.startT;
  const list = (items, empty) => (items.length ? items.join(" · ") : empty);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={styles.subCardTight}>
        <SectionLabel>Life course · Rule 4</SectionLabel>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div style={{ fontSize: 12, lineHeight: 1.5 }}>
            <strong style={{ fontWeight: 600 }}>{L.phase === "living" ? "Living" : L.phase === "ending" ? "Ending" : "Ended"}</strong>
            <span style={{ opacity: 0.7, fontVariantNumeric: "tabular-nums" }}> · relationship {L.count} · age {fmtClock(age)}</span>
            {L.phase !== "living" && <div style={{ fontSize: 11, opacity: 0.7 }}>{L.cause}. Self/Us and Other(s) continue, carrying what they grew.</div>}
          </div>
          {L.phase === "living" && <button className="rm-btn" style={styles.btn} onClick={onEnd}>End relationship</button>}
          {L.phase === "ended" && <button className="rm-btn" style={{ ...styles.btn, ...styles.primaryBtn }} onClick={onBegin}>Begin a new relationship</button>}
        </div>
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>The Relationship, a living entity · Rules 2 and 3</SectionLabel>
        <div style={{ fontSize: 11, opacity: 0.6, marginBottom: 8 }}>Observed, never touched: the Relationship cannot be selected or edited.</div>
        <Meter label="Vitality" value={S.vitality} from={self.color} to={other.color} compact />
        <div style={{ fontSize: 11, lineHeight: 1.65 }}>
          <div><strong style={{ fontWeight: 600 }}>Needs</strong> <span style={{ opacity: 0.75 }}>{list(profile.needs, "nothing pressing")}</span></div>
          <div><strong style={{ fontWeight: 600 }}>Strengths</strong> <span style={{ opacity: 0.75 }}>{list(profile.strengths, "none yet")}</span></div>
          <div><strong style={{ fontWeight: 600 }}>Vulnerabilities</strong> <span style={{ opacity: 0.75 }}>{list(profile.vulnerabilities, "none showing")}</span></div>
          <div><strong style={{ fontWeight: 600 }}>Patterns</strong> <span style={{ opacity: 0.75 }}>{list(profile.patterns, "still forming")}</span></div>
        </div>
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Triadic structure · Rule 15</SectionLabel>
        {[["Self/Us ↔ Self/Us", R.srS, self.color], ["Other(s) ↔ Other(s)", R.srO, other.color], ["Self/Us ↔ Other(s)", S.vitality, "#e8e9ee"]].map(([l, v, c]) => (
          <Meter key={l} label={l} value={v} from={c} to={c} labelFn={null} compact />
        ))}
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontSize: 20, fontWeight: 700, whiteSpace: "nowrap", color: R.emergent && S.exists > 0.15 ? "#fde68a" : "rgba(232,233,238,0.45)" }}>1 + 1 + 1 = {R.emergent && S.exists > 0.15 ? "5" : "3"}</span>
          <span style={{ fontSize: 11, opacity: 0.65 }}>{R.emergent && S.exists > 0.15 ? "All three strong: the whole exceeds its parts." : "Each must be whole within themselves (Trust self/us and Value, 60+) for the whole to exceed the parts."}</span>
        </div>
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Rupture and repair · Rules 8 and 10</SectionLabel>
        <RepairTracker S={S} onResponsibility={onResponsibility} />
      </div>
      <div style={styles.subCardTight}>
        <SectionLabel>Transitions · Rule 17</SectionLabel>
        {S.transitions.length === 0 && <div style={{ fontSize: 11, opacity: 0.55 }}>No transitions yet. Trigger events or change values to see states change.</div>}
        <div style={{ fontSize: 11, lineHeight: 1.55, display: "flex", flexDirection: "column", gap: 4 }}>
          {S.transitions.slice(0, 6).map((tr) => (
            <div key={tr.id} style={{ display: "grid", gridTemplateColumns: "40px 1fr", gap: 6 }}>
              <span style={{ opacity: 0.5, fontVariantNumeric: "tabular-nums" }}>{fmtClock(tr.t)}</span>
              <span style={{ minWidth: 0 }}><strong style={{ fontWeight: 600 }}>{tr.who}</strong> {tr.from} → {tr.to}<br /><span style={{ opacity: 0.6 }}>{tr.role}</span></span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function FieldTab({ field, setField, self, other, S, R, ledger, autonomyAmount, setAutonomyAmount, env, setEnv }) {
  const L = ledger.current;
  const selfStatus = autonomyStatus("self", autonomy.t), otherStatus = autonomyStatus("other", autonomy.t);
  return (
    <div>
      <Slider id="field" label="Relational Field / Mutual Awareness" value={field * 100} onChange={(v) => setField(v / 100)} />
      <Meter label="Relationship" sub="co-created vitality" value={S.vitality} from={self.color} to={other.color} />
      <div style={{ marginBottom: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5, gap: 8 }}>
          <span><strong style={{ fontWeight: 600 }}>The In-Between</strong><span style={{ opacity: 0.5, marginLeft: 6 }}>distance</span></span>
          <span style={{ opacity: 0.8, fontVariantNumeric: "tabular-nums" }}>{inBetweenLabel(S)} · {S.gap.toFixed(1)}</span>
        </div>
        <div style={{ ...styles.barTrack, position: "relative" }}>
          <div style={{ ...styles.barFill, width: `${clamp(S.gap / GAP_MAX, 0, 1) * 100}%`, background: "linear-gradient(90deg, rgba(232,233,238,0.35), rgba(232,233,238,0.8))" }} />
          <div style={{ position: "absolute", left: `${(REST_GAP / GAP_MAX) * 100}%`, top: -2, bottom: -2, width: 1, background: "rgba(255,255,255,0.6)" }} />
        </div>
      </div>
      <Meter label="Alignment" sub="four V's" value={R.align} from="#a7f3d0" to="#a7f3d0" labelFn={alignmentLabel} />
      <div style={{ marginBottom: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5, gap: 8 }}>
          <span><strong style={{ fontWeight: 600 }}>Reciprocity</strong><span style={{ opacity: 0.5, marginLeft: 6 }}>contribution</span></span>
          <span style={{ opacity: 0.8, textAlign: "right" }}>{R.rec.label}</span>
        </div>
        <div style={{ ...styles.barTrack, position: "relative", height: 8 }}>
          <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${R.rec.a / 2}%`, background: self.color, opacity: 0.85 }} />
          <div style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: `${R.rec.b / 2}%`, background: other.color, opacity: 0.85 }} />
          <div style={{ position: "absolute", left: "50%", top: -2, bottom: -2, width: 1, background: "rgba(255,255,255,0.5)" }} />
        </div>
        <div style={{ fontSize: 10, opacity: 0.55, marginTop: 4 }}>Tokens · Self/Us {L.self.deposited} invested · Other(s) {L.other.deposited} invested</div>
      </div>
      <div style={{ ...styles.subCard, marginBottom: 10 }}>
        <Meter label="Symphysis" sub="growing together" value={S.symphysis} from={self.color} to={other.color} labelFn={symphysisLabel} />
        <Slider id="autonomy" label="Connected autonomy" hint="freedom to roam" value={autonomyAmount * 100} onChange={(v) => setAutonomyAmount(v / 100)} accent="#c4b5fd" />
        <div style={{ fontSize: 11, lineHeight: 1.6, opacity: 0.8 }}>
          <span style={{ color: self.color }}>Self/Us</span> {selfStatus} · <span style={{ color: other.color }}>Other(s)</span> {otherStatus}
          <br /><span style={{ opacity: 0.6 }}>{S.reunions} return{S.reunions === 1 ? "" : "s"}</span>
        </div>
      </div>
      <div style={{ ...styles.subCard }}>
        <SectionLabel>E2 · Environments: Physical and Cultural</SectionLabel>
        <Slider id="env-physical" label="Physical" hint="hostile ↔ supportive" value={env.physical * 100} onChange={(v) => setEnv((e) => ({ ...e, physical: v / 100 }))} accent="#86efac" compact />
        <Slider id="env-cultural" label="Cultural" hint="hostile ↔ supportive" value={env.cultural * 100} onChange={(v) => setEnv((e) => ({ ...e, cultural: v / 100 }))} accent="#fcd34d" compact />
        <div style={{ fontSize: 10, opacity: 0.55 }}>A hostile environment raises stress and makes auto external events harsher; a supportive one feeds Safety and Belonging.</div>
      </div>
    </div>
  );
}

function LeftPanel({ tab, setTab, narrow, children, embedded }) {
  const tabs = [["model", "Model"], ["simulate", "Simulate"], ["allostasis", "Allostasis"], ["time", "Time·Energy"], ["sensing", "Sensing"], ["elements", "Elements"], ["qi", "Qi · 5 Elements"], ["voices", "Voices"], ["rules", "Rules"], ["field", "Field"], ["relationship", "Relationship"], ["key", "Key"]];
  if (embedded) {
    return (
      <div>
        <div role="tablist" aria-label="Simulation panels" style={styles.tabs}>
          {tabs.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className="rm-btn" style={{ ...styles.tab, ...(tab === id ? styles.tabActive : null), minHeight: narrow ? 44 : undefined }} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>
        {children}
      </div>
    );
  }
  return (
    <div style={{ ...styles.glass, ...styles.panel, top: narrow ? 12 : 20, left: narrow ? 12 : 20, width: narrow ? "calc(100% - 24px)" : 360, maxHeight: narrow ? "42vh" : "calc(100% - 40px)" }}>
      <div style={{ fontSize: 10, letterSpacing: "0.22em", opacity: 0.5, marginBottom: 4 }}>THE RELATIONSHIP LAB · R-MODEL 2026</div>
      <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 2 }}>Self/Us, Relationship, Other(s)</div>
      <div style={{ fontSize: 12, opacity: 0.55, marginBottom: 12 }}>The design baseline, conceptualised as a living model</div>
      <div role="tablist" aria-label="Panels" style={styles.tabs}>
        {tabs.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className="rm-btn" style={{ ...styles.tab, ...(tab === id ? styles.tabActive : null) }} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {children}
    </div>
  );
}

function EventTimeline({ events, t }) {
  const W = 284, H = 40;
  const x = (age) => W - (age / 60) * W;
  return (
    <svg viewBox={`0 0 ${W} ${H + 14}`} width="100%" role="img" aria-label="Event timeline, last 60 seconds" style={{ display: "block" }}>
      <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke="rgba(255,255,255,0.15)" />
      {[0, 15, 30, 45, 60].map((s) => (
        <g key={s}>
          <line x1={x(s)} y1={H / 2 - 4} x2={x(s)} y2={H / 2 + 4} stroke="rgba(255,255,255,0.25)" />
          <text x={Math.min(Math.max(x(s), 10), W - 12)} y={H + 11} fontSize="9" fill="rgba(232,233,238,0.5)" textAnchor="middle">{s === 0 ? "now" : `−${s}s`}</text>
        </g>
      ))}
      {events.map((e) => {
        const age = t - e.t0;
        if (age < 0 || age > 60) return null;
        const cx = x(age), cy = e.type === "EV1" ? H / 2 - 9 : H / 2 + 9, sz = 9 + 4 * e.intensity;
        return (
          <g key={e.id}>
            <rect x={cx - sz / 2} y={cy - sz / 2} width={sz} height={sz} rx="1.5" fill={VALENCE_COLOR[e.valence]} />
            <text x={cx} y={cy + 2.4} fontSize="6.5" fontWeight="800" textAnchor="middle" fill="#08090d">{e.type === "EV1" ? "1" : "2"}</text>
          </g>
        );
      })}
      <text x="2" y="9" fontSize="9" fill="rgba(232,233,238,0.5)">EV1</text>
      <text x="2" y={H - 1} fontSize="9" fill="rgba(232,233,238,0.5)">EV2</text>
    </svg>
  );
}

function EventsPanel({ onTrigger, intensity, setIntensity, ev2Target, setEv2Target, auto, setAuto, events, log, t, ev1Allowed }) {
  return (
    <div style={{ ...styles.glass, ...styles.card }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 12 }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>Events in time</div>
        <label htmlFor="auto-events" style={{ fontSize: 11, opacity: 0.75, display: "flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
          <input id="auto-events" type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />Auto events
        </label>
      </div>
      <div style={styles.eventRow}>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <span style={styles.evBadge}>EV1</span>
          <div style={{ fontSize: 11, opacity: 0.7 }}>{ev1Allowed ? "Inside the Relationship · from its E" : "No Relationship exists for an inside event"}</div>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <button className="rm-btn" disabled={!ev1Allowed} style={{ ...styles.btn, color: VALENCE_COLOR[1], opacity: ev1Allowed ? 1 : 0.4 }} onClick={() => onTrigger("EV1", 1)}>+ Positive</button>
          <button className="rm-btn" disabled={!ev1Allowed} style={{ ...styles.btn, color: VALENCE_COLOR[-1], opacity: ev1Allowed ? 1 : 0.4 }} onClick={() => onTrigger("EV1", -1)}>− Negative</button>
        </div>
      </div>
      <div style={styles.eventRow}>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <span style={styles.evBadge}>EV2</span>
          <div style={{ fontSize: 11, opacity: 0.7 }}>
            External · top E, on{" "}
            <select id="ev2-target" value={ev2Target} onChange={(e) => setEv2Target(e.target.value)} style={{ ...styles.select, padding: "2px 4px", fontSize: 11 }} aria-label="EV2 target">
              <option value="self">Self/Us</option><option value="other">Other(s)</option><option value="both">Both</option>
            </select>
          </div>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <button className="rm-btn" style={{ ...styles.btn, color: VALENCE_COLOR[1] }} onClick={() => onTrigger("EV2", 1)}>+ Positive</button>
          <button className="rm-btn" style={{ ...styles.btn, color: VALENCE_COLOR[-1] }} onClick={() => onTrigger("EV2", -1)}>− Negative</button>
        </div>
      </div>
      <Slider id="event-intensity" label="Event intensity" value={intensity * 100} onChange={(v) => setIntensity(v / 100)} accent="#e8e9ee" />
      <EventTimeline events={events} t={t} />
      <div style={{ marginTop: 8, fontSize: 11, lineHeight: 1.55, display: "flex", flexDirection: "column", gap: 6 }}>
        {log.length === 0 && <div style={{ opacity: 0.5 }}>No events yet. Trigger EV1 or EV2 to see S travel in, the stimulus processed along the spine, and R return.</div>}
        {log.slice(0, 3).map((l) => (
          <div key={l.id} style={{ display: "grid", gridTemplateColumns: "40px 1fr", gap: 6 }}>
            <span style={{ opacity: 0.5, fontVariantNumeric: "tabular-nums" }}>{l.clock}</span>
            <span style={{ minWidth: 0 }}>
              <strong style={{ fontWeight: 600, color: VALENCE_COLOR[l.valence] }}>{l.title}</strong><span style={{ opacity: 0.6 }}> {l.where}</span>
              <br /><span style={{ opacity: 0.85 }}>{l.resp}</span>
              <br /><span style={{ opacity: 0.55 }}>{l.pred}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Inspector({ entity, effective, S, pinned, onChange, onClose }) {
  const id = entity.id;
  const A = S.anat[id];
  const [openRre, setOpenRre] = useState(false);
  const growth = Object.entries(S.growth[id]).map(([k, v]) => [k, Math.round(v)]).filter(([, v]) => v !== 0);
  const labelFor = (k) => (RRE_BY_KEY[k] ? RRE_BY_KEY[k].name : ([...VEES, ...VITAL, ...CORE].find((d) => d.key === k) || {}).label || k);
  const slider = (d, accent) => (
    <Slider key={d.key} id={`${id}-${d.key}`} label={d.label} hint={d.hint} value={entity.values[d.key]} accent={accent} disabled={!pinned} compact
      onChange={(val) => onChange(id, { values: { [d.key]: val } })}
      note={effective.values[d.key] !== entity.values[d.key] ? `now ${effective.values[d.key]}` : null} />
  );
  return (
    <div style={{ ...styles.glass, ...styles.card }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
        <span style={{ ...styles.dot, width: 12, height: 12, background: entity.color, boxShadow: `0 0 12px ${entity.color}` }} />
        {pinned ? <input id={`name-${id}`} value={entity.name} onChange={(e) => onChange(id, { name: e.target.value })} style={styles.textInput} aria-label="Name" />
          : <div style={{ fontSize: 15, fontWeight: 600, flex: 1 }}>{entity.name}</div>}
        <span style={styles.tag}>{S.states[id] || "Steady"}</span>
        {pinned && <button className="rm-btn" style={styles.iconBtn} onClick={onClose} aria-label="Close inspector">✕</button>}
      </div>
      {!pinned && <div style={{ fontSize: 11, opacity: 0.5, marginBottom: 10 }}>Click the cell to pin and edit</div>}

      <SectionLabel>Live anatomy</SectionLabel>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px 12px", fontSize: 11, marginBottom: 8 }}>
        <span>State <strong>{A.state}</strong></span>
        <span>Processor <strong>{A.mode}</strong></span>
        <span>Memory <strong>{A.memory}</strong></span>
        <span>EEoS {A.ext} · IEoS {A.int}</span>
        <span style={{ gridColumn: "1 / -1" }}>Last Discomfort Response <strong>{A.discomfort || "none"}</strong></span>
      </div>
      <Meter label="Physis" sub={`Relationship adds ${Math.round(S.support * 30)}%`} value={A.physis} from="#ffffff" to={entity.color} labelFn={null} compact />
      <Meter label="H | L · Hope" value={A.hope} from="#fde68a" to="#fde68a" labelFn={null} compact />
      <Meter label="D · Discomfort" sub={`capacity ${pct(capacity(effective.values, S.resilience))}`} value={A.stress} from="#fcd34d" to="#f87171" labelFn={null} compact />
      <Meter label="Victim · Viciousness" sub={`${pct(A.victim)} · ${pct(A.vicious)}`} value={Math.max(A.victim, A.vicious)} from="#f472b6" to="#f87171" labelFn={null} compact />
      <Meter label="Responsibility" sub="Rule 8" value={responsibility(effective.values)} from="#a7f3d0" to="#a7f3d0" labelFn={null} compact />
      <Meter label={`Uncertainty about ${nameOf(counterpart(id))}`} sub="Rule 11" value={S.uncertainty[id]} from="#c4b5fd" to="#c4b5fd" labelFn={null} compact />

      <SectionLabel>Core</SectionLabel>
      {CORE.map((d) => slider(d, entity.color))}
      <SectionLabel>Vulnerability · Value · Vitality</SectionLabel>
      {VITAL.map((d) => slider(d, entity.color))}
      <SectionLabel>The four V's</SectionLabel>
      {VEES.map((d) => slider(d, entity.color))}

      <button className="rm-btn" style={{ ...styles.linkBtn, marginTop: 4, marginBottom: 8 }} onClick={() => setOpenRre((o) => !o)} aria-expanded={openRre}>
        {openRre ? "Hide" : "Show"} the 30 Reciprocal Relational Elements
      </button>
      {openRre && (
        <div>
          <SectionLabel>Positive (what {entity.name} brings)</SectionLabel>
          {RRE.filter((r) => r.pol > 0).map((r) => slider({ key: r.key, label: r.name, hint: r.code }, entity.color))}
          <SectionLabel>Negative</SectionLabel>
          {RRE.filter((r) => r.pol < 0).map((r) => slider({ key: r.key, label: r.name, hint: r.code }, "#f87171"))}
        </div>
      )}

      <SectionLabel>Hungers · Rule 14</SectionLabel>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "5px 12px", marginBottom: 10 }}>
        {HUNGERS.map((h) => (
          <div key={h.key}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, marginBottom: 2 }}>
              <span><span style={{ ...styles.dot, width: 6, height: 6, background: h.color }} />{h.name}</span>
              <span style={{ opacity: 0.7, fontVariantNumeric: "tabular-nums" }}>{Math.round(S.hungers[id][h.key] * 100)}</span>
            </div>
            <div style={{ ...styles.barTrack, height: 4 }}><div style={{ ...styles.barFill, width: `${S.hungers[id][h.key] * 100}%`, background: h.color }} /></div>
          </div>
        ))}
      </div>
      <SectionLabel>Grown through the Relationship · Rule 9</SectionLabel>
      <div style={{ fontSize: 11, opacity: 0.8, lineHeight: 1.5 }}>
        {growth.length ? growth.slice(0, 10).map(([k, v]) => `${labelFor(k)} ${v > 0 ? "+" : ""}${v}`).join(" · ") : "No change yet."}
      </div>
      {pinned && (
        <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap", alignItems: "center" }}>
          <input id={`color-${id}`} type="color" value={entity.color} onChange={(e) => onChange(id, { color: e.target.value })} style={styles.colorInput} aria-label="Colour" />
          <button className="rm-btn" style={styles.btn} onClick={() => onChange(id, { values: randomEntityValues() })}>Randomise</button>
        </div>
      )}
    </div>
  );
}

function HoverCard({ info, S }) {
  if (!info) return null;
  return (
    <div style={{ ...styles.glass, ...styles.hoverCard }}>
      <div style={{ fontSize: 13, fontWeight: 700 }}>{info.title}</div>
      {info.key && <div style={{ fontSize: 11, opacity: 0.75, marginTop: 2 }}>Key: {info.key}</div>}
      {info.model && <div style={{ fontSize: 11, opacity: 0.85, marginTop: 6, lineHeight: 1.5 }}>{info.model}</div>}
      {info.live && <div style={{ fontSize: 11, marginTop: 6, color: "#fde68a", fontVariantNumeric: "tabular-nums" }}>{info.live(S)}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Root                                                                */
/* ------------------------------------------------------------------ */

/** Mobile (touch, landscape-first) or desktop layout, and whether a touch device is held in portrait. */
function useLayoutMode() {
  const read = () => {
    if (typeof window === "undefined") return { mobile: false, portrait: false, touch: false };
    const w = window.innerWidth, h = window.innerHeight;
    const touch = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    const mobile = w < 980 || h < 560;
    return { mobile, portrait: touch && mobile && h > w, touch };
  };
  const [m, setM] = useState(read);
  useEffect(() => {
    const on = () => setM((prev) => { const n = read(); return n.mobile === prev.mobile && n.portrait === prev.portrait && n.touch === prev.touch ? prev : n; });
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    return () => { window.removeEventListener("resize", on); window.removeEventListener("orientationchange", on); };
  }, []);
  return m;
}

/** If the 3D renderer fails, fall back to the 2D diagram and say why. */
class Canvas3DBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(err) { if (this.props.onError) this.props.onError(err); }
  render() { return this.state.failed ? null : this.props.children; }
}

function useIsNarrow(breakpoint = 860) {
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.innerWidth < breakpoint);
  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < breakpoint);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [breakpoint]);
  return narrow;
}

const mergeEntity = (e, patch) => ({ ...e, ...patch, values: patch.values ? { ...e.values, ...patch.values } : e.values });

/* ------------------------------------------------------------------ */
/* Inner voice: the self talking to itself, from the live model state   */
/* ------------------------------------------------------------------ */

const VOICE_OPTIONS = ["buttery", "airy", "glassy", "rounded"];
const CHANNELS = [
  { key: "said", label: "Said aloud", color: "#93c5fd", rate: 1.0 },
  { key: "thoughts", label: "Thoughts", color: "#e8e9ee", rate: 1.05 },
  { key: "emotions", label: "Emotions", color: "#f9a8d4", rate: 0.95 },
  { key: "body", label: "Body", color: "#fde68a", rate: 0.88 },
];
const lvl = (v) => (v < 0.25 ? "low" : v < 0.5 ? "moderate" : v < 0.75 ? "high" : "very high");

function useCapability(name) {
  const [cap, setCap] = useState(undefined);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const c = typeof window !== "undefined" && window.claude && typeof window.claude.use === "function" ? await window.claude.use(name) : null;
        if (live) setCap(c || null);
      } catch (e) {
        if (live) setCap(null);
      }
    })();
    return () => { live = false; };
  }, [name]);
  return cap;
}

/** Plain-language reading of one person's live state, for the inner voice. No numbers leave this function. */
function innerState(S, who) {
  const D = S.eng;
  ensureAllo(D);
  const A = D.agents[who], X = A.allo, them = nameOf(counterpart(who));
  const hist = D.history;
  const last = hist[hist.length - 1];
  const happened = [];
  let reaction = null;
  if (last) {
    if (last.actor === who) {
      const st = last.stimulus;
      if (st.perceived) happened.push(`${them} just did something that landed as ${st.perceived.name}${st.misread ? ` (they actually meant ${st.intended.name})` : ""}`);
      else happened.push(`what just hit: ${st.source}`);
      reaction = last.route === "Vital-Base"
        ? `I held it and thought it through, then answered with ${last.response.emitted.name}`
        : `it was too much; I went into ${last.defense.name} and came back with ${last.response.emitted.name}${last.response.perceivedAs.misread ? `, which they took as ${last.response.perceivedAs.name}` : ""}`;
    } else {
      happened.push(`${them} just responded to me with ${last.response.perceivedAs.name}${last.response.perceivedAs.misread ? ` (they meant ${last.response.emitted.name})` : ""}`);
    }
  }
  const ev = [...D.allo.log].reverse().find((l) => l.event && l.event.endsWith(nameOf(who)) && D.day - l.day <= 7);
  if (ev) happened.push(`recent life event: ${ev.event.split(" · ")[0]}`);
  const strains = Object.entries(X.strains).filter(([, v]) => v > 0.2).map(([k]) => STRAINS[k]);
  if (X.careAuto > 0.2) strains.push(`caring for ${them}, who is struggling`);
  const dissoc = A.defense && A.defense.name === "Dissociation";
  const q = `${X.I >= 0 ? "I+" : "I−"}${X.U >= 0 ? "U+" : "U−"}`;
  const err = (k) => Math.max(0, 0.6 - A.hunger[k]);
  const needs = ENG_HUNGERS.map((h) => [h.name, err(h.key)]).filter(([, e]) => e > 0.12).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n);
  const landed = last
    ? last.actor === who
      ? last.stimulus.perceived ? { n: last.stimulus.perceived.n, I: clamp(0.5 * Math.abs(last.stimulus.valencePerceived ?? 0.5) + 0.5 * (last.stimulus.intensity ?? 0.5), 0, 1) } : null
      : { n: last.response.perceivedAs.n, I: clamp(0.5 * Math.abs(last.response.perceivedAs.valence ?? 0.5) + 0.5 * (last.response.intensity ?? 0.5), 0, 1) }
    : null;
  const sent = last && last.actor === who ? { n: last.response.emitted.n, I: last.response.intensity ?? 0.5 } : null;
  const defenseName = last && last.actor === who && last.route !== "Vital-Base" && last.defense ? last.defense.name : null;
  const hungerUnmet = ENG_HUNGERS.map((h) => [h.key, err(h.key)]).filter(([, e]) => e > 0.12).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k);
  const metH = ENG_HUNGERS.map((h) => [h.key, A.hunger[h.key]]).filter(([, v]) => v > 0.8).sort((a, b) => b[1] - a[1])[0];
  const missing = A.tea ? [[1, A.tea.careIn], [6, A.tea.commitIn]].filter(([, v]) => v < 0.12).map(([n]) => n) : [];
  return {
    landed, sent, defenseName, hungerUnmet, hungerMet: metH ? metH[0] : null, missing,
    who: nameOf(who), them, happened, reaction, strains, needs,
    egoState: EGO_NAME[X.egoNow], lifePosition: LIFE_POSITION[q], quadrant: q,
    doors: A.ware ? A.ware.doors.map((c) => CHANNEL_NAME[c]) : null, contact: A.ware && A.ware.contact ? { ch: CHANNEL_NAME[A.ware.contact], door: ["open", "target", "trap"][A.ware.pos] } : null,
    sensed: A.ware ? A.ware.sense.overall : 0.5, misalign: D.ware ? D.ware.misalign : 0,
    patterns: D.health ? [...D.health.active.syn.map((x) => x.name), ...D.health.active.con.map((x) => x.name)] : [],
    commitment: A.health ? A.health.commitment : 0.6,
    relationship: ATTRACTORS[D.allo.state].split(" · ")[1],
    feelings: {
      hurt: X.socialPain, shame: X.shame, anger: Math.max(A.shadow.viciousA, X.Rext * 0.8), withdrawal: A.shadow.viciousP,
      victim: A.shadow.victim, fear: clamp(X.arousal * (0.5 + err("safety") * 2), 0, 1), sadness: X.dep,
      numb: dissoc ? 0.9 : clamp(0.7 - X.opioid, 0, 1), warmth: last && last.actor === who && last.stimulus.perceived && OP[last.stimulus.perceived.n].v > 0.4 ? 0.7 : 0,
      calm: clamp(X.vagal - X.arousal, 0, 1), betrayal: X.betrayal,
    },
    body: {
      heart: clamp(1 - X.vagal + 0.5 * X.arousal, 0, 1), breath: X.arousal, wired: X.cortisol, aches: X.inflam, head: X.bp, chest: X.socialPain,
      surge: X.surge, tired: clamp(X.hpa + X.inflam * 0.5, 0, 1), clarity: X.adult,
    },
    agency: A.tea ? A.tea.agency : 0.5, energy: A.tea ? A.tea.energy : 0.5, timeStretch: A.tea ? A.tea.feltRatio : 1,
    lifeOption: A.tea && A.tea.option ? A.tea.option : null,
    crisis: D.allo.state >= 3 || Math.max(X.Rint, X.Rext) > 0.5,
    trajectory: X.trajectory,
    seed: D.t * 31 + D.day * 7 + (who === "self" ? 0 : 3),
  };
}

function describeForClaude(st) {
  const L = (o) => Object.entries(o).map(([k, v]) => `${k}: ${lvl(v)}`).join(", ");
  return [
    `Person: ${st.who}. The other person: ${st.them}.`,
    st.happened.length ? `What just happened: ${st.happened.join("; ")}.` : "Nothing new has just happened; they are between moments.",
    st.reaction ? `How they reacted inside: ${st.reaction}.` : "",
    `Ego state in charge: ${st.egoState}. Life position: ${st.lifePosition}.`,
    st.doors ? `They take things in first through ${st.doors[0]}, change happens through ${st.doors[1]}, and they are most defended in ${st.doors[2]}.${st.contact ? ` The latest thing reached them through ${st.contact.ch}, their ${st.contact.door} door${st.contact.door === "trap" ? ", so it felt like being pushed where they are most guarded" : st.contact.door === "open" ? ", so it was easy to take in" : ""}.` : ""}` : "",
    st.patterns.length ? `Patterns between them right now: ${st.patterns.join(", ")}.` : "",
    `How committed they feel: ${lvl(st.commitment)}.`,
    `How alive the relationship feels to them: ${lvl(st.sensed)}. How out of step the two of them are: ${lvl(st.misalign)}.`,
    `Relationship right now: ${st.relationship}.`,
    st.strains.length ? `Background strain: ${st.strains.join(", ")}.` : "",
    st.needs.length ? `Unmet needs: ${st.needs.join(", ")}.` : "",
    `Feelings (intensity): ${L(st.feelings)}.`,
    `Body (intensity): ${L(st.body)}. heart = how fast and hard it beats; clarity = how clearly they can think.`,
    `Energy left: ${lvl(st.energy)}. Sense of choice over their own response (Liberty): ${lvl(st.agency)}. Time feels ${st.timeStretch > 1.15 ? "stretched, dragging" : st.timeStretch < 0.92 ? "fast, busy" : "ordinary"}.`,
    st.lifeOption ? `They have lost their sense of choice and an old coping plan is running: ${st.lifeOption === "collapse" ? "folding inward" : st.lifeOption === "explode" ? "blowing up outward" : st.lifeOption === "dissolve" ? "checking out, going absent" : "wanting to walk away and start again"}.` : "",
    st.crisis ? "They are in crisis and overwhelmed." : "",
  ].filter(Boolean).join("\n");
}

function claudePrompt(st, channels) {
  return `You are writing the private inner voice of one person in a relationship simulation (the R-Model). Write what is going on inside them right now, in the first person, in everyday unedited words: how people really talk to themselves. Fragments, half-sentences, false starts, repeats, "ok", "god", "just", British everyday speech. No polish, no therapy language, no model terms, no numbers, no names of elements or states.

Write only these channels: ${channels.join(", ")}.
- said: the one short thing they say out loud to the other person right now (plain speech, no quotation marks); an empty string if they would say nothing.
- thoughts: what they are telling themselves, about the moment and the other person.
- emotions: what they feel, named the way a person would ("gutted", "on edge", "warm"), mixed feelings allowed.
- body: physical sensations matching the body readings (heartbeat, breath, chest, stomach, jaw, shoulders, head, tiredness, aches, numbness, heat).
Each channel: one to three short sentences, at most 40 words. Stay faithful to the state below; low intensities should sound mild.

Safety: never voice wanting to die, self-harm, or hurting anyone, even in crisis. Express overwhelm, hurt, rage or numbness in plain, non-specific words instead, and in crisis let the thoughts reach toward needing to talk to someone.

Reply with JSON only, an object with exactly the keys ${channels.map((c) => `"${c}"`).join(", ")}.

STATE
${describeForClaude(st)}

PHRASEBANK (researched examples of how people in this situation talk and feel; draw on their register and body sensations, do not copy them word for word)
${libraryAnchors(st).join("\n")}`;
}

/** Research-based example lines from the voice library that match this moment. */
function libraryAnchors(st) {
  const out = [];
  const add = (label, arr) => { if (arr && arr.length) out.push(`${label}: ${arr.slice(0, 3).join(" / ")}`); };
  if (st.landed && EV[st.landed.n]) { const e = EV[st.landed.n].land; add("thoughts when it lands", e.thoughts); add("emotions when it lands", e.emotions); add("body when it lands", e.body); }
  if (st.defenseName && DV[st.defenseName]) { const d = DV[st.defenseName]; add("thoughts in this defence", d.thoughts); add("body in this defence", d.body); }
  if (st.sent && EV[st.sent.n]) { add("said aloud", EV[st.sent.n].said); add("inside while sending it", [...EV[st.sent.n].send.thoughts, ...EV[st.sent.n].send.body]); }
  for (const k of st.hungerUnmet) if (HV[k]) add(`unmet need (${k})`, [...HV[k].unmet.thoughts.slice(0, 2), ...HV[k].unmet.body.slice(0, 1)]);
  for (const n of st.missing) if (EV[n] && EV[n].absent) add(`missing ${EV[n].name.toLowerCase()}`, EV[n].absent.thoughts);
  return out.length ? out : ["(nothing specific; ordinary moment)"];
}

/** Built-in wording when Claude is not available or the turn was not started by a click. */
function templateVoice(st, channels) {
  let s = st.seed;
  const pick = (arr) => arr[(s = (s * 9301 + 49297) % 233280) % arr.length];
  const F = st.feelings, B = st.body;
  const top = (cands, n) => cands.filter((c) => c[0] > 0.3).sort((a, b) => b[0] - a[0]).slice(0, n).map((c) => pick(c[1]));
  const out = {};
  const sd = st.seed;
  const L = st.landed && EV[st.landed.n] ? EV[st.landed.n] : null;
  const Snt = st.sent && EV[st.sent.n] ? EV[st.sent.n] : null;
  const Df = st.defenseName && DV[st.defenseName] ? DV[st.defenseName] : null;
  const Hu = st.hungerUnmet.map((k) => HV[k]).filter(Boolean);
  const Ms = st.missing.map((n) => EV[n]).filter((e) => e && e.absent);
  const Hm = !Hu.length && st.hungerMet && HV[st.hungerMet] ? HV[st.hungerMet] : null;
  const lib = (key) => {
    const r = [];
    if (L) r.push(pickBy(L.land[key], st.landed.I, sd));
    if (Df) r.push(pick(Df[key]));
    else if (Snt && (!L || st.sent.n !== st.landed.n)) r.push(pick(Snt.send[key]));
    if (Hu[0]) r.push(pick(Hu[0].unmet[key]));
    if (Ms[0]) r.push(pick(Ms[0].absent[key]));
    if (!r.length && Hm) r.push(pick(Hm.met[key]));
    return r.filter(Boolean);
  };
  if (channels.includes("said") && Snt) out.said = pickBy(Snt.said, st.sent.I, sd);
  if (channels.includes("thoughts")) {
    const t = [];
    const h = st.happened.join(" | ");
    const lifeLine = /Bereavement/.test(h) ? "I keep forgetting they're gone and then it hits me again."
      : /Job or financial loss/.test(h) ? "How are we going to pay for everything. What do I tell people."
      : /Acute diagnosis/.test(h) ? "What does it mean. Is it bad. I don't want to look it up."
      : /Separation/.test(h) ? "They've actually gone. It's so quiet."
      : /Betrayal/.test(h) ? "How long has this been going on. Was any of it real?" : null;
    const libT = lib("thoughts");
    if (st.crisis) t.push(pick(["I can't see a way through this right now. I need to talk to someone.", "I'm so tired of this. I need someone to talk to."]));
    if (lifeLine) t.push(lifeLine);
    t.push(...libT);
    if (libT.length || lifeLine) { /* the phrasebank covers this moment */ }
    else if (/meant/.test(h)) t.push(pick(["Wait, that's not what I meant. Why does it always come out wrong?", "Hang on. That's not what I said. Is it?"]));
    else if (/Criticism|Contempt|Countering|Comparison/.test(h)) t.push(pick(["Here we go again. What have I even done?", "Seriously? Again? I can't win.", "Right. So it's my fault. Course it is."]));
    else if (/Closedown|Censoring/.test(h)) t.push(pick(["And they've gone quiet. Brilliant. Just talk to me.", "Wall. Again. I'm talking to a wall."]));
    else if (/Corruption/.test(h)) t.push(pick(["How long has this been going on. Was any of it real?", "I can't, I just can't get my head round it."]));
    else if (/Bereavement/.test(h)) t.push("I keep forgetting they're gone and then it hits me again.");
    else if (/Job or financial loss/.test(h)) t.push("How are we going to pay for everything. What do I tell people.");
    else if (/Acute diagnosis/.test(h)) t.push("What does it mean. Is it bad. I don't want to look it up.");
    else if (/Separation/.test(h)) t.push("They've actually gone. It's so quiet.");
    else if (F.warmth > 0.3) t.push(pick(["Ok. That was nice actually. Maybe we're alright.", "Oh. Ok. They do get it."]));
    if (!libT.length && st.reaction && /too much/.test(st.reaction)) {
      const d = st.reaction;
      t.push(/Denial/.test(d) ? "It's fine. It's fine. Not thinking about it." : /Deflection/.test(d) ? "It's not me, it's them. It's always them." : /Discounting/.test(d) ? "Doesn't matter what I need anyway." : /Disbelief/.test(d) ? "Don't buy it. Not for a second." : /Distance/.test(d) ? "I need to get out of here. Just, space." : /Dissonance/.test(d) ? "I love them, I can't stand them, I don't know." : /Dissociation/.test(d) ? "I don't know. Everything's a bit far away." : /Dehumanisation/.test(d) ? "I'm done. I don't even see them any more." : "I'm going to say it. I don't care any more.");
    } else if (!libT.length && st.reaction) t.push(pick(["Ok. Breathe. What's actually going on here?", "Right, let's just talk about it properly.", "Not going to make this worse."]));
    if (st.quadrant === "I−U+") t.push("They're fine. It's me. It's always me.");
    if (st.quadrant === "I+U−") t.push("I'm right about this and they know it.");
    if (st.quadrant === "I−U−") t.push("What's the point of any of it.");
    if (st.contact && st.contact.door === "trap") t.push(st.contact.ch === "Thinking" ? "Don't lecture me. I can't think straight right now." : st.contact.ch === "Feeling" ? "Don't ask me how I feel. Not now." : "Stop telling me what to do.");
    if (st.patterns.includes("Demand–withdraw")) t.push(pick(["Why won't you just talk to me?", "Every time I try, they disappear."]));
    if (st.patterns.includes("Contempt–stonewalling")) t.push("There's nothing left to say, is there.");
    if (st.commitment < 0.3) t.push(pick(["I don't know if I want this any more.", "Maybe I'd be better off on my own."]));
    if (st.misalign > 0.45) t.push(pick(["We're not even on the same page.", "It's like we're talking different languages."]));
    if (st.agency < 0.35) t.push(pick(["I don't get a say in anything any more.", "Whatever I do, it's already decided."]));
    if (st.lifeOption === "leave") t.push("I could just go. Start again somewhere.");
    if (st.lifeOption === "dissolve") t.push("I just want to switch off for a bit.");
    if (!t.length) t.push(pick(["Ok. We're ok, I think.", "Just an ordinary bit of the day. Fine.", "Mm. Alright."]));
    out.thoughts = t.slice(0, 3).join(" ");
  }
  if (channels.includes("emotions")) {
    const e = top([
      [F.hurt, ["It hurts. Like, actually hurts.", "Stung. Properly stung."]],
      [F.shame, ["I feel stupid. Small.", "Embarrassed. Like I've been caught out."]],
      [F.anger, ["I'm so angry I can't think straight.", "Furious, honestly."]],
      [F.fear, ["On edge. Scared, if I'm honest.", "Something's going to go wrong, I can feel it."]],
      [F.sadness, ["Just sad. Heavy.", "Gutted. Flat."]],
      [F.numb, ["Nothing. I feel nothing, which is weird.", "Kind of numb."]],
      [F.betrayal, ["Betrayed. That's the word.", "Sick about it."]],
      [F.withdrawal, ["I just want to shut the door on all of it.", "Done. Shutting down."]],
      [F.warmth, ["Warm. Safe, actually.", "Soft. Close to them."]],
      [F.calm, ["Calm, I think. Settled.", "Pretty steady, actually."]],
    ], 2);
    const le = lib("emotions");
    const calmish = ["Calm, I think. Settled.", "Pretty steady, actually.", "Warm. Safe, actually.", "Soft. Close to them."];
    const negLanded = st.landed && OP[st.landed.n] && OP[st.landed.n].v < 0;
    const em = [...le.slice(0, 2), ...e.filter((x) => !(le.length && (negLanded || Df) && calmish.includes(x))).slice(0, le.length ? 1 : 2)].filter((x, i, a) => a.indexOf(x) === i).slice(0, 3);
    out.emotions = (em.length ? em : ["Not much going on. Ok."]).join(" ");
  }
  if (channels.includes("body")) {
    const b = top([
      [B.surge, ["Chest feels crushed.", "Something's wrong in my chest."]],
      [B.heart, ["Heart's going. I can feel it in my neck.", "Heart's pounding."]],
      [B.breath, ["Can't get a proper breath.", "Breathing's all shallow."]],
      [B.chest, ["Tight in the chest.", "Stomach's in knots."]],
      [B.wired, ["Wired but knackered.", "Buzzing. Can't settle."]],
      [B.aches, ["Everything aches. Like I'm coming down with something.", "Heavy limbs."]],
      [B.head, ["Head's pounding.", "Pressure behind my eyes."]],
      [B.tired, ["So tired. Bone tired.", "Drained."]],
      [1 - st.energy, ["Running on empty.", "Nothing left in the tank."]],
      [st.timeStretch > 1.15 ? 0.6 : 0, ["Every minute's dragging.", "This is taking forever."]],
      [F.numb > 0.6 ? 0.8 : 0, ["Hands feel far away.", "Like I'm watching from outside."]],
    ], 2);
    const lb = lib("body");
    const topic = (x) => ["heart", "breath", "chest", "head", "stomach", "tired", "drained", "tank"].filter((w) => x.toLowerCase().includes(w));
    const used = new Set(lb.slice(0, 2).flatMap(topic));
    const bd = [...lb.slice(0, 2), ...b.filter((x) => !topic(x).some((w) => used.has(w))).slice(0, lb.length ? 1 : 2)].filter((x, i, a) => a.indexOf(x) === i).slice(0, 3);
    if (!bd.length) bd.push(B.clarity > 0.5 ? pick(["Shoulders have come down. Breathing's easy.", "Body's quiet. Fine."]) : "A bit foggy.");
    out.body = bd.join(" ");
  }
  return out;
}

function InnerVoice({ S, sim }) {
  const tts = useSpeech();
  const sample = useCapability("sample");
  const [on, setOn] = useState(false);
  const [who, setWho] = useState("self");
  const [chan, setChan] = useState({ said: true, thoughts: true, emotions: true, body: true });
  const [voice, setVoice] = useState("buttery");
  const [useClaude, setUseClaude] = useState(true);
  const [lines, setLines] = useState(null);
  const [writer, setWriter] = useState("");
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [current, setCurrent] = useState(null);
  const [note, setNote] = useState("");
  const gesture = useRef(0);
  const ctl = useRef(null);
  const pending = useRef(null);
  const prevKey = useRef(null);
  const cfg = useRef({});
  cfg.current = { on, who, chan, voice, useClaude, tts, sample };

  useEffect(() => {
    const mark = () => (gesture.current = performance.now());
    window.addEventListener("pointerdown", mark, true);
    window.addEventListener("keydown", mark, true);
    return () => { window.removeEventListener("pointerdown", mark, true); window.removeEventListener("keydown", mark, true); };
  }, []);
  useEffect(() => {
    const offState = tts.onState(({ state, reason }) => {
      setSpeaking(state !== "idle");
      if (state === "idle") {
        setCurrent(null);
        if (reason === "completed") setNote("");
        if (reason === "unavailable") setNote("No speech voice is installed in this browser; the words stay on screen.");
        if (reason === "no_gesture") setNote("Tap Speak now to let the voice speak.");
        if (reason === "completed" && pending.current && cfg.current.on) { const p = pending.current; pending.current = null; speakLines(p); }
      }
    });
    const offLine = tts.onLine(({ id }) => {
      setCurrent(id || null);
      const s = sim.current;
      if (s && s.pulse) s.pulse[cfg.current.who] = (s.pulse[cfg.current.who] || 0) + 0.5;
    });
    return () => { offState(); offLine(); };
  }, [tts]); // eslint-disable-line react-hooks/exhaustive-deps

  const speakLines = useCallback((ls) => {
    const { tts: t, voice: v } = cfg.current;
    if (!t || !t.available || !ls || !ls.length) return;
    t.speak(ls.map((l) => ({ text: l.text, voice: v, rate: l.rate, id: l.key }))).catch((e) => {
      if (e && (e.code === "not_granted" || e.code === "unavailable" || e.code === "not_supported")) setNote("Reading aloud is not available in this browser; the words stay on screen.");
      else if (e && e.code === "rate_limited") setNote("The voice is resting for a moment; the words stay on screen.");
      else if (e && e.code === "no_gesture") setNote("Click anywhere in the model to let the voice speak.");
    });
  }, []);

  const voiceNow = useCallback(async (fromClick) => {
    const c = cfg.current;
    const s = sim.current;
    if (!s || !s.eng) return;
    const channels = CHANNELS.filter((x) => c.chan[x.key]).map((x) => x.key);
    if (!channels.length) return;
    const st = innerState(s, c.who);
    let words = null, by = "researched phrasebank";
    const clicked = fromClick || performance.now() - gesture.current < 2500;
    if (c.useClaude && c.sample && clicked) {
      ctl.current?.abort();
      const ac = new AbortController();
      ctl.current = ac;
      setBusy(true);
      try {
        const res = await c.sample.json(claudePrompt(st, channels), { modelTier: "quick", signal: ac.signal });
        if (res && typeof res === "object") { words = res; by = "Claude"; }
      } catch (e) {
        if (e && e.code === "aborted") { setBusy(false); return; }
        if (e && e.code === "not_granted") { setNote("Claude writing is off for this page; using built-in words."); setUseClaude(false); }
      }
      if (ctl.current === ac) setBusy(false);
    }
    if (!words) words = templateVoice(st, channels);
    const ls = CHANNELS.filter((x) => channels.includes(x.key) && words[x.key]).map((x) => ({ key: x.key, label: x.label, color: x.color, rate: x.rate, text: String(words[x.key]).slice(0, 600) }));
    setLines(ls);
    setWriter(by);
    if (!c.tts.available) return;
    if (speaking && !fromClick) pending.current = ls;
    else speakLines(ls);
  }, [speaking, speakLines]); // eslint-disable-line react-hooks/exhaustive-deps

  // Voice each new turn, life event or passage of time while the switch is on
  const D = S.eng;
  const key = D ? `${D.t}|${D.day}|${D.allo ? D.allo.log.length : 0}` : "";
  useEffect(() => {
    if (prevKey.current === null) { prevKey.current = key; return; }
    if (key === prevKey.current) return;
    prevKey.current = key;
    if (on) voiceNow(false);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = () => {
    const next = !on;
    setOn(next);
    if (next) voiceNow(true);
    else { ctl.current?.abort(); pending.current = null; tts.stop(); }
  };
  const pill = { ...styles.btn, padding: "4px 9px", fontSize: 11 };
  const sel = { ...styles.select, padding: "3px 5px", fontSize: 11 };
  return (
    <div style={{ ...styles.glass, ...styles.voiceCard, width: on ? "min(460px, calc(100% - 32px))" : "auto" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <button className="rm-btn" role="switch" aria-checked={on} onClick={toggle} style={{ ...pill, display: "flex", alignItems: "center", gap: 6, ...(on ? styles.primaryBtn : null) }}>
          <span style={{ width: 26, height: 14, borderRadius: 7, background: on ? "#fde68a" : "rgba(255,255,255,0.2)", position: "relative", display: "inline-block" }}>
            <span style={{ position: "absolute", top: 2, left: on ? 14 : 2, width: 10, height: 10, borderRadius: 5, background: "#08090d", transition: "left 0.2s" }} />
          </span>
          Inner voice
        </button>
        {on && (
          <>
            <select aria-label="Whose inner voice" value={who} onChange={(e) => setWho(e.target.value)} style={sel}>
              <option value="self">Self/Us</option><option value="other">Other(s)</option>
            </select>
            {CHANNELS.map((c) => (
              <label key={c.key} style={{ fontSize: 11, display: "flex", gap: 4, alignItems: "center", cursor: "pointer", color: c.color }}>
                <input type="checkbox" checked={chan[c.key]} onChange={(e) => setChan((x) => ({ ...x, [c.key]: e.target.checked }))} />{c.label}
              </label>
            ))}
          </>
        )}
      </div>
      {on && (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            {tts.available && (
              <select aria-label="Voice" value={voice} onChange={(e) => setVoice(e.target.value)} style={sel}>
                {VOICE_OPTIONS.map((v) => <option key={v} value={v}>Voice: {v}{tts.engine === "browser" ? ` (${VOICE_PRESETS[v].label})` : ""}</option>)}
              </select>
            )}
            {tts.hasClaude && tts.hasBrowser && (
              <select aria-label="Voice source" value={tts.preference()} onChange={(e) => tts.setPreference(e.target.value)} style={sel}>
                <option value="auto">Claude voice</option><option value="browser">Browser voice</option>
              </select>
            )}
            {sample && (
              <label style={{ fontSize: 11, display: "flex", gap: 4, alignItems: "center", cursor: "pointer", opacity: 0.85 }}>
                <input type="checkbox" checked={useClaude} onChange={(e) => setUseClaude(e.target.checked)} />Words by Claude
              </label>
            )}
            <button className="rm-btn" style={pill} onClick={() => voiceNow(true)}>Speak now</button>
            {speaking && <button className="rm-btn" style={pill} onClick={() => { pending.current = null; tts.stop(); }}>Stop</button>}
            {busy && <span style={{ fontSize: 11, opacity: 0.6 }}>Listening in…</span>}
          </div>
          <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }} aria-live="polite">
            {!lines && <div style={{ fontSize: 12, opacity: 0.55 }}>The inner voice speaks after each turn, life event or passage of time: what is said aloud, then the thoughts, emotions and body underneath.</div>}
            {lines && lines.map((l) => (
              <div key={l.key} style={{ fontSize: 13, lineHeight: 1.5, opacity: current && current !== l.key ? 0.5 : 1, transition: "opacity 0.3s" }}>
                <span style={{ fontSize: 9, letterSpacing: "0.14em", textTransform: "uppercase", color: l.color, marginRight: 8 }}>{l.label}</span>
                <span style={{ fontStyle: l.key === "said" ? "normal" : "italic" }}>{l.key === "said" ? `“${l.text.replace(/^["“]|["”]$/g, "")}”` : l.text}</span>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 10, opacity: 0.45, marginTop: 8 }}>
            {lines ? `${nameOf(who)} · words: ${writer} · ${tts.label(voice)}` : ""}{note ? ` · ${note}` : ""}
          </div>
        </>
      )}
    </div>
  );
}

export default function RModelVisualizer() {
  /* Editor document: entities, per-element overrides and display settings, with undo/redo and save */
  const ORIGINAL_DOC = useMemo(() => ({ ov: {}, display: DISPLAY_DEFAULTS, entities: { self: INITIAL_SELF, other: INITIAL_OTHER }, isolate: null }), []);
  const initialDoc = useMemo(() => {
    const sv = loadSaved();
    if (!sv) return ORIGINAL_DOC;
    const d = sv.doc || {};
    const ent = (base, e) => (e ? { ...base, ...e, id: base.id, values: { ...base.values, ...(e.values || {}) } } : base);
    return { ov: d.ov || {}, display: { ...DISPLAY_DEFAULTS, ...(d.display || {}) }, entities: { self: ent(INITIAL_SELF, d.entities && d.entities.self), other: ent(INITIAL_OTHER, d.entities && d.entities.other) }, isolate: null };
  }, [ORIGINAL_DOC]);
  const ed = useEditorDoc(initialDoc, ORIGINAL_DOC);
  const doc = ed.doc;
  const self = doc.entities.self;
  const other = doc.entities.other;
  const display = doc.display;
  const change = ed.change;
  const setSelf = useCallback((fn, key = "entity.self") => change((d) => ({ ...d, entities: { ...d.entities, self: typeof fn === "function" ? fn(d.entities.self) : fn } }), key), [change]);
  const setOther = useCallback((fn, key = "entity.other") => change((d) => ({ ...d, entities: { ...d.entities, other: typeof fn === "function" ? fn(d.entities.other) : fn } }), key), [change]);
  EDIT.pos = {}; EDIT.rot = {}; EDIT.scale = {};
  ["self", "other", "relationship"].forEach((k) => {
    const o = doc.ov[k];
    if (!o) return;
    if (o.pos) EDIT.pos[k] = o.pos;
    if (o.rot) EDIT.rot[k] = o.rot;
    if (o.scale) EDIT.scale[k] = o.scale;
  });
  const [field, setField] = useState(0.6);
  const [selectedId, setSelectedId] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);
  const [tab, setTab] = useState("simulate");
  const [focus, setFocus] = useState({ key: "whole", n: 0 });
  const showLabels = display.labels;
  const can3d = useMemo(() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; } }, []);
  const [view, setView] = useState(can3d ? "3d" : "2d");
  const [glError, setGlError] = useState(can3d ? null : "This device or browser does not support WebGL, so the 2D diagram is shown instead.");
  const [loaded, setLoaded] = useState(false);
  const [selectedEl, setSelectedEl] = useState(null);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(() => typeof window === "undefined" || window.innerWidth >= 1700);
  const [leftTab, setLeftTab] = useState("explorer");
  const [rightTab, setRightTab] = useState("properties");
  const [drawer, setDrawer] = useState(null);
  const [portraitOk, setPortraitOk] = useState(false);
  const layout = useLayoutMode();
  const camApi = useRef(null);
  const twoDApi = useRef(null);
  const modelRoot = useRef();
  const editGroups = useRef(new Map());
  const [paper2d, setPaper2d] = useState(true);
  const [all2d, setAll2d] = useState(false);
  const [hoverInfo, setHoverInfo] = useState(null);
  hoverBus.set = setHoverInfo;
  const narrow = layout.mobile;
  const sim = useRef(null);
  if (!sim.current) sim.current = createSim();
  const S = sim.current;
  if (!S.eng) S.eng = createDyad(INITIAL_SELF.values, INITIAL_OTHER.values);
  const [autonomyAmount, setAutonomyAmount] = useState(0.5);
  autonomy.amount = autonomyAmount;
  const [env, setEnv] = useState({ physical: 0.6, cultural: 0.6 });
  S.env = env;
  const [events, setEvents] = useState([]);
  const [log, setLog] = useState([]);
  const [t, setT] = useState(nowSec);
  const [intensity, setIntensity] = useState(0.6);
  const [ev2Target, setEv2Target] = useState("other");
  const [auto, setAuto] = useState(false);
  const start = useRef(nowSec());
  const latest = useRef({ self: INITIAL_SELF, other: INITIAL_OTHER });
  const inputs = useRef({ self: INITIAL_SELF, other: INITIAL_OTHER, field: 0.6 });
  const ledger = useRef({ self: { deposited: 0, received: 0 }, other: { deposited: 0, received: 0 } });
  const controls = useRef();

  useEffect(() => {
    const iv = setInterval(() => {
      const tt = nowSec();
      setT(tt);
      setEvents((prev) => (prev.some((e) => tt - e.t0 > 150) ? prev.filter((e) => tt - e.t0 <= 150) : prev));
    }, 200);
    return () => clearInterval(iv);
  }, []);

  const mods = computeModifiers(events, t);
  const effSelf = applyModifiers(self, mods.self, S.growth.self);
  const effOther = applyModifiers(other, mods.other, S.growth.other);
  latest.current = { self: effSelf, other: effOther };
  inputs.current = { self: effSelf, other: effOther, field };
  const R = relationshipState(effSelf, effOther, field, S);
  const ev1Allowed = S.exists > 0.15 && S.life.phase === "living";

  /* ---- Active Inference engine: one dyadic turn t → t+1 ---- */
  const engSync = useCallback(() => {
    const Sx = sim.current;
    const D = Sx.eng;
    engineSetValues(D, "self", latest.current.self.values);
    engineSetValues(D, "other", latest.current.other.values);
    D.env = { ...Sx.env };
    IDS.forEach((id) => engineSetHungers(D, id, Sx.hungers[id]));
    ensureTea(D);
    D.tea.connected = autonomy.amount;
  }, []);
  const engApply = useCallback((tr) => {
    const Sx = sim.current;
    const D = Sx.eng;
    IDS.forEach((id) => Object.assign(Sx.hungers[id], D.agents[id].hunger));
    const id = tr.actor;
    Sx.stress[id] = clamp(Math.max(Sx.stress[id] * 0.5, tr.inference.ratio * 0.45), 0, 1.5);
    Sx.routeFlash[id][tr.route === "Vital-Base" ? "vital" : "bypass"] = 1;
    ensureWare(D);
    const toMode = { T: "Th", F: "Em", B: "Bh" };
    const W = D.agents[id].ware;
    if (!Sx.wareAnim) Sx.wareAnim = {};
    Sx.wareAnim[id] = { t0: nowSec() + 0.9, order: W.doors.map((c) => toMode[c]), contact: W.contact ? toMode[W.contact] : null };
    [tr.response.emitted.n, tr.response.perceivedAs.n, tr.stimulus.intended && tr.stimulus.intended.n, tr.stimulus.perceived && tr.stimulus.perceived.n]
      .forEach((n) => { if (n) Sx.cFlash[OP[n].key] = 1; });
    if (tr.flags.some((f) => f.startsWith("Entropic lock-in"))) startRupture(Sx, Sx.t, "Victim ↔ Viciousness lock-in", 0.7);
    const endFlag = tr.flags.find((f) => f.startsWith("Ending:"));
    if (endFlag) beginEnding(Sx, Sx.t, endFlag.replace("Ending: ", ""));
    if (tr.flags.some((f) => f.startsWith("Fatigue crack"))) startRupture(Sx, Sx.t, "Fatigue: many small unrepaired stresses", 0.5);
    if ([3, 13, 17, 18].includes(tr.response.emitted.n) && Sx.rupture) takeResponsibility(Sx, id);
    if (tr.flags.some((f) => f.startsWith("Homeostatic reset"))) { Sx.flash = 1; Sx.pulse.between += 1; }
    if (tr.qi && tr.qi.flow) Sx.qiAnim = { t0: nowSec(), flow: tr.qi.flow };
  }, []);
  const pushTurnLog = useCallback((e, tr) => {
    const st = tr.stimulus;
    const sText = st.perceived ? `${st.perceived.name} ${st.perceived.n}${st.misread ? ` (meant ${st.intended.name} ${st.intended.n})` : ""}` : st.source;
    const route = tr.route === "Vital-Base" ? "Vital-Base" : `${tr.defense.name} ${tr.defense.n}`;
    setLog((prev) => [{ id: e.id, valence: e.valence, clock: fmtClock(e.t0 - start.current), title: `Turn ${tr.t} · ${nameOf(tr.actor)}`, where: `S: ${sText}`,
      resp: `${route} → R: ${tr.response.emitted.name} ${tr.response.emitted.n}`, pred: `S_rel ${tr.field.S_rel}${tr.flags[0] ? ` · ${tr.flags[0]}` : ""}` }, ...prev].slice(0, 12));
  }, []);
  const runTurn = useCallback((stim, opts = {}) => {
    const Sx = sim.current;
    engSync();
    const tr = engineStep(Sx.eng, stim, opts);
    engApply(tr);
    const type = stim.source === "environment" ? "EV2" : "EV1";
    const st = tr.stimulus;
    const v = stim.source === "hunger" ? -0.3 : st.valencePerceived ?? st.valence ?? 0;
    const label = st.perceived ? OP[st.perceived.n].code : stim.source === "hunger" ? "H" : type;
    const e = eventFromTraces(type, v >= 0 ? 1 : -1, clamp(tr.inference.intensity || 0.5, 0.25, 1), [tr], label, Sx.resilience);
    setEvents((prev) => [...prev, e]);
    pushTurnLog(e, tr);
    return tr;
  }, [engSync, engApply, pushTurnLog]);

  const triggerEvent = useCallback((type, valence, opts = {}) => {
    const Sx = sim.current;
    if (type === "EV1" && !(Sx.exists > 0.15 && Sx.life.phase === "living")) return;
    const inten = opts.intensity ?? intensity;
    const target = opts.target ?? ev2Target;
    const targets = type === "EV1" || target === "both" ? ["self", "other"] : [target];
    engSync();
    const traces = targets.map((id) => engineStep(Sx.eng, { to: id, source: type === "EV1" ? "relationship" : "environment", valence, intensity: inten }, { interventions: id === targets[targets.length - 1] }));
    traces.forEach(engApply);
    const e = eventFromTraces(type, valence, inten, traces, type, Sx.resilience);
    setEvents((prev) => [...prev, e]);
    setLog((prev) => [{ id: e.id, valence, clock: fmtClock(e.t0 - start.current), ...describeEvent(e) }, ...prev].slice(0, 12));
  }, [intensity, ev2Target, engSync, engApply]);

  const presetTimers = useRef([]);
  const clearPreset = useCallback(() => { presetTimers.current.forEach(clearTimeout); presetTimers.current = []; }, []);
  useEffect(() => clearPreset, [clearPreset]);
  const runPreset = useCallback((p) => {
    clearPreset();
    const script = p.script || {};
    runTurn(p.opening, { forceOp: script[1] });
    let who = counterpart(p.opening.to);
    for (let k = 2; k <= p.turns; k++) {
      const w = who, f = script[k];
      presetTimers.current.push(setTimeout(() => runTurn({ to: w, source: "pending" }, { forceOp: f }), (k - 1) * 2600));
      who = counterpart(who);
    }
  }, [runTurn, clearPreset]);
  const engAdvance = useCallback((days) => {
    const Sx = sim.current;
    engSync();
    const r = engineAdvance(Sx.eng, days);
    IDS.forEach((id) => Object.assign(Sx.hungers[id], Sx.eng.agents[id].hunger));
    setLog((prev) => [{ id: `adv-${Sx.eng.day}-${Math.random()}`, valence: 1, clock: fmtClock(nowSec() - start.current), title: `${days} day${days > 1 ? "s" : ""} pass`, where: `day ${r.day}`,
      resp: r.attractor.name, pred: r.days.filter((d) => d.changed).map((d) => `day ${d.day}: ${d.attractor}`).join(" · ") }, ...prev].slice(0, 12));
    return r;
  }, [engSync]);
  const fireLifeEvent = useCallback((id, type, inten) => {
    const Sx = sim.current;
    engSync();
    engineLifeEvent(Sx.eng, id, type, inten);
    if (type === "betrayal") return runTurn({ to: id, source: "other", op: 27, intensity: inten });
    if (type === "separation") return runTurn({ to: id, source: "other", op: 28, intensity: inten });
    return runTurn({ to: id, source: "environment", valence: -1, intensity: inten });
  }, [engSync, runTurn]);
  const runScript = useCallback((actions, gap = 1900) => {
    clearPreset();
    actions.forEach((fn, i) => presetTimers.current.push(setTimeout(fn, i * gap)));
  }, [clearPreset]);
  const loadProfiles = useCallback((sv, ov) => {
    setSelf((e) => ({ ...e, values: { ...sv } }), "profiles");
    setOther((e) => ({ ...e, values: { ...ov } }), "profiles");
    latest.current = { self: { ...latest.current.self, values: { ...sv } }, other: { ...latest.current.other, values: { ...ov } } };
  }, []);
  const scenarioA = useCallback(() => {
    loadProfiles(INITIAL_SELF.values, INITIAL_OTHER.values);
    const Sx = sim.current;
    Sx.eng = createDyad(INITIAL_SELF.values, INITIAL_OTHER.values, { env: Sx.env });
    const P = (to, f) => () => runTurn({ to, source: "pending" }, { forceOp: f });
    runScript([
      () => fireLifeEvent("self", "jobloss", 0.85),
      P("other", 17), P("self", 18), P("other", 22), P("self", 3), P("other", 2),
      () => engAdvance(2), () => engAdvance(5),
    ], 2400);
  }, [loadProfiles, runTurn, runScript, fireLifeEvent, engAdvance]);
  const scenarioB = useCallback(() => {
    loadProfiles(B_SELF, B_OTHER);
    const Sx = sim.current;
    Sx.eng = createDyad(B_SELF, B_OTHER, { env: Sx.env });
    const P = (to) => () => runTurn({ to, source: "pending" });
    const strainRound = [() => runTurn({ to: "self", source: "relationship", valence: -1, intensity: 0.5 }), P("other"), P("self"), () => engAdvance(3)];
    runScript([
      () => { engineSetStrain(Sx.eng, "self", "debt", 0.8); engineSetStrain(Sx.eng, "other", "debt", 0.8); engineSetStrain(Sx.eng, "self", "parenting", 0.5); engAdvance(7); },
      () => engAdvance(7), () => engAdvance(7),
      ...strainRound, ...strainRound, ...strainRound,
      () => fireLifeEvent("self", "betrayal", 1), P("other"), P("self"), P("other"), P("self"), P("other"),
      () => engAdvance(7),
      () => fireLifeEvent("other", "separation", 1), P("self"), P("other"), P("self"), P("other"),
    ], 1900);
  }, [loadProfiles, runTurn, runScript, fireLifeEvent, engAdvance]);

  const resetDyad = useCallback(() => {
    clearPreset();
    const Sx = sim.current;
    Sx.eng = createDyad(latest.current.self.values, latest.current.other.values, { env: Sx.env });
  }, [clearPreset]);

  const triggerRef = useRef(triggerEvent);
  triggerRef.current = triggerEvent;
  useEffect(() => {
    if (!auto) return undefined;
    let timer;
    const schedule = () => {
      timer = setTimeout(() => {
        const Sx = sim.current;
        const canInside = Sx.exists > 0.15 && Sx.life.phase === "living";
        const type = canInside && Math.random() < 0.5 ? "EV1" : "EV2";
        const envMean = (Sx.env.physical + Sx.env.cultural) / 2;
        const negChance = type === "EV2" ? 0.5 + (0.5 - envMean) * 0.8 : 0.5;
        triggerRef.current(type, Math.random() < negChance ? -1 : 1, { intensity: rand(0.3, 0.9), target: ["self", "other", "both"][Math.floor(Math.random() * 3)] });
        schedule();
      }, rand(6000, 11000));
    };
    schedule();
    return () => clearTimeout(timer);
  }, [auto]);

  useEffect(() => {
    document.body.style.cursor = hoveredId ? "pointer" : "auto";
    return () => { document.body.style.cursor = "auto"; };
  }, [hoveredId]);

  const updateEntity = useCallback((id, patch) => {
    const key = `entity.${id}.${Object.keys(patch.values || patch).join(",")}`;
    if (id === "self") setSelf((s) => mergeEntity(s, patch), key);
    else setOther((o) => mergeEntity(o, patch), key);
  }, []);

  const inspectedId = selectedId ?? hoveredId;
  const inspected = inspectedId === "self" ? self : inspectedId === "other" ? other : null;
  const inspectedEff = inspectedId === "self" ? effSelf : effOther;
  const liveEvents = events.filter((e) => t - e.t0 < 7);
  const ledgerTotal = ledger.current.self.deposited + ledger.current.other.deposited;
  const { out: statuses, profile } = ruleStatuses({ S, R, self: effSelf, other: effOther, ledgerTotal });
  const L = S.life;
  const relStatus = L.phase === "ended" ? "Ended · its worth remains" : L.phase === "ending" ? `Ending · ${L.cause}` : S.mutual < 0.05 ? "No relationship · Awareness is not mutual"
    : S.rupture ? `Rupture · ${S.rupture.stage}` : `${vitalityLabel(S.vitality)} · ${pct(S.vitality)}`;
  const pol = S.vitality - 0.6 * R.m.neg;
  const polarity = S.eng && S.eng.t > 0 ? { "+": 0, ":": 1, "−": 2 }[S.eng.field.gauge] : pol > 0.42 ? 0 : pol > 0.25 ? 1 : 2;
  const onFocus = (k) => setFocus((f) => ({ key: k, n: f.n + 1 }));

  const ends = useMemo(() => ({
    relE: (t2, out) => relationshipCentre(t2, out),
    eosSelf: (t2, out) => eosPoint("self", t2, out),
    eosOther: (t2, out) => eosPoint("other", t2, out),
  }), []);
  const mSelfIn = relationalMetrics(effOther.values, effSelf.values, field, 0.65);
  const mSelfOut = relationalMetrics(effSelf.values, effOther.values, field, 0.65);

  /* ---- Explorer: selection, edits, display ---- */
  const select = useCallback((id) => {
    setSelectedEl(id);
    setSelectedId(id === "self" || id === "other" ? id : null);
    if (id) { setRightTab("properties"); setRightOpen(true); }
  }, []);
  const focusOn = useCallback((id) => { if (camApi.current) camApi.current.fit(id); }, []);
  const patchEl = useCallback((id, p, key) => change((d) => ({ ...d, ov: setOverride(d.ov, id, p) }), key), [change]);
  const resetProps = useCallback((id, keys) => change((d) => {
    const cur = { ...(d.ov[id] || {}) };
    keys.forEach((k) => delete cur[k]);
    const ov = { ...d.ov };
    if (Object.keys(cur).length) ov[id] = cur; else delete ov[id];
    return { ...d, ov };
  }, `${id}.reset.${keys.join(",")}`), [change]);
  const restoreElement = useCallback((id) => change((d) => {
    const ov = { ...d.ov };
    delete ov[id];
    const entities = id === "self" ? { ...d.entities, self: INITIAL_SELF } : id === "other" ? { ...d.entities, other: INITIAL_OTHER } : d.entities;
    return { ...d, ov, entities, isolate: d.isolate === id ? null : d.isolate };
  }, `${id}.restore`), [change]);
  const toggleVisible = useCallback((id) => change((d) => ({ ...d, ov: setOverride(d.ov, id, { visible: d.ov[id] && d.ov[id].visible === false }) }), `${id}.visible`), [change]);
  const setIsolate = useCallback((id) => change((d) => ({ ...d, isolate: id }), "isolate"), [change]);
  const setDisplay = useCallback((patch, key = "display") => change((d) => ({ ...d, display: { ...d.display, ...patch } }), `display.${key}`), [change]);
  const restoreAll = useCallback(() => { ed.restoreOriginal(); if (camApi.current) camApi.current.reset(); }, [ed]);
  const hidden = useMemo(() => hiddenSet(doc.isolate, display.connections, ELEMENTS.map((e) => e.id)), [doc.isolate, display.connections]);
  const editCtx = useMemo(() => ({ ov: doc.ov, display, selected: selectedEl, hidden, select, focusOn, groups: editGroups }),
    [doc.ov, display, selectedEl, hidden, select, focusOn]);

  /* Keyboard: undo/redo/save anywhere; movement when the viewport has focus */
  useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target && e.target.tagName) || "";
      const typing = /INPUT|TEXTAREA|SELECT/.test(tag) || (e.target && e.target.isContentEditable);
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); ed.save(); return; }
      if (typing) return;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) ed.redo(); else ed.undo(); return; }
      if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); ed.redo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ed]);
  const onViewportKey = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const two = view === "2d";
    const c = camApi.current, t2 = twoDApi.current;
    const map = {
      ArrowLeft: () => (e.shiftKey && !two ? c && c.orbit(-20, 0) : two ? t2 && t2.pan(-1, 0) : c && c.pan(-1, 0)),
      ArrowRight: () => (e.shiftKey && !two ? c && c.orbit(20, 0) : two ? t2 && t2.pan(1, 0) : c && c.pan(1, 0)),
      ArrowUp: () => (e.shiftKey && !two ? c && c.orbit(0, -15) : two ? t2 && t2.pan(0, 1) : c && c.pan(0, 1)),
      ArrowDown: () => (e.shiftKey && !two ? c && c.orbit(0, 15) : two ? t2 && t2.pan(0, -1) : c && c.pan(0, -1)),
      "+": () => (two ? t2 && t2.zoom(0.8) : c && c.zoom(0.8)), "=": () => (two ? t2 && t2.zoom(0.8) : c && c.zoom(0.8)),
      "-": () => (two ? t2 && t2.zoom(1.25) : c && c.zoom(1.25)), _: () => (two ? t2 && t2.zoom(1.25) : c && c.zoom(1.25)),
      0: () => (two ? t2 && t2.reset() : c && c.reset()),
      f: () => (two ? t2 && t2.reset() : c && c.fit(selectedEl)), F: () => (two ? t2 && t2.reset() : c && c.fit(selectedEl)),
      Escape: () => select(null),
    };
    const fn = map[e.key];
    if (fn) { e.preventDefault(); fn(); }
  };

  const mobile = layout.mobile;
  const theme2d = paper2d ? TWO_D_THEMES.paper : TWO_D_THEMES.dark;
  const controlProps = {
    is2D: view === "2d", cam: camApi, twoD: twoDApi, display, setDisplay, selected: selectedEl, select, ov: doc.ov,
    toggleVisible, isolate: doc.isolate, setIsolate, restoreElement, paper2d, setPaper2d, all2d, setAll2d,
  };
  const selEntity = selectedEl === "self" ? self : selectedEl === "other" ? other : null;
  const propertiesEl = (
    <PropertiesPanel id={selectedEl} ov={doc.ov} patch={patchEl} resetProps={resetProps} resetElement={restoreElement} focusOn={focusOn} select={select} touch={layout.touch}
      entity={selEntity} onEntity={(p, key) => (selectedEl === "self" ? setSelf((e) => ({ ...e, ...p }), key) : setOther((e) => ({ ...e, ...p }), key))}
      domain={selEntity ? <Inspector entity={selEntity} effective={selectedEl === "self" ? effSelf : effOther} S={S} pinned onChange={updateEntity} onClose={() => select(null)} /> : null} />
  );
  const explorerEl = <ExplorerTree selected={selectedEl} select={select} ov={doc.ov} toggleVisible={toggleVisible} hidden={hidden} focusOn={focusOn} touch={layout.touch} />;
  const simulationEl = (
    <LeftPanel tab={tab} setTab={setTab} narrow={mobile} embedded>
      {tab === "model" && <ModelTab S={S} onFocus={onFocus} />}
      {tab === "simulate" && <SimulateTab S={S} runTurn={runTurn} runPreset={runPreset} resetDyad={resetDyad} />}
      {tab === "elements" && <ElementsTab S={S} runTurn={runTurn} runScript={runScript} engAdvance={engAdvance} resetDyad={resetDyad} />}
      {tab === "voices" && <VoicesTab S={S} runTurn={runTurn} />}
      {tab === "qi" && <QiTab S={S} runTurn={runTurn} runScript={runScript} engAdvance={engAdvance} resetDyad={resetDyad} />}
      {tab === "sensing" && <SensingTab S={S} runTurn={runTurn} runScript={runScript} resetDyad={resetDyad} />}
      {tab === "time" && <TimeEnergyTab S={S} runTurn={runTurn} runScript={runScript} engAdvance={engAdvance} resetDyad={resetDyad} />}
      {tab === "allostasis" && <AllostasisTab S={S} fireLifeEvent={fireLifeEvent} engAdvance={engAdvance} scenarioA={scenarioA} scenarioB={scenarioB} resetDyad={resetDyad}
        restore={() => { loadProfiles(INITIAL_SELF.values, INITIAL_OTHER.values); resetDyad(); }} />}
      {tab === "rules" && <RulesTab statuses={statuses} />}
      {tab === "field" && <FieldTab field={field} setField={setField} self={effSelf} other={effOther} S={S} R={R} ledger={ledger} autonomyAmount={autonomyAmount} setAutonomyAmount={setAutonomyAmount} env={env} setEnv={setEnv} />}
      {tab === "relationship" && <RelationshipTab S={S} R={R} self={effSelf} other={effOther} profile={profile} onEnd={() => beginEnding(sim.current, sim.current.t, "Ended by choice")} onBegin={() => beginNewRelationship(sim.current)} onResponsibility={(id) => takeResponsibility(sim.current, id)} />}
      {tab === "key" && <KeyTab S={S} />}
    </LeftPanel>
  );
  const eventsEl = (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {S.rupture && S.life.phase === "living" && (
        <div style={{ ...styles.glass, ...styles.card, borderColor: "rgba(248,113,113,0.35)" }}>
          <SectionLabel>Rupture in progress · Rules 8 and 10</SectionLabel>
          <RepairTracker S={S} onResponsibility={(id) => takeResponsibility(sim.current, id)} />
        </div>
      )}
      <EventsPanel onTrigger={triggerEvent} intensity={intensity} setIntensity={setIntensity} ev2Target={ev2Target} setEv2Target={setEv2Target} auto={auto} setAuto={setAuto} events={events} log={log} t={t} ev1Allowed={ev1Allowed} />
    </div>
  );
  const sideTabs = (tabs, cur, setCur) => (
    <div role="tablist" style={{ display: "flex", gap: 2, padding: 3, margin: "10px 12px 0", borderRadius: 10, background: "rgba(255,255,255,0.05)" }}>
      {tabs.map(([k, l]) => (
        <button key={k} role="tab" aria-selected={cur === k} className="rm-btn" onClick={() => setCur(k)} style={{ ...styles.tab, ...(cur === k ? styles.tabActive : null) }}>{l}</button>
      ))}
    </div>
  );
  const aside = (w, side, children) => (
    <aside style={{ width: w, flex: "none", display: "flex", flexDirection: "column", minHeight: 0, background: UI.panel, [side === "left" ? "borderRight" : "borderLeft"]: `1px solid ${UI.border}` }}>{children}</aside>
  );
  const hint = view === "2d"
    ? "Drag to pan · Scroll to zoom · Double-click to reset · Click an element to send it from Other(s) to Self/Us"
    : "Drag to rotate · Shift-drag or right-drag to pan · Scroll to zoom · Click to select · Double-click to frame";
  const drawers = [
    ["move", "View and movement", <div key="m" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}><MoveControls {...controlProps} size={44} /></div>],
    ["element", "Model interaction", <div key="e" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}><InteractionControls {...controlProps} size={44} /></div>],
    ["display", "Display", <div key="d" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}><DisplayControls {...controlProps} size={44} /></div>],
    ["explorer", "Explorer", explorerEl],
    ["properties", "Edit element", propertiesEl],
    ["simulate", "Simulation", simulationEl],
    ["events", "Events", eventsEl],
  ];

  return (
    <div style={{ ...styles.root, minHeight: 0, height: "100dvh", display: "flex", flexDirection: "column" }}>
      <style>{GLOBAL_CSS + EXPLORER_CSS}</style>
      {layout.portrait && !portraitOk && <RotateNotice onContinue={() => setPortraitOk(true)} />}
      <Header compact={mobile} view={view} setView={setView} can3d={can3d && !glError} undo={ed.undo} redo={ed.redo} canUndo={ed.canUndo} canRedo={ed.canRedo}
        save={ed.save} dirty={ed.dirty} savedAt={ed.savedAt} saveError={ed.saveError} restore={restoreAll}
        leftOpen={leftOpen} rightOpen={rightOpen} toggleLeft={() => setLeftOpen((o) => !o)} toggleRight={() => setRightOpen((o) => !o)} />
      <div style={{ flex: 1, minHeight: 0, display: "flex", position: "relative" }}>
        {!mobile && leftOpen && aside(360, "left", (
          <>
            {sideTabs([["explorer", "Explorer"], ["simulate", "Simulation"]], leftTab, setLeftTab)}
            <div className="rx-scroll" style={{ flex: 1, overflowY: "auto", padding: 12 }}>{leftTab === "explorer" ? explorerEl : simulationEl}</div>
          </>
        ))}
        <main style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
          <div tabIndex={0} role="application" aria-label={view === "2d" ? "2D diagram viewport. Arrow keys pan, plus and minus zoom, 0 resets." : "3D viewport. Arrow keys pan, Shift and arrows rotate, plus and minus zoom, F frames the selection, 0 resets."}
            onKeyDown={onViewportKey} style={{ position: "relative", flex: 1, minHeight: 0, overflow: "hidden", background: view === "2d" ? theme2d.bg : BG, outline: "none" }}>
            <EditCtx.Provider value={editCtx}>
              <LabelsCtx.Provider value={{ show: showLabels }}>
                {can3d && !glError && (
                  <Canvas3DBoundary onError={() => { setGlError("The 3D view could not start on this device, so the 2D diagram is shown instead."); setView("2d"); }}>
                    <Canvas camera={{ position: FOCI.whole.pos, fov: 48 }} dpr={view === "2d" ? 0.5 : [1, 2]} gl={{ antialias: true, powerPreference: "high-performance" }}
                      raycaster={{ params: { Line: { threshold: 0.04 }, Points: { threshold: 0.05 } } }}
                      onCreated={() => setLoaded(true)} onPointerMissed={() => select(null)}
                      style={{ position: "absolute", inset: 0, visibility: view === "2d" ? "hidden" : "visible", touchAction: "none" }}>
                      <EditCtx.Provider value={editCtx}>
                        <LabelsCtx.Provider value={{ show: showLabels }}>
                          <DisplayHelpers display={display} narrow={mobile} />
                          <RelationalEngine sim={sim} inputs={inputs} />
                          <group ref={modelRoot}>
                            <Editable id="environment">
                              <Frame />
                              <Editable id="dividers"><Dividers sim={sim} /></Editable>
                            </Editable>
                            <Editable id="cmatrix"><Catalogues sim={sim} part="cmatrix" /></Editable>
                            <Editable id="hungers"><Catalogues sim={sim} part="hungers" /></Editable>
                            <Editable id="discomfort"><Catalogues sim={sim} part="discomfort" /></Editable>
                            <Editable id="inbetween"><InBetweenSpace self={effSelf} other={effOther} sim={sim} /></Editable>
                            <Editable id="self"><EntityCell entity={effSelf} sim={sim} isSelected={selectedEl === "self"} onSelect={select} onHover={setHoveredId} /></Editable>
                            <Editable id="other"><EntityCell entity={effOther} sim={sim} isSelected={selectedEl === "other"} onSelect={select} onHover={setHoveredId} /></Editable>
                            <Editable id="relationship">
                              <RelationshipBody self={effSelf} other={effOther} sim={sim} status={relStatus} polarity={polarity} attractor={S.eng && S.eng.allo ? S.eng.allo.state : 0} potency={S.eng && S.eng.tea ? `Potency · ${POTENCY[S.eng.tea.potency]} · ${S.eng.tea.balance}` : ""} />
                              <Editable id="relationship.symphysis"><Symphysis self={effSelf} other={effOther} sim={sim} /></Editable>
                              <Editable id="relationship.sensed"><SensedRelationship self={effSelf} other={effOther} sim={sim} /></Editable>
                            </Editable>
                            <Editable id="topEvent"><TopEvent sim={sim} self={effSelf} other={effOther} /></Editable>
                            <Editable id="connections">
                              <Editable id="connections.sr">
                                <LivingArc from={ends.relE} to={ends.eosSelf} metrics={mSelfIn} colors={[effOther.color, effSelf.color]} bend={1} sim={sim} scatterKey="self" label="S" />
                                <LivingArc from={ends.eosSelf} to={ends.relE} metrics={mSelfOut} colors={[effSelf.color, "#e8e9ee"]} bend={-1} sim={sim} label="R" />
                                <LivingArc from={ends.relE} to={ends.eosOther} metrics={mSelfOut} colors={[effSelf.color, effOther.color]} bend={1} sim={sim} scatterKey="other" label="S" />
                                <LivingArc from={ends.eosOther} to={ends.relE} metrics={mSelfIn} colors={[effOther.color, "#e8e9ee"]} bend={-1} sim={sim} label="R" />
                              </Editable>
                              <Editable id="connections.commitment">
                                <CommitmentFlow source={effSelf} target={effOther} field={field} lane={0.45} sim={sim} ledger={ledger} />
                                <CommitmentFlow source={effOther} target={effSelf} field={field} lane={-0.45} sim={sim} ledger={ledger} />
                              </Editable>
                              <Editable id="connections.qi"><QiFlow sim={sim} /></Editable>
                              <Editable id="connections.events">{liveEvents.map((e) => <EventVisual key={e.id} event={e} self={effSelf} other={effOther} sim={sim} />)}</Editable>
                            </Editable>
                          </group>
                          <AppearanceManager root={modelRoot} />
                          <SelectionBox />
                          <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.06} enablePan screenSpacePanning minDistance={3} maxDistance={40}
                            target={FOCI.whole.target} autoRotate={display.autoRotate && view === "3d"} autoRotateSpeed={0.6} />
                          <CameraRig focus={focus.key} nonce={focus.n} controls={controls} />
                          <CameraTools controls={controls} api={camApi} modelRoot={modelRoot} home={{ pos: FOCI.whole.pos, target: FOCI.whole.target }} minDistance={3} maxDistance={40} />
                        </LabelsCtx.Provider>
                      </EditCtx.Provider>
                    </Canvas>
                  </Canvas3DBoundary>
                )}
              </LabelsCtx.Provider>
            </EditCtx.Provider>
            {view === "2d" && (
              <div style={{ position: "absolute", inset: 0, zIndex: 5, background: theme2d.bg }}>
                <TwoDView S={S} T={theme2d} self={effSelf} other={effOther} polarity={polarity} relStatus={relStatus} showAll={all2d} apiRef={twoDApi}
                  onSend={(n) => runTurn({ to: "self", source: "other", op: n, intensity })} />
              </div>
            )}
            {view === "3d" && !loaded && (
              <div role="status" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: UI.dim, zIndex: 4 }}>Loading the 3D model…</div>
            )}
            {glError && (
              <div role="status" style={{ position: "absolute", top: 10, left: "50%", transform: "translateX(-50%)", zIndex: 16, ...styles.glass, padding: "8px 12px", borderRadius: 10, fontSize: 12, maxWidth: "calc(100% - 24px)" }}>{glError}</div>
            )}
            <HoverCard info={hoverInfo} S={S} />
            <InnerVoice S={S} sim={sim} />
            {!mobile && !hoverInfo && <div style={{ ...styles.hint, zIndex: 6, ...(view === "2d" && paper2d ? { color: "#2a4b9b", opacity: 0.6 } : null) }}>{hint}</div>}
          </div>
          {mobile ? <MobileToolbar {...controlProps} openDrawer={setDrawer} /> : <ControlBar {...controlProps} />}
        </main>
        {!mobile && rightOpen && aside(340, "right", (
          <>
            {sideTabs([["properties", "Properties"], ["events", "Events"]], rightTab, setRightTab)}
            <div className="rx-scroll" style={{ flex: 1, overflowY: "auto", padding: 12 }}>{rightTab === "properties" ? propertiesEl : eventsEl}</div>
          </>
        ))}
        {mobile && drawers.map(([k, title, body]) => (
          <Drawer key={k} title={title} open={drawer === k} onClose={() => setDrawer(null)}>{body}</Drawer>
        ))}
      </div>
    </div>
  );
}


/* ------------------------------------------------------------------ */
/* 2D view: the R-Model 2019 diagram, redrawn as a live SVG              */
/* Source: "R-Model 2019.pdf" (© 2019 Andrew Millward-Boyton), in the    */
/* andrewboyton/R-Model repository. Coordinates follow the drawing.     */
/* ------------------------------------------------------------------ */
const TWO_D_THEMES = {
  paper: { bg: "#f8f9fc", ink: "#2a4b9b", mid: "#7f95c9", pale: "#a9b8de", paler: "#cfd8ee", faint: "#e4e9f5", text: "#ffffff", label: "#2a4b9b", neg: "#b4232f", gold: "#d99a0b", red: "#c2410c", ok: "#3f8f5a" },
  dark: { bg: "#0b0d14", ink: "#8fb0ff", mid: "#6079c0", pale: "#3a4a7d", paler: "#28345c", faint: "#1a2240", text: "#e8eeff", label: "#a9c1ff", neg: "#f87171", gold: "#fbbf24", red: "#fb923c", ok: "#4ade80" },
};
const VB0 = { x: 0, y: 360, w: 1935, h: 1215 };
const hexPts = (cx, cy, r) => Array.from({ length: 6 }, (_, k) => { const a = (Math.PI / 180) * (60 * k - 90); return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`; }).join(" ");
const mixHex = (a, b, t) => {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return `#${A.map((v, i) => Math.round(v + (B[i] - v) * clamp(t, 0, 1)).toString(16).padStart(2, "0")).join("")}`;
};
const KEY_ROWS_L = [["E", "Event"], ["H|L", "Hope · Liberty"], ["D", "Discomfort"], ["Tsu", "Trust self/us"], ["To", "Trust others"], ["DNA", "Present DNA · Essence", "Past DNA"], ["EoS", "Past ext. · Present ·", "Past int. experiences of self"]];
const KEY_ROWS_R = [["Th", "Thinking"], ["Em", "Emotions"], ["Bh", "Behaviours"], ["Di", "Dissociative"], ["Do", "Doing"], ["Be", "Being"], ["P", "Purpose"], ["M", "Memory"]];

function Arrow2D({ x1, y1, x2, y2, color, w = 2, head = 10, flow, op = 1, info }) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = x2 - head * Math.cos(a), hy = y2 - head * Math.sin(a);
  const p1 = `${x2},${y2} ${hx - (head / 2) * Math.sin(a)},${hy + (head / 2) * Math.cos(a)} ${hx + (head / 2) * Math.sin(a)},${hy - (head / 2) * Math.cos(a)}`;
  return (
    <g opacity={op} {...(info ? hov(info) : {})}>
      <line x1={x1} y1={y1} x2={hx} y2={hy} stroke={color} strokeWidth={w} className={flow ? "rm2d-flow" : undefined} />
      <polygon points={p1} fill={color} />
    </g>
  );
}

/** One self (Self/Us or Other(s)) as drawn in 2019: s = +1 when the Relationship is to the right. */
function Cell2D({ id, cx, s, T, S, light }) {
  const A = S.anat[id];
  const ag = S.eng && S.eng.agents[id];
  const I = INFO[id];
  const cy = 1012, R = 292;
  const base = light ? T.paler : T.pale;
  const fillV = (v) => mixHex(T.faint, light ? T.pale : T.mid, 0.25 + 0.75 * clamp(v, 0, 1));
  const box = (x, label, info, sub, w = 82) => (
    <g {...hov(info)}>
      <rect x={x - w / 2} y={975} width={w} height={77} fill={base} />
      <text x={x} y={sub ? 1006 : 1017} textAnchor="middle" fontSize={label.length > 11 ? 11.5 : 13} fill={T.text}>{label}</text>
      {sub && <><rect x={x - 11} y={1029} width={22} height={20} fill="none" stroke={T.text} strokeOpacity={0.8} /><text x={x} y={1044} textAnchor="middle" fontSize={11} fill={T.text}>{sub}</text></>}
    </g>
  );
  const triple = (x, head, foot, cells, active, info) => (
    <g {...hov(info)}>
      <rect x={x - 41} y={975} width={82} height={77} fill={base} />
      <text x={x} y={989} textAnchor="middle" fontSize={11} fill={T.text}>{head}</text>
      {cells.map((c, i) => {
        const on = c === active;
        return (
          <g key={c}>
            <rect x={x - 39 + i * 26.3} y={995} width={25} height={36} fill={on ? T.ink : base} stroke={T.text} strokeOpacity={0.7} />
            <text x={x - 26.5 + i * 26.3} y={1018} textAnchor="middle" fontSize={11} fontWeight={on ? 700 : 400} fill={T.text}>{c}</text>
          </g>
        );
      })}
      <text x={x} y={1046} textAnchor="middle" fontSize={11} fill={T.text}>{foot}</text>
    </g>
  );
  const vP = ag ? ag.shadow.viciousP : A.vicious, vA = ag ? ag.shadow.viciousA : A.vicious;
  const victim = Math.max(A.victim, ag ? ag.shadow.victim : 0);
  const liberty = ag && ag.tea && ag.tea.agency != null ? ag.tea.agency : A.hope;
  const bypass = S.routeFlash[id].bypass > 0.2, vital = S.routeFlash[id].vital > 0.2;
  const hot = bypass || A.stress > 0.55;
  const dx = cx - s * 292;
  const eosX = cx + s * 292;
  const stateCell = A.state === "Di" || A.state === "Do" || A.state === "Be" ? A.state : "Be";
  const modeCell = A.mode === "Fe" ? "Em" : A.mode;
  const circ = (deg, dir) => {
    const a = (deg * Math.PI) / 180;
    const x = cx + R * Math.cos(a), y = cy - R * Math.sin(a);
    const t = a + Math.PI / 2; // anticlockwise tangent (screen)
    const ux = Math.cos(t) * dir, uy = -Math.sin(t) * dir;
    return <polyline key={deg} points={`${x - 9 * ux + 7 * uy},${y - 9 * uy - 7 * ux} ${x},${y} ${x - 9 * ux - 7 * uy},${y - 9 * uy + 7 * ux}`} fill="none" stroke={T.mid} strokeWidth={2.5} />;
  };
  return (
    <g opacity={light ? 0.82 : 1}>
      {/* boundary and anticlockwise circulation */}
      <circle cx={cx} cy={cy} r={R} fill="none" stroke={T.mid} strokeWidth={1.5 + 2.5 * A.selfRel} {...hov(I.boundary)} />
      <g className="rm2d-spin" style={{ transformOrigin: `${cx}px ${cy}px`, animationDuration: `${Math.round(90 - 70 * clamp(A.selfRel, 0, 1))}s` }}>
        {[60, 120, 240, 300].map((d) => circ(d, 1))}
      </g>
      {/* H | L, Physis and the central axis */}
      <line x1={cx} y1={1262} x2={cx} y2={745} stroke={base} strokeWidth={10} />
      <Arrow2D x1={cx} y1={712} x2={cx} y2={672} color={T.mid} w={2} op={0.4 + 0.6 * A.physis} info={I.out} />
      <g {...hov(I.hl)}>
        <circle cx={cx} cy={720} r={15} fill={T.faint} stroke={T.mid} />
        <path d={`M ${cx - 15} 720 A 15 15 0 0 1 ${cx + 15} 720 Z`} fill={T.ink} fillOpacity={0.15 + 0.8 * A.hope} />
        <path d={`M ${cx - 15} 720 A 15 15 0 0 0 ${cx + 15} 720 Z`} fill={T.ink} fillOpacity={0.15 + 0.8 * liberty} />
        <text x={cx} y={716} textAnchor="middle" fontSize={9} fill={T.text}>H</text>
        <text x={cx} y={731} textAnchor="middle" fontSize={9} fill={T.text}>L</text>
      </g>
      <Arrow2D x1={cx} y1={965} x2={cx} y2={942} color={T.mid} w={6} head={16} />
      {/* Viciousness (P | A) and Victim */}
      <g {...hov(I.vicious)}>
        <circle cx={cx} cy={860} r={90} fill={base} />
        <path d={`M ${cx - 67} 800 A 90 90 0 0 1 ${cx + 67} 800 Z`} fill={T.faint} fillOpacity={0.55} />
        <path d={`M ${cx - 67} 800 A 90 90 0 0 1 ${cx} 770 L ${cx} 800 Z`} fill={T.red} fillOpacity={0.75 * vP} />
        <path d={`M ${cx} 770 A 90 90 0 0 1 ${cx + 67} 800 L ${cx} 800 Z`} fill={T.red} fillOpacity={0.75 * vA} />
        <line x1={cx - 67} y1={800} x2={cx + 67} y2={800} stroke={T.text} strokeWidth={2} />
        <line x1={cx} y1={775} x2={cx} y2={800} stroke={T.text} strokeWidth={1.5} />
        <text x={cx - 24} y={794} textAnchor="middle" fontSize={13} fill={T.text}>P</text>
        <text x={cx + 24} y={794} textAnchor="middle" fontSize={13} fill={T.text}>A</text>
        <text x={cx} y={826} textAnchor="middle" fontSize={13} fill={T.text}>Viciousness</text>
      </g>
      <g {...hov(I.victim)}>
        <circle cx={cx} cy={895} r={55} fill={mixHex(base, T.ink, 0.15 + 0.7 * victim)} stroke={T.text} strokeWidth={3} strokeOpacity={0.85} />
        <text x={cx} y={900} textAnchor="middle" fontSize={13} fill={T.text}>Victim</text>
      </g>
      {/* centre row: D – Personality – xIntelligence (M) – Identity (P) – Processor – State – EoS */}
      <line x1={dx} y1={cy} x2={eosX} y2={cy} stroke={T.ink} strokeWidth={4} strokeDasharray="14 8" opacity={0.7} />
      {box(cx - s * 222, "Personality", I.personality)}
      {box(cx - s * 118, "xIntelligence", I.xint, "M", 80)}
      {box(cx, "Identity", I.identity, "P", 81)}
      {triple(cx + s * 114, "Processor", "Experience", ["Th", "Em", "Bh"], modeCell, I.processor)}
      {triple(cx + s * 227, "State", "Feelings", ["Di", "Do", "Be"], stateCell, I.state)}
      <g {...hov(I.d)}>
        {hot && <circle cx={dx} cy={cy} r={26} fill="none" stroke={T.red} strokeWidth={3} className="rm2d-pulse" />}
        <circle cx={dx} cy={cy} r={18} fill={hot ? T.red : T.ink} />
        <text x={dx} y={cy + 6} textAnchor="middle" fontSize={17} fontWeight={700} fill="#fff">D</text>
      </g>
      <g {...hov(I.eos)}>
        <circle cx={eosX} cy={cy} r={17} fill={T.ink} />
        {[["EEoS", -9, A.ext], ["PEoS", 0, A.physis], ["IEoS", 9, A.int]].map(([l, dy, v]) => (
          <g key={l}>
            <rect x={eosX - 12} y={cy + dy - 4} width={24} height={8} fill="#fff" fillOpacity={0.12 + 0.5 * clamp(typeof v === "number" ? (v > 1 ? Math.min(1, v / 5) : v) : 0, 0, 1)} />
            <text x={eosX} y={cy + dy + 2.5} textAnchor="middle" fontSize={5.5} fill="#fff">{l}</text>
          </g>
        ))}
      </g>
      {/* Vulnerability ⊃ Value ⊃ Vitality, DNA / Essence, and the four V's */}
      {[["values", cx - 119, 1112, "Values"], ["victory", cx + 118, 1112, "Victory"], ["vision", cx - 157, 1196, "Vision"], ["vocabulary", cx + 156, 1200, "Vocabulary"]].map(([k, x, y, l]) => (
        <g key={k} {...hov(I[k])}>
          <Arrow2D x1={cx + (x - cx) * 0.45} y1={1215 + (y - 1215) * 0.45} x2={x + (cx - x) * 0.3} y2={y + (1215 - y) * 0.3} color={base} w={8} head={18} />
          <circle cx={x} cy={y} r={40} fill={fillV(A.V[k])} />
          <text x={x} y={y + 5} textAnchor="middle" fontSize={13} fill={T.text}>{l}</text>
        </g>
      ))}
      <g {...hov(I.vuln)}><circle cx={cx} cy={1215} r={90} fill={fillV(A.vuln)} /><text x={cx} y={1158} textAnchor="middle" fontSize={13} fill={T.text}>Vulnerability</text></g>
      <g {...hov(I.value)}><circle cx={cx} cy={1238} r={66} fill={fillV(A.value)} stroke={T.text} strokeWidth={3} strokeOpacity={0.8} /><text x={cx} y={1208} textAnchor="middle" fontSize={13} fill={T.text}>Value</text></g>
      <g {...hov(I.vitality)}><circle cx={cx} cy={1262} r={44} fill={fillV(A.vit)} stroke={T.text} strokeWidth={3} strokeOpacity={0.8} /><text x={cx} y={1266} textAnchor="middle" fontSize={13} fill={T.text}>Vitality</text></g>
      <g {...hov(I.essence)}>
        <circle cx={cx} cy={1291} r={16} fill={T.mid} stroke="#fff" strokeWidth={1.5} />
        {[-7, 0, 7].map((x) => <line key={x} x1={cx + x} y1={1279} x2={cx + x} y2={1303} stroke="#fff" strokeWidth={1.2} />)}
      </g>
      <g {...hov(I.vitalbase)}>
        <rect x={cx - 85} y={1310} width={170} height={78} fill={base} stroke={vital ? T.gold : "none"} strokeWidth={vital ? 5 : 0} />
        <text x={cx} y={1354} textAnchor="middle" fontSize={13} fill={T.text}>Vital-Base</text>
      </g>
    </g>
  );
}

function TwoDView({ S, T, self, other, polarity, relStatus, onSend, showAll, apiRef }) {
  const svgRef = useRef(null);
  const [vb, setVb] = useState(VB0);
  useEffect(() => {
    if (!apiRef) return undefined;
    apiRef.current = {
      zoom: (f) => setVb((v) => { const w = clamp(v.w * f, 300, 2600), h = (w * VB0.h) / VB0.w; return { x: v.x + (v.w - w) / 2, y: v.y + (v.h - h) / 2, w, h }; }),
      pan: (dx, dy) => setVb((v) => ({ ...v, x: v.x + dx * v.w * 0.12, y: v.y - dy * v.h * 0.12 })),
      reset: () => setVb(VB0),
    };
    return () => { apiRef.current = null; };
  }, [apiRef]);
  const drag = useRef(null);
  const toSvg = (e) => {
    const r = svgRef.current.getBoundingClientRect();
    const k = Math.max(vb.w / r.width, vb.h / r.height);
    const ox = (r.width * k - vb.w) / 2, oy = (r.height * k - vb.h) / 2;
    return [vb.x - ox + (e.clientX - r.left) * k, vb.y - oy + (e.clientY - r.top) * k, k];
  };
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      const [px, py] = toSvg(e);
      const f = Math.exp(e.deltaY * 0.0012);
      setVb((v) => {
        const w = clamp(v.w * f, 300, 2600), h = (w * VB0.h) / VB0.w;
        return { x: px - ((px - v.x) * w) / v.w, y: py - ((py - v.y) * h) / v.h, w, h };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });
  const onDown = (e) => { if (e.button !== 0) return; drag.current = { x: e.clientX, y: e.clientY, vb, moved: false }; };
  const onMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const r = svgRef.current.getBoundingClientRect();
    const k = Math.max(d.vb.w / r.width, d.vb.h / r.height);
    const mx = e.clientX - d.x, my = e.clientY - d.y;
    if (Math.abs(mx) + Math.abs(my) > 3) d.moved = true;
    if (d.moved) setVb({ ...d.vb, x: d.vb.x - mx * k, y: d.vb.y - my * k });
  };
  const onUp = () => { setTimeout(() => { drag.current = null; }, 0); };

  const rel = S.anat.rel;
  const ended = S.life.phase === "ended";
  const vit = clamp(S.vitality, 0, 1);
  const sym = clamp(S.symphysis, 0, 1);
  const vennD = 118 - 70 * sym;
  const trust = (k) => ((self.values[k] ?? 50) + (other.values[k] ?? 50)) / 200;
  const sign = (id) => { const st = S.eng ? S.eng.agents[id].status : 0; return st > 0.1 ? 0 : st < -0.1 ? 2 : 1; };
  const flow = (id) => S.routeFlash[id].vital > 0.15 || S.routeFlash[id].bypass > 0.15;
  const top = (id) => S.topFlash[id] > 0.1;
  const pm = (x, y, idx, size = 22) => (
    <text x={x} y={y} textAnchor="middle" fontSize={size} fontWeight={700} fill={T.mid}>
      {["+", " : ", "−"].map((c, i) => <tspan key={i} fill={i === idx ? (i === 0 ? T.ok : i === 2 ? T.neg : T.ink) : T.mid} fillOpacity={i === idx ? 1 : 0.45}>{c}</tspan>)}
    </text>
  );
  // Reciprocal Relational Elements: the 2019 drawing shows 1–17 in two staggered rows; "all" extends the honeycomb to 30
  const elems = RRE.filter((r) => showAll || r.n <= 17);
  const hr = showAll ? 50 : 65, step = showAll ? 92 : 121.5;
  const hexPos = (n) => {
    const even = n % 2 === 0;
    const i = even ? n / 2 - 1 : (n - 1) / 2;
    return showAll ? [even ? 539 + i * step : 493 + i * step, even ? 478 : 560] : [even ? 556 + i * step : 493 + i * step, even ? 470 : 575];
  };
  const hexFill = (r) => {
    const l = clamp(Math.max(S.levels.rre[r.key] ?? 0, 0), 0, 1);
    return r.pol < 0 ? mixHex(T.bg, T.neg, 0.06 + 0.5 * l) : mixHex(T.bg, T.mid, 0.05 + 0.55 * l);
  };
  const titleSize = 56;
  const st = (id) => {
    const A = S.anat[id];
    const ag = S.eng && S.eng.agents[id];
    const stName = { Be: "Being", Do: "Doing", Di: "Dissociative" }[A.state] || A.state;
    return `${stName} · ${{ Th: "Thinking", Em: "Feeling", Fe: "Feeling", Bh: "Behaving" }[A.mode] || A.mode}${ag ? ` · F/θ ${ag.last.ratio.toFixed(2)}` : ""}`;
  };
  return (
    <svg ref={svgRef} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} preserveAspectRatio="xMidYMid meet" role="img"
      aria-label="The R-Model 2019 diagram: Self/Us, the Relationship and Other(s), drawn live from the model"
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp} onDoubleClick={() => setVb(VB0)}
      style={{ width: "100%", height: "100%", display: "block", cursor: drag.current && drag.current.moved ? "grabbing" : "grab", fontFamily: "Montserrat, Inter, ui-sans-serif, system-ui, sans-serif", userSelect: "none" }}>
      <rect x={-2000} y={-2000} width={6000} height={6000} fill={T.bg} />
      {/* frames and E2 */}
      <rect x={15} y={370} width={1905} height={1192} rx={22} fill="none" stroke={T.ink} strokeWidth={3} strokeDasharray="9 7" />
      <rect x={30} y={383} width={1878} height={1167} rx={18} fill="none" stroke={T.ink} strokeWidth={10} {...hov(INFO.env)} />
      <rect x={45} y={396} width={1850} height={1141} rx={14} fill="none" stroke={T.ink} strokeWidth={3} strokeDasharray="9 7" />
      <g {...hov(INFO.env)}>
        <rect x={10} y={672} width={48} height={618} rx={24} fill={mixHex(T.bg, T.ok, 0.04 + 0.16 * ((S.env.physical + S.env.cultural) / 2))} stroke={T.ink} strokeWidth={3} />
        <text x={34} y={696} textAnchor="middle" fontSize={17} fill={T.mid}>E2</text>
        <text transform="translate(44 990) rotate(-90)" textAnchor="middle" fontSize={27} fill={T.ink}>Environments: Physical and Cultural</text>
      </g>
      {/* Reciprocal Relational Elements */}
      <text x={476} y={showAll ? 440 : 458} textAnchor="end" fontSize={19} fontWeight={800} fill={T.ink}>
        <tspan x={476}>Reciprocal</tspan><tspan x={476} dy={21}>Relational</tspan><tspan x={476} dy={21}>Elements</tspan>
      </text>
      {elems.map((r) => {
        const [x, y] = hexPos(r.n);
        const fl = S.cFlash[r.key] > 0.15;
        const neg = r.pol < 0;
        return (
          <g key={r.key} {...hov(RRE_INFO[r.key])} onClick={() => { if (!drag.current || !drag.current.moved) onSend(r.n); }} style={{ cursor: "pointer" }}>
            <polygon points={hexPts(x, y, hr)} fill={hexFill(r)} stroke={fl ? T.gold : neg ? T.neg : T.ink} strokeWidth={fl ? 6 : 3.5} strokeLinejoin="round" />
            <text x={x} y={y + (showAll ? 2 : 4)} textAnchor="middle" fontSize={showAll ? 23 : 30} fontWeight={800} fill={neg ? T.neg : T.ink}>{r.code}</text>
            <text x={x} y={y + (showAll ? 22 : 28)} textAnchor="middle" fontSize={showAll ? 10 : 13} fill={neg ? T.neg : T.ink}>{r.name}</text>
            <text x={x + hr * 0.6} y={y - hr * 0.28} textAnchor="middle" fontSize={showAll ? 10 : 13} fill={neg ? T.neg : T.ink}>{r.n}</text>
          </g>
        );
      })}
      {/* EV2: the top Event, with S out to each self and R back */}
      <g {...hov(INFO.topE)}>
        <rect x={959} y={656} width={36} height={36} fill={T.ink} />
        <text x={977} y={682} textAnchor="middle" fontSize={22} fontWeight={700} fill="#fff">E</text>
      </g>
      <Arrow2D x1={958} y1={680} x2={615} y2={800} color={top("self") ? T.gold : T.ink} w={2} flow={top("self")} />
      <Arrow2D x1={636} y1={817} x2={955} y2={690} color={T.ink} w={2} />
      <Arrow2D x1={996} y1={680} x2={1338} y2={803} color={top("other") ? T.gold : T.ink} w={2} flow={top("other")} />
      <Arrow2D x1={1322} y1={818} x2={1000} y2={690} color={T.ink} w={2} />
      {[["S", 823, 708], ["R", 823, 766], ["S", 1133, 708], ["R", 1133, 766]].map(([l, x, y], i) => <text key={i} x={x} y={y} textAnchor="middle" fontSize={19} fontWeight={700} fill={T.ink}>{l}</text>)}
      {/* Self/Us and Other(s) */}
      <Cell2D id="self" cx={413} s={1} T={T} S={S} />
      <Cell2D id="other" cx={1543} s={-1} T={T} S={S} light />
      {/* Intention (out) · Perception (in) · Reality, at each tangent */}
      {[[708, -1], [1246, 1]].map(([x, d], i) => (
        <g key={x} {...hov(INFO.divider)}>
          <line x1={x} y1={735} x2={x} y2={1318} stroke={T.ink} strokeWidth={1.5} strokeDasharray="7 7" />
          {pm(x, i ? 714 : 722, sign(i ? "other" : "self"))}
          <text transform={`translate(${x + (d < 0 ? -12 : 14)} 860) rotate(-90)`} textAnchor="middle" fontSize={16} fill={T.ink}>Intention (out)</text>
          <text transform={`translate(${x - 12} 1262) rotate(-90)`} textAnchor="middle" fontSize={16} fill={T.ink}>{d < 0 ? "Perception (in)" : "Reality"}</text>
          <text transform={`translate(${x + 18} 1292) rotate(-90)`} textAnchor="middle" fontSize={16} fill={T.ink}>{d < 0 ? "Reality" : "Perception (in)"}</text>
        </g>
      ))}
      {/* The Relationship: the third, living entity */}
      <g opacity={ended ? 0.35 : 1}>
        <circle cx={977} cy={1022} r={262} fill={mixHex(T.bg, T.faint, 0.3 + 0.7 * vit)} stroke={T.ink} strokeWidth={2 + 4 * vit} {...hov(INFO.rel.boundary)} />
        <circle cx={977} cy={1022} r={251} fill="none" stroke={T.mid} strokeWidth={3} strokeDasharray="2 5" className="rm2d-spin" style={{ transformOrigin: "977px 1022px", animationDuration: `${Math.round(120 - 90 * vit)}s` }} />
        {S.rupture && <circle cx={977} cy={1022} r={262} fill="none" stroke={T.red} strokeWidth={4} strokeDasharray="30 14 6 14" className="rm2d-pulse" />}
        {/* faded overlay: the Relationship's own anatomy */}
        <g opacity={0.32} pointerEvents="none">
          <line x1={977} y1={1245} x2={977} y2={770} stroke={T.paler} strokeWidth={9} />
          <circle cx={977} cy={767} r={13} fill={T.paler} />
          <circle cx={977} cy={862} r={80} fill={T.paler} />
          <line x1={905} y1={826} x2={1049} y2={826} stroke="#fff" strokeWidth={2} />
          <text x={950} y={822} textAnchor="middle" fontSize={11} fill={T.mid}>P</text><text x={1004} y={822} textAnchor="middle" fontSize={11} fill={T.mid}>A</text>
          <text x={977} y={852} textAnchor="middle" fontSize={11} fill={T.mid}>Viciousness</text>
          <circle cx={977} cy={910} r={48} fill={T.paler} stroke="#fff" strokeWidth={2} />
          <text x={977} y={915} textAnchor="middle" fontSize={11} fill={T.mid}>Victim</text>
          {[[780, "Personality"], [873, ""], [1081, "Processor"], [1182, "State"]].map(([x, l]) => <g key={x}><rect x={x - 36} y={985} width={72} height={67} fill={T.paler} /><text x={x} y={1022} textAnchor="middle" fontSize={10} fill={T.mid}>{l}</text></g>)}
          {[[872, 1107, "Values"], [1085, 1107, "Victory"], [838, 1183, "Vision"], [1118, 1188, "Vocabulary"]].map(([x, y, l]) => <g key={l}><circle cx={x} cy={y} r={35} fill={T.paler} /><text x={x} y={y + 4} textAnchor="middle" fontSize={11} fill={T.mid}>{l}</text></g>)}
          <circle cx={977} cy={1192} r={80} fill={T.paler} /><circle cx={977} cy={1215} r={58} fill={T.paler} stroke="#fff" strokeWidth={2} /><circle cx={977} cy={1245} r={38} fill={T.paler} stroke="#fff" strokeWidth={2} />
          <text x={977} y={1145} textAnchor="middle" fontSize={11} fill={T.mid}>Vulnerability</text><text x={977} y={1193} textAnchor="middle" fontSize={11} fill={T.mid}>Value</text><text x={977} y={1249} textAnchor="middle" fontSize={11} fill={T.mid}>Vitality</text>
          <circle cx={977} cy={1270} r={13} fill={T.mid} />
        </g>
        <g {...hov(INFO.rel.vitality)}><circle cx={977} cy={1245} r={38} fill={T.ink} fillOpacity={0.08 + 0.3 * rel.vit} /></g>
        {/* Venn: Self and Other(s) within the Relationship */}
        <g {...hov(INFO.venn)}>
          <circle cx={977 - vennD} cy={1010} r={135} fill="none" stroke={T.mid} strokeWidth={3} strokeDasharray="2 5" />
          <circle cx={977 + vennD} cy={1010} r={135} fill="none" stroke={T.mid} strokeWidth={3} strokeDasharray="2 5" />
          <text x={977 - vennD - 7} y={952} textAnchor="middle" fontSize={20} fontWeight={600} fill={T.mid}>Self</text>
          <text x={977 + vennD + 8} y={952} textAnchor="middle" fontSize={20} fontWeight={600} fill={T.mid}>Other(s)</text>
        </g>
        <g {...hov(INFO.vitalBaseDivider)}>
          <line x1={818} y1={1157} x2={1160} y2={1157} stroke={T.ink} strokeWidth={5} strokeDasharray="2 3" />
          <rect x={960} y={1152} width={34} height={10} fill={T.ink} /><text x={977} y={1159.5} textAnchor="middle" fontSize={5.5} fill="#fff">Vital base</text>
        </g>
        <g {...hov(INFO.tsu)}>
          <rect x={940} y={984} width={37} height={33} fill={mixHex(T.mid, T.ink, trust("trustSelf"))} />
          <text x={958.5} y={1008} textAnchor="middle" fontSize={20} fontWeight={600} fill="#fff">Tsu</text>
        </g>
        <g {...hov(INFO.to)}>
          <rect x={979} y={984} width={37} height={33} fill={mixHex(T.mid, T.ink, trust("trustOther"))} />
          <text x={997.5} y={1008} textAnchor="middle" fontSize={20} fontWeight={600} fill="#fff">To</text>
        </g>
        <g {...hov(INFO.relE)}>
          <rect x={960} y={1018} width={35} height={33} fill={T.ink} stroke={S.flash > 0.2 ? T.gold : "none"} strokeWidth={4} />
          <text x={977.5} y={1043} textAnchor="middle" fontSize={22} fontWeight={700} fill="#fff">E</text>
          <text x={977} y={1066} textAnchor="middle" fontSize={15} fill={T.mid}>E4</text>
        </g>
        {/* S and R between the Relationship's E and each Experience of Self */}
        <Arrow2D x1={958} y1={1022} x2={722} y2={1005} color={flow("self") ? T.gold : T.ink} w={1.6} flow={flow("self")} />
        <Arrow2D x1={722} y1={1022} x2={957} y2={1045} color={T.ink} w={1.6} />
        <Arrow2D x1={996} y1={1022} x2={1232} y2={1005} color={flow("other") ? T.gold : T.ink} w={1.6} flow={flow("other")} />
        <Arrow2D x1={1232} y1={1022} x2={999} y2={1045} color={T.ink} w={1.6} />
        {[["S", 858, 1013], ["R", 858, 1050], ["S", 1106, 1013], ["R", 1106, 1050]].map(([l, x, y], i) => <text key={i} x={x} y={y} textAnchor="middle" fontSize={13} fontWeight={700} fill={T.ink}>{l}</text>)}
        <text x={958} y={757} textAnchor="middle" fontSize={17} fontWeight={700} fill={T.ink}>S</text>
        <text x={977} y={1305} textAnchor="middle" fontSize={17} fontWeight={700} fill={T.ink}>R</text>
      </g>
      <text x={983} y={1343} textAnchor="middle" fontSize={21} fill={T.paler}>© Andrew Millward-Boyton</text>
      <g {...hov(INFO.status)}>
        <text x={977} y={1375} textAnchor="middle" fontSize={17} fill={T.ink}>Status</text>
        {pm(977, 1395, polarity, 20)}
      </g>
      {/* titles, with what is live under each */}
      <text x={410} y={1446} textAnchor="middle" fontSize={titleSize} fontWeight={800} fill={T.pale}>Self/Us</text>
      <text x={970} y={1446} textAnchor="middle" fontSize={titleSize} fontWeight={800} fill={T.pale}>Relationship</text>
      <text x={1550} y={1446} textAnchor="middle" fontSize={titleSize} fontWeight={800} fill={T.paler}>Other(s)</text>
      <text x={410} y={1478} textAnchor="middle" fontSize={15} fill={T.mid}>{st("self")}</text>
      <text x={970} y={1478} textAnchor="middle" fontSize={15} fill={T.mid}>{relStatus}</text>
      <text x={1550} y={1478} textAnchor="middle" fontSize={15} fill={T.mid}>{st("other")}</text>
      {/* KEY */}
      <g>
        <rect x={55} y={1364} width={236} height={172} rx={8} fill={T.bg} stroke={T.paler} strokeWidth={2} />
        <text x={173} y={1378} textAnchor="middle" fontSize={11} fontWeight={700} fill={T.mid}>KEY</text>
        <line x1={57} y1={1383} x2={289} y2={1383} stroke={T.paler} />
        {KEY_ROWS_L.map(([k, v, v2], i) => (
          <g key={k}>
            <rect x={61} y={1389 + i * 20} width={18} height={14} rx={k === "D" || k === "DNA" || k === "EoS" || k === "H|L" ? 7 : 0} fill={T.ink} />
            <text x={70} y={1399 + i * 20} textAnchor="middle" fontSize={k.length > 2 ? 6 : 8} fontWeight={700} fill="#fff">{k}</text>
            <text x={84} y={v2 ? 1395 + i * 20 : 1399 + i * 20} fontSize={7} fontWeight={600} fill={T.ink}>= {v}{v2 && <tspan x={91} dy={8.5}>{v2}</tspan>}</text>
          </g>
        ))}
        {KEY_ROWS_R.map(([k, v], i) => (
          <g key={k}>
            <rect x={214} y={1389 + i * 17.5} width={14} height={12} fill={T.pale} />
            <text x={221} y={1398 + i * 17.5} textAnchor="middle" fontSize={7} fill="#fff">{k}</text>
            <text x={232} y={1398 + i * 17.5} fontSize={7} fontWeight={600} fill={T.ink}>= {v}</text>
          </g>
        ))}
      </g>
      <text x={1885} y={1530} textAnchor="end" fontSize={23} fill={T.ink}>© Copyright 2019 Andrew Millward-Boyton</text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */

const GLOBAL_CSS = `
  .rm-range { -webkit-appearance: none; appearance: none; width: 100%; height: 4px; border-radius: 999px;
    background: linear-gradient(90deg, var(--accent) var(--fill), rgba(255,255,255,0.1) var(--fill)); outline: none; cursor: pointer; margin: 0; }
  .rm-range::-webkit-slider-thumb { -webkit-appearance: none; width: 13px; height: 13px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 3px rgba(255,255,255,0.12), 0 0 12px var(--accent); }
  .rm-range::-moz-range-thumb { width: 13px; height: 13px; border: none; border-radius: 50%; background: #fff; box-shadow: 0 0 0 3px rgba(255,255,255,0.12), 0 0 12px var(--accent); }
  .rm-range:focus-visible { box-shadow: 0 0 0 2px rgba(255,255,255,0.35); }
  .rm-range:disabled { cursor: default; }
  @keyframes rm2dflow { to { stroke-dashoffset: -32; } }
  .rm2d-flow { stroke-dasharray: 10 6; animation: rm2dflow 0.7s linear infinite; }
  @keyframes rm2dpulse { 50% { opacity: 0.3; } }
  .rm2d-pulse { animation: rm2dpulse 1.2s ease-in-out infinite; }
  @keyframes rm2dspin { to { transform: rotate(-360deg); } }
  .rm2d-spin { transform-box: view-box; animation: rm2dspin 40s linear infinite; }
  @media (prefers-reduced-motion: reduce) { .rm2d-flow, .rm2d-pulse, .rm2d-spin { animation: none; } }
  .rm-btn { transition: background 0.2s ease, border-color 0.2s ease; }
  .rm-btn:hover:not(:disabled) { background: rgba(255,255,255,0.12) !important; }
  .rm-btn:focus-visible { outline: 2px solid rgba(255,255,255,0.5); outline-offset: 2px; }
  .rm-btn:disabled { cursor: not-allowed; }
`;

const styles = {
  root: { position: "relative", width: "100%", height: "100%", minHeight: "100vh", overflow: "hidden", background: BG, color: "#e8e9ee", fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif" },
  glass: { background: "rgba(18, 20, 28, 0.68)", backdropFilter: "blur(18px) saturate(140%)", WebkitBackdropFilter: "blur(18px) saturate(140%)", border: "1px solid rgba(255,255,255,0.08)", boxShadow: "0 10px 40px rgba(0,0,0,0.35)", color: "#e8e9ee" },
  panel: { position: "absolute", padding: 16, borderRadius: 18, boxSizing: "border-box", zIndex: 10, overflowY: "auto" },
  card: { padding: 16, borderRadius: 18, boxSizing: "border-box", pointerEvents: "auto" },
  dock: { position: "absolute", top: 20, right: 20, bottom: 20, width: 330, display: "flex", flexDirection: "column", gap: 10, overflowY: "auto", pointerEvents: "none", zIndex: 10 },
  dockNarrow: { position: "absolute", left: 12, right: 12, bottom: 12, maxHeight: "44vh", display: "flex", flexDirection: "column", gap: 10, overflowY: "auto", pointerEvents: "none", zIndex: 10 },
  hoverCard: { position: "absolute", left: "50%", bottom: 16, transform: "translateX(-50%)", width: "min(440px, calc(100% - 32px))", padding: "12px 14px", borderRadius: 14, zIndex: 20, pointerEvents: "none", boxSizing: "border-box" },
  tabs: { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 3, padding: 3, borderRadius: 12, background: "rgba(255,255,255,0.05)", marginBottom: 14 },
  miniChip: { fontSize: 10, padding: "2px 6px", borderRadius: 6, background: "rgba(255,255,255,0.06)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" },
  tab: { flex: 1, background: "transparent", border: "none", color: "#e8e9ee", opacity: 0.6, borderRadius: 9, padding: "7px 4px", fontSize: 11, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" },
  tabActive: { background: "rgba(255,255,255,0.12)", opacity: 1 },
  ruleRow: { border: "1px solid rgba(255,255,255,0.06)", borderRadius: 12, background: "rgba(255,255,255,0.03)" },
  ruleBtn: { display: "flex", gap: 10, alignItems: "flex-start", width: "100%", background: "transparent", border: "none", color: "#e8e9ee", padding: "9px 10px", cursor: "pointer", fontFamily: "inherit", borderRadius: 12 },
  ruleNum: { flex: "none", width: 22, height: 22, borderRadius: 6, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, background: "rgba(255,255,255,0.08)", fontVariantNumeric: "tabular-nums" },
  chip: { flex: "none", fontSize: 9, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", padding: "2px 7px", borderRadius: 999, border: "1px solid" },
  sectionLabel: { fontSize: 10, letterSpacing: "0.14em", textTransform: "uppercase", opacity: 0.55, margin: "6px 0 8px" },
  evBadge: { display: "inline-flex", alignItems: "center", justifyContent: "center", width: 34, height: 34, flex: "none", border: "1px solid rgba(232,233,238,0.55)", background: "rgba(232,233,238,0.07)", borderRadius: 4, fontSize: 10, fontWeight: 800 },
  eventRow: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 12 },
  subCard: { background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 12, padding: 12, marginTop: 10 },
  subCardTight: { background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 12, padding: 12 },
  dot: { display: "inline-block", width: 8, height: 8, borderRadius: "50%", marginRight: 6, verticalAlign: "middle" },
  tag: { fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", padding: "3px 8px", borderRadius: 999, background: "rgba(255,255,255,0.07)", opacity: 0.85 },
  btn: { background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", color: "#e8e9ee", borderRadius: 10, padding: "8px 12px", fontSize: 12, cursor: "pointer", fontFamily: "inherit" },
  miniBtn: { background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "#e8e9ee", borderRadius: 8, padding: "3px 7px", fontSize: 10, cursor: "pointer", fontFamily: "inherit" },
  primaryBtn: { background: "rgba(255, 214, 165, 0.14)", borderColor: "rgba(255, 214, 165, 0.35)", fontWeight: 600 },
  linkBtn: { background: "none", border: "none", color: "#e8e9ee", opacity: 0.7, fontSize: 11, padding: 0, cursor: "pointer", fontFamily: "inherit", textDecoration: "underline", textUnderlineOffset: 3 },
  iconBtn: { background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", color: "#e8e9ee", borderRadius: 8, width: 26, height: 26, cursor: "pointer", fontSize: 11 },
  textInput: { flex: 1, minWidth: 0, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, color: "#e8e9ee", padding: "6px 8px", fontSize: 14, fontWeight: 600, fontFamily: "inherit", outline: "none" },
  select: { background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", color: "#e8e9ee", borderRadius: 10, padding: "7px 8px", fontSize: 12, fontFamily: "inherit" },
  colorInput: { width: 34, height: 32, padding: 0, border: "1px solid rgba(255,255,255,0.15)", borderRadius: 8, background: "none", cursor: "pointer" },
  barTrack: { height: 6, borderRadius: 999, background: "rgba(255,255,255,0.08)", overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 999, transition: "width 0.4s ease" },
  voiceCard: { position: "absolute", top: 20, left: "50%", transform: "translateX(-50%)", padding: "10px 12px", borderRadius: 14, zIndex: 15, boxSizing: "border-box", maxWidth: "calc(100% - 32px)" },
  hint: { position: "absolute", bottom: 18, left: "50%", transform: "translateX(-50%)", fontSize: 11, opacity: 0.4, letterSpacing: "0.04em", pointerEvents: "none", whiteSpace: "nowrap" },
};
