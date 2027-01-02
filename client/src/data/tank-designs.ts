/**
 * Every layout a customer can choose on /designs: 500 designs in six shapes.
 *
 * The id is the number printed under the same photo in the owner's reference file
 * (b = bonsai, g = forest), so "b107" in a customer's message is found there as
 * bonsai 107. Keep the ids: links customers already sent (/designs?p=b107-g165)
 * depend on them. Designs with statues or temple houses are left out on purpose.
 *
 * Order matters. The first six of a shape are hand-picked and open first. The rest
 * follow by variety, so near-twins sit far down, and photos that carry a shop name
 * or a phone number come last.
 *
 * Format: id:widthxheight, then g when the design is green (moss or leaves).
 * Images: client/public/images/designs/<id>.webp. The picks also have <id>-560.webp.
 */
const RAW = {
  lean:
    "b107:1100x759 b97:1100x759 b147:1100x746 b299:1100x758g b344:1100x759g b96:1100x708 b44:720x317 b120:720x382 " +
    "b136:720x556 b66:720x406 b77:720x440 b105:720x538 b106:720x533 b46:720x298 b130:720x572 b336:720x462g " +
    "b296:720x574g b162:720x537 b61:720x459 b286:720x540g b121:720x540 b59:720x411 b38:720x373 b227:720x441g " +
    "b243:573x332g b302:720x380g b43:720x558 b140:720x558 b84:720x447 b151:720x306 b88:720x370 b326:720x577g " +
    "b76:720x364 b128:720x493 b315:720x489g b86:720x379 b111:720x572 b28:720x496 b109:720x576 b73:720x394 " +
    "b352:720x450g b131:720x576 b270:720x414g b79:720x481 b146:720x425 b117:720x456 b55:720x576 b287:720x576g " +
    "b157:720x427 b40:720x567 b112:720x400 b337:720x576g b165:720x518 b34:720x573 b150:720x318 b152:720x372 " +
    "b54:720x382 b309:720x408g b216:720x576g b58:720x519 b230:720x463g b291:720x530g b169:720x470 b285:720x576g " +
    "b82:720x540 b135:720x509 b292:720x576g b172:720x449g b317:720x549g b132:720x541 b149:720x456 b346:720x543g " +
    "b288:720x576g b252:720x507g b102:720x541 b110:720x459 b236:720x527g b259:720x535g b333:720x464g b37:720x368 " +
    "b156:720x466 b42:720x344 b249:720x397g b306:720x576g b266:720x510g b70:720x453 b113:720x313 b92:720x511 " +
    "b119:720x565 b129:720x298 b100:720x556 b328:720x457g b167:720x481 b277:720x402g b115:720x576 b89:720x472 " +
    "b134:720x364 b273:720x576g b118:720x461 b343:720x524g b321:720x457g b114:720x530 b300:720x455g b57:720x323 " +
    "b95:720x404 b90:720x490 b91:720x555 b160:720x319 b250:720x462g b305:720x576g b224:720x492g b255:720x536g " +
    "b75:720x383 b320:720x576g b168:720x540 b158:720x574 b51:720x398 b185:720x539g b222:720x539g b171:720x454g " +
    "b242:720x325g b68:720x540 b1:720x540 b27:720x540 b244:720x529g b23:720x540 b30:720x490 b234:720x567g " +
    "b32:720x404 b248:540x720g b269:720x476g b104:720x489 b229:720x529g b238:720x505g b303:720x576g b31:720x539 " +
    "b209:720x490g b139:720x540 b240:720x576g b260:720x576g b297:720x551g b220:720x558g b298:614x720g b223:720x548g " +
    "b341:720x584g b308:720x577g b221:655x720g b148:720x333 b141:720x424 b20:717x464 b137:720x532 b159:720x458 " +
    "b108:720x479 b155:720x480 b85:720x338 b138:720x433 b48:720x329 b127:720x556 b29:720x391 b124:720x536 " +
    "b163:720x506 b94:720x316 b45:720x400 b166:720x435 b126:720x520 b98:720x326 b122:720x322 b143:720x399 " +
    "b161:720x482 b56:720x463",
  center:
    "b9:1100x763 b178:1100x791g b188:1100x508g b199:1100x759g b218:1100x854g b253:993x685g b69:720x410 b2:655x720 " +
    "b11:720x419 b4:720x450 b213:720x473g b335:720x540g b316:720x566g b246:720x549g b41:720x494 b116:720x285 " +
    "b17:720x439 b15:720x371 b251:720x489g b334:720x451g b8:720x530 b182:720x547g b233:720x575g b329:720x472g " +
    "b7:720x380 b12:720x418 b225:720x462g b3:720x506 b193:720x396g b10:720x435 b101:720x334 b71:720x354 " +
    "b19:720x358 b64:720x385 b67:720x382 b24:720x383 b60:720x431 b25:720x386 b63:720x390 b16:720x364 " +
    "b74:720x601 b203:720x529g b206:720x590g b173:720x394g b350:720x540g b175:480x360g b281:720x497g b272:720x691g " +
    "b226:720x466g b191:720x535g b181:720x512g b196:720x500g b294:720x480g b189:720x506g b192:655x720g b6:720x540 " +
    "b123:720x444 b13:720x398 b26:720x345 b14:720x593 b5:720x405 b231:720x354g",
  pair:
    "b195:1100x410g b125:1100x484 b219:1100x759g b80:1100x434 b310:1100x759g b345:1100x759g b144:720x441 b202:720x419g " +
    "b204:720x408g b176:720x404g b348:720x720g b210:720x440g b21:720x268 b164:720x315 b183:720x400g b78:720x372 " +
    "b170:720x294g b198:720x536g b18:720x236 b280:720x455g b33:720x285 b265:720x281g b207:720x366g b174:720x450g " +
    "b325:720x376g b103:720x504 b261:720x498g b200:720x442g b331:720x460g b93:720x397 b194:720x400g b332:720x461g " +
    "b177:720x409g b327:720x294g b211:720x345g b313:720x495g b239:720x529g b307:720x437g b324:720x519g b289:720x455g " +
    "b268:720x414g b267:720x474g b290:720x493g b180:602x720g b217:720x500g b52:720x540 b351:720x300g b301:720x395g " +
    "b133:720x330 b81:720x340 b87:720x313 b99:720x439 b179:720x417g b36:720x385 b247:720x332g b145:720x499 " +
    "b257:720x480g b53:720x433 b349:720x318g b312:720x386g b49:720x405 b83:720x460 b187:720x414g b35:720x440 " +
    "b47:720x576",
  path:
    "g165:1100x710 g128:828x559 g104:1100x748 g16:1100x623 g27:1100x619 g109:1095x1100 g107:720x459 g139:720x379 " +
    "g138:720x502 g67:720x506 g33:720x503 g65:720x401 g111:720x430 g5:720x290 g20:720x519 g34:720x562 " +
    "g124:720x363 g30:720x493 g97:720x447 g28:720x540 g154:720x362 g95:720x537 g7:720x378 g22:720x552 " +
    "g43:720x403 g168:720x493 g163:720x336 g77:720x534 g57:720x425 g140:720x268 g39:720x442 g96:720x448 " +
    "g15:720x541 g14:720x499 g174:720x336g g151:616x375 g63:720x554 g121:720x306 g142:720x576 g136:720x474 " +
    "g59:720x490 g145:720x432 g52:720x535 g125:720x366 g85:720x279 g172:720x378g g23:720x421 g150:720x406 " +
    "g132:720x306 g11:720x289 g153:720x480 g116:720x406 g54:720x430 g51:720x546 g68:720x487 g127:720x313 " +
    "g122:720x440 g101:720x378 g45:720x438 g99:720x453 g103:720x696 g24:720x593 g159:720x469 g131:720x335 " +
    "g60:720x195 g118:720x350 g90:720x552 g100:720x468 g42:720x489 g32:720x527 g155:720x303 g102:720x458 " +
    "g53:720x491 g113:720x341 g144:720x365 g29:720x449 g115:720x443 g167:720x440 g49:720x574 g166:720x392 " +
    "g133:720x325 g79:720x510 g84:720x320 g9:720x332 g80:720x500 g62:636x389 g66:720x492 g17:720x490 " +
    "g69:720x519 g126:720x517 g48:720x464 g92:720x565 g64:720x503 g93:720x431 g61:720x363 g36:720x490 " +
    "g135:720x458 g73:720x562 g26:594x306 g19:720x296 g162:720x334 g130:720x485 g175:720x392g g173:720x541g " +
    "g86:720x533 g40:720x685 g141:720x559 g83:720x577 g156:720x473 g147:720x550 g134:720x569 g38:618x720 " +
    "g31:720x495 g112:720x314 g161:720x477 g75:720x355 g4:720x328 g123:720x419 g148:720x436 g110:720x456 " +
    "g89:720x337 g78:720x461 g47:720x571 g41:720x443 g129:626x465 g149:720x338 g117:720x440 g94:720x326 " +
    "g74:720x399 g37:720x477 g158:720x450 g25:720x479 g44:720x435 g108:720x371 g13:720x313 g146:720x364 " +
    "g55:720x561 g98:720x495 g106:720x504 g35:720x338 g119:720x443 g72:720x387",
  tunnel:
    "g137:1100x518 g81:1100x754 g82:1100x675 g18:1100x575 g46:1100x958 g157:1100x786 g170:720x307g g12:720x405 " +
    "g6:720x442 g76:720x302 g3:720x360 g1:720x357 g71:720x424 g56:720x454 g70:720x313 g169:720x294 " +
    "g88:720x432 g91:720x446 g105:720x323 g164:675x395 g171:720x541g g21:720x528 g58:720x575 g114:720x315 " +
    "g8:720x255 g152:720x577 g87:720x357 g50:720x440 g120:720x353 g2:720x576",
  arch:
    "b264:1100x688g b50:1100x758 b228:1100x524g b304:981x677g b338:1100x759g b330:1100x758g b22:720x517 b142:531x338 " +
    "b323:720x576g b237:720x576g b282:720x475g b347:720x574g b212:720x576g b278:720x428g b254:720x452g b39:720x503 " +
    "b241:720x487g b232:720x497g b201:720x524g b72:720x528 b215:720x491g b245:720x518g b339:720x549g b208:720x484g " +
    "b263:720x478g b197:720x513g b154:720x463 b62:720x351 b322:720x565g b205:720x379g b284:720x502g",
} as const;

