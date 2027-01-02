/**
 * The short list a customer chooses from on /designs.
 *
 * Six shapes, six designs each, picked from a 519-photo reference file. The id is
 * the number printed under the same photo in that file (b = bonsai, g = forest),
 * so "b107" in a customer's message is found there as bonsai 107. Keep the ids:
 * links customers already sent (/designs?p=b107-g165) depend on them.
 *
 * Images: client/public/images/designs/<id>.webp, and <id>-560.webp for phones.
 */
export const DESIGN_SHAPES = [
  {
    key: "lean",
    designs: [
      { id: "b107", width: 1100, height: 759 },
      { id: "b97", width: 1100, height: 759 },
      { id: "b147", width: 1100, height: 746 },
      { id: "b299", width: 1100, height: 758 },
      { id: "b344", width: 1100, height: 759 },
      { id: "b96", width: 1100, height: 708 },
    ],
  },
  {
    key: "center",
    designs: [
      { id: "b9", width: 1100, height: 763 },
      { id: "b178", width: 1100, height: 791 },
      { id: "b188", width: 1100, height: 508 },
      { id: "b199", width: 1100, height: 759 },
      { id: "b218", width: 1100, height: 854 },
      { id: "b253", width: 993, height: 685 },
    ],
  },
  {
    key: "pair",
    designs: [
      { id: "b195", width: 1100, height: 410 },
      { id: "b125", width: 1100, height: 484 },
      { id: "b219", width: 1100, height: 759 },
      { id: "b80", width: 1100, height: 434 },
      { id: "b310", width: 1100, height: 759 },
      { id: "b345", width: 1100, height: 759 },
    ],
  },
  {
    key: "path",
    designs: [
      { id: "g165", width: 1100, height: 710 },
      { id: "g128", width: 828, height: 559 },
      { id: "g104", width: 1100, height: 748 },
      { id: "g16", width: 1100, height: 623 },
      { id: "g27", width: 1100, height: 619 },
      { id: "g109", width: 1095, height: 1100 },
    ],
  },
  {
    key: "tunnel",
    designs: [
      { id: "g137", width: 1100, height: 518 },
      { id: "g81", width: 1100, height: 754 },
      { id: "g82", width: 1100, height: 675 },
      { id: "g18", width: 1100, height: 575 },
      { id: "g46", width: 1100, height: 958 },
      { id: "g157", width: 1100, height: 786 },
    ],
  },
  {
    key: "arch",
    designs: [
      { id: "b264", width: 1100, height: 688 },
      { id: "b50", width: 1100, height: 758 },
      { id: "b228", width: 1100, height: 524 },
      { id: "b304", width: 981, height: 677 },
      { id: "b338", width: 1100, height: 759 },
      { id: "b330", width: 1100, height: 758 },
    ],
  },
] as const;

export type DesignShapeKey = (typeof DESIGN_SHAPES)[number]["key"];
export type DesignId = (typeof DESIGN_SHAPES)[number]["designs"][number]["id"];

export const MAX_PICKS = 3;
export const TANK_LENGTHS = ["60", "90", "120", "long", "none"] as const;
export type TankLength = (typeof TANK_LENGTHS)[number];

const SHAPE_OF = new Map<string, DesignShapeKey>(
  DESIGN_SHAPES.flatMap((shape) => shape.designs.map((design) => [design.id, shape.key] as const)),
);

export function shapeOf(id: DesignId): DesignShapeKey {
  return SHAPE_OF.get(id) as DesignShapeKey;
}

/** Known ids only, no repeats, never more than the limit. Used for links and saved choices alike. */
export function cleanPicks(ids: readonly unknown[]): DesignId[] {
  const known = ids.filter((id): id is DesignId => typeof id === "string" && SHAPE_OF.has(id));
  return [...new Set(known)].slice(0, MAX_PICKS);
}
