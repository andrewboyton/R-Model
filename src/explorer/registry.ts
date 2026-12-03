/**
 * Element registry for the R-Model explorer: every selectable, editable part of the 3D model,
 * its type, its place in the hierarchy, its connections, and which property groups apply to it.
 */

export type ElementType =
  | "Entity"
  | "Third entity"
  | "Indicator"
  | "Element catalogue"
  | "Environment"
  | "Boundary"
  | "Space"
  | "Event"
  | "Connection set"
  | "Connection";

/** Property groups the editing panel can show. Only the groups listed for an element are shown. */
export type PropGroup = "structure" | "transform" | "appearance" | "colour" | "domain";

export interface ElementDef {
  id: string;
  name: string;
  type: ElementType;
  description: string;
  parent: string | null;
  /** Other elements this one exchanges with or depends on. */
  connections: string[];
  groups: PropGroup[];
  /** Transform is applied through the model's own position functions (entities move with their connections). */
  entityTransform?: boolean;
  /** The element's colour is part of the model (an entity colour), not a display tint. */
  domainColour?: boolean;
}

const T: PropGroup[] = ["structure", "transform", "appearance"];

export const ELEMENTS: ElementDef[] = [
  { id: "environment", name: "Environment (E2) and frame", type: "Environment", parent: null,
    description: "The physical and cultural environment that encloses Self/Us, the Relationship and Other(s). EV2 external events arrive from here.",
    connections: ["topEvent"], groups: T },
  { id: "dividers", name: "Intention · Perception · Reality", type: "Boundary", parent: "environment",
    description: "The tangents where each self meets the Relationship: Intention goes out above, Perception comes in below, set against Reality.",
    connections: ["self", "other", "relationship"], groups: T },
  { id: "inbetween", name: "The In-Between", type: "Space", parent: null,
    description: "The space, gap or distance between Self/Us and Other(s). The Relationship lives here.",
    connections: ["self", "other", "relationship"], groups: ["structure", "appearance"] },
  { id: "self", name: "Self/Us", type: "Entity", parent: null,
    description: "The anchoring, introspective entity: Essence, Vital-Base, the V's, Identity, Processor, State and Experience of Self.",
    connections: ["relationship", "connections.sr", "connections.commitment", "topEvent"], groups: ["structure", "transform", "appearance", "colour", "domain"],
    entityTransform: true, domainColour: true },
  { id: "self.glyphs", name: "Self/Us · state glyphs", type: "Indicator", parent: "self",
    description: "Ego states (P · A · C), life position, heart rhythm, allostatic load, Liberty and the Mind · Mood · Soma · Energy meters.",
    connections: [], groups: T },
  { id: "self.qi", name: "Self/Us · Wu Xing wheel", type: "Indicator", parent: "self",
    description: "Qi in the five phases (Wood, Fire, Earth, Metal, Water), with the Sheng circle and the Ke star.",
    connections: ["connections.qi"], groups: T },
  { id: "relationship", name: "Relationship", type: "Third entity", parent: null,
    description: "The third, living entity between Self/Us and Other(s), with its own vitality, memory, vital base and status.",
    connections: ["self", "other", "connections.sr", "relationship.sensed"], groups: ["structure", "transform", "appearance"], entityTransform: true },
  { id: "relationship.sensed", name: "The Relationship as sensed", type: "Indicator", parent: "relationship",
    description: "One ghost per person: the Relationship as each of them senses it, through their own doors.",
    connections: ["self", "other"], groups: ["structure", "appearance"] },
  { id: "relationship.symphysis", name: "Symphysis", type: "Indicator", parent: "relationship",
    description: "Connected autonomy: the growing-together that keeps each self distinct.",
    connections: ["self", "other"], groups: ["structure", "appearance"] },
  { id: "other", name: "Other(s)", type: "Entity", parent: null,
    description: "The external entity in relational orbit: partner, family, colleague or community.",
    connections: ["relationship", "connections.sr", "connections.commitment", "topEvent"], groups: ["structure", "transform", "appearance", "colour", "domain"],
    entityTransform: true, domainColour: true },
  { id: "other.glyphs", name: "Other(s) · state glyphs", type: "Indicator", parent: "other",
    description: "Ego states, life position, heart rhythm, allostatic load, Liberty and the four meters for Other(s).",
    connections: [], groups: T },
  { id: "other.qi", name: "Other(s) · Wu Xing wheel", type: "Indicator", parent: "other",
    description: "Qi in the five phases for Other(s).",
    connections: ["connections.qi"], groups: T },
  { id: "topEvent", name: "Top Event E (EV2)", type: "Event", parent: null,
    description: "External events start here, from the Environment, and send S to Self/Us and Other(s); responses R return here.",
    connections: ["self", "other", "environment"], groups: ["structure", "appearance"] },
  { id: "connections", name: "Connections", type: "Connection set", parent: null,
    description: "Every line of exchange between the parts of the model.",
    connections: ["self", "other", "relationship"], groups: ["structure", "appearance"] },
  { id: "connections.sr", name: "S and R arcs", type: "Connection", parent: "connections",
    description: "Stimulus (S) from the Relationship's E to each Experience of Self, and Response (R) back.",
    connections: ["self", "other", "relationship"], groups: ["structure", "appearance"] },
  { id: "connections.commitment", name: "Commitment flows", type: "Connection", parent: "connections",
    description: "Deposits each side makes into the other, carried through the In-Between.",
    connections: ["self", "other"], groups: ["structure", "appearance"] },
  { id: "connections.qi", name: "Qi flow", type: "Connection", parent: "connections",
    description: "Each element's passage between the Wu Xing wheels: initiated, impacting, inviting.",
    connections: ["self.qi", "other.qi"], groups: ["structure", "appearance"] },
  { id: "connections.events", name: "Event paths", type: "Connection", parent: "connections",
    description: "The visible path of each EV1 and EV2 event as it travels and lands.",
    connections: ["topEvent", "relationship"], groups: ["structure", "appearance"] },
  { id: "cmatrix", name: "Reciprocal Relational Elements", type: "Element catalogue", parent: null,
    description: "The C-Matrix: 30 reciprocal elements; odd numbers are policies (Intention out), even numbers outcomes (Perception in).",
    connections: ["self", "other"], groups: T },
  { id: "hungers", name: "Hungers", type: "Element catalogue", parent: null,
    description: "The 17 Social, Biological and Psychological Hungers.",
    connections: ["self", "other"], groups: T },
  { id: "discomfort", name: "Discomfort Responses", type: "Element catalogue", parent: null,
    description: "The 9 Social, Biological and Psychological Discomfort Responses, answered at each D node.",
    connections: ["self", "other"], groups: T },
];

export const ELEMENT_BY_ID: Record<string, ElementDef> = Object.fromEntries(ELEMENTS.map((e) => [e.id, e]));
export const childrenOf = (id: string | null): ElementDef[] => ELEMENTS.filter((e) => e.parent === id);
export const ancestorsOf = (id: string): string[] => {
  const out: string[] = [];
  let p = ELEMENT_BY_ID[id] ? ELEMENT_BY_ID[id].parent : null;
  while (p) { out.push(p); p = ELEMENT_BY_ID[p] ? ELEMENT_BY_ID[p].parent : null; }
  return out;
};
export const descendantsOf = (id: string): string[] => childrenOf(id).flatMap((c) => [c.id, ...descendantsOf(c.id)]);
