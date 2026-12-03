/**
 * R-Model Active Inference Engine
 * -------------------------------
 * A discrete-time, coupled Active Inference formalisation of the R-Model (v0.15.0, © 2026 Andrew Boyton).
 * Self/Us and Other(s) are two agents, each behind its own Markov blanket. One dyadic turn (t → t+1):
 *
 *   1. S (Stimulus) arrives at the acting agent: from the other, the Relationship (EV1),
 *      the Environment (EV2) or an unmet Hunger.
 *   2. Perception (in): the agent decodes it, possibly misreading it (Intention ≠ Perception).
 *   3. Prediction errors: sensory (εs), interoceptive from the 17 Hungers (εi), status (εσ).
 *      Variational free energy F = πs·εs² + risk + πi·(2εi)² + εσ² + ½·debt, where risk is the
 *      divergence of the perceived outcome from preferred outcomes, weighted by Vital-Base imprecision.
 *   4. Routing: if F stays within the Vital-Base threshold θ, the error is metabolised through the
 *      Vital-Base (beliefs update, Processor leads with Th). Otherwise it bypasses the Vital-Base
 *      into a Discomfort Response (a precision filter) and the Victim / Viciousness (P | A) attractors.
 *   5. Policy selection from the C-Matrix by expected free energy (Vital-Base route), or from the
 *      shadow repertoire (bypass route).
 *   6. R (Response): Intention (out) is a policy (odd node) and its outcome (even partner).
 *      The other perceives it, its Hungers and Status update, and it becomes the other's next S.
 *   7. The shared field (Self/Us & Relationship) updates: Status (+ : −), V alignment, dyadic
 *      prediction error, reciprocity, lock-in, cascade, repair and S_rel.
 *
 * Pure JavaScript, no dependencies: runs in the 3D model and in Node for diagnostics.
 * Numbering follows the baseline register (RRE 1–30, Hungers 1–17, Discomfort Responses 1–9).
 */

/* ------------------------------------------------------------------ */
/* Ontology                                                            */
/* ------------------------------------------------------------------ */

export const V_ELEMENTS = [
  { key: "vitality", label: "Vitality", w: 0.22 },
  { key: "value", label: "Value", w: 0.2 },
  { key: "vulnerability", label: "Vulnerability", w: 0.1 },
  { key: "values", label: "Values", w: 0.12 },
  { key: "vision", label: "Vision", w: 0.12 },
  { key: "victory", label: "Victory", w: 0.1 },
  { key: "vocabulary", label: "Vocabulary", w: 0.14 },
];

export const HUNGER_DEFS = [
  ["Sm", "Stimulus", 0.7], ["Ctc", "Contact", 1.1], ["Sr", "Structure", 0.9], ["Sf", "Safety", 1.3],
  ["Sl", "Stillness", 0.7], ["Rc", "Recognition", 1.2], ["Bg", "Belonging", 1.1], ["Sx", "Sexual", 0.6],
  ["Js", "Justice", 0.9], ["Au", "Autonomy", 1.0], ["Ic", "Incident", 0.5], ["Ms", "Mastery", 0.7],
  ["Pl", "Play", 0.7], ["Ex", "Expression", 0.8], ["Mn", "Meaning", 0.8], ["Tr", "Transcendence", 0.5],
  ["St", "Status", 1.0],
].map(([code, name, w], i) => ({ n: i + 1, code, name, key: name.toLowerCase(), w, setpoint: 0.6 }));
const H_KEYS = HUNGER_DEFS.map((h) => h.key);
const H_W = Object.fromEntries(HUNGER_DEFS.map((h) => [h.key, h.w]));
const H_SUM = HUNGER_DEFS.reduce((s, h) => s + h.w, 0);

/**
 * Discomfort Responses as precision filters. Each attenuates a precision, blocks learning, carries
 * the error forward as debt, or acts on the coupling, rather than resolving the error.
 *   ps / pi   multiply sensory / interoceptive precision
 *   learn     multiplies the belief-update rate
 *   debt      share of F carried forward unresolved
 *   posBias   multiplies the perceived valence of the other's positive signals
 *   misread   extra chance of misreading the other's intention
 *   couple    multiplies the coupling (signal strength) between the agents
 */
export const DISCOMFORT_DEFS = [
  { n: 1, code: "Dhm", name: "Dehumanisation", band: 2, ps: 1, pi: 1, learn: 0, debt: 0.3, posBias: 0, misread: 0.3, couple: 0.8, force: 26,
    effect: "Removes the other from the generative model: their signals stop counting as a person's." },
  { n: 2, code: "Dss", name: "Dissociation", band: 1, ps: 0.5, pi: 0.2, learn: 0.1, debt: 0.4, posBias: 0.6, misread: 0.1, couple: 0.6, force: 28,
    effect: "Turns interoceptive precision almost off: the agent stops feeling its own Hungers." },
  { n: 3, code: "Dnl", name: "Denial", band: 0, ps: 0.35, pi: 0.8, learn: 0.1, debt: 0.5, posBias: 1, misread: 0.05, couple: 1,
    effect: "Turns sensory precision down: the error is not seen, so it is stored, not resolved." },
  { n: 4, code: "Dct", name: "Discounting", band: 0, ps: 0.8, pi: 0.5, learn: 0.4, debt: 0.3, posBias: 0.5, misread: 0.1, couple: 1,
    effect: "Down-weights own needs and the other's positive signals." },
  { n: 5, code: "Dfl", name: "Deflection", band: 0, ps: 0.9, pi: 0.9, learn: 0.3, debt: 0.2, posBias: 0.8, misread: 0.25, couple: 1,
    effect: "Attributes the error elsewhere: blame points outward." },
  { n: 6, code: "Dsn", name: "Dissonance", band: 1, ps: 1.1, pi: 1, learn: 0.2, debt: 0.3, posBias: 0.8, misread: 0.15, couple: 1,
    effect: "Holds incompatible beliefs at once: uncertainty about the other rises." },
  { n: 7, code: "Dbl", name: "Disbelief", band: 0, ps: 0.9, pi: 1, learn: 0, debt: 0.3, posBias: 0.3, misread: 0.25, couple: 1,
    effect: "Rejects the evidence: no belief update." },
  { n: 8, code: "Dtn", name: "Distance", band: 1, ps: 0.7, pi: 0.9, learn: 0.3, debt: 0.2, posBias: 0.8, misread: 0.1, couple: 0.45,
    effect: "Reduces coupling: moves away so less signal gets through." },
  { n: 9, code: "Dsy", name: "Destroy", band: 2, ps: 1.2, pi: 1, learn: 0, debt: 0.1, posBias: 0, misread: 0.3, couple: 1, force: "destroy",
    effect: "Acts to remove the source of error: attacks the other or the Relationship." },
];
const DISC_BY_NAME = Object.fromEntries(DISCOMFORT_DEFS.map((d) => [d.name, d]));

/**
 * The C-Matrix: 30 Reciprocal Relational Elements as policies and outcomes.
 * Odd nodes are policies (how an agent acts: Intention out). Each even node is the outcome its odd
 * partner tends to produce in the shared field (what is perceived: Perception in), so the even nodes
 * also act as prior preferences over outcomes. Pairs: (1,2) (3,4) … (29,30).
 *   v      valence of the outcome for the recipient, −1…1
 *   st     change to the recipient's Status
 *   epi    epistemic value (how much it reduces uncertainty about the other)
 *   R / S  effects on the recipient's / the sender's Hungers
 */
const C_ROWS = [
  ["Ca", "Care", 0.7, 0.05, 0.2, { contact: 0.1, safety: 0.12, recognition: 0.08 }, { meaning: 0.03 }, ["support"]],
  ["Co", "Communication", 0.5, 0.03, 0.6, { stimulus: 0.08, recognition: 0.06, structure: 0.04 }, { expression: 0.1 }, ["align"]],
  ["Ci", "Contracting", 0.5, 0.05, 0.5, { structure: 0.15, safety: 0.1, justice: 0.08 }, { structure: 0.12, safety: 0.06 }, ["reset", "align"]],
  ["Cn", "Connection", 0.8, 0.05, 0.3, { contact: 0.14, belonging: 0.12 }, { contact: 0.1, belonging: 0.08 }, []],
  ["Cb", "Contribution", 0.6, 0.04, 0.1, { recognition: 0.06, justice: 0.08 }, { mastery: 0.08, meaning: 0.05 }, []],
  ["Cm", "Commitment", 0.7, 0.05, 0.1, { safety: 0.14, structure: 0.1, belonging: 0.08 }, { belonging: 0.05 }, []],
  ["Cf", "Confrontation", 0.1, -0.05, 0.5, { justice: 0.12, stimulus: 0.08, safety: -0.05 }, { justice: 0.1, expression: 0.1, autonomy: 0.05 }, ["assert"]],
  ["Ct", "Contentment", 0.6, 0.02, 0.05, { stillness: 0.1, safety: 0.06 }, { stillness: 0.1 }, []],
  ["Ce", "Censoring", 0.0, 0, 0.05, { safety: 0.04 }, { safety: 0.04, expression: -0.06 }, ["shadowP"]],
  ["Cr", "Creation", 0.6, 0.04, 0.4, { play: 0.1, stimulus: 0.1, meaning: 0.06 }, { mastery: 0.08, play: 0.08, expression: 0.06 }, []],
  ["Cu", "Curing", 0.6, 0.04, 0.2, { safety: 0.1, meaning: 0.08 }, { meaning: 0.06 }, ["support"]],
  ["Cg", "Congruence", 0.5, 0.04, 0.5, { safety: 0.08, recognition: 0.06, meaning: 0.06 }, { meaning: 0.08, expression: 0.06 }, ["align"]],
  ["Cp", "Contemplation", 0.3, 0, 0.4, { stillness: 0.04 }, { stillness: 0.14, meaning: 0.1 }, ["reset"]],
  ["Cd", "Consideration", 0.6, 0.08, 0.3, { recognition: 0.12, status: 0.08 }, {}, ["status"]],
  ["Cl", "Controling", -0.1, -0.04, 0.1, { structure: 0.1, autonomy: -0.12 }, { structure: 0.08, safety: 0.06, status: 0.04 }, ["shadowA"]],
  ["Ch", "Choice", 0.4, 0.03, 0.2, { autonomy: 0.14 }, { autonomy: 0.1 }, []],
  ["Cs", "Curiousity", 0.6, 0.05, 0.9, { recognition: 0.12, stimulus: 0.08, play: 0.04 }, { stimulus: 0.06 }, ["reset"]],
  ["Cnd", "Candour", 0.3, 0, 0.8, { justice: 0.1, safety: 0.06, recognition: 0.04 }, { expression: 0.12 }, ["assert", "support", "align"]],
  ["Cls", "Closure", 0.5, 0.02, 0.2, { structure: 0.1, stillness: 0.08, meaning: 0.06 }, { stillness: 0.06 }, ["support"]],
  ["Chr", "Coherence", 0.5, 0.02, 0.4, { meaning: 0.1, structure: 0.08 }, { meaning: 0.08 }, ["align"]],
  ["Chs", "Cohesion", 0.6, 0.04, 0.1, { belonging: 0.14 }, { belonging: 0.1 }, []],
  ["Cmf", "Comfort", 0.8, 0.03, 0.1, { safety: 0.14, contact: 0.1, stillness: 0.06 }, {}, ["support"]],
  ["Cmn", "Community", 0.5, 0.05, 0.1, { belonging: 0.12, status: 0.05 }, { belonging: 0.08 }, []],
  ["Cnf", "Confirmation", 0.7, 0.1, 0.3, { recognition: 0.16, status: 0.1 }, {}, ["status"]],
  ["Cmp", "Comparison", -0.5, -0.12, 0, { status: -0.1, recognition: -0.08 }, { status: 0.04 }, ["victim", "shadowP"]],
  ["Cpt", "Contempt", -0.95, -0.25, 0, { status: -0.15, safety: -0.12, belonging: -0.12, recognition: -0.1 }, { status: 0.05 }, ["shadowA", "shadowP", "cascade"]],
  ["Crp", "Corruption", -0.85, -0.1, 0, { justice: -0.2, safety: -0.14 }, {}, ["shadowA", "cascade"]],
  ["Cld", "Closedown", -0.6, -0.08, 0, { contact: -0.12, recognition: -0.1, expression: -0.05 }, { stillness: 0.04, expression: -0.08 }, ["shadowP", "victim"]],
  ["Cnt", "Countering", -0.55, -0.1, 0.05, { autonomy: -0.1, recognition: -0.08, status: -0.06 }, { autonomy: 0.06, status: 0.03 }, ["shadowA"]],
  ["Crt", "Criticism", -0.75, -0.15, 0.05, { status: -0.1, recognition: -0.12, safety: -0.08 }, { expression: 0.06 }, ["shadowA", "cascade"]],
];
export const C_MATRIX = C_ROWS.map(([code, name, v, st, epi, R, S, tags], i) => {
  const n = i + 1;
  return {
    n, code, name, key: name.toLowerCase(), v, st, epi, R, S, tags,
    parity: n % 2 ? "odd" : "even",
    role: n % 2 ? "policy" : "outcome",
    partner: n % 2 ? n + 1 : n - 1,
    polarity: n <= 24 ? "+" : "−",
  };
});
export const OP = Object.fromEntries(C_MATRIX.map((o) => [o.n, o]));
export const opLabel = (n) => `${OP[n].name} ${n}`;

/** How a signal is misread when vocabulary is not shared and trust is low (Intention ≠ Perception). */
const MISREAD = { 1: 15, 2: 30, 3: 15, 7: 30, 9: 28, 13: 28, 14: 25, 15: 29, 16: 29, 17: 29, 18: 30, 19: 28 };

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const geo = (a, b) => Math.sqrt(Math.max(a, 0) * Math.max(b, 0));
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const other = (id) => (id === "self" ? "other" : "self");
const NAME = { self: "Self/Us", other: "Other(s)" };
export const agentName = (id) => NAME[id];
const r3 = (x) => Math.round(x * 1000) / 1000;

