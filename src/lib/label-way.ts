// The ways in which the names of the nodes are written over the drawing.
const WAYS = ["off", "plain", "pills"] as const;

export type LabelWay = (typeof WAYS)[number];

/** Of what an application gives, `plain` where that is none of them */
export const labelWayOf = (labels: unknown): LabelWay =>
  WAYS.find((way) => way === labels) ?? "plain";