export type DesignShapeKey = keyof typeof RAW;
/** A design number such as "b107". Only ids from this file are ever accepted from outside. */
export type DesignId = `${"b" | "g"}${number}`;

export interface TankDesign {
  id: DesignId;
  width: number;
  height: number;
  green: boolean;
  /** One of the shape's six hand-picked designs, which have a large and a small image. */
  picked: boolean;
}

export interface DesignShape {
  key: DesignShapeKey;
  designs: readonly TankDesign[];
}

export const PICKED_PER_SHAPE = 6;
export const MORE_STEP = 12;
export const MAX_PICKS = 3;
export const TANK_LENGTHS = ["60", "90", "120", "long", "none"] as const;
export type TankLength = (typeof TANK_LENGTHS)[number];

function parse(raw: string): TankDesign[] {
  return raw.split(" ").map((entry, index) => {
    const [id, size] = entry.split(":");
    const [width, height] = size.split("x").map((part) => Number.parseInt(part, 10));
    return { id: id as DesignId, width, height, green: size.endsWith("g"), picked: index < PICKED_PER_SHAPE };
  });
}

export const DESIGN_SHAPES: readonly DesignShape[] = (Object.keys(RAW) as DesignShapeKey[]).map((key) => ({ key, designs: parse(RAW[key]) }));

const BY_ID = new Map<string, { design: TankDesign; shape: DesignShapeKey }>(
  DESIGN_SHAPES.flatMap((shape) => shape.designs.map((design) => [design.id, { design, shape: shape.key }] as const)),
);

export function shapeOf(id: DesignId): DesignShapeKey {
  return BY_ID.get(id)?.shape ?? DESIGN_SHAPES[0].key;
}

export function designPhoto(id: DesignId, small = false): string {
  return `/images/designs/${id}${small && BY_ID.get(id)?.design.picked ? "-560" : ""}.webp`;
}

/** Known ids only, no repeats, never more than the limit. Used for links and saved choices alike. */
export function cleanPicks(ids: readonly unknown[]): DesignId[] {
  const known = ids.filter((id): id is DesignId => typeof id === "string" && BY_ID.has(id));
  return [...new Set(known)].slice(0, MAX_PICKS);
}