function rngNext(D) {
  let a = (D.seed = (D.seed + 0x6d2b79f5) | 0);
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const clone = (x) => (typeof structuredClone === "function" ? structuredClone(x) : JSON.parse(JSON.stringify(x)));

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

function createAgent(id, values) {
  const d = (k) => (values[k] ?? 50) / 100;
  return {
    id,
    values: { ...values },
    hunger: Object.fromEntries(H_KEYS.map((k) => [k, 0.55])),
    status: 0,
    shadow: { victim: 0, viciousA: 0, viciousP: 0 },
    belief: { expect: clamp(d("trustOther") - 0.3, -1, 1), memory: [] },
    defense: null,
    debt: 0,
    boost: 0,
    invest: 0.3,
    last: { F: 0, theta: 0.5, ratio: 0, route: "Vital-Base", mode: "Th", state: "Be" },
    allo: initAllo(values),
    tea: initTea(values),
    ware: initWare(values),
    health: initHealth(values),
    qi: initQi(values),
  };
}

/** Create a dyad from flat entity values (0–100) keyed as in the 3D model. */
export function createDyad(selfValues, otherValues, opts = {}) {
  return {
    t: 0,
    seed: opts.seed ?? 20260519,
    env: { physical: 0.6, cultural: 0.6, ...(opts.env || {}) },
    agents: { self: createAgent("self", selfValues), other: createAgent("other", otherValues) },
    pending: { self: null, other: null },
    field: { lock: 0, cascade: 0, eDyad: 0.15, Fbar: 0.15, Rep: 0, kBoost: 0, triad: [], S_rel: null, status: 0, gauge: ":" },
    history: [],
    allo: initDyadAllo(),
    tea: initDyadTea(),
    ware: { misalign: 0, last: null },
    health: { recent: [], pos: 3, neg: 0.6, ratio: 5, active: { syn: [], con: [] }, seen: {}, cascade: 0, ended: null },
    qi: { flow: null, history: [] },
    day: 0,
  };
}

export function setValues(D, id, values) {
  D.agents[id].values = { ...values };
}
export function setHungers(D, id, hunger) {
  Object.assign(D.agents[id].hunger, hunger);
}

/* ------------------------------------------------------------------ */
/* Measures                                                            */
/* ------------------------------------------------------------------ */

const disp = (A, k) => (A.values[k] ?? 50) / 100;

/** Vital-Base integrity: the weighted V-elements, the precision of the self's priors. */
export function vitalBase(A) {
  return V_ELEMENTS.reduce((s, v) => s + v.w * disp(A, v.key), 0);
}
const maxShadow = (A) => Math.max(A.shadow.victim, A.shadow.viciousA, A.shadow.viciousP);
const regulation = (A) => (disp(A, "awareness") + disp(A, "trustSelf") + disp(A, "contemplation")) / 3;

/** Precision on the Vital-Base priors: high precision keeps the blanket permeable. */
function precisionVB(A) {
  return vitalBase(A) * (1 - 0.5 * maxShadow(A));
}
/** Markov blanket permeability: how much the agent can learn from the other without defending. */
function permeability(A) {
  const def = A.defense ? DISC_BY_NAME[A.defense.name] : null;
  const p = 0.25 + 0.65 * precisionVB(A) * (0.5 + 0.5 * disp(A, "vulnerability"));
  return clamp(p * (def ? 0.5 + 0.5 * def.learn : 1), 0.05, 1);
}
/** The Vital-Base regulatory threshold θ: how much free energy can be metabolised without bypass. */
function threshold(A, D) {
  const envMean = (D.env.physical + D.env.cultural) / 2;
  return clamp(0.2 + 0.7 * precisionVB(A) + 0.25 * regulation(A) - 0.2 * A.debt + 0.15 * (envMean - 0.5) + A.boost - 0.3 * (A.allo ? A.allo.load : 0) - 0.2 * (A.allo ? A.allo.spill : 0) + teaTheta(A), 0.08, 1.4);
}
function hungerError(A) {
  let tot = 0;
  const errs = HUNGER_DEFS.map((h) => {
    const e = Math.max(0, h.setpoint - A.hunger[h.key]);
    tot += h.w * e;
    return { n: h.n, code: h.code, name: h.name, key: h.key, error: e };
  });
  return { ei: tot / H_SUM, top: errs.filter((e) => e.error > 0.05).sort((a, b) => b.error - a.error).slice(0, 4) };
}
function uncertainty(A) {
  const m = A.belief.memory;
  const v = m.length > 1 ? mean(m.map((x) => (x - mean(m)) ** 2)) : 0.2;
  return clamp(0.8 - 0.35 * disp(A, "trustOther") - 0.25 * disp(A, "awareness") - 0.04 * Math.min(m.length, 8) + 0.8 * v, 0.05, 1);
}

/** V alignment between the agents (shared reality, direction, health, balance). */
export function vAlignment(D) {
  const a = D.agents.self, b = D.agents.other;
  return 1 - V_ELEMENTS.reduce((s, v) => s + v.w * Math.abs(disp(a, v.key) - disp(b, v.key)), 0);
}
/** Shared precision K: Vocabulary + Vulnerability + Congruence + Candour, co-held. */
export function sharedPrecision(D) {
  const a = D.agents.self, b = D.agents.other;
  const K = mean(["vocabulary", "vulnerability", "congruence", "candour"].map((k) => geo(disp(a, k), disp(b, k))));
  return clamp(K + D.field.kBoost);
}

/* ------------------------------------------------------------------ */
/* Perception (in): decoding the other's signal                         */
/* ------------------------------------------------------------------ */

function decode(D, senderId, opN, I) {
  const A = D.agents[senderId], B = D.agents[other(senderId)];
  const op = OP[opN];
  const def = B.defense ? DISC_BY_NAME[B.defense.name] : null;
  const To = disp(B, "trustOther");
  const vocab = geo(disp(A, "vocabulary"), disp(B, "vocabulary"));
  let perceived = opN;
  let misread = false;
  if (MISREAD[opN]) {
    const p = clamp((1 - vocab) * 0.6 * (1 - To) + (def ? def.misread : 0) + 0.2 * Math.max(B.shadow.viciousA, B.shadow.viciousP, B.shadow.victim) + crueltyBias(A, opN), 0, 0.85);
    if (rngNext(D) < p) { perceived = MISREAD[opN]; misread = true; }
  }
  let v = OP[perceived].v;
  if (v > 0) v *= (1 - 0.4 * (1 - To)) * (def ? def.posBias : 1);
  else v *= 1 + 0.2 * (1 - To);
  const envMean = (D.env.physical + D.env.cultural) / 2;
  v = clamp(v + (rngNext(D) - 0.5) * 0.1 * (1 - envMean), -1, 1);
  const couple = (A.defense ? DISC_BY_NAME[A.defense.name].couple : 1) * (def ? def.couple : 1);
  return { intended: opN, perceived, misread, vIntended: op.v, v, I: clamp(I * couple, 0, 1) };
}

/** Apply a perceived signal to the recipient and the sender's own Hungers. */
function applySignal(D, senderId, sig) {
  const A = D.agents[senderId], B = D.agents[other(senderId)];
  const p = OP[sig.perceived], s = OP[sig.intended];
  for (const k in p.R) B.hunger[k] = clamp(B.hunger[k] + p.R[k] * sig.I * (p.v > 0 ? (B.defense ? DISC_BY_NAME[B.defense.name].posBias : 1) : 1));
  for (const k in s.S) A.hunger[k] = clamp(A.hunger[k] + s.S[k] * sig.I);
  B.status = clamp(B.status + p.st * sig.I * 2, -1, 1);
  if (s.S.status) A.status = clamp(A.status + s.S.status * sig.I * 2, -1, 1);
  A.invest = 0.75 * A.invest + 0.25 * Math.max(0, s.v) * sig.I;
}

/* ------------------------------------------------------------------ */
/* Stimulus intake                                                     */
/* ------------------------------------------------------------------ */

function intake(D, id, stim) {
  const A = D.agents[id];
  const envMean = (D.env.physical + D.env.cultural) / 2;
  if (stim.source === "other") {
    const sig = decode(D, other(id), stim.op, stim.intensity ?? 0.6);
    applySignal(D, other(id), sig);
    return { kind: "other", sig, expect: A.belief.expect };
  }
  if (stim.source === "pending") {
    const sig = D.pending[id];
    D.pending[id] = null;
    if (!sig) return { kind: "none", sig: null, expect: 0, v: 0, I: 0 };
    return { kind: "other", sig, expect: A.belief.expect };
  }
  const I = clamp(stim.intensity ?? 0.6);
  if (stim.source === "environment" || stim.source === "relationship") {
    const v = clamp(stim.valence ?? -1, -1, 1);
    const hits = v < 0 ? { safety: -0.12, structure: -0.06, stillness: -0.06, stimulus: 0.06, incident: 0.08 } : { safety: 0.06, meaning: 0.06, play: 0.06, incident: 0.08 };
    for (const k in hits) A.hunger[k] = clamp(A.hunger[k] + hits[k] * I);
    if (stim.source === "relationship") {
      for (const k in hits) D.agents[other(id)].hunger[k] = clamp(D.agents[other(id)].hunger[k] + hits[k] * I);
      D.pending[other(id)] = { kind: "relationship", v, I, intended: null, perceived: null, misread: false };
    }
    return { kind: stim.source, v, I, expect: stim.source === "environment" ? envMean - 0.5 : D.agents[id].belief.expect * 0.5 };
  }
  if (stim.source === "hunger") {
    const k = stim.key;
    A.hunger[k] = clamp(A.hunger[k] - (stim.delta ?? 0.3));
    return { kind: "hunger", key: k, v: 0, I: 0, expect: 0 };
  }
  return { kind: "none", v: 0, I: 0, expect: 0 };
}

/* ------------------------------------------------------------------ */
/* Policy selection                                                    */
/* ------------------------------------------------------------------ */

function softmaxPick(D, scored, gamma) {
  const mx = Math.max(...scored.map((s) => s.score));
  const ex = scored.map((s) => ({ ...s, w: Math.exp(gamma * (s.score - mx)) }));
  const Z = ex.reduce((s, x) => s + x.w, 0);
  ex.forEach((x) => (x.p = x.w / Z));
  ex.sort((a, b) => b.p - a.p);
  let r = rngNext(D), acc = 0;
  for (const x of ex) { acc += x.p; if (r <= acc) return { pick: x, ranked: ex }; }
  return { pick: ex[0], ranked: ex };
}

/** Vital-Base route: choose a C-Matrix policy by (negative) expected free energy. */
function selectRegulated(D, id, ctx) {
  const A = D.agents[id], B = D.agents[other(id)];
  const eiA = Object.fromEntries(H_KEYS.map((k) => [k, Math.max(0, 0.6 - A.hunger[k])]));
  const eiB = Object.fromEntries(H_KEYS.map((k) => [k, Math.max(0, 0.6 - B.hunger[k])]));
  const aw = disp(A, "awareness");
  const u = uncertainty(A);
  const AV = vAlignment(D);
  const otherBypass = B.last.route === "Bypass" || maxShadow(B) > 0.3;
  const asym = A.status - B.status;
  const receivedNeg = ctx.sig && ctx.sig.v < -0.2;
  const prime = primeFor(ctx.sig);
  const qprime = qiPrime(D, id, ctx.sig);
  const scored = C_MATRIX.filter((o) => o.n <= 24).map((o) => {
    let prag = 0;
    for (const k in o.S) prag += o.S[k] * eiA[k] * 2;
    for (const k in o.R) prag += aw * o.R[k] * eiB[k] * 2;
    prag += aw * Math.max(0, -B.status) * o.st * 2;
    const epi = o.epi * u;
    let dy = 0;
    if (otherBypass || D.field.lock > 0 || D.field.cascade > 0.3) {
      if (o.tags.includes("reset")) dy += 0.35;
      if (o.tags.includes("support")) dy += 0.2;
    }
    if (asym > 0.3 && o.tags.includes("status")) dy += 0.3;
    if ((AV < 0.7 || D.field.eDyad > 0.3) && o.tags.includes("align")) dy += 0.2;
    if (receivedNeg && eiA.justice > 0.2 && o.tags.includes("assert")) dy += 0.25;
    if (eiA.stillness > 0.2 && o.n === 13) dy += 0.2;
    if (o.tags.includes("shadowA") || o.tags.includes("shadowP")) dy -= 0.15;
    dy += prime[o.n] || 0; // the reply this signal invites
    dy += qprime[o.n] || 0; // the phase this signal invites (Five Elements)
    if (A.tea && A.tea.agency < 0.35 && OP_EGO[o.n] === "AC") dy += 0.3 * (0.35 - A.tea.agency) / 0.35; // no option of no: compliance
    const habit = disp(A, o.key);
    const G = -(0.35 * habit + prag + 0.6 * epi + dy);
    return { n: o.n, score: -G, G };
  });
  const gamma = 3 + 6 * regulation(A);
  return softmaxPick(D, scored, gamma);
}

/** Bypass route: the shadow repertoire, by dominant attractor and Discomfort Response. */
function selectShadow(D, id, dominant, def, band, sig) {
  const A = D.agents[id];
  const prime = primeFor(sig);
  const qprime = qiPrime(D, id, sig);
  let pool;
  if (def.force === "destroy") pool = [27, 30, 26];
  else if (def.force) pool = [def.force];
  else if (dominant === "viciousA") pool = [30, 29, 26, 15];
  else if (dominant === "viciousP") pool = [28, 9, 26, 25];
  else pool = [25, 28, 9];
  const scored = pool.map((n) => {
    const o = OP[n];
    let s = 0.6 * disp(A, o.key) + (band >= 1 && o.tags.includes("cascade") ? 0.25 * band : 0) + (prime[n] || 0) + (qprime[n] || 0) + 0.1 * rngNext(D);
    return { n, score: s, G: -s };
  });
  return softmaxPick(D, scored, 6);
}

function chooseDefense(D, A, band) {
  const k = (key) => disp(A, key);
  const scores = {
    Denial: 1 - k("awareness"),
    Disbelief: 1 - k("trustOther"),
    Discounting: 1 - k("value"),
    Deflection: (k("countering") + k("comparison")) / 2 + 0.2,
    Distance: 0.5 * (1 - k("connection")) + 0.5 * A.hunger.autonomy,
    Dissonance: Math.abs(k("values") - k("congruence")) + 0.3,
    Dissociation: 0.5 * k("vulnerability") + 0.5 * (1 - k("trustSelf")),
    Dehumanisation: k("contempt") + 0.2,
    Destroy: (k("corruption") + k("criticism")) / 2 + 0.2,
  };
  const pool = DISCOMFORT_DEFS.filter((d) => d.band === band);
  let best = pool[0], bs = -1;
  for (const d of pool) {
    const s = scores[d.name] + 0.15 * rngNext(D);
    if (s > bs) { bs = s; best = d; }
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* One dyadic turn (t → t+1)                                            */
/* ------------------------------------------------------------------ */

/**
 * stim.to         "self" | "other" — the agent receiving S and producing R
 * stim.source     "other" (with op, intensity) | "pending" (the other's last R) |
 *                 "environment" (EV2, valence, intensity) | "relationship" (EV1) | "hunger" (key, delta)
 * opts.forceOp    make the agent emit this C-Matrix node (used for scripted repair and interventions)
 * opts.interventions  compute the prescribed C-Matrix interventions (default true)
 */
export function step(D, stim, opts = {}) {
  const id = stim.to;
  const A = D.agents[id], B = D.agents[other(id)];
  const envMean = (D.env.physical + D.env.cultural) / 2;

  // Homeostatic drift: hungers fall unless fed; harsher environments drain faster
  for (const X of [A, B]) X.status *= 0.92;
  for (const X of [A, B]) for (const k of H_KEYS) X.hunger[k] = clamp(X.hunger[k] - Math.max(0.005, 0.02 + 0.03 * (0.5 - envMean)));
  A.boost *= 0.6;

  // 1–2. S and Perception (in)
  const ctx = intake(D, id, stim);
  const sig = ctx.sig;
  const vPerc = sig ? sig.v : ctx.v ?? 0;
  const I = sig ? sig.I : ctx.I ?? 0;

  // 3. Prediction errors and free energy
  const def0 = A.defense ? DISC_BY_NAME[A.defense.name] : null;
  // Rejection sensitivity (raised by inflammation) sharpens precision on social threat
  const ps = (0.35 + 0.3 * disp(A, "awareness")) * (def0 ? def0.ps : 1) * (1 + (vPerc < 0 && A.allo ? 0.6 * A.allo.rs : 0));
  const pi = (0.5 + 0.5 * disp(A, "awareness")) * (def0 ? def0.pi : 1);
  const diff = vPerc - ctx.expect;
  const es = Math.abs(diff) * I * (diff < 0 ? 1 : 0.4);
  const { ei, top } = hungerError(A);
  const esig = Math.max(0, -A.status);
  // Risk: divergence of the perceived outcome from preferred outcomes (the even nodes as prior preferences),
  // felt more when the Vital-Base priors are imprecise
  const harm = Math.max(0, -vPerc) * I;
  const risk = harm * harm * (1.3 - precisionVB(A));
  // Ware sequence: the door the stimulus came through weights its sensory error and risk
  const wc = wareContact(D, id, ctx, stim);
  const F = (ps * es * es + risk) * wc.factor + wc.press * I + pi * (2 * ei) ** 2 + esig * esig + 0.5 * A.debt;
  const theta = threshold(A, D);
  const ratio = F / theta;

  // 4. Routing: through the Vital-Base or around it
  const pBypass = sigmoid((ratio - 1) / 0.08);
  const bypass = opts.forceRoute ? opts.forceRoute === "Bypass" : rngNext(D) < pBypass;
  const perm = permeability(A);
  let route, band = null, defense = null, dominant = null, mode, state;

  if (!bypass) {
    route = "Vital-Base";
    mode = "Th";
    state = I > 0.3 ? "Do" : "Be";
    if (sig) {
      A.belief.expect += 0.4 * perm * (vPerc - A.belief.expect);
      A.belief.memory = [...A.belief.memory, vPerc].slice(-8);
    }
    A.debt *= 0.8;
    for (const k in A.shadow) A.shadow[k] *= 0.8;
    if (A.defense && --A.defense.turns <= 0) A.defense = null;
  } else {
    route = "Bypass";
    band = ratio < 1.6 ? 0 : ratio < 2.4 ? 1 : 2;
    defense = chooseDefense(D, A, band);
    A.defense = { name: defense.name, turns: 2 + band };
    A.debt = clamp(A.debt + defense.debt * F, 0, 1.5);
    if (sig) {
      A.belief.expect += 0.4 * perm * defense.learn * (vPerc - A.belief.expect);
      A.belief.memory = [...A.belief.memory, vPerc].slice(-8);
    }
    if (defense.name === "Dissonance") A.belief.memory = [...A.belief.memory, -vPerc].slice(-8);
    // Shadow attractors: internalise (Victim) or externalise (Viciousness, Passive | Active)
    const k = (key) => disp(A, key);
    const ext = 0.5 * (1 - k("trustOther")) + 0.3 * (k("countering") + k("criticism")) / 2 + 0.2 * Math.max(0, A.status + 0.2) + (defense.name === "Deflection" ? 0.2 : 0) + (band === 2 ? 0.2 : 0);
    const int = 0.5 * (1 - k("trustSelf")) + 0.3 * (1 - k("value")) + 0.2 * Math.max(0, -A.status) + (defense.name === "Discounting" || defense.name === "Dissociation" ? 0.2 : 0);
    const dv = clamp(0.25 * (ratio - 1) + 0.1 * (band + 1), 0.05, 0.6);
    for (const s in A.shadow) A.shadow[s] *= 0.95;
    if (int > ext) {
      A.shadow.victim = clamp(A.shadow.victim + dv);
      dominant = "victim";
    } else {
      const pA = (k("countering") + k("criticism") + k("controling") + 0.5 * k("confrontation")) / 3.5 + (defense.name === "Destroy" ? 0.3 : 0);
      const pP = (k("closedown") + k("censoring") + k("comparison") + 0.5 * k("contempt")) / 3.5 + (defense.name === "Distance" || defense.name === "Dehumanisation" ? 0.2 : 0);
      const share = pA / (pA + pP + 1e-6);
      A.shadow.viciousA = clamp(A.shadow.viciousA + dv * share);
      A.shadow.viciousP = clamp(A.shadow.viciousP + dv * (1 - share));
      dominant = share >= 0.5 ? "viciousA" : "viciousP";
    }
    mode = band === 0 ? "Em" : "Bh";
    state = defense.name === "Dissociation" || band === 2 ? "Di" : "Do";
  }

  // 5. Policy selection (R)
  let pick, ranked;
  if (opts.forceOp) {
    pick = { n: opts.forceOp, p: 1 };
    ranked = [pick];
  } else if (!bypass) ({ pick, ranked } = selectRegulated(D, id, { sig }));
  else ({ pick, ranked } = selectShadow(D, id, dominant, defense, band, sig));
  const op = OP[pick.n];
  if (!bypass) mode = CH_MODE[CHANNEL[op.n]]; // the Processor leads with the channel the response comes out of
  const Iout = bypass ? clamp(0.35 + 0.35 * (ratio - 1) + 0.2 * disp(A, op.key), 0.2, 1) : clamp(0.4 + 0.3 * disp(A, op.key), 0.2, 1);

  // 6. Emission: Intention (out) → the other's Perception (in)
  const out = decode(D, id, op.n, Iout);
  applySignal(D, id, out);
  D.pending[other(id)] = out;

  // Repair mechanics: Contemplation 13 · Curiousity 17 · Contracting 3
  const flags = [];
  if (op.n === 13) {
    A.boost += 0.1;
    for (const k in A.shadow) A.shadow[k] *= 0.6;
    A.debt *= 0.5;
    A.defense = null;
    flags.push("Repair: Contemplation 13 widened the Vital-Base threshold and loosened the shadow");
  }
  if (op.n === 17) {
    const bTend = B.belief.memory.length ? mean(B.belief.memory.slice(-3)) : 0;
    const actual = clamp(0.5 * B.invest * 2 - maxShadow(B) + 0.3 * bTend, -1, 1);
    A.belief.expect += 0.5 * (actual - A.belief.expect);
    D.field.eDyad *= 0.8;
    flags.push("Repair: Curiousity 17 updated the model of the other and cut dyadic prediction error");
  }
  if (op.n === 3) {
    const m = (A.status + B.status) / 2;
    A.status = m + (A.status - m) / 2;
    B.status = m + (B.status - m) / 2;
    D.field.lock = Math.max(0, D.field.lock - 2);
    D.field.kBoost = Math.min(0.2, D.field.kBoost + 0.1);
    for (const X of [A, B]) { X.hunger.structure = clamp(X.hunger.structure + 0.06); X.hunger.safety = clamp(X.hunger.safety + 0.06); }
    flags.push("Repair: Contracting 3 re-established shared priors and reduced Status asymmetry");
  }
  if ([13, 17, 3].includes(op.n)) D.field.triad = [...D.field.triad.filter((x) => D.t - x.t < 6 && x.n !== op.n), { n: op.n, t: D.t }];
  D.field.triad = D.field.triad.filter((x) => D.t - x.t < 6);
  if (D.field.triad.length === 3) {
    D.field.lock = 0;
    D.field.cascade = 0;
    for (const X of [A, B]) { for (const k in X.shadow) X.shadow[k] *= 0.4; X.debt = 0; }
    D.field.triad = [];
    flags.push("Homeostatic reset: Contemplation 13, Curiousity 17 and Contracting 3 completed within six turns");
  }
  D.field.kBoost *= 0.85;
  D.field.Rep = 0.7 * D.field.Rep + 0.3 * ([13, 17, 3].includes(op.n) ? 1 : op.tags.includes("support") ? 0.5 : 0);

  // 7. Shared field
  const dom = (X) => {
    const s = X.shadow, m = Math.max(s.victim, s.viciousA, s.viciousP);
    if (m < 0.25) return null;
    return m === s.victim ? "victim" : m === s.viciousA ? "viciousA" : "viciousP";
  };
  const dA = dom(A), dB = dom(B);
  const vic = (x) => x === "viciousA" || x === "viciousP";
  const locked = (vic(dA) && (dB === "victim" || vic(dB))) || (vic(dB) && dA === "victim");
  D.field.lock = locked ? D.field.lock + 1 : Math.max(0, D.field.lock - 1);
  D.field.cascade = clamp(0.7 * D.field.cascade + 0.3 * (bypass ? (band + 1) / 3 : 0) + (op.tags.includes("cascade") ? 0.15 : 0));
  const gap = Math.abs(out.vIntended - out.v) / 2 + (out.misread ? 0.3 : 0);
  D.field.eDyad = clamp(0.7 * D.field.eDyad + 0.3 * gap);
  A.last = { F, theta, ratio, route, mode, state, defense: defense ? defense.name : null };
  D.field.Fbar = 0.6 * D.field.Fbar + 0.4 * (F + B.last.F) / 2;

  const alloT = alloTurn(D, id, { sig, out, op, route, defense, band, ratio, bypass });
  flags.push(...alloT.flags);
  const teaT = teaTurn(D, id, { sig, out, op, route, defense, band, ratio, bypass, es, risk, tx: alloT.transaction });
  flags.push(...teaT.flags);
  const wareT = wareTurn(D, id, { sig, out, op, route, defense, band, ratio, bypass, wc });
  flags.push(...wareT.flags);
  const healthT = healthTurn(D, id, { op, out, sig });
  flags.push(...healthT.flags);
  const qiT = qiTurn(D, id, { sig, op, out, route, defense, bypass, band, ctxKind: ctx.kind, v: ctx.v, I: ctx.I, key: stim.key });
  flags.push(...qiT.flags);
  const AV = vAlignment(D);
  const K = sharedPrecision(D);
  const inv = [D.agents.self.invest, D.agents.other.invest];
  const Rc = clamp((Math.min(...inv) + 0.05) / (Math.max(...inv) + 0.05));
  const asym = Math.abs(D.agents.self.status - D.agents.other.status);
  const lam = {
    lock: Math.min(1, D.field.lock / 4) * 0.6,
    asym: Math.max(0, asym - 0.3) * 0.6,
    casc: D.field.cascade * 0.7,
    allo: 0.5 * Math.max(0, alloMeanLoad(D) - 0.3),
    corrosion: 0.5 * (D.tea ? D.tea.corrosion : 0),
    misalign: 0.4 * (D.ware ? D.ware.misalign : 0),
    conflict: Math.min(0.5, 0.12 * healthT.con),
  };
  const Lambda = 1 - (1 - lam.lock) * (1 - lam.asym) * (1 - lam.casc) * (1 - lam.allo) * (1 - lam.corrosion) * (1 - lam.misalign) * (1 - lam.conflict);
  const S_rel = clamp(Math.sqrt(AV) * Math.sqrt(K) * (0.5 + 0.5 * Rc) * Math.exp(-D.field.Fbar) * (1 - Lambda) * (1 + 0.25 * D.field.Rep) * (1 - 0.5 * D.field.eDyad) * loadBearing(D) * (1 + Math.min(0.15, 0.05 * healthT.syn)));
  const Sigma = (D.agents.self.status + D.agents.other.status) / 2;
  Object.assign(D.field, { AV, K, Rc, asym, lam, Lambda, S_rel, status: Sigma, gauge: Sigma > 0.15 ? "+" : Sigma < -0.15 ? "−" : ":" });

  if (D.field.lock >= 3) flags.push(`Entropic lock-in: ${shadowName(dA)} (${NAME[id]}) ↔ ${shadowName(dB)} (${NAME[other(id)]})`);
  else if (locked) flags.push(`Lock-in forming: ${shadowName(dA) || "—"} ↔ ${shadowName(dB) || "—"}`);
  if (D.field.cascade > 0.5) flags.push("Discomfort cascade toward Destroy 9 · Contempt 26 · Criticism 30");
  if (asym > 0.4) flags.push(`Status asymmetry ${r3(asym)}: ${D.agents.self.status > D.agents.other.status ? "Self/Us one-up" : "Other(s) one-up"}`);
  if (out.misread) flags.push(`Misread: ${NAME[id]} intended ${opLabel(out.intended)}, ${NAME[other(id)]} perceived ${opLabel(out.perceived)}`);

  D.t += 1;
  const trace = {
    t: D.t,
    actor: id,
    stimulus: describeStimulus(stim, ctx),
    inference: {
      expected: r3(ctx.expect), perceivedValence: r3(vPerc), intensity: r3(I),
      eps_s: r3(es), risk: r3(risk), eps_i: r3(ei), eps_status: r3(esig),
      precision: { sensory: r3(ps), interoceptive: r3(pi), vitalBase: r3(precisionVB(A)) },
      permeability: r3(perm), F: r3(F), theta: r3(theta), ratio: r3(ratio), pBypass: r3(pBypass),
    },
    hungers: top.map((h) => ({ n: h.n, code: h.code, name: h.name, error: r3(h.error) })),
    route,
    defense: defense ? { n: defense.n, code: defense.code, name: defense.name, band, effect: defense.effect } : null,
    shadow: { victim: r3(A.shadow.victim), viciousA: r3(A.shadow.viciousA), viciousP: r3(A.shadow.viciousP), dominant: shadowName(dominant ?? dA) },
    processor: mode, state,
    response: {
      emitted: { n: op.n, code: op.code, name: op.name, role: op.role },
      pair: { policy: { n: op.parity === "odd" ? op.n : op.partner, name: OP[op.parity === "odd" ? op.n : op.partner].name },
        outcome: { n: op.parity === "even" ? op.n : op.partner, name: OP[op.parity === "even" ? op.n : op.partner].name } },
      shadowUse: bypass && op.n <= 24,
      intensity: r3(Iout),
      perceivedAs: { n: out.perceived, name: OP[out.perceived].name, misread: out.misread, valence: r3(out.v) },
      candidates: ranked.slice(0, 3).map((c) => ({ n: c.n, name: OP[c.n].name, p: r3(c.p ?? 1) })),
    },
    status: { self: r3(D.agents.self.status), other: r3(D.agents.other.status), dyad: r3(Sigma), gauge: D.field.gauge, asymmetry: r3(asym) },
    field: { V_alignment: r3(AV), K_shared: r3(K), eDyad: r3(D.field.eDyad), reciprocity: r3(Rc), Fbar: r3(D.field.Fbar), lambda: { lock: r3(lam.lock), asym: r3(lam.asym), cascade: r3(lam.casc), allostatic: r3(lam.allo), corrosion: r3(lam.corrosion), misalignment: r3(lam.misalign), conflict: r3(lam.conflict) }, repair: r3(D.field.Rep), S_rel: r3(S_rel) },
    flags,
    allostasis: { transaction: alloT.transaction, horsemen: alloT.horsemen, attractor: alloT.attractor, self: alloT.self, other: alloT.other },
    timeEnergyAgency: teaState(D),
    health: healthState(D),
    qi: qiState(D),
    processing: { contact: wc.ch ? { channel: CHANNEL_NAME[wc.ch], door: DOOR_NAME[wc.pos] } : null, ...wareState(D) },
  };
  if (opts.interventions !== false) trace.interventions = interventions(D);
  D.history = [...D.history, trace].slice(-60);
  return trace;
}

function shadowName(x) {
  return x === "victim" ? "Victim" : x === "viciousA" ? "Viciousness (A)" : x === "viciousP" ? "Viciousness (P)" : null;
}

function describeStimulus(stim, ctx) {
  if (ctx.kind === "other" && ctx.sig) {
    const s = ctx.sig;
    if (s.kind === "relationship") return { source: "EV1 · Relationship", valence: r3(s.v), intensity: r3(s.I) };
    return {
      source: `${NAME[other(stim.to)]}`,
      intended: s.intended ? { n: s.intended, name: OP[s.intended].name } : null,
      perceived: s.perceived ? { n: s.perceived, name: OP[s.perceived].name } : null,
      misread: s.misread, valenceIntended: r3(s.vIntended ?? s.v), valencePerceived: r3(s.v), intensity: r3(s.I),
    };
  }
  if (ctx.kind === "environment") return { source: "EV2 · Environment", valence: ctx.v, intensity: ctx.I };
  if (ctx.kind === "relationship") return { source: "EV1 · Relationship", valence: ctx.v, intensity: ctx.I };
  if (ctx.kind === "hunger") {
    const h = HUNGER_DEFS.find((x) => x.key === ctx.key);
    return { source: `Hunger · ${h.name} ${h.n}`, delta: stim.delta ?? 0.3 };
  }
  return { source: "none" };
}

/* ------------------------------------------------------------------ */
/* Prescribed interventions                                             */
/* ------------------------------------------------------------------ */

/**
 * Counterfactual roll-outs: for each positive C-Matrix node and each agent, emit it next, let the
 * other respond, and measure the change in S_rel and lock-in. Returns the three that most restore
 * sustainable reciprocity.
 */
export function interventions(D) {
  const base = D.field.S_rel ?? 0;
  const res = [];
  for (const who of ["self", "other"]) {
    for (const o of C_MATRIX.filter((x) => x.n <= 24)) {
      const C = clone({ ...D, history: [] });
      step(C, { to: who, source: "pending" }, { forceOp: o.n, interventions: false });
      const r2 = step(C, { to: other(who), source: "pending" }, { interventions: false });
      const gain = (C.field.S_rel - base) - 0.1 * C.field.lock - 0.1 * (r2.route === "Bypass" ? 1 : 0);
      res.push({ by: NAME[who], n: o.n, code: o.code, name: o.name, gain: r3(gain), nextRoute: r2.route, nextResponse: `${r2.response.emitted.name} ${r2.response.emitted.n}` });
    }
  }
  res.sort((a, b) => b.gain - a.gain);
  const seen = new Set();
  return res.filter((r) => (seen.has(r.n) ? false : seen.add(r.n))).slice(0, 3);
}

/** Run an exchange: an opening stimulus, then the agents respond to each other in turn. */
export function exchange(D, opening, turns = 4, script = {}) {
  const out = [step(D, opening, { forceOp: script[1] })];
  let who = other(opening.to);
  for (let k = 2; k <= turns; k++) {
    out.push(step(D, { to: who, source: "pending" }, { forceOp: script[k] }));
    who = other(who);
  }
  return out;
}

/** Plain-text rendering of a trace, for diagnostics. */
export function formatTrace(tr) {
  const s = tr.stimulus;
  const lines = [];
  lines.push(`t=${tr.t} · ${NAME[tr.actor]} receives S from ${s.source}` +
    (s.intended ? ` · intended ${s.intended.name} ${s.intended.n} → perceived ${s.perceived.name} ${s.perceived.n}${s.misread ? " (MISREAD)" : ""}` : "") +
    (s.valencePerceived !== undefined ? ` · v=${s.valencePerceived} I=${s.intensity}` : ""));
  const f = tr.inference;
  lines.push(`  FEP: expected ${f.expected} · εs ${f.eps_s} · risk ${f.risk} · εi ${f.eps_i} · εσ ${f.eps_status} · F ${f.F} / θ ${f.theta} = ${f.ratio} · P(bypass) ${f.pBypass}`);
  lines.push(`  Route: ${tr.route}${tr.defense ? ` → ${tr.defense.name} ${tr.defense.n} (band ${tr.defense.band})` : ""} · Processor ${tr.processor} · State ${tr.state}`);
  lines.push(`  Shadow: Victim ${tr.shadow.victim} · Viciousness A ${tr.shadow.viciousA} · P ${tr.shadow.viciousP}${tr.shadow.dominant ? ` · dominant ${tr.shadow.dominant}` : ""}`);
  if (tr.hungers.length) lines.push(`  Hungers in error: ${tr.hungers.map((h) => `${h.name} ${h.n} (${h.error})`).join(", ")}`);
  const r = tr.response;
  lines.push(`  R: ${r.emitted.name} ${r.emitted.n} (${r.emitted.role}${r.shadowUse ? ", shadow use" : ""}; pair ${r.pair.policy.n}–${r.pair.outcome.n}) · I ${r.intensity} · perceived as ${r.perceivedAs.name} ${r.perceivedAs.n}${r.perceivedAs.misread ? " (MISREAD)" : ""}`);
  lines.push(`  Status: Self/Us ${tr.status.self} · Other(s) ${tr.status.other} · gauge ${tr.status.gauge} · asymmetry ${tr.status.asymmetry}`);
  const d = tr.field;
  lines.push(`  Field: V-align ${d.V_alignment} · K ${d.K_shared} · eDyad ${d.eDyad} · Rc ${d.reciprocity} · F̄ ${d.Fbar} · Λ lock ${d.lambda.lock}/asym ${d.lambda.asym}/casc ${d.lambda.cascade} · Rep ${d.repair} · S_rel ${d.S_rel}`);
  tr.flags.forEach((x) => lines.push(`  ! ${x}`));
  if (tr.interventions) lines.push(`  Interventions: ${tr.interventions.map((i) => `${i.by}: ${i.name} ${i.n} (ΔS_rel ${i.gain})`).join(" · ")}`);
  return lines.join("\n");
}

/* ------------------------------------------------------------------ */
/* Scenario presets                                                    */
/* ------------------------------------------------------------------ */

export const PRESETS = [
  { id: "bid", label: "A bid is closed down", text: "Other(s) answers a bid for connection with Closedown 28; the exchange runs on.",
    opening: { to: "self", source: "other", op: 28, intensity: 0.65 }, turns: 5 },
  { id: "criticism", label: "Criticism after a hard day", text: "A hostile external event (EV2) lands on Other(s), who then meets Self/Us.",
    opening: { to: "other", source: "environment", valence: -1, intensity: 0.85 }, turns: 6 },
  { id: "repair", label: "Repair after Criticism", text: "Other(s) criticises; Self/Us answers with Contemplation 13, Curiousity 17 and Contracting 3.",
    opening: { to: "self", source: "other", op: 30, intensity: 0.8 }, turns: 6, script: { 1: 13, 3: 17, 5: 3 } },
  { id: "recognition", label: "Unmet Recognition", text: "Self/Us's Recognition hunger drops sharply; the drive starts the exchange.",
    opening: { to: "self", source: "hunger", key: "recognition", delta: 0.45 }, turns: 5 },
  { id: "contempt", label: "Contempt spiral", text: "Other(s) opens with Contempt 26 at full intensity.",
    opening: { to: "self", source: "other", op: 26, intensity: 1 }, turns: 6 },
];

/* ================================================================== */
/* Relational Allostasis layer                                         */
/* ------------------------------------------------------------------ */
/* Wraps the Active Inference engine with: TA ego states and life      */
/* positions; complementary, crossed and ulterior transactions; the    */
/* Four Horsemen; acute life shocks and chronic strains (spillover and */
/* crossover); social pain, vagal tone, HPA axis and inflammation      */
/* (with neuro-immune feedback); allostatic load and somatic           */
/* endpoints; asymmetric coupling; dyadic attractor states 0–3; and    */
/* State 3 bifurcation into internalising, externalising or dual harm. */
/*                                                                     */
/* Every endpoint carries its basis: "rule" (a deterministic model     */
/* rule), "mechanism" (a mechanistic hypothesis with experimental      */
/* support) or "correlational" (a probabilistic risk weight drawn from */
/* observational evidence). Risk weights are illustrative, not         */
/* calibrated clinical predictions.                                    */
/* ================================================================== */

export const EGO = ["CP", "NP", "A", "AC", "FC"];
export const EGO_NAME = { CP: "Critical Parent", NP: "Nurturing Parent", A: "Adult", AC: "Adapted Child", FC: "Free Child" };
/** The ego state each C-Matrix node is typically sent from. */
export const OP_EGO = { 1: "NP", 2: "A", 3: "A", 4: "FC", 5: "A", 6: "A", 7: "A", 8: "FC", 9: "AC", 10: "FC", 11: "NP", 12: "A", 13: "A", 14: "NP", 15: "CP",
  16: "A", 17: "A", 18: "A", 19: "A", 20: "A", 21: "NP", 22: "NP", 23: "NP", 24: "NP", 25: "AC", 26: "CP", 27: "CP", 28: "AC", 29: "CP", 30: "CP" };
/** The ego state a message from each state addresses (the complementary reply comes from there). */
const ADDRESS = { CP: ["AC"], NP: ["FC", "AC"], A: ["A"], AC: ["NP", "CP"], FC: ["FC", "NP"] };
const BUFFERING = new Set(["A-A", "NP-FC", "NP-AC", "FC-FC", "FC-NP", "AC-NP"]);
export const LIFE_POSITION = {
  "I+U+": "I'm OK, You're OK",
  "I+U−": "I'm OK, You're Not OK",
  "I−U+": "I'm Not OK, You're OK",
  "I−U−": "I'm Not OK, You're Not OK",
};
export const ATTRACTORS = [
  "State 0 · Homeostatic Co-Regulation",
  "State 1 · Acute Friction",
  "State 2 · Chronic Allostatic Strain",
  "State 3 · Acute Crisis & Bifurcation",
];
export const LIFE_EVENTS = {
  bereavement: { label: "Bereavement", shock: 0.9, tako: 1, hungers: { belonging: -0.3, contact: -0.25, meaning: -0.15 } },
  betrayal: { label: "Betrayal / infidelity", shock: 0.85, tako: 1, hungers: { safety: -0.3, belonging: -0.2, recognition: -0.15 }, relational: true },
  jobloss: { label: "Job or financial loss", shock: 0.6, tako: 0.5, hungers: { status: -0.3, structure: -0.25, mastery: -0.2, safety: -0.15 }, strain: { debt: 0.3 } },
  diagnosis: { label: "Acute diagnosis", shock: 0.7, tako: 0.6, hungers: { safety: -0.3, autonomy: -0.15, meaning: -0.1 }, partnerStrain: { caregiving: 0.35 } },
  separation: { label: "Separation (partner leaves)", shock: 0.8, tako: 0.8, hungers: { belonging: -0.35, contact: -0.3, safety: -0.15 }, relational: true },
};
export const STRAINS = { debt: "Persistent debt", caregiving: "Caregiving burden", parenting: "Parenting stress" };

function initAllo(values) {
  const d = (k) => (values[k] ?? 50) / 100;
  const reg = (d("awareness") + d("trustSelf") + d("contemplation")) / 3;
  return {
    ego: { CP: 0.1, NP: 0.15, A: 0.5, AC: 0.15, FC: 0.1 },
    egoNow: "A",
    I: clamp(d("trustSelf") + d("value") - 1, -1, 1),
    U: clamp(2 * d("trustOther") - 1, -1, 1),
    lpHistory: [],
    adult: clamp(0.25 + 0.75 * reg),
    spill: 0, crossover: 0,
    socialPain: 0, opioid: 0.7, rs: 0.3,
    vagal: 0.5 + 0.3 * reg, cortisol: 0.3, hpa: 0.1, inflam: 0.12, inflamLong: 0.12, bp: 0.2,
    load: 0.15, arousal: 0.2,
    strains: { debt: 0, caregiving: 0, parenting: 0 },
    careAuto: 0, shock: 0, surge: 0, shockType: null, betrayal: 0, separated: 0, coercive: 0,
    dep: 0, shame: 0, TB: 0, PB: 0, Rint: 0, Rext: 0,
    risk: {}, peak: {}, trajectory: null,
  };
}
function initDyadAllo() {
  return { state: 0, calm: 0, strainRun: 0, horsemen: { criticism: 0, contempt: 0, defensiveness: 0, stonewalling: 0 }, transactions: [], log: [] };
}
export function ensureAllo(D) {
  if (!D.allo) D.allo = initDyadAllo();
  if (D.day == null) D.day = 0;
  for (const id of ["self", "other"]) if (!D.agents[id].allo) D.agents[id].allo = initAllo(D.agents[id].values);
}
const quadrant = (X) => `${X.I >= 0 ? "I+" : "I−"}${X.U >= 0 ? "U+" : "U−"}`;
const chronicLoad = (X) => clamp(0.6 * X.strains.debt + 0.5 * Math.max(X.strains.caregiving, X.careAuto) + 0.4 * X.strains.parenting + 0.4 * (X.equityStrain || 0));
export function alloMeanLoad(D) {
  ensureAllo(D);
  return (D.agents.self.allo.load + D.agents.other.allo.load) / 2;
}
const herr = (A, k) => Math.max(0, 0.6 - A.hunger[k]);

/**
 * One biological and psychological update for an agent.
 *   ctx.ar        acute sympathetic arousal from the turn (free-energy ratio)
 *   ctx.rejection perceived rejection signal (Closedown, Contempt, Criticism, Comparison, Countering)
 *   ctx.soothe    perceived soothing signal (Care, Comfort, Connection, Contentment, Confirmation)
 *   ctx.tx        transaction type this agent was part of ("complementary" | "crossed" | "ulterior" | null)
 *   ctx.buffer    true when the complementary transaction is co-regulating
 *   dt            1 for an interaction turn; 1 per simulated day in advance()
 */
function bioStep(D, id, ctx, dt = 1) {
  const A = D.agents[id], B = D.agents[other(id)];
  const X = A.allo, P = B.allo;
  const reg = regulation(A);
  const ch = chronicLoad(X);
  const coupling = geo(disp(A, "connection"), disp(B, "connection"));
  const k = (r) => 1 - Math.pow(1 - r, dt);

  // Stress spillover: own life stress depletes Adult executive capacity
  X.spill += k(0.2) * (clamp(0.7 * ch + X.shock) - X.spill);
  // Stress crossover: the partner's distress transmits by emotional contagion
  const distressP = Math.max(P.cortisol, 1 - P.vagal, P.socialPain);
  X.crossover = clamp(coupling * 0.6 * Math.max(0, distressP - 0.35) * 1.5 * (1 - 0.6 * X.adult) * (ctx.buffer ? 0.4 : 1));
  // Neuro-immune feedback: inflammation raises rejection sensitivity
  X.rs = clamp(0.5 * (1 - disp(A, "trustOther")) + 0.6 * X.inflam + 0.2 * (1 - X.opioid));
  // Social pain (dACC / anterior insula), braked top-down by vlPFC (Adult capacity)
  const belong = herr(A, "belonging") + herr(A, "recognition") + 0.5 * herr(A, "contact");
  const spTarget = clamp((ctx.rejection || 0) * (0.6 + 0.8 * X.rs) + 0.4 * Math.min(1, belong) + 0.25 * Math.max(0, -X.I) + 0.4 * X.betrayal + 0.4 * X.separated - 0.3 * X.adult * (ctx.rejection || 0));
  X.socialPain += k(0.45) * (spTarget - X.socialPain);
  // Endogenous μ-opioid tone: falls with social pain and isolation, restored by soothing contact
  X.opioid = clamp(X.opioid + k(0.2) * (0.75 - 0.5 * X.socialPain - X.opioid) - 0.12 * Math.max(0, X.socialPain - 0.3) + 0.2 * (ctx.soothe || 0));
  // Sympathetic arousal and vagal braking (HRV)
  X.arousal = clamp(0.5 * (ctx.ar || 0) + 0.6 * X.shock + 0.3 * X.socialPain + 0.5 * X.crossover + 0.2 * ch);
  const V0 = (0.5 + 0.3 * reg) * (1 - 0.4 * X.load);
  const coreg = ctx.buffer ? 0.12 : 0;
  const sync = (ctx.tx === "crossed" || ctx.tx === "ulterior") ? 0.08 * (1 - P.vagal) * coupling : 0; // maladaptive physiological synchrony
  X.vagal = clamp(X.vagal + k(0.15) * (V0 - X.vagal) - 0.12 * Math.max(0, X.arousal - 0.2) + coreg - sync);
  // HPA axis: acute cortisol and chronic dysregulation (flattened slope, glucocorticoid resistance)
  X.cortisol += k(0.3) * (clamp(0.2 + 0.5 * X.arousal + 0.35 * ch) - X.cortisol);
  X.hpa = clamp(X.hpa + dt * (0.03 * Math.max(0, X.cortisol - 0.5) + 0.008 * ch) + (ctx.tx === "ulterior" ? 0.015 : 0) - k(0.03) * (1 - X.cortisol) * Math.max(0, X.hpa - 0.1));
  // Systemic inflammation (IL-6, TNF-α, hs-CRP composite)
  const defExposure = Math.max(0, P.I) * Math.max(0, -P.U) * (D.allo.horsemen.contempt + D.allo.horsemen.criticism); // the partner's I'm OK, You're Not OK stance
  const infTarget = clamp(0.04 + 0.35 * X.hpa + 0.2 * X.socialPain + 0.2 * ch + 0.15 * (1 - X.vagal) + 0.5 * defExposure);
  X.inflam += k(0.06) * (infTarget - X.inflam);
  X.inflamLong += k(0.03) * (X.inflam - X.inflamLong);
  X.bp += k(0.03) * (clamp(0.12 + 0.45 * (1 - X.vagal) + 0.35 * X.hpa + 0.2 * ch) - X.bp);
  X.load = clamp(0.25 * (1 - X.vagal) + 0.25 * X.hpa + 0.3 * X.inflam + 0.2 * X.bp);
  // Adult capacity (vlPFC braking): depleted by spillover, load, inflammation (sickness behaviour) and social pain
  X.adult = clamp(0.25 + 0.75 * reg - 0.35 * X.spill - 0.3 * X.load - 0.15 * X.inflam - 0.15 * X.socialPain - 0.15 * X.crossover + 0.1 * A.boost);
  // Asymmetric coupling: the partner's decline becomes caregiving strain here
  P.careAuto = clamp(0.6 * Math.max(X.dep - 0.3, X.load - 0.35, 0) * 1.6);
  // Decay of acute residues
  X.shock *= Math.pow(0.82, dt);
  X.surge *= Math.pow(0.5, dt);
  X.betrayal *= Math.pow(0.97, dt);
  X.separated *= Math.pow(0.985, dt);
  for (const h of ["safety", "status", "structure"]) A.hunger[h] = clamp(A.hunger[h] - 0.005 * ch * dt);
}

/** Life position: I (I'm OK) and U (You're OK) axes, moved by the turn. */
function lifePosition(D, id) {
  const A = D.agents[id], X = A.allo;
  const dehum = A.defense && A.defense.name === "Dehumanisation" ? 0.6 : 0;
  // Externalising propensity converts social pain outward instead of into I'm Not OK (defensive inflation)
  const prop = (disp(A, "controling") + disp(A, "countering") + disp(A, "criticism")) / 3;
  const It = clamp(disp(A, "trustSelf") + disp(A, "value") - 1 + 0.6 * A.status - 0.9 * A.shadow.victim - 0.5 * X.socialPain * clamp(1 - 1.2 * prop) + 0.45 * A.shadow.viciousA, -1, 1);
  const Ut = clamp(2 * disp(A, "trustOther") - 1 + 0.8 * A.belief.expect - 0.9 * (A.shadow.viciousA + A.shadow.viciousP) - dehum - 0.7 * X.betrayal, -1, 1);
  X.I += 0.35 * (It - X.I);
  X.U += 0.35 * (Ut - X.U);
  X.lpHistory = [...X.lpHistory, quadrant(X)].slice(-8);
}

/** State 3 bifurcation indices and the clinical / forensic endpoints. */
function endpoints(D, id) {
  const A = D.agents[id], B = D.agents[other(id)], X = A.allo, P = B.allo;
  const H = D.allo.horsemen;
  // Shame: overt when I'm Not OK, hidden under a defensive I'm OK, You're Not OK (Dutton)
  X.shame = clamp(0.5 * Math.max(0, -X.I) + 0.5 * X.socialPain + 0.5 * herr(A, "status") + 0.3 * X.betrayal);
  X.TB = clamp(1.2 * herr(A, "belonging") + herr(A, "contact") + 0.4 * H.stonewalling + 0.5 * X.separated);
  X.PB = clamp(0.7 * Math.max(0, -X.I) + 0.5 * Math.max(P.strains.caregiving, P.careAuto) + 0.6 * (herr(A, "mastery") + herr(A, "status")));
  X.dep = clamp(0.35 * X.inflam + 0.3 * (1 - X.opioid) + 0.3 * Math.max(0, -X.I) + 0.2 * X.hpa + 0.2 * X.socialPain);
  const brake = 1 - X.adult;
  const defensive = Math.max(0, X.I) * Math.max(0, -X.U);
  const prop = (disp(A, "controling") + disp(A, "countering") + disp(A, "criticism")) / 3;
  X.Rint = clamp((0.45 * X.dep + 0.55 * Math.sqrt(X.TB * X.PB)) * (0.3 + 0.9 * brake) * (1 - 0.5 * defensive));
  X.Rext = clamp((X.shame * brake * (0.2 + 0.9 * A.shadow.viciousA + 1.2 * defensive + 0.6 * prop) * 1.3 + 0.3 * X.coercive) * (X.I >= 0 ? 1 : 1 + 0.6 * X.I));
  const sepTrigger = Math.max(X.separated, H.stonewalling * (X.U < 0 ? 1 : 0.5));
  const recent = X.lpHistory.slice(-6);
  const oscill = recent.includes("I+U−") && recent.includes("I−U−");
  const hypert = clamp((X.bp - 0.3) / 0.5);
  const chd = clamp(0.55 * X.inflamLong + 0.45 * hypert);
  const R = (value, basis, mediator) => ({ value: r3(value), basis, mediator });
  X.risk = {
    hypertension: R(hypert, "correlational", "low vagal tone + HPA dysregulation → sustained sympathetic tone"),
    atherosclerosis_chd: R(chd, "correlational", "chronic inflammation (IL-6, hs-CRP) + hypertension"),
    myocardial_infarction: R(clamp(chd * (0.4 * X.arousal + 0.6 * X.surge) * 1.5), "correlational", "acute catecholamine surge on CHD substrate"),
    takotsubo: R(clamp(X.surge * (1 - X.vagal) * 1.4), "mechanism", "acute catecholamine surge after emotional shock (bereavement, betrayal)"),
    depression: R(X.dep, "correlational", "inflammation-linked sickness behaviour + μ-opioid deficit + I'm Not OK"),
    nssi: R(clamp(X.Rint * (1 - X.opioid) * 1.2), "mechanism", "endogenous opioid deficit hypothesis; vlPFC braking failure"),
    suicidal: R(clamp(X.Rint * Math.sqrt(X.TB * X.PB) * 1.6), "correlational", "thwarted belongingness × perceived burdensomeness (Joiner) + braking failure"),
    coercive_control: R(clamp(X.coercive * (0.5 + defensive)), "correlational", "repeated Controling / Countering / Contempt from I'm OK, You're Not OK"),
    ipv: R(clamp(X.Rext * (0.5 + A.shadow.viciousA)), "correlational", "shame-to-rage conversion (Dutton) under braking failure"),
    stalking: R(clamp(X.Rext * sepTrigger * (X.U < 0 ? 1.3 : 0.7)), "correlational", "separation trigger + You're Not OK + rage"),
    separation_lethality_flag: R(X.Rext > 0.6 && sepTrigger > 0.5 && X.coercive > 0.35 ? 1 : 0, "rule", "coercive control + separation + escalation: needs specialist risk assessment"),
    dual_harm: R(oscill ? clamp(Math.min(X.Rint, X.Rext) * 1.6) : 0, "correlational", "oscillation between I+U− (attack Other) and I−U− (destroy Self)"),
  };
  let trajectory = null;
  if (X.Rint > 0.5 || X.Rext > 0.5) {
    if (X.risk.dual_harm.value > 0.4) trajectory = "Dual harm";
    else trajectory = X.Rint >= X.Rext ? "Internalising" : "Externalising";
  }
  X.trajectory = trajectory;
  for (const r in X.risk) X.peak[r] = Math.max(X.peak[r] || 0, X.risk[r].value);
  return { sepTrigger };
}

/** Dyadic attractor state with hysteresis: up at once, down one level after two calm steps. */
function attractor(D, recentFriction, why) {
  const S = D.agents.self.allo, O = D.agents.other.allo, Y = D.allo;
  const maxLoad = Math.max(S.load, O.load);
  const minAdult = Math.min(S.adult, O.adult);
  const shock = Math.max(S.shock, O.shock);
  const H = Y.horsemen;
  Y.strainRun = maxLoad > 0.33 ? Y.strainRun + 1 : 0;
  let target = 0, reason = "co-regulated: buffering transactions, low load";
  if (recentFriction || shock > 0.3 || maxLoad > 0.3) { target = 1; reason = recentFriction ? "crossed transactions or bypass" : shock > 0.3 ? "acute shock" : "load rising"; }
  if (Y.strainRun >= 3 || H.contempt + H.stonewalling > 0.5 || D.field.lock >= 3) { target = 2; reason = Y.strainRun >= 3 ? "allostatic load sustained above 0.33" : D.field.lock >= 3 ? "Victim ↔ Viciousness lock-in" : "chronic contempt / stonewalling"; }
  if (((maxLoad > 0.55 || (shock > 0.5 && maxLoad > 0.4)) && minAdult < 0.3) || Math.max(S.Rint, S.Rext, O.Rint, O.Rext) > 0.6) { target = 3; reason = "prefrontal braking failure under high load"; }
  const prev = Y.state;
  if (target > prev) { Y.state = target; Y.calm = 0; }
  else if (target < prev) { Y.calm += 1; if (Y.calm >= 2) { Y.state = prev - 1; Y.calm = 0; } }
  else Y.calm = 0;
  if (Y.state !== prev) Y.log = [...Y.log, { t: D.t, day: D.day, from: prev, to: Y.state, reason, via: why }].slice(-20);
  return { state: Y.state, name: ATTRACTORS[Y.state], reason, changed: Y.state !== prev, from: prev };
}

function snapshot(D, id) {
  const X = D.agents[id].allo;
  const egoTop = EGO.reduce((a, b) => (X.ego[b] > X.ego[a] ? b : a), "A");
  return {
    egoState: { now: X.egoNow, dominant: egoTop, weights: Object.fromEntries(EGO.map((e) => [e, r3(X.ego[e])])) },
    lifePosition: { I: r3(X.I), U: r3(X.U), quadrant: quadrant(X), name: LIFE_POSITION[quadrant(X)] },
    executive: { adultCapacity: r3(X.adult), spillover: r3(X.spill), crossover: r3(X.crossover) },
    neuro: { socialPain_dACC_AI: r3(X.socialPain), vlPFC_braking: r3(X.adult), muOpioid: r3(X.opioid), rejectionSensitivity: r3(X.rs) },
    somatic: { vagalTone_HRV: r3(X.vagal), arousal: r3(X.arousal), cortisol: r3(X.cortisol), hpaDysregulation: r3(X.hpa), inflammation: r3(X.inflam), bloodPressure: r3(X.bp), allostaticLoad: r3(X.load) },
    strains: { ...X.strains, caregivingFromPartner: r3(X.careAuto) },
    bifurcation: { shame: r3(X.shame), thwartedBelongingness: r3(X.TB), perceivedBurdensomeness: r3(X.PB), internalising: r3(X.Rint), externalising: r3(X.Rext), trajectory: X.trajectory },
    risk: X.risk,
    peak: Object.fromEntries(Object.entries(X.peak).map(([k, v]) => [k, r3(v)])),
  };
}

/** Called by step() after the response: transaction, biology for both agents, endpoints, attractor. */
function alloTurn(D, id, c) {
  ensureAllo(D);
  const A = D.agents[id], B = D.agents[other(id)], X = A.allo, P = B.allo;
  const flags = [];
  // Ego states
  const egoR = OP_EGO[c.op.n];
  X.egoNow = egoR;
  for (const e of EGO) X.ego[e] = 0.6 * X.ego[e] + 0.4 * (e === egoR ? 1 : 0);
  X.ego.A = Math.max(X.ego.A, 0.5 * X.adult * (c.bypass ? 0.4 : 1));
  // Transaction (only when the stimulus came from the other)
  let tx = null, pair = null, buffer = false;
  if (c.sig && c.sig.intended) {
    const egoS = OP_EGO[c.sig.intended];
    pair = `${egoS}-${egoR}`;
    const comp = ADDRESS[egoS].includes(egoR);
    const ulterior = c.sig.misread || (c.bypass && c.op.n <= 24) || (comp && egoS === "CP" && egoR === "AC" && D.field.lock >= 2);
    tx = ulterior ? "ulterior" : comp ? "complementary" : "crossed";
    buffer = tx === "complementary" && BUFFERING.has(pair);
    if (tx === "complementary" && !buffer) flags.push(`Complementary but coercive (${pair}): communication continues, the drain is chronic`);
    D.allo.transactions = [...D.allo.transactions, { t: D.t + 1, pair, tx, buffer }].slice(-12);
  }
  // Four Horsemen (Gottman)
  const H = D.allo.horsemen;
  const n = c.op.n, dn = c.defense ? c.defense.name : "";
  const hit = { criticism: n === 30, contempt: n === 26, defensiveness: n === 29 || dn === "Deflection", stonewalling: n === 28 || dn === "Distance" || dn === "Dissociation" };
  for (const k in H) H[k] = 0.85 * H[k] + 0.15 * (hit[k] ? 1 : 0);
  // Coercive control accumulates when Controling / Countering / Contempt come from I'm OK, You're Not OK
  if ([15, 29, 26].includes(n) && X.I >= 0 && X.U < 0) X.coercive = clamp(X.coercive + 0.12);
  else X.coercive *= 0.97;
  // Biology: the actor processed S at free-energy ratio c.ratio; the partner receives R
  const perceived = OP[c.out.perceived];
  const rejection = (pv) => ([25, 26, 28, 29, 30, 27].includes(pv.n) ? Math.abs(pv.v) : 0);
  const soothe = (pv) => ([1, 4, 8, 22, 24, 11].includes(pv.n) ? pv.v * 0.5 : 0);
  const recvA = c.sig && c.sig.perceived ? OP[c.sig.perceived] : null;
  bioStep(D, id, { ar: clamp(c.ratio / 2), rejection: recvA ? rejection(recvA) * (c.sig.I ?? 0.6) : 0, soothe: recvA ? soothe(recvA) : 0, tx, buffer });
  bioStep(D, other(id), { ar: 0.15, rejection: rejection(perceived) * c.out.I, soothe: soothe(perceived) * c.out.I, tx, buffer });
  lifePosition(D, id);
  lifePosition(D, other(id));
  endpoints(D, id);
  endpoints(D, other(id));
  const recentFriction = D.allo.transactions.slice(-2).some((x) => x.tx !== "complementary" || !x.buffer) || c.bypass;
  const at = attractor(D, recentFriction, tx ? `${tx} transaction ${pair}` : "turn");
  if (at.changed) flags.push(`Attractor: ${ATTRACTORS[at.from]} → ${at.name} (${at.reason})`);
  for (const who of ["self", "other"]) {
    const Z = D.agents[who].allo;
    if (Z.trajectory && D.allo.state >= 2) flags.push(`${NAME[who]}: ${Z.trajectory} trajectory (int ${r3(Z.Rint)} · ext ${r3(Z.Rext)}) — clinical review indicated`);
    if (Z.risk.separation_lethality_flag && Z.risk.separation_lethality_flag.value) flags.push(`${NAME[who]}: separation + coercive control + escalation — specialist domestic abuse risk assessment indicated`);
  }
  return {
    transaction: tx ? { type: tx, pair, buffering: buffer, sender: EGO_NAME[pair.split("-")[0]], responder: EGO_NAME[egoR] } : null,
    horsemen: Object.fromEntries(Object.entries(H).map(([k, v]) => [k, r3(v)])),
    attractor: { state: at.state, name: at.name, reason: at.reason },
    self: snapshot(D, "self"),
    other: snapshot(D, "other"),
    flags,
  };
}

/** An exogenous life event for one agent (acute shock). */
export function lifeEvent(D, id, type, intensity = 0.8) {
  ensureAllo(D);
  const ev = LIFE_EVENTS[type];
  const A = D.agents[id], B = D.agents[other(id)], X = A.allo;
  for (const k in ev.hungers) A.hunger[k] = clamp(A.hunger[k] + ev.hungers[k] * intensity);
  X.shock = clamp(X.shock + ev.shock * intensity);
  X.surge = clamp(Math.max(X.surge, ev.shock * intensity * ev.tako));
  X.shockType = type;
  if (type === "betrayal") X.betrayal = clamp(X.betrayal + intensity);
  if (type === "separation") X.separated = clamp(X.separated + intensity);
  if (ev.strain) for (const k in ev.strain) X.strains[k] = clamp(X.strains[k] + ev.strain[k] * intensity);
  if (ev.partnerStrain) for (const k in ev.partnerStrain) B.allo.strains[k] = clamp(B.allo.strains[k] + ev.partnerStrain[k] * intensity);
  D.allo.log = [...D.allo.log, { t: D.t, day: D.day, event: `${ev.label} · ${NAME[id]}`, intensity }].slice(-20);
  return { type, label: ev.label, id, intensity };
}

export function setStrain(D, id, key, level) {
  ensureAllo(D);
  D.agents[id].allo.strains[key] = clamp(level);
}

/** Time passes without interaction: chronic strains act, biology integrates, acute residues decay. */
export function advance(D, days = 1) {
  ensureAllo(D);
  const out = [];
  for (let d = 0; d < days; d++) {
    D.day += 1;
    for (const id of ["self", "other"]) {
      const A = D.agents[id];
      // Between interactions the relationship keeps feeding the Hungers in proportion to its quality (Rules 13, 14)
      const q = D.field.S_rel ?? 0.5, ch = chronicLoad(A.allo);
      for (const k of H_KEYS) {
        let bg = 0.35 + 0.35 * q;
        if (["safety", "status", "structure", "autonomy"].includes(k)) bg -= 0.2 * ch;
        if (["belonging", "contact", "recognition"].includes(k)) bg -= 0.3 * A.allo.separated + 0.15 * D.allo.horsemen.stonewalling;
        A.hunger[k] = clamp(A.hunger[k] + 0.2 * (bg - A.hunger[k]));
      }
      A.status *= 0.9;
      for (const s in A.shadow) A.shadow[s] *= 0.9;
    }
    for (const id of ["self", "other"]) bioStep(D, id, { ar: 0.1, rejection: 0.3 * D.allo.horsemen.stonewalling, tx: null, buffer: false }, 1);
    for (const id of ["self", "other"]) { lifePosition(D, id); endpoints(D, id); }
    for (const k in D.allo.horsemen) D.allo.horsemen[k] *= 0.93;
    teaDay(D);
    qiDay(D);
    const hf = healthDay(D);
    const at = attractor(D, false, "time passing");
    out.push(...hf.map((f) => ({ day: D.day, flag: f })));
    out.push({ day: D.day, attractor: at.name, changed: at.changed });
  }
  return { day: D.day, attractor: { state: D.allo.state, name: ATTRACTORS[D.allo.state] }, self: snapshot(D, "self"), other: snapshot(D, "other"), days: out };
}

export function allostasisSnapshot(D) {
  ensureAllo(D);
  return { day: D.day, attractor: { state: D.allo.state, name: ATTRACTORS[D.allo.state] }, horsemen: D.allo.horsemen, self: snapshot(D, "self"), other: snapshot(D, "other"), log: D.allo.log };
}

/* ================================================================== */
/* Time · Energy · Agency layer                                        */
/* ------------------------------------------------------------------ */
/* From "Love, Lust and Leadership" (Andrew Boyton): elements invite    */
/* replies and balance each other; the Investment Economy and           */
/* perceived equity; charge → tension → discharge → relaxation →        */
/* integration → flexibility; the Potency cycle (Attach, Hold,          */
/* Discharge, Relax, Grow); Being / Doing / Dissociation as ways of     */
/* processing energy, with Return; Clock, Felt and Shared time; Berne's */
/* six ways of structuring time; temporal trust; fatigue and near       */
/* misses; recovery before repair; Liberty as the space to choose one's */
/* own response; connected autonomy (Symphysis vs fusion /              */
/* fragmentation); the Three P's; and the four Life Options.            */
/* ================================================================== */

/** Each element invites a reply ("care invites care, curiosity invites disclosure, contempt invites defensiveness"). */
export const INVITES = {
  1: [1, 22, 24], 2: [2, 18, 24], 3: [3, 6, 4], 4: [4, 22, 21], 5: [5, 24], 6: [6, 3], 7: [18, 12, 29], 8: [8, 4],
  9: [9, 28], 10: [10, 17], 11: [11, 22], 12: [12, 18], 13: [13, 14], 14: [14, 24], 15: [15, 29, 9], 16: [16, 5],
  17: [18, 2, 17], 18: [18, 12, 29], 19: [19, 20], 20: [20, 2], 21: [21, 4], 22: [4, 22], 23: [23, 21], 24: [24, 5],
  25: [26, 25, 28], 26: [29, 28, 26], 27: [28, 27, 30], 28: [28, 7, 25], 29: [29, 30], 30: [29, 28, 30],
};
/** The currencies Care and investment are paid in; each person feels a few of them fully and the rest only half. */
const CURRENCIES = [1, 2, 4, 5, 6, 14, 22, 24];
export const STRUCTURING = ["Withdrawal", "Rituals", "Pastimes", "Activities", "Games", "Intimacy"];
export const LIFE_OPTIONS = { collapse: "Collapse (turn inward)", explode: "Explode (turn outward)", dissolve: "Dissolve (altered states, absence)", leave: "Leave (the fresh start)" };
export const POTENCY = ["Attach", "Hold", "Discharge", "Relax", "Grow"];
const EXPRESSIVE = [2, 4, 7, 10, 12, 18, 22];
const CARE_IN = [1, 14, 22, 11];
const COMMIT_IN = [6, 3, 21];
const CONTROL_IN = [15, 25, 26, 29];
const PERMIT_IN = [16, 24, 18, 14];

function initTea(values) {
  const d = (k) => (values[k] ?? 50) / 100;
  const prefs = [...CURRENCIES].sort((a, b) => d(OP[b].key) - d(OP[a].key)).slice(0, 3);
  return {
    energy: 0.45 + 0.4 * d("vitality"), charge: 0, tension: 0, flex: 0.3, agency: 0.55, autonomy: 0.6,
    give: 0.3, get: 0.3, equity: 0, equityStrain: 0, sunk: 0, felt: 0, feltRatio: 1, sinceBeing: 0, returns: 0, prefs,
    mix: {}, careIn: 0.4, commitIn: 0.4, ctrlIn: 0, permitIn: 0.3, permission: 0.5, protection: 0.5, potency: 0.5,
    option: null, lastDeposit: false,
  };
}
function initDyadTea() {
  return {
    clock: 0, shared: 0.4, structuring: Object.fromEntries(STRUCTURING.map((s) => [s, 0])), lastStructure: null,
    temporalTrust: 0.5, fatigue: 0, fatigueRecent: [], nearMisses: 0, cracks: 0, corrosion: 0,
    potency: 0, potencyCycles: 0, balance: "Symphysis", connected: 0.5,
  };
}
export function ensureTea(D) {
  if (!D.tea) D.tea = initDyadTea();
  for (const id of ["self", "other"]) if (!D.agents[id].tea) D.agents[id].tea = initTea(D.agents[id].values);
}
/** Energy, flexibility and held tension move the Vital-Base threshold. */
function teaTheta(A) {
  const T = A.tea;
  return T ? 0.2 * (T.energy - 0.5) + 0.1 * (T.flex - 0.3) - 0.1 * T.tension : 0;
}
/** The replies a perceived signal invites, as selection bonuses. */
function primeFor(sig) {
  const out = {};
  if (sig && sig.perceived && INVITES[sig.perceived]) INVITES[sig.perceived].forEach((n, i) => (out[n] = [0.3, 0.2, 0.1][i]));
  return out;
}
/** Candour or Confrontation without recent Care lands as cruelty (misread risk). */
function crueltyBias(A, opN) {
  if (!A.tea || (opN !== 18 && opN !== 7)) return 0;
  const m = A.tea.mix;
  return (m[1] || 0) + (m[22] || 0) + (m[14] || 0) < 0.15 ? 0.25 : 0;
}
/** Care and Commitment are load-bearing: their absence cannot be made good by other elements. */
function loadBearing(D) {
  if (!D.tea) return 1;
  const lb = Math.min(...["self", "other"].map((id) => Math.min(D.agents[id].tea.careIn, D.agents[id].tea.commitIn)));
  return 0.6 + 0.4 * Math.min(1, lb / 0.25);
}
const eDisp = (A, k) => (A.values[k] ?? 50) / 100;

function lifeOption(A, D, ratio) {
  const T = A.tea, X = A.allo;
  if (T.agency >= 0.3 || (T.energy >= 0.25 && ratio < 1.6)) {
    if (T.option && T.agency > 0.45) T.option = null;
    return null;
  }
  const dn = A.defense ? A.defense.name : "";
  let opt;
  if (dn === "Dissociation" || dn === "Denial" || (T.mix[28] || 0) > 0.4) opt = "dissolve";
  else if (dn === "Distance" && T.sunk < 0.5 && X && X.U < 0) opt = "leave";
  else if (A.shadow.viciousA >= A.shadow.victim || (X && X.I >= 0 && X.U < 0)) opt = "explode";
  else opt = "collapse";
  const fresh = T.option !== opt;
  T.option = opt;
  return fresh ? opt : null;
}

function teaSnapshot(D, id) {
  const T = D.agents[id].tea;
  return {
    energy: r3(T.energy), charge: r3(T.charge), tension: r3(T.tension), flexibility: r3(T.flex),
    agency_liberty: r3(T.agency), autonomy: r3(T.autonomy),
    threePs: { permission: r3(T.permission), protection: r3(T.protection), potency: r3(T.potency) },
    investment: { give: r3(T.give), get: r3(T.get), equityStrain: r3(T.equityStrain), sunkCost: r3(T.sunk), currencies: T.prefs.map((n) => OP[n].name) },
    loadBearing: { careReceived: r3(T.careIn), commitmentReceived: r3(T.commitIn) },
    time: { feltToClock: r3(T.feltRatio), turnsSinceBeing: T.sinceBeing, returns: T.returns },
    lifeOption: T.option ? LIFE_OPTIONS[T.option] : null,
  };
}
export function teaState(D) {
  ensureTea(D);
  const Y = D.tea;
  return {
    clock: { turns: D.t, days: D.day }, sharedTime: r3(Y.shared), temporalTrust: r3(Y.temporalTrust),
    structuring: Object.fromEntries(Object.entries(Y.structuring).map(([k, v]) => [k, r3(v)])), lastStructure: Y.lastStructure,
    fatigue: r3(Y.fatigue), nearMisses: Y.nearMisses, cracks: Y.cracks, corrosion: r3(Y.corrosion),
    potency: { phase: POTENCY[Y.potency], cycles: Y.potencyCycles }, balance: Y.balance,
    self: teaSnapshot(D, "self"), other: teaSnapshot(D, "other"),
  };
}

/** Called by step() after the allostasis update. */
function teaTurn(D, id, c) {
  ensureTea(D);
  const A = D.agents[id], B = D.agents[other(id)], T = A.tea, U = B.tea, Y = D.tea;
  const flags = [];
  const op = c.op;
  const recv = c.sig && c.sig.perceived ? OP[c.sig.perceived] : null;
  const Iin = c.sig ? c.sig.I ?? 0.5 : 0.5;
  const perceivedOut = OP[c.out.perceived];
  Y.clock += 1;

  // What this person has been sending lately
  for (const k in T.mix) T.mix[k] *= 0.8;
  T.mix[op.n] = (T.mix[op.n] || 0) + 0.2;

  // Charge → tension → discharge → relaxation → integration → flexibility
  T.charge = clamp(c.es + Math.sqrt(c.risk) + 0.3 * (recv && recv.v < 0 ? Iin : 0));
  const expressive = EXPRESSIVE.includes(op.n);
  const dn = c.defense ? c.defense.name : "";
  if (c.bypass && ["Denial", "Disbelief", "Discounting", "Dissociation", "Distance"].includes(dn)) T.tension = clamp(T.tension + 0.5 * T.charge);
  else if (c.bypass) T.tension = clamp(T.tension + 0.3 * T.charge - 0.15);
  else T.tension = clamp(T.tension * (expressive ? 0.4 : 0.7) + 0.15 * T.charge);
  const growthGate = Math.min(T.permission, T.protection, T.potency);
  if (!c.bypass && T.charge > 0.15) T.flex = clamp(T.flex + 0.04 * T.charge * (0.5 + growthGate));
  if (c.bypass) T.flex = clamp(T.flex - 0.01);

  // Energy (Vitality as a reserve): the cost of processing, defending, uncertainty, tension and giving; the return of reciprocation
  const stateCost = c.route === "Vital-Base" ? 0.02 : dn === "Dissociation" ? 0.01 : 0.04;
  const defendCost = A.defense ? 0.03 : 0;
  const deposit = op.v > 0 ? 0.04 * c.out.I : 0;
  const inCurrency = recv && T.prefs.includes(recv.n);
  const ret = recv && recv.v > 0 ? recv.v * Iin * 0.09 * (inCurrency ? 1 : 0.5) : 0;
  const drain = recv && recv.v < 0 ? -recv.v * Iin * 0.06 : 0;
  const loop = recv && recv.v > 0 && T.lastDeposit ? 0.03 : 0; // a loop completing
  T.energy = clamp(T.energy - stateCost - defendCost - 0.02 * uncertainty(A) - deposit - 0.04 * T.tension - drain + ret + loop - (A.allo ? 0.02 * A.allo.load : 0));
  T.lastDeposit = deposit > 0;
  if (T.energy < 0.2) flags.push(`${NAME[id]}: overdrawn: energy ${r3(T.energy)}`);

  // Investment Economy: give and perceived get; equity is perceived, not calculated
  T.give = 0.85 * T.give + 0.15 * (op.v > 0 ? c.out.I : 0);
  U.get = 0.85 * U.get + 0.15 * (perceivedOut.v > 0 ? c.out.I * (U.prefs.includes(perceivedOut.n) ? 1 : 0.5) : 0);
  T.sunk = clamp(T.sunk + deposit * 0.5);
  for (const X of [T, U]) {
    const ratio = (X.give + 0.05) / (X.get + 0.05);
    X.equity = Math.log(ratio);
    X.equityStrain = clamp(ratio >= 1 ? Math.abs(X.equity) / 1.5 : Math.abs(X.equity) / 3); // over-benefited also uneasy, less so
  }
  if (A.allo) A.allo.equityStrain = T.equityStrain;
  if (B.allo) B.allo.equityStrain = U.equityStrain;
  // Load-bearing receipts and control received (for the receiver of R)
  const isIn = (list) => (list.includes(perceivedOut.n) ? c.out.I : 0);
  U.careIn = 0.92 * U.careIn + 0.12 * isIn(CARE_IN);
  U.commitIn = 0.92 * U.commitIn + 0.12 * isIn(COMMIT_IN);
  U.ctrlIn = 0.8 * U.ctrlIn + 0.2 * isIn(CONTROL_IN);
  U.permitIn = 0.85 * U.permitIn + 0.15 * isIn(PERMIT_IN);

  // Agency (Liberty: the space to choose one's own response) and autonomy (room to be oneself inside the relationship)
  for (const [Z, Zid] of [[A, id], [B, other(id)]]) {
    const Q = Z.tea, Zo = D.agents[other(Zid)];
    const adult = Z.allo ? Z.allo.adult : regulation(Z);
    const coercedBy = Zo.allo ? Zo.allo.coercive : 0;
    const agT = clamp(0.2 + 0.35 * adult + 0.25 * Q.energy + 0.15 * eDisp(Z, "trustSelf") + 0.1 * eDisp(Z, "choice") + 0.1 * Q.permission
      - 0.9 * Q.ctrlIn - 0.6 * coercedBy - 0.4 * (Q.mix[25] || 0) - (Zid === id && c.bypass ? 0.15 : 0));
    Q.agency += 0.3 * (agT - Q.agency);
    const auT = clamp(0.2 + 0.5 * Z.hunger.autonomy + 0.3 * Y.connected - 0.5 * Q.ctrlIn - 0.5 * coercedBy + 0.3 * Q.permitIn);
    Q.autonomy += 0.3 * (auT - Q.autonomy);
    // The Three P's
    Q.permission = clamp(0.25 + 0.35 * eDisp(Z, "trustSelf") + 0.6 * Q.permitIn - 0.4 * Q.ctrlIn);
    Q.protection = clamp(0.2 + 0.4 * eDisp(Z, "trustOther") + 0.5 * Z.hunger.safety - 0.5 * Math.max(Zo.shadow.viciousA, Zo.shadow.viciousP) + 0.2 * Q.commitIn);
    Q.potency = clamp(Q.energy * (0.4 + 0.6 * adult) * (0.6 + 0.4 * (Z.allo ? Math.max(0, Z.allo.I + 0.5) : 0.5)) * 1.4);
  }

  // Time: felt time stretches under threat (about a third longer at peak charge), compresses in Doing
  const dil = 1 + 0.36 * T.charge - (c.route === "Vital-Base" && [5, 10, 3, 15].includes(op.n) ? 0.2 : 0);
  T.felt += dil;
  T.feltRatio = 0.7 * T.feltRatio + 0.3 * dil;
  // Return to Being
  if (c.route === "Vital-Base") {
    if (T.sinceBeing >= 2) { T.returns += 1; flags.push(`${NAME[id]}: returned to Being after ${T.sinceBeing} turns away`); }
    T.sinceBeing = 0;
  } else T.sinceBeing += 1;

  // Shared time: did they actually meet?
  const tx = c.tx;
  const met = c.route === "Vital-Base" && B.last && B.last.route === "Vital-Base" && tx && tx.buffering && !(c.sig && c.sig.misread) && !c.out.misread;
  Y.shared = 0.85 * Y.shared + 0.15 * (met ? 1 : 0);
  // How this time was structured (Berne)
  let st;
  if (op.n === 28 || ["Distance", "Dissociation", "Denial"].includes(dn)) st = "Withdrawal";
  else if (tx && tx.type === "ulterior") st = "Games";
  else if (op.v < 0) st = "Games";
  else if (met && [1, 2, 4, 12, 17, 18, 22, 7].includes(op.n)) st = "Intimacy";
  else if ([3, 5, 6, 10, 15, 16, 19, 20].includes(op.n)) st = "Activities";
  else if (c.out.I < 0.55 && [8, 21, 23, 24, 9].includes(op.n)) st = "Rituals";
  else st = "Pastimes";
  for (const k in Y.structuring) Y.structuring[k] = 0.9 * Y.structuring[k] + (k === st ? 0.1 : 0);
  Y.lastStructure = st;

  // Fatigue: small unrepaired stresses accumulate until an ordinary moment breaks the bridge; near misses are the warning
  const small = recv && recv.v < 0 && Iin < 0.55;
  if (small) { Y.fatigue = clamp(Y.fatigue + 0.08 * (0.5 + Iin)); Y.fatigueRecent = [...Y.fatigueRecent, D.t].slice(-4); }
  const repairing = [13, 17, 3, 18, 22, 1, 11].includes(op.n) && c.route === "Vital-Base";
  if (repairing) {
    if (Y.fatigueRecent.some((t) => D.t - t <= 2)) { Y.nearMisses += 1; flags.push("Near miss: a small stress was caught and repaired"); Y.fatigueRecent = []; }
    Y.fatigue = clamp(Y.fatigue - 0.06);
  }
  if (Y.fatigue > 0.6) { Y.cracks += 1; Y.fatigue = 0.3; flags.push("Fatigue crack: an ordinary moment gave way after many small unrepaired stresses"); }
  Y.corrosion = clamp(0.95 * Y.corrosion + 0.05 * (op.v < 0 ? 1 : 0));

  // Recovery before repair: repair attempted while still flooded lands weakly
  if ([13, 17, 3].includes(op.n) && (T.tension > 0.2 || (A.allo && A.allo.arousal > 0.45))) { D.field.Rep *= 0.75; flags.push(`${NAME[id]}: repair before recovery: still flooded, so it lands weakly`); }

  // Temporal trust: confidence that uneven seasons are not drift
  const asym = Math.abs(T.energy - U.energy);
  const steady = (T.commitIn + U.commitIn) / 2 + 0.3 * ((T.mix[6] || 0) + (T.mix[21] || 0) + (T.mix[16] || 0));
  Y.temporalTrust = clamp(Y.temporalTrust + 0.03 * (steady - 0.35) + 0.02 * (Y.shared - 0.4) - 0.03 * Y.corrosion);
  if (asym > 0.3) {
    if (Y.temporalTrust >= 0.5) flags.push("Uneven seasons held: temporal trust absorbs the difference in energy");
    else { A.belief.expect -= 0.04; flags.push("Uneven seasons read as drift: low temporal trust"); }
  }

  // The Potency cycle: Attach → Hold → Discharge → Relax → Grow
  const broken = c.bypass || (tx && tx.type !== "complementary");
  if (Y.potency === 4) Y.potency = 0;
  if (broken && Y.potency > 0 && Y.potency < 3) Y.potency = 0;
  else if (Y.potency === 0 && op.v > 0.3 && c.out.I > 0.3) Y.potency = 1;
  else if (Y.potency === 1 && tx && tx.buffering) Y.potency = 2;
  else if (Y.potency === 2 && EXPRESSIVE.concat([5]).includes(op.n) && c.route === "Vital-Base") Y.potency = 3;
  else if (Y.potency === 3 && T.charge < 0.25 && U.charge < 0.25) {
    Y.potency = 4;
    Y.potencyCycles += 1;
    T.flex = clamp(T.flex + 0.05); U.flex = clamp(U.flex + 0.05);
    flags.push(`Potency cycle ${Y.potencyCycles} completed: Attach, Hold, Discharge, Relax, Grow`);
  }

  // Connected autonomy: Symphysis between fusion and fragmentation
  const closeness = 0.5 * Y.shared + 0.5 * geo(eDisp(A, "connection"), eDisp(B, "connection"));
  const sep = Math.min(T.autonomy, U.autonomy);
  Y.balance = closeness > 0.55 && sep < 0.35 ? "Fusion" : closeness < 0.3 && Y.shared < 0.2 ? "Fragmentation" : "Symphysis";

  // Element balance: Care without Candour enables; Candour without Care wounds
  const care = (T.mix[1] || 0) + (T.mix[22] || 0) + (T.mix[14] || 0);
  const cand = (T.mix[18] || 0) + (T.mix[7] || 0);
  const enabling = care > 0.45 && cand < 0.05 && D.t > 5;
  if (enabling && !T.enabling) flags.push(`${NAME[id]}: Care without Candour (enabling)`);
  T.enabling = enabling;

  // Life Options: when agency is lost, an early plan answers
  const lo = lifeOption(A, D, c.ratio);
  if (lo) flags.push(`${NAME[id]}: Life Option running: ${LIFE_OPTIONS[lo]}`);
  return { flags };
}

/** One day of time passing for the Time · Energy · Agency layer. */
function teaDay(D) {
  ensureTea(D);
  const Y = D.tea;
  for (const id of ["self", "other"]) {
    const A = D.agents[id], T = A.tea;
    const ch = A.allo ? chronicLoad(A.allo) : 0;
    // Relaxation restores energy unless tension is held or strain is chronic
    T.energy = clamp(T.energy + 0.1 * (0.45 + 0.4 * eDisp(A, "vitality") - T.energy) - 0.04 * ch - 0.03 * T.tension);
    T.tension = clamp(T.tension * 0.9);
    T.charge *= 0.5;
    T.felt += 1 + 0.36 * (A.allo ? A.allo.arousal : 0);
    const adult = A.allo ? A.allo.adult : regulation(A);
    const coercedBy = D.agents[other(id)].allo ? D.agents[other(id)].allo.coercive : 0;
    T.agency += 0.08 * (clamp(0.2 + 0.35 * adult + 0.25 * T.energy + 0.15 * eDisp(A, "trustSelf") + 0.1 * eDisp(A, "choice") - 0.6 * coercedBy - 0.9 * T.ctrlIn) - T.agency);
    T.give *= 0.95; T.get *= 0.95; T.careIn *= 0.97; T.commitIn *= 0.97; T.ctrlIn *= 0.95; T.permitIn *= 0.95;
    lifeOption(A, D, 0);
  }
  Y.fatigue = clamp(Y.fatigue * 0.98);
  Y.corrosion *= 0.98;
  Y.shared *= 0.97;
  for (const k in Y.structuring) Y.structuring[k] = 0.95 * Y.structuring[k] + (k === "Withdrawal" ? 0.05 : 0);
  if (Y.potency === 3) { Y.potency = 4; Y.potencyCycles += 1; for (const id of ["self", "other"]) D.agents[id].tea.flex = clamp(D.agents[id].tea.flex + 0.05); }
}

/* ================================================================== */
/* Thinking · Feeling · Behaving and the Ware sequence                  */
/* ------------------------------------------------------------------ */
/* Each person processes a stimulus through Thinking, Feeling and       */
/* Behaving in their own order (Paul Ware's Personality Adaptations):   */
/* the Open door is where contact is easiest, the Target door is where  */
/* change and integration happen, the Trap door is where the person is  */
/* most defended. A stimulus that arrives through the trap door costs   */
/* more and is resisted; through the open door it is taken in cleanly.  */
/* When the two people are in different channels or states, the         */
/* relationship is misaligned, and misalignment disrupts it further.    */
/* Each person also senses the Relationship, through their own doors,   */
/* and the relationship each one senses can differ from the other's    */
/* and from the Relationship itself.                                    */
/* ================================================================== */

/** The channel each C-Matrix element mainly travels in: T thinking, F feeling, B behaving. */
export const CHANNEL = {
  1: "F", 2: "T", 3: "T", 4: "F", 5: "B", 6: "B", 7: "B", 8: "F", 9: "B", 10: "B", 11: "F", 12: "F", 13: "T", 14: "T", 15: "B",
  16: "T", 17: "T", 18: "T", 19: "T", 20: "T", 21: "F", 22: "F", 23: "B", 24: "F", 25: "T", 26: "F", 27: "B", 28: "B", 29: "T", 30: "T",
};
export const CHANNEL_NAME = { T: "Thinking", F: "Feeling", B: "Behaving" };
const CH_MODE = { T: "Th", F: "Em", B: "Bh" };
/** Open → Target → Trap, after Ware (1983) and Joines & Stewart (2002). Editable per person. */
export const ADAPTATIONS = {
  "responsible-workaholic": { label: "Responsible-Workaholic", doors: ["T", "F", "B"] },
  "brilliant-sceptic": { label: "Brilliant-Sceptic", doors: ["T", "F", "B"] },
  "enthusiastic-overreactor": { label: "Enthusiastic-Overreactor", doors: ["F", "T", "B"] },
  "creative-daydreamer": { label: "Creative-Daydreamer", doors: ["B", "T", "F"] },
  "playful-resister": { label: "Playful-Resister", doors: ["B", "F", "T"] },
  "charming-manipulator": { label: "Charming-Manipulator", doors: ["B", "F", "T"] },
};
const DOOR_NAME = ["open", "target", "trap"];
const DOOR_FACTOR = [0.85, 1, 1.3];

export function inferAdaptation(values) {
  const d = (k) => (values[k] ?? 50) / 100;
  const T = (d("contemplation") + d("coherence") + d("candour") + d("curiousity")) / 4;
  const F = (d("care") + d("connection") + d("comfort") + d("confirmation")) / 4;
  const B = (d("contribution") + d("creation") + d("commitment") + d("controling")) / 4;
  if (F >= T && F >= B) return "enthusiastic-overreactor";
  if (T >= B) return d("trustOther") < 0.45 ? "brilliant-sceptic" : "responsible-workaholic";
  if (d("countering") > 0.45) return "playful-resister";
  if (d("controling") + d("corruption") > 0.85) return "charming-manipulator";
  return d("connection") < 0.5 ? "creative-daydreamer" : "playful-resister";
}
function initWare(values) {
  const key = inferAdaptation(values);
  return { adaptation: key, inferred: true, doors: [...ADAPTATIONS[key].doors], lead: "T", contact: null, pos: null, feltV: 0.3,
    sense: { T: 0.5, F: 0.5, B: 0.5, overall: 0.5, gap: 0 } };
}
export function ensureWare(D) {
  if (!D.ware) D.ware = { misalign: 0, last: null };
  for (const id of ["self", "other"]) if (!D.agents[id].ware) D.agents[id].ware = initWare(D.agents[id].values);
}
/** Set a person's adaptation (null = infer from their values), or a custom door order. */
export function setAdaptation(D, id, key, doors) {
  ensureWare(D);
  const W = D.agents[id].ware;
  if (doors) { W.doors = [...doors]; W.adaptation = "custom"; W.inferred = false; return; }
  const k = key || inferAdaptation(D.agents[id].values);
  W.adaptation = k; W.inferred = !key; W.doors = [...ADAPTATIONS[k].doors];
}

/** Which door the stimulus came through, and what that does to its weight. */
function wareContact(D, id, ctx, stim) {
  ensureWare(D);
  const W = D.agents[id].ware;
  let ch = null;
  if (ctx.sig && ctx.sig.perceived) ch = CHANNEL[ctx.sig.perceived];
  else if (ctx.kind === "environment") ch = "B";
  else if (ctx.kind === "relationship" || (ctx.sig && ctx.sig.kind === "relationship")) ch = "F";
  else if (ctx.kind === "hunger") ch = "F";
  if (!ch) { W.contact = null; W.pos = null; return { factor: 1, press: 0, ch: null, pos: null }; }
  const pos = W.doors.indexOf(ch);
  W.contact = ch; W.pos = pos;
  return { factor: DOOR_FACTOR[pos], press: [0, 0.08, 0.3][pos], ch, pos }; // pressure: being reached where you are defended, whatever the message
}

function senseRelationship(D, id) {
  const A = D.agents[id], B = D.agents[other(id)], W = A.ware;
  const Y = D.tea, T = A.tea;
  const align = vAlignment(D);
  const sT = clamp(0.5 + 0.35 * A.belief.expect + 0.3 * (align - 0.7) - 0.2 * D.field.eDyad);
  const sF = clamp(0.5 + 0.5 * W.feltV - 0.35 * (A.allo ? A.allo.socialPain : 0) + 0.2 * (T ? T.careIn : 0));
  const sB = clamp(0.4 + (Y ? 0.6 * (Y.structuring.Intimacy + Y.structuring.Activities - Y.structuring.Withdrawal - Y.structuring.Games) : 0) + 0.3 * (T ? T.commitIn : 0));
  const by = { T: sT, F: sF, B: sB };
  const overall = 0.5 * by[W.doors[0]] + 0.3 * by[W.doors[1]] + 0.2 * by[W.doors[2]]; // sensed first through the open door
  const actual = D.field.S_rel ?? 0.5;
  W.sense = { T: sT, F: sF, B: sB, overall, gap: overall - actual };
}

/** Called by step() after the response: lead channel, misalignment, sensed relationship. */
function wareTurn(D, id, c) {
  ensureWare(D);
  const A = D.agents[id], B = D.agents[other(id)], W = A.ware, V = B.ware;
  const flags = [];
  if (c.sig) W.feltV = 0.75 * W.feltV + 0.25 * c.sig.v;
  // The emitted R travels in a channel; it meets the other person at one of their doors
  const outCh = CHANNEL[c.out.perceived];
  const outPos = V.doors.indexOf(outCh);
  W.lead = c.bypass ? (c.band === 0 ? "F" : "B") : CHANNEL[c.op.n];
  if (c.wc.pos === 2) flags.push(`${NAME[id]}: reached through the trap door (${CHANNEL_NAME[c.wc.ch]}): resisted, it costs more`);
  // Misaligned states: door, channel and state
  const stRank = { Be: 0, Do: 1, Di: 2 };
  const stateGap = B.last ? Math.abs(stRank[A.last.state] - stRank[B.last.state]) / 2 : 0;
  const chanGap = W.lead !== V.lead ? 0.5 : 0;
  const doorGap = [0, 0.4, 1][outPos];
  const inst = clamp(0.45 * doorGap + 0.3 * chanGap + 0.35 * stateGap);
  D.ware.misalign = clamp(0.7 * D.ware.misalign + 0.3 * inst);
  D.field.eDyad = clamp(D.field.eDyad + 0.08 * inst);
  if (D.tea) D.tea.shared = clamp(D.tea.shared - 0.05 * inst);
  if (inst >= 0.55) flags.push(`Misaligned: ${NAME[id]} in ${CHANNEL_NAME[W.lead]}/${A.last.state}, ${NAME[other(id)]} in ${CHANNEL_NAME[V.lead]}/${B.last ? B.last.state : "Be"}${outPos === 2 ? `; R lands on their trap door` : ""}`);
  D.ware.last = { from: id, outChannel: outCh, door: DOOR_NAME[outPos], inst };
  senseRelationship(D, id);
  senseRelationship(D, other(id));
  const diff = Math.abs(W.sense.overall - V.sense.overall);
  if (diff > 0.3) flags.push(`Two relationships: Self/Us and Other(s) sense it very differently (${r3(D.agents.self.ware.sense.overall)} vs ${r3(D.agents.other.ware.sense.overall)})`);
  return { flags };
}

function wareSnapshot(D, id) {
  const W = D.agents[id].ware;
  return {
    adaptation: W.adaptation === "custom" ? "Custom" : ADAPTATIONS[W.adaptation].label, inferred: W.inferred,
    doors: { open: CHANNEL_NAME[W.doors[0]], target: CHANNEL_NAME[W.doors[1]], trap: CHANNEL_NAME[W.doors[2]] },
    sequence: W.doors.map((c) => CHANNEL_NAME[c]).join(" → "),
    lastContact: W.contact ? { channel: CHANNEL_NAME[W.contact], door: DOOR_NAME[W.pos] } : null,
    lead: CHANNEL_NAME[W.lead],
    sensedRelationship: { thinking: r3(W.sense.T), feeling: r3(W.sense.F), behaving: r3(W.sense.B), overall: r3(W.sense.overall), gapToActual: r3(W.sense.gap) },
  };
}
export function wareState(D) {
  ensureWare(D);
  return { misalignment: r3(D.ware.misalign), last: D.ware.last, self: wareSnapshot(D, "self"), other: wareSnapshot(D, "other") };
}

/* ================================================================== */
/* Element health dynamics                                              */
/* ------------------------------------------------------------------ */
/* How each element aligns with others to raise the sustainable health  */
/* of the Relationship, Self and Other; how elements conflict, leading  */
/* to unhealth and endings; and the impact of each, received and sent,  */
/* on Mind, Mood, Somatic body and Energy. Research basis in REFS.       */
/* Impacts run −1…1: mind = clarity (+) vs rumination and load (−);     */
/* mood = positive (+) vs negative affect; soma = calm, co-regulated    */
/* body (+) vs stress physiology (−); energy = energising (+) vs        */
/* draining (−).                                                        */
/* ================================================================== */

export const REFS = {
  holtlunstad2010: "Holt-Lunstad, Smith & Layton (2010). Social relationships and mortality risk: a meta-analytic review. PLoS Medicine.",
  robles2014: "Robles, Slatcher, Trombello & McGinn (2014). Marital quality and health: a meta-analytic review. Psychological Bulletin.",
  pietromonaco2017: "Pietromonaco & Collins (2017). Interpersonal mechanisms linking close relationships to health. American Psychologist.",
  kiecolt2005: "Kiecolt-Glaser et al. (2005). Hostile marital interactions, proinflammatory cytokine production, and wound healing. Archives of General Psychiatry.",
  gottman1992: "Gottman & Levenson (1992). Marital processes predictive of later dissolution: behavior, physiology, and health. JPSP.",
  gottman1994: "Gottman (1994). What Predicts Divorce? Erlbaum.",
  gottman1998: "Gottman, Coan, Carrere & Swanson (1998). Predicting marital happiness and stability from newlywed interactions. Journal of Marriage and the Family.",
  coan2006: "Coan, Schaefer & Davidson (2006). Lending a hand: social regulation of the neural response to threat. Psychological Science.",
  light2005: "Light, Grewen & Amico (2005). More frequent partner hugs and higher oxytocin levels are linked to lower blood pressure. Biological Psychology.",
  uchino_amb: "Uchino and colleagues (2007; 2013). Ambivalent ties and cardiovascular functioning (friendships; marital ambivalence and ambulatory blood pressure).",
  gable2004: "Gable, Reis, Impett & Asher (2004). What do you do when things go right? Capitalization. JPSP.",
  reis_resp: "Reis & Shaver (1988); Laurenceau, Feldman Barrett & Pietromonaco (1998). The intimacy process model and perceived partner responsiveness.",
  algoe2012: "Algoe (2012). Find, remind, and bind: the functions of gratitude in everyday relationships. Social and Personality Psychology Compass.",
  rusbult: "Rusbult (1980; 1983); Le & Agnew (2003). The investment model of commitment: satisfaction, alternatives, investments.",
  christensen: "Christensen & Heavey (1990) and later work. The demand–withdraw pattern in marital conflict.",
  overall2017: "Overall & McNulty (2017). What type of communication during conflict is beneficial for intimate relationships? Current Opinion in Psychology.",
  luchies2010: "Luchies, Finkel, McNulty & Kumashiro (2010). The doormat effect: when forgiving erodes self-respect and self-concept clarity. JPSP.",
  aron2000: "Aron, Norman, Aron, McKenna & Heyman (2000). Couples' shared participation in novel and arousing activities and experienced relationship quality. JPSP.",
  butler2003: "Butler et al. (2003). The social consequences of expressive suppression. Emotion.",
  thayer2000: "Thayer & Lane (2000). A model of neurovisceral integration in emotion regulation and dysregulation. Journal of Affective Disorders.",
  brosschot2006: "Brosschot, Gerin & Thayer (2006). The perseverative cognition hypothesis. Journal of Psychosomatic Research.",
  bodenmann: "Bodenmann (2005) and Falconier et al. (2015). Dyadic coping and relationship functioning.",
  sdt_knee: "Deci & Ryan (2000); Knee, Hadden, Porter & Rodriguez (2013). Self-determination theory and romantic relationship processes.",
  stark2007: "Stark (2007). Coercive Control: How Men Entrap Women in Personal Life. Oxford University Press.",
  huang2017: "Huang, Yeomans, Brooks, Minson & Gino (2017). It doesn't hurt to ask: question-asking increases liking. JPSP.",
  amato2003: "Amato & Previti (2003). People's reasons for divorcing. Journal of Family Issues.",
  owens2016: "Owens, Baker, Sumpter & Cameron (2016). Relational energy at work. Journal of Applied Psychology.",
  baumeister1995: "Baumeister & Leary (1995). The need to belong. Psychological Bulletin.",
  buehlman1992: "Buehlman, Gottman & Katz (1992). How a couple views their past predicts their future. Journal of Family Psychology.",
  miller1997: "Miller (1997). Inattentive and contented: relationship commitment and attention to alternatives. JPSP.",
  jack1991: "Jack (1991). Silencing the Self: Women and Depression. Harvard University Press.",
  eisenberger2003: "Eisenberger, Lieberman & Williams (2003). Does rejection hurt? An fMRI study of social exclusion. Science.",
  stanley: "Stanley & Markman (1992); Stanley, Rhoades & Whitton (2010). Dedication versus constraint commitment.",
};

const E = (R, S, aligns, conflicts, supports, excess, deficit, refs, antidote) => ({ R, S, aligns, conflicts, supports, excess, deficit, refs, antidote });
const I4 = (mind, mood, soma, energy) => ({ mind, mood, soma, energy });
/** Element by element: impact on the receiver (R) and the sender (S), alignments, conflicts and evidence. */
export const ELEMENT_HEALTH = {
  1: E(I4(0.2, 0.6, 0.5, 0.4), I4(0.1, 0.3, 0.2, -0.1), [18, 22, 14, 6], [15, 26],
    "Feeling cared for is the core of perceived partner responsiveness, which buffers stress and predicts health and wellbeing.",
    "Care without Candour becomes enabling; one-way or overprotective care becomes caregiver burden and dependence.",
    "A load-bearing wall: no other element can make up for its absence.", ["reis_resp", "pietromonaco2017"]),
  2: E(I4(0.5, 0.2, 0.1, 0.1), I4(0.3, 0.2, 0.1, -0.05), [17, 18, 24, 3], [28, 30],
    "Disclosure met with responsiveness builds intimacy and reduces uncertainty.",
    "Pressing to talk while the other withdraws becomes the demand–withdraw pattern.",
    "Uncertainty grows and gaps fill with negative attributions.", ["reis_resp", "christensen"]),
  3: E(I4(0.5, 0.2, 0.3, 0.2), I4(0.4, 0.2, 0.2, 0.1), [16, 6, 7, 11], [15, 27],
    "Explicit, negotiated agreements reduce uncertainty, prevent resentment and make repair possible.",
    "Over-contracting turns the relationship into a negotiation; agreements imposed rather than made are control.",
    "Unspoken expectations become broken ones.", ["rusbult", "overall2017"]),
  4: E(I4(0.1, 0.6, 0.5, 0.5), I4(0.1, 0.5, 0.4, 0.3), [22, 1, 21, 10], [28, 15],
    "Belonging is a fundamental need; social connection predicts survival; a partner's touch dampens the brain's threat response.",
    "Connection without autonomy becomes fusion.",
    "Loneliness: poorer sleep, higher inflammation, higher mortality risk.", ["baumeister1995", "holtlunstad2010", "coan2006"]),
  5: E(I4(0.2, 0.3, 0.1, 0.3), I4(0.2, 0.3, 0.0, -0.2), [24, 6, 3], [25, 15],
    "Equitable, recognised contribution sustains satisfaction and starts gratitude cycles.",
    "Unrecognised or one-way contribution becomes depletion and resentment.",
    "The under-benefited partner feels exploited.", ["algoe2012", "rusbult"]),
  6: E(I4(0.3, 0.4, 0.4, 0.2), I4(0.3, 0.2, 0.2, -0.1), [16, 3, 21, 1], [25, 27],
    "Commitment grows with satisfaction and investment and falls with attractive alternatives; it motivates accommodation and sacrifice.",
    "Commitment held as constraint (trapped) rather than dedication (chosen).",
    "The second load-bearing wall; without it partners monitor alternatives.", ["rusbult", "stanley"]),
  7: E(I4(0.3, -0.2, -0.2, -0.1), I4(0.2, 0.1, -0.1, -0.1), [1, 18, 3, 11], [30, 29],
    "Direct, honest opposition can resolve serious problems and improve the relationship over time, though uncomfortable in the moment.",
    "Without Care it escalates into Criticism and reciprocal hostility.",
    "Avoided conflict lets serious problems grow.", ["overall2017"]),
  8: E(I4(0.2, 0.5, 0.5, 0.3), I4(0.2, 0.5, 0.5, 0.3), [24, 22, 13], [25, 26],
    "Savoured, low-arousal positive affect supports recovery; satisfaction is the first pillar of commitment.",
    "Contentment without growth becomes complacency.",
    "Chronic dissatisfaction and attention to alternatives.", ["rusbult"]),
  9: E(I4(-0.1, -0.1, 0.0, 0.0), I4(-0.2, -0.1, -0.2, -0.2), [13, 14], [18, 12, 2],
    "Timely restraint, holding back a harsh word, protects the relationship (accommodation).",
    "Habitual suppression raises the suppressor's blood pressure and lowers the partner's rapport.",
    "No filter: every passing thought becomes a hit.", ["butler2003", "rusbult"]),
  10: E(I4(0.4, 0.5, 0.2, 0.5), I4(0.4, 0.5, 0.2, 0.4), [17, 4, 24], [15, 25],
    "Novel, exciting shared activity raises relationship quality through self-expansion.",
    "Constant novelty can avoid depth.",
    "Boredom slowly erodes satisfaction.", ["aron2000"]),
  11: E(I4(0.3, 0.4, 0.4, 0.3), I4(0.2, 0.3, 0.2, -0.1), [3, 18, 13, 17], [26, 27],
    "Repair and forgiveness after rupture reduce rumination and stress and predict stability.",
    "Forgiving when the partner does not change erodes self-respect (the doormat effect) and can let harm continue.",
    "Unrepaired ruptures accumulate as fatigue.", ["luchies2010", "gottman1998"]),
  12: E(I4(0.4, 0.2, 0.2, 0.1), I4(0.4, 0.3, 0.3, 0.2), [18, 13, 2], [9, 27],
    "Authentic, congruent expression supports wellbeing; incongruent expression (suppression) raises stress physiology for both.",
    "Congruence used to justify unkindness.",
    "Living a false self is draining.", ["butler2003"]),
  13: E(I4(0.2, 0.1, 0.2, 0.1), I4(0.5, 0.2, 0.4, 0.2), [17, 11, 19, 14], [28, 15],
    "A pause to self-soothe ends physiological flooding and restores the capacity to listen; prefrontal regulation and high HRV support flexible responses.",
    "Endless reflection without return becomes avoidance.",
    "Reacting without a pause; flooding.", ["thayer2000", "gottman1994"]),
  14: E(I4(0.3, 0.4, 0.3, 0.2), I4(0.2, 0.2, 0.1, -0.05), [1, 24, 13], [25, 26],
    "Perspective-taking and feeling understood reduce threat and predict satisfaction.",
    "Considering the other at one's own expense (self-silencing) is linked to depression.",
    "Feeling unseen.", ["reis_resp", "jack1991"]),
  15: E(I4(-0.2, -0.3, -0.3, -0.3), I4(0.1, 0.1, -0.1, -0.1), [3], [16, 1, 4],
    "Shared, negotiated structure supports Safety; control done reciprocally is co-regulation.",
    "Control done to someone thwarts autonomy, a basic psychological need; persistent control is the core of coercive control.",
    "No shared structure (rarely the cause of an ending).", ["sdt_knee", "stark2007"]),
  16: E(I4(0.3, 0.3, 0.2, 0.3), I4(0.3, 0.3, 0.2, 0.3), [6, 3, 4], [15, 27],
    "A partner's support for autonomy predicts satisfaction and wellbeing.",
    "Choice without Commitment: perpetually re-deciding, no security.",
    "Feeling trapped: constraint without dedication.", ["sdt_knee", "stanley"]),
  17: E(I4(0.4, 0.4, 0.2, 0.3), I4(0.4, 0.3, 0.2, 0.3), [18, 2, 10, 14], [29, 26],
    "Asking and listening increases liking and closeness; curiosity keeps the model of the other up to date.",
    "Curiosity as interrogation is received as Countering.",
    "Assumption replaces knowledge; the partner feels unknown.", ["huang2017", "reis_resp"]),
  18: E(I4(0.4, -0.1, -0.1, 0.0), I4(0.4, 0.2, 0.2, 0.1), [1, 12, 17, 7], [9, 26],
    "Honest disclosure within a responsive relationship builds intimacy and trust.",
    "Candour without Care becomes cruelty.",
    "Secrets and unspoken truths make trust fragile.", ["reis_resp"]),
  19: E(I4(0.4, 0.3, 0.3, 0.3), I4(0.4, 0.3, 0.3, 0.3), [11, 13, 20, 3], [27, 28],
    "Resolving and completing reduces rumination; unresolved stress prolongs physiological activation (perseverative cognition).",
    "Forcing closure too early silences what is not finished.",
    "Open loops and rumination.", ["brosschot2006"]),
  20: E(I4(0.5, 0.2, 0.2, 0.2), I4(0.4, 0.2, 0.1, 0.1), [2, 12, 19, 6], [27, 25],
    "A shared story and 'we-ness' in how a couple tells its history predict stability.",
    "A rigid story that will not take in new information.",
    "Each partner tells a different story of the relationship.", ["buehlman1992"]),
  21: E(I4(0.1, 0.4, 0.3, 0.3), I4(0.1, 0.4, 0.3, 0.3), [4, 23, 6], [27, 15],
    "Facing stress together (dyadic coping) reduces stress for both and predicts satisfaction.",
    "Cohesion without autonomy becomes enmeshment.",
    "Parallel lives.", ["bodenmann"]),
  22: E(I4(0.2, 0.5, 0.6, 0.4), I4(0.1, 0.3, 0.3, 0.0), [4, 1, 13], [26, 30],
    "Comfort down-regulates threat: hand-holding reduces neural threat responses; frequent partner hugs are linked to higher oxytocin and lower blood pressure.",
    "Comfort used to avoid a necessary Confrontation.",
    "No safe haven; dysregulation.", ["coan2006", "light2005"]),
  23: E(I4(0.1, 0.3, 0.2, 0.3), I4(0.1, 0.3, 0.2, 0.2), [21, 24, 4], [27, 25],
    "A supportive surrounding network steadies the couple.",
    "Others crowd out the dyad.",
    "Isolation of the couple, also a mark of coercive control.", ["holtlunstad2010", "stark2007"]),
  24: E(I4(0.3, 0.6, 0.3, 0.4), I4(0.1, 0.3, 0.1, 0.1), [5, 8, 1, 17], [30, 25, 26],
    "Active-constructive responses to good news (capitalisation) and expressed gratitude predict relationship wellbeing.",
    "Hollow or contingent praise loses value.",
    "Feeling unseen; the positive-to-negative ratio slips.", ["gable2004", "algoe2012"]),
  25: E(I4(-0.3, -0.4, -0.2, -0.2), I4(-0.3, -0.3, -0.1, -0.2), [], [24, 6, 8],
    "Only useful as reflection on standards, in Contemplation.",
    "Attending to alternatives lowers commitment; agency transfers to whoever sits higher on the ledger.",
    "—", ["miller1997", "rusbult"], [24, 8]),
  26: E(I4(-0.5, -0.8, -0.7, -0.6), I4(-0.4, -0.3, -0.4, -0.3), [], [1, 24, 22, 14],
    "None.",
    "The strongest predictor of dissolution among the Four Horsemen; Gottman reports that husbands' contempt predicted wives' infectious illness over four years.",
    "—", ["gottman1994", "gottman1992"], [24, 8]),
  27: E(I4(-0.6, -0.7, -0.6, -0.5), I4(-0.4, -0.3, -0.3, -0.3), [], [3, 6, 12, 20],
    "None.",
    "Betrayal and deceit break trust and agreements; infidelity is among the most commonly cited reasons for divorce.",
    "—", ["amato2003"], [18, 11, 3]),
  28: E(I4(-0.4, -0.5, -0.4, -0.4), I4(-0.3, -0.3, -0.5, -0.3), [], [2, 4, 17],
    "A short, announced pause can protect (see Contemplation).",
    "Stonewalling: the withdrawn partner is often physiologically flooded while appearing calm; demand–withdraw predicts lower satisfaction.",
    "—", ["gottman1994", "christensen"], [13, 22]),
  29: E(I4(-0.3, -0.4, -0.3, -0.3), I4(-0.2, -0.2, -0.3, -0.2), [], [7, 17, 3],
    "None in excess; brief disagreement is ordinary.",
    "Defensiveness blocks repair by refusing influence; accepting influence predicts stable marriages.",
    "—", ["gottman1998"], [3, 18]),
  30: E(I4(-0.4, -0.6, -0.5, -0.4), I4(-0.2, -0.2, -0.3, -0.2), [], [24, 7, 1],
    "None; the need behind it can be voiced as Candour with Care.",
    "Harsh start-up predicts how conflict ends; hostile marital conflict raises IL-6 and slows wound healing.",
    "—", ["gottman1994", "kiecolt2005"], [1, 18]),
};

/** Named alignments (synergies) and conflicts. mode: "any" (either person), "cross" (different people), "same" (one person sends both). */
export const SYNERGIES = [
  { pair: [1, 18], name: "Kind honesty", note: "Candour carried by Care: the gentle start-up that prevents Criticism.", refs: ["gottman1994"] },
  { pair: [17, 18], name: "Responsive disclosure", note: "Asking and telling truthfully: the intimacy process.", refs: ["reis_resp"] },
  { pair: [6, 16], name: "Dedication", note: "Commitment that is chosen, not trapped.", refs: ["stanley"] },
  { pair: [3, 7], name: "Constructive conflict", note: "Direct opposition that ends in a new agreement.", refs: ["overall2017"] },
  { pair: [24, 5], name: "Gratitude loop", note: "Contribution seen and confirmed: find, remind, bind.", refs: ["algoe2012"] },
  { pair: [4, 22], name: "Safe haven", note: "Connection with Comfort: shared regulation of threat.", refs: ["coan2006"] },
  { pair: [10, 17], name: "Self-expansion", note: "New things together, with curiosity.", refs: ["aron2000"] },
  { pair: [13, 19], name: "Soothe, then resolve", note: "A pause that returns to finish the conversation.", refs: ["gottman1994", "brosschot2006"] },
  { pair: [11, 3], name: "Repair with a new agreement", note: "Forgiveness that changes something.", refs: ["luchies2010"] },
  { pair: [21, 23], name: "Embedded we-ness", note: "Coping together, held by a wider community.", refs: ["bodenmann"] },
  { pair: [12, 2], name: "Authentic communication", note: "Saying what is actually true for you.", refs: ["butler2003"] },
  { pair: [14, 24], name: "Seen and valued", note: "Understood, then confirmed.", refs: ["reis_resp", "gable2004"] },
];
export const CONFLICTS = [
  { pair: [2, 28], mode: "cross", name: "Demand–withdraw", note: "One presses to talk, the other shuts down; each drives the other.", refs: ["christensen"] },
  { pair: [4, 28], mode: "cross", name: "Pursue–distance", note: "One reaches for Connection, the other closes down.", refs: ["christensen"] },
  { pair: [1, 15], mode: "same", name: "Care as control", note: "Care delivered as control.", refs: ["sdt_knee"] },
  { pair: [1, 26], mode: "same", name: "Ambivalent tie", note: "Warmth and contempt from the same person: ambivalent ties raise blood pressure more than purely negative ones.", refs: ["uchino_amb"] },
  { pair: [24, 30], mode: "same", name: "Mixed signals", note: "Praise and criticism in the same breath.", refs: ["uchino_amb"] },
  { pair: [7, 29], mode: "cross", name: "Escalation", note: "Confrontation met with Countering.", refs: ["gottman1998"] },
  { pair: [30, 29], mode: "cross", name: "Criticism–defensiveness cycle", note: "Two of the Four Horsemen feeding each other.", refs: ["gottman1994"] },
  { pair: [16, 15], mode: "cross", name: "Autonomy thwarted", note: "Choice offered, control returned.", refs: ["sdt_knee"] },
  { pair: [6, 25], mode: "any", name: "Commitment eroded by comparison", note: "Attending to alternatives undermines commitment.", refs: ["miller1997", "rusbult"] },
  { pair: [18, 9], mode: "cross", name: "Open meets closed", note: "Candour met by Censoring.", refs: ["butler2003"] },
  { pair: [26, 28], mode: "any", name: "Contempt–stonewalling", note: "The late stage of the Four Horsemen cascade.", refs: ["gottman1992"] },
  { pair: [12, 27], mode: "any", name: "Integrity breach", note: "What is said and what is done come apart.", refs: ["amato2003"] },
];
export const CASCADE = ["Flooding", "Problems seen as severe", "Talking it over seems useless", "Parallel lives", "Loneliness and leaving"];

function initHealth(values) {
  return { em: { mind: 0, mood: 0, soma: 0, energy: 0 }, mind: 0.6, mood: 0.6, soma: 0.6, energy: 0.6, alternatives: 0.3,
    commitment: 0.7, satisfaction: 0.6, investment: 0.3, lowRun: 0, left: false };
}
export function ensureHealth(D) {
  if (!D.health) D.health = { recent: [], pos: 3, neg: 0.6, ratio: 5, active: { syn: [], con: [] }, seen: {}, cascade: 0, ended: null };
  for (const id of ["self", "other"]) if (!D.agents[id].health) D.agents[id].health = initHealth(D.agents[id].values);
}
export function setAlternatives(D, id, v) { ensureHealth(D); D.agents[id].health.alternatives = clamp(v); }

function applyImpact(H, imp, w) {
  for (const k of ["mind", "mood", "soma", "energy"]) H.em[k] = clamp(0.75 * H.em[k] + 0.25 * imp[k] * w * 2, -1, 1);
}

/** Readouts of Mind, Mood, Soma and Energy, grounded in the other layers. */
function wellbeing(D, id) {
  const A = D.agents[id], H = A.health, X = A.allo, T = A.tea, W = A.ware;
  const em = H.em;
  H.mind = clamp(0.45 * (X ? X.adult : 0.6) + 0.25 * (1 - uncertainty(A)) + 0.3 * (0.5 + 0.5 * em.mind) - 0.2 * (T ? T.tension : 0));
  H.mood = clamp(0.4 * (0.5 + 0.5 * (W ? W.feltV : 0.3)) + 0.3 * (X ? X.opioid : 0.7) + 0.3 * (0.5 + 0.5 * em.mood) - 0.3 * (X ? X.socialPain : 0));
  H.soma = clamp(0.5 * (1 - (X ? X.load : 0.2)) + 0.25 * (X ? X.vagal : 0.6) + 0.25 * (0.5 + 0.5 * em.soma) - 0.2 * (X ? X.arousal : 0.2));
  H.energy = clamp(0.7 * (T ? T.energy : 0.6) + 0.3 * (0.5 + 0.5 * em.energy));
}

/** Commitment (Rusbult): satisfaction and investment up, alternatives down. */
function commitment(D, id) {
  const A = D.agents[id], H = A.health, Y = D.health;
  const sensed = A.ware ? A.ware.sense.overall : 0.5;
  const ratioF = clamp(Math.log(Y.ratio + 0.2) / Math.log(5.2));
  H.satisfaction = clamp(0.5 * sensed + 0.3 * H.mood + 0.2 * ratioF);
  H.investment = clamp(0.3 + (A.tea ? A.tea.sunk : 0) * 1.5);
  H.commitment = clamp(0.25 + 0.55 * H.satisfaction + 0.3 * H.investment - 0.45 * H.alternatives);
}

function cascadeStage(D) {
  const Y = D.health;
  const ag = ["self", "other"].map((id) => D.agents[id]);
  const conds = [
    ag.some((A) => A.allo && A.allo.arousal > 0.55),
    ag.some((A) => A.ware && A.ware.sense.overall < 0.42),
    (D.allo ? D.allo.horsemen.stonewalling : 0) > 0.3 || Y.active.con.some((c) => c.name === "Demand–withdraw" || c.name === "Contempt–stonewalling"),
    (D.tea ? D.tea.shared < 0.15 && D.tea.structuring.Withdrawal > 0.25 : false),
    ag.some((A) => A.health.commitment < 0.3),
  ];
  // How far down Gottman's distance-and-isolation cascade the pair is: the number of its five markers present
  const stage = conds.filter(Boolean).length;
  Y.cascade = stage;
  return stage;
}

function checkEnding(D, flags) {
  const Y = D.health;
  if (Y.ended) return;
  for (const id of ["self", "other"]) {
    const H = D.agents[id].health;
    H.lowRun = H.commitment < 0.25 ? H.lowRun + 1 : 0;
    if (H.lowRun >= 3 && Y.cascade >= 3) {
      H.left = true;
      Y.ended = { by: id, t: D.t, day: D.day, commitment: r3(H.commitment) };
      lifeEvent(D, other(id), "separation", 0.9);
      flags.push(`Ending: ${NAME[id]} leaves (commitment ${r3(H.commitment)}; ${CASCADE[Y.cascade - 1]})`);
      return;
    }
  }
}

/** Called by step() after the response. */
function healthTurn(D, id, c) {
  ensureHealth(D);
  const A = D.agents[id], B = D.agents[other(id)], Y = D.health;
  const flags = [];
  const sent = ELEMENT_HEALTH[c.op.n];
  const perc = ELEMENT_HEALTH[c.out.perceived];
  applyImpact(B.health, perc.R, c.out.I);
  applyImpact(A.health, sent.S, c.out.I * 0.6);
  // Element impacts feed the body and the energy reserve
  if (B.allo) B.allo.vagal = clamp(B.allo.vagal + 0.03 * perc.R.soma * c.out.I);
  if (B.tea) B.tea.energy = clamp(B.tea.energy + 0.03 * perc.R.energy * c.out.I);
  if (A.tea) A.tea.energy = clamp(A.tea.energy + 0.02 * sent.S.energy * c.out.I);
  // Positive-to-negative ratio (Gottman)
  const pv = OP[c.out.perceived].v;
  Y.pos = 0.92 * Y.pos + (pv > 0.15 ? 1 : 0);
  Y.neg = 0.92 * Y.neg + (pv < -0.15 ? 1 : 0);
  Y.ratio = (Y.pos + 0.1) / (Y.neg + 0.1);
  // Alignments and conflicts within the last six exchanges
  Y.recent = [...Y.recent, { n: c.op.n, by: id, t: D.t }].slice(-6);
  const has = (n, by) => Y.recent.some((r) => r.n === n && (!by || r.by === by));
  const syn = SYNERGIES.filter((s) => has(s.pair[0]) && has(s.pair[1]));
  const con = CONFLICTS.filter((k) => {
    const [a, b] = k.pair;
    if (k.mode === "any") return has(a) && has(b);
    const ids = ["self", "other"];
    if (k.mode === "same") return ids.some((p) => has(a, p) && has(b, p));
    return ids.some((p) => has(a, p) && has(b, other(p)));
  });
  for (const s of syn) if (!Y.seen[`s${s.name}`] || D.t - Y.seen[`s${s.name}`] > 6) { flags.push(`Alignment: ${s.name} (${OP[s.pair[0]].name} + ${OP[s.pair[1]].name})`); Y.seen[`s${s.name}`] = D.t; }
  for (const k of con) if (!Y.seen[`c${k.name}`] || D.t - Y.seen[`c${k.name}`] > 6) { flags.push(`Conflict: ${k.name} (${OP[k.pair[0]].name} × ${OP[k.pair[1]].name})`); Y.seen[`c${k.name}`] = D.t; }
  Y.active = { syn: syn.map((s) => ({ name: s.name, pair: s.pair })), con: con.map((k) => ({ name: k.name, pair: k.pair })) };
  for (const X of [A, B]) {
    X.health.em.mood = clamp(X.health.em.mood + 0.03 * syn.length - 0.05 * con.length, -1, 1);
    X.health.em.soma = clamp(X.health.em.soma + 0.02 * syn.length - 0.04 * con.length, -1, 1);
  }
  wellbeing(D, id); wellbeing(D, other(id));
  commitment(D, id); commitment(D, other(id));
  const stage = cascadeStage(D);
  if (stage >= 3 && !Y.seen[`k${stage}`]) { flags.push(`Distance-and-isolation cascade: ${CASCADE[stage - 1]}`); Y.seen[`k${stage}`] = D.t; }
  checkEnding(D, flags);
  return { flags, syn: syn.length, con: con.length };
}

function healthDay(D) {
  ensureHealth(D);
  const Y = D.health;
  Y.pos *= 0.95; Y.neg *= 0.95; Y.ratio = (Y.pos + 0.1) / (Y.neg + 0.1);
  for (const id of ["self", "other"]) {
    const H = D.agents[id].health;
    for (const k in H.em) H.em[k] *= 0.9;
    wellbeing(D, id); commitment(D, id);
  }
  cascadeStage(D);
  const flags = [];
  checkEnding(D, flags);
  return flags;
}

export function healthState(D) {
  ensureHealth(D);
  const Y = D.health;
  const a = (id) => { const H = D.agents[id].health; return { mind: r3(H.mind), mood: r3(H.mood), soma: r3(H.soma), energy: r3(H.energy),
    commitment: r3(H.commitment), satisfaction: r3(H.satisfaction), investment: r3(H.investment), alternatives: r3(H.alternatives), left: H.left }; };
  return { positivityRatio: r3(Y.ratio), active: Y.active, cascade: { stage: Y.cascade, name: Y.cascade ? CASCADE[Y.cascade - 1] : "None" }, ended: Y.ended, self: a("self"), other: a("other") };
}

/* ------------------------------------------------------------------ */
/* Five Elements (Wu Xing) and Qi                                        */
/* ------------------------------------------------------------------ */
/**
 * A Traditional Chinese Medicine layer, in the Five Element acupuncture tradition (Worsley; Hicks,
 * Hicks & Mole; Maciocia). Each person carries Qi in five phases. Every R-Model element is mapped to
 * the phase it expresses. When an element passes between two people:
 *   Initiated  it is drawn from the sender's phase, which its mother phase feeds (Sheng).
 *   Impacted   it lands on the receiver's same phase: a positive element nourishes it and passes on
 *              to the child phase; a negative element rouses the same phase (agitation) and
 *              overacts on the phase it controls (Cheng, the Ke cycle in excess). If the controlled
 *              phase is strong, it insults back (Wu). A held defence stagnates the phase.
 *   Invited    the reply the impact invites: in health, resonance and the child phase (Sheng);
 *              under attack, the controlling phase that checks it (Ke), escalation in kind, or
 *              collapse into the overacted phase.
 * The layer is an interpretive, phenomenological map, not a physiological claim.
 */
export const PHASE_KEYS = ["wood", "fire", "earth", "metal", "water"];
export const PHASES = {
  wood: { name: "Wood", cn: "木 Mù", color: "#4ade80", organs: ["Liver", "Gall Bladder"],
    officials: ["Liver: the General who plans", "Gall Bladder: the official of decisions and judgement"],
    emotion: "Anger", balanced: "Assertion and hope", virtue: "Benevolence (Rén)", spirit: "Hun · ethereal soul: vision and direction",
    season: "Spring", climate: "Wind", colour: "Green", sound: "Shouting", odour: "Rancid", sense: "Eyes", tissue: "Tendons",
    clock: "Gall Bladder 23–01 · Liver 01–03", role: "Growth, vision, planning, boundaries, decision, assertion" },
  fire: { name: "Fire", cn: "火 Huǒ", color: "#f87171", organs: ["Heart", "Small Intestine", "Pericardium", "Triple Heater"],
    officials: ["Heart: the Supreme Controller", "Small Intestine: separates the pure from the impure", "Pericardium: the Heart Protector", "Triple Heater: warmth and relationship"],
    emotion: "Joy (lack of joy or over-excitement)", balanced: "Warmth and love", virtue: "Propriety (Lǐ)", spirit: "Shen · spirit and awareness",
    season: "Summer", climate: "Heat", colour: "Red", sound: "Laughing", odour: "Scorched", sense: "Tongue", tissue: "Blood vessels",
    clock: "Heart 11–13 · Small Intestine 13–15 · Pericardium 19–21 · Triple Heater 21–23", role: "Warmth, intimacy, communication, discernment, protection of the heart" },
  earth: { name: "Earth", cn: "土 Tǔ", color: "#fbbf24", organs: ["Spleen", "Stomach"],
    officials: ["Stomach: rotting and ripening, taking in", "Spleen: transforming and transporting nourishment"],
    emotion: "Worry and pensiveness", balanced: "Sympathy and groundedness", virtue: "Integrity (Xìn)", spirit: "Yi · intellect and intention",
    season: "Late summer", climate: "Damp", colour: "Yellow", sound: "Singing", odour: "Fragrant", sense: "Mouth", tissue: "Muscles",
    clock: "Stomach 07–09 · Spleen 09–11", role: "Nourishment, care, the centre, digesting experience, home" },
  metal: { name: "Metal", cn: "金 Jīn", color: "#e2e8f0", organs: ["Lung", "Large Intestine"],
    officials: ["Lung: receives Qi from the heavens", "Large Intestine: lets go of what is no longer needed"],
    emotion: "Grief", balanced: "Respect and acknowledgement of worth", virtue: "Righteousness (Yì 義)", spirit: "Po · corporeal soul: felt sense",
    season: "Autumn", climate: "Dryness", colour: "White", sound: "Weeping", odour: "Rotten", sense: "Nose", tissue: "Skin",
    clock: "Lung 03–05 · Large Intestine 05–07", role: "Value, recognition, quality, inspiration, letting go" },
  water: { name: "Water", cn: "水 Shuǐ", color: "#60a5fa", organs: ["Kidney", "Bladder"],
    officials: ["Kidney: stores the essence (Jing) and the will", "Bladder: holds the reserves"],
    emotion: "Fear", balanced: "Trust and courage", virtue: "Wisdom (Zhì 智)", spirit: "Zhi 志 · will",
    season: "Winter", climate: "Cold", colour: "Blue-black", sound: "Groaning", odour: "Putrid", sense: "Ears", tissue: "Bones",
    clock: "Bladder 15–17 · Kidney 17–19", role: "Reserves, will, endurance, stillness, trust in what lasts" },
};
/** Generating (Sheng): the mother feeds the child. */
export const SHENG = { wood: "fire", fire: "earth", earth: "metal", metal: "water", water: "wood" };
/** Controlling (Ke): each phase checks one other. */
export const KE = { wood: "earth", earth: "water", water: "fire", fire: "metal", metal: "wood" };
const MOTHER = Object.fromEntries(Object.entries(SHENG).map(([m, c]) => [c, m]));
const CONTROLLER = Object.fromEntries(Object.entries(KE).map(([a, b]) => [b, a]));

/** Every R-Model element mapped to the phase it expresses, with the reason. */
export const ELEMENT_PHASE = {
  1: ["earth", "Care nourishes, as the Spleen and Stomach nourish the body."],
  2: ["fire", "The Heart opens into the tongue: speech carries warmth between people."],
  3: ["wood", "The Liver plans: agreements are the shared plan."],
  4: ["fire", "Connection is the Heart's warmth and intimacy."],
  5: ["earth", "Giving to the shared table: Earth transports nourishment."],
  6: ["water", "Commitment needs Zhi, the will to endure, stored in the Kidneys."],
  7: ["wood", "Healthy anger: Wood's upward push and boundary."],
  8: ["earth", "Contentment is being fed and settled at the centre."],
  9: ["fire", "The Pericardium, the Heart Protector, filters what is let in and out."],
  10: ["wood", "Creation is Wood's growth and vision (Hun)."],
  11: ["metal", "Curing and forgiveness: Metal lets go and renews with the breath."],
  12: ["fire", "Congruence: Shen at peace, the inner and outer self in accord."],
  13: ["water", "Contemplation: Water's stillness and wisdom."],
  14: ["earth", "Consideration is sympathy, Earth's balanced emotion."],
  15: ["wood", "Controlling: Wood in excess, the General overriding others."],
  16: ["wood", "Choice: the Gall Bladder's decision and judgement."],
  17: ["fire", "Curiosity: the spark of Fire, joy in the other."],
  18: ["metal", "Candour: Metal's righteousness, clean and direct."],
  19: ["metal", "Closure: the Large Intestine lets go and completes."],
  20: ["water", "Coherence: the deep continuity of essence (Jing) and wisdom."],
  21: ["earth", "Cohesion: Earth holds the centre together."],
  22: ["earth", "Comfort: being held, fed and soothed at the centre."],
  23: ["earth", "Community: Earth as home and belonging."],
  24: ["metal", "Confirmation: Metal's acknowledgement of worth and quality."],
  25: ["metal", "Comparison: Metal out of balance, measuring worth and finding lack."],
  26: ["metal", "Contempt: Metal's cold superiority, cutting off."],
  27: ["water", "Corruption: Water's hiddenness and depths turned to deceit; it undermines trust."],
  28: ["water", "Closedown: Water's freeze; fear withdraws Qi inwards."],
  29: ["wood", "Countering: Wood blocked, anger pushing back."],
  30: ["wood", "Criticism: Wood in excess, anger pointed at the person."],
};
export const HUNGER_PHASE = {
  stimulus: "wood", contact: "fire", structure: "earth", safety: "water", stillness: "water", recognition: "metal",
  belonging: "earth", sexual: "water", justice: "wood", autonomy: "wood", incident: "fire", mastery: "wood",
  play: "fire", expression: "fire", meaning: "metal", transcendence: "metal", status: "metal",
};
export const DISCOMFORT_PHASE = {
  Dehumanisation: "metal", Dissociation: "fire", Denial: "wood", Discounting: "earth", Deflection: "wood",
  Dissonance: "earth", Disbelief: "water", Distance: "metal", Destroy: "wood",
};
export const V_PHASE = { vitality: "water", value: "metal", vulnerability: "fire", values: "earth", vision: "wood", victory: "fire", vocabulary: "metal" };
export const phaseOf = (n) => ELEMENT_PHASE[n][0];
const HELD = ["Denial", "Disbelief", "Discounting", "Dissociation", "Distance"];
const QI_REL = { resonance: "Resonance", sheng: "Generating (Sheng): mother to child", mother: "Returning to the mother (Sheng reversed)", restrained: "Restrained (Ke): the controlled phase answers", ke: "Controlling (Ke): the check", overact: "Overacted (Cheng): collapse", insult: "Insulting (Wu): counter-control", escalate: "Escalation in kind", outside: "Outside the cycle" };

const qbal = (q) => clamp(1 - Math.abs(q - 0.6) / 0.4);

/** Constitution: phase strength from the element dispositions; the weakest is the Causative Factor. */
export function inferCF(values) {
  const d = (k) => (values[k] ?? 50) / 100;
  const sc = Object.fromEntries(PHASE_KEYS.map((p) => [p, []]));
  for (const o of C_MATRIX) sc[phaseOf(o.n)].push(o.polarity === "+" ? d(o.key) : 1 - d(o.key));
  for (const k in V_PHASE) sc[V_PHASE[k]].push(d(k));
  const m = Object.fromEntries(PHASE_KEYS.map((p) => [p, mean(sc[p])]));
  const cf = PHASE_KEYS.reduce((a, p) => (m[p] < m[a] ? p : a), PHASE_KEYS[0]);
  return { cf, strength: m };
}
function initQi(values) {
  const { cf, strength } = inferCF(values);
  const mm = mean(Object.values(strength));
  const lv = Object.fromEntries(PHASE_KEYS.map((p) => [p, clamp(0.6 + 0.35 * (strength[p] - mm) - (p === cf ? 0.08 : 0), 0.2, 0.85)]));
  return { lv, stag: Object.fromEntries(PHASE_KEYS.map((p) => [p, 0.05])), emo: Object.fromEntries(PHASE_KEYS.map((p) => [p, 0.1])), cf, cfSet: false, last: null };
}
export function ensureQi(D) {
  for (const id of ["self", "other"]) if (!D.agents[id].qi) D.agents[id].qi = initQi(D.agents[id].values);
  if (!D.qi) D.qi = { flow: null, history: [] };
}
export function setCF(D, id, phase) {
  ensureQi(D);
  const Q = D.agents[id].qi;
  if (!phase) { const f = inferCF(D.agents[id].values); Q.cf = f.cf; Q.cfSet = false; return; }
  Q.cf = phase; Q.cfSet = true;
}
const bump = (Q, p, dv) => (Q.lv[p] = clamp(Q.lv[p] + dv, 0.05, 1));

export function qiPattern(Q, p) {
  if (Q.stag[p] > 0.45) return "Stagnant";
  if (Q.lv[p] > 0.8) return "Excess";
  if (Q.lv[p] < 0.35) return "Deficient";
  return "Balanced";
}
function harmony(Q) {
  const lv = PHASE_KEYS.map((p) => Q.lv[p]);
  const sd = Math.sqrt(mean(lv.map((x) => (x - mean(lv)) ** 2)));
  return clamp(mean(PHASE_KEYS.map((p) => qbal(Q.lv[p]))) - 1.2 * sd - 0.5 * mean(PHASE_KEYS.map((p) => Q.stag[p])));
}

/** Bonus each candidate reply gets from the phase the incoming element invites. */
function qiPrime(D, id, sig) {
  const out = {};
  if (!D.qi || !sig || !sig.perceived) return out;
  const Q = D.agents[id].qi, P = phaseOf(sig.perceived), K = KE[P], C = CONTROLLER[P];
  for (const o of C_MATRIX) {
    const pc = phaseOf(o.n);
    let b = 0;
    if (sig.v > 0.15) {
      if (pc === P) b += 0.08;
      if (pc === SHENG[P]) b += 0.12;
    } else if (sig.v < -0.15) {
      if (pc === C) b += 0.12 * qbal(Q.lv[C]); // the check: a balanced controller answers
      if (pc === P) b += 0.12 * clamp((Q.lv[P] - 0.6) / 0.3); // escalation when the same phase is already hot
      if (pc === K) b += 0.12 * clamp((0.5 - Q.lv[K]) / 0.3); // collapse into a weak, overacted phase
    }
    if (pc === Q.cf) b += 0.04; // people speak through their constitution
    if (b) out[o.n] = b;
  }
  return out;
}

function relationOf(P, Q2, v, Qa) {
  if (!P || !Q2) return "outside";
  const neg = v < -0.15;
  if (Q2 === P) return neg ? "escalate" : "resonance";
  if (Q2 === SHENG[P]) return "sheng";
  if (Q2 === MOTHER[P]) return "mother";
  if (Q2 === CONTROLLER[P]) return "ke";
  if (Q2 === KE[P]) return neg ? (Qa.lv[Q2] >= 0.6 ? "insult" : "overact") : "restrained";
  return "outside";
}

/** Called by step() after the response. */
function qiTurn(D, id, c) {
  ensureQi(D);
  const A = D.agents[id], B = D.agents[other(id)];
  const Qa = A.qi, Qb = B.qi;
  const flags = [];
  const sig = c.sig;
  let initiated = null, impact = null, invited = null;
  if (sig && sig.perceived) {
    // Initiated: the sender draws on the phase of the element it intended; the mother phase feeds it
    const Pi = phaseOf(sig.intended), M = MOTHER[Pi];
    const from = Qb.lv[Pi] > 0.8 ? "excess" : Qb.stag[Pi] > 0.45 ? "stagnation" : Qb.lv[Pi] < 0.35 ? "deficiency" : "balance";
    const cost = 0.02 * sig.I * (from === "deficiency" && OP[sig.intended].v > 0 ? 1.5 : 1);
    bump(Qb, Pi, -cost + 0.012 * sig.I);
    bump(Qb, M, -0.012 * sig.I);
    if (OP[sig.intended].v < 0) { Qb.stag[Pi] = clamp(Qb.stag[Pi] - 0.06 * sig.I); bump(Qb, Pi, -0.02 * sig.I); }
    initiated = { by: other(id), n: sig.intended, phase: Pi, mother: M, from };
    // Impacted: the receiver's phase of the perceived element
    const P = phaseOf(sig.perceived), v = sig.v, I = sig.I;
    const K = KE[P];
    if (v > 0.15) {
      bump(Qa, P, 0.07 * I * v);
      bump(Qa, SHENG[P], 0.035 * I * v);
      Qa.stag[P] = clamp(Qa.stag[P] - 0.04 * I);
      impact = { on: id, phase: P, kind: "nourish", target: SHENG[P] };
    } else if (v < -0.15) {
      const hv = Math.abs(v) * I;
      bump(Qa, P, 0.06 * hv); // agitation: anger rouses anger, fear rouses fear
      Qa.emo[P] = clamp(Qa.emo[P] + 0.25 * hv);
      const strongK = Qa.lv[K] >= 0.65;
      if (strongK) { bump(Qa, K, -0.02 * hv); bump(Qa, P, -0.02 * hv); impact = { on: id, phase: P, kind: "insult", target: K }; }
      else { bump(Qa, K, -0.09 * hv * (Qa.lv[K] < 0.35 ? 1.4 : 1)); Qa.emo[K] = clamp(Qa.emo[K] + 0.15 * hv); impact = { on: id, phase: P, kind: "overact", target: K }; }
      if ((c.bypass && c.defense && HELD.includes(c.defense.name)) || [9, 28].includes(c.op.n)) { // held in: a holding defence, Censoring or Closedown
        Qa.stag[P] = clamp(Qa.stag[P] + 0.08 * I);
        Qa.stag.wood = clamp(Qa.stag.wood + 0.04 * I); // held feeling constrains the Liver's free flow
        impact.held = true;
      }
    } else impact = { on: id, phase: P, kind: "touch", target: null };
    if (sig.misread && phaseOf(sig.intended) !== P) impact.shift = phaseOf(sig.intended);
    // Invited: which phase the impact calls for
    const inv = v > 0.15 ? [P, SHENG[P]] : v < -0.15 ? [CONTROLLER[P], P, K] : [P];
    const prime = qiPrime(D, id, sig);
    invited = { phases: inv, top: Object.entries(prime).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => +n) };
  } else if (c.ctxKind === "environment" || c.ctxKind === "relationship") {
    // Outside events reach Earth (the centre) first; threat also reaches Water (fear)
    const v = c.v ?? 0, I = c.I ?? 0.5;
    bump(Qa, "earth", 0.03 * v * I);
    if (v < 0) { bump(Qa, "water", -0.04 * I); Qa.emo.water = clamp(Qa.emo.water + 0.15 * I); }
    impact = { on: id, phase: v < 0 ? "water" : "earth", kind: v < 0 ? "overact" : "nourish", target: v < 0 ? "earth" : null, outside: c.ctxKind };
  } else if (c.ctxKind === "hunger" && c.key) {
    const p = HUNGER_PHASE[c.key];
    bump(Qa, p, -0.03);
    impact = { on: id, phase: p, kind: "hunger", target: null };
  }
  // The reply: which phase it comes from and how it relates to the incoming phase
  const Pr = phaseOf(c.op.n);
  const P0 = sig && sig.perceived ? phaseOf(sig.perceived) : null;
  const rel = relationOf(P0, Pr, sig ? sig.v : 0, Qa);
  const reply = { by: id, n: c.op.n, phase: Pr, relation: rel, label: rel === "mother" && sig && sig.v < -0.15 ? "Retreat to the mother (Sheng reversed): into reserves" : rel === "ke" && !(sig && sig.v < -0.15) ? `Controlling (Ke): ${PHASES[Pr].name} restrains ${PHASES[P0].name}` : QI_REL[rel], followedInvite: invited ? invited.phases.includes(Pr) : null };
  // Emotions settle towards each phase's imbalance
  for (const X of [Qa, Qb]) for (const p of PHASE_KEYS) X.emo[p] = clamp(0.8 * X.emo[p] + 0.2 * (1 - qbal(X.lv[p]) + 0.5 * X.stag[p]));
  // Qi feeds the energy reserve and the vagal brake a little (Earth makes post-natal Qi; Water stores it)
  if (A.tea) A.tea.energy = clamp(A.tea.energy + 0.01 * ((Qa.lv.earth + Qa.lv.water) / 2 - 0.55));
  if (A.allo) A.allo.vagal = clamp(A.allo.vagal + 0.006 * (qbal(Qa.lv.fire) - 0.5));
  const flow = { t: D.t, initiated, impact, invited, reply };
  Qa.last = flow;
  D.qi.flow = flow;
  D.qi.history = [...D.qi.history, flow].slice(-12);
  if (impact && impact.kind === "overact") flags.push(`Qi: ${PHASES[impact.phase].name} overacts on ${NAME[id]}'s ${PHASES[impact.target].name} (${PHASES[impact.target].emotion.split(" ")[0].toLowerCase()})`);
  if (impact && impact.kind === "insult") flags.push(`Qi: ${NAME[id]}'s strong ${PHASES[impact.target].name} insults back against ${PHASES[impact.phase].name} (Wu)`);
  if (impact && impact.held && Qa.stag[impact.phase] > 0.45) flags.push(`Qi stagnation: ${NAME[id]} holds ${PHASES[impact.phase].name} (${PHASES[impact.phase].emotion.split(" ")[0].toLowerCase()} held in)`);
  if (rel === "ke" && sig && sig.v < -0.15) flags.push(`Qi: ${NAME[id]} answers ${PHASES[P0].name} with ${PHASES[Pr].name}, the phase that checks it`);
  if (rel === "sheng" && sig && sig.v > 0.15 && OP[c.op.n].v > 0) flags.push(`Qi: Sheng · ${PHASES[P0].name} generates ${PHASES[Pr].name}`);
  return { flags, flow };
}

function qiDay(D) {
  ensureQi(D);
  for (const id of ["self", "other"]) {
    const A = D.agents[id], Q = A.qi;
    const tension = A.tea ? A.tea.tension : 0;
    // Sheng: each mother passes surplus to its child, unless stagnant
    const lv = { ...Q.lv };
    for (const p of PHASE_KEYS) {
      const c = SHENG[p], tr = 0.08 * (lv[p] - lv[c]) * (1 - Q.stag[p]);
      if (tr > 0) { bump(Q, p, -tr); bump(Q, c, tr); }
    }
    // Ke: an excess phase keeps overacting on the phase it controls
    for (const p of PHASE_KEYS) if (Q.lv[p] > 0.78) bump(Q, KE[p], -0.02);
    // Rest restores towards balance; the constitutional phase restores more slowly
    for (const p of PHASE_KEYS) bump(Q, p, (p === Q.cf ? 0.03 : 0.06) * (0.6 - Q.lv[p]));
    for (const p of PHASE_KEYS) Q.stag[p] = clamp(Q.stag[p] * (0.85 + 0.1 * tension));
    for (const p of PHASE_KEYS) Q.emo[p] = clamp(0.7 * Q.emo[p] + 0.3 * (1 - qbal(Q.lv[p]) + 0.5 * Q.stag[p]));
  }
}

function qiSnapshot(D, id) {
  const Q = D.agents[id].qi;
  const sp = (p) => r3(qbal(Q.lv[p]) * (1 - 0.5 * Q.stag[p]));
  return {
    cf: Q.cf, cfName: PHASES[Q.cf].name, cfSet: Q.cfSet,
    phases: Object.fromEntries(PHASE_KEYS.map((p) => [p, { level: r3(Q.lv[p]), stagnation: r3(Q.stag[p]), pattern: qiPattern(Q, p), emotion: r3(Q.emo[p]) }])),
    spirits: { hun: sp("wood"), shen: sp("fire"), yi: sp("earth"), po: sp("metal"), zhi: sp("water") },
    total: r3(mean(PHASE_KEYS.map((p) => Q.lv[p])) * (1 - 0.3 * mean(PHASE_KEYS.map((p) => Q.stag[p])))),
    harmony: r3(harmony(Q)),
  };
}
export function qiState(D) {
  ensureQi(D);
  return { self: qiSnapshot(D, "self"), other: qiSnapshot(D, "other"), flow: D.qi.flow };
}
