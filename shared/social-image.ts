export interface ProductSocialImage {
  url: string;
  type?: "image/jpeg";
  width?: number;
  height?: number;
}

const SOCIAL_TRANSFORM = ["c_pad,w_1200,h_630,b_white", "f_jpg,q_80"] as const;

// Only simple, recognized delivery transforms are safe to extend here. Named,
// conditional, signed or otherwise ambiguous URLs retain their original form.
const SIMPLE_TRANSFORM = /^(?:a|b|c|dpr|e|f|fl|g|h|q|r|w|x|y|z)_[a-zA-Z0-9.:!_-]+$/;

/**
 * A small, opaque social card derived from the same product photograph.
 *
 * This URL belongs only in social metadata. The original remains the source
 * for the visible gallery, Product schema and responsive LCP preload.
 * Unsupported URLs retain no guessed MIME type or pixel dimensions.
 */
export function buildProductSocialImage(input: string): ProductSocialImage {
  const unchanged: ProductSocialImage = { url: input };
  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    return unchanged;
  }

  if (
    input !== input.trim() ||
    parsed.protocol !== "https:" ||
    parsed.hostname !== "res.cloudinary.com" ||
    parsed.port || parsed.username || parsed.password ||
    // A query may be an access token or a signed delivery parameter. Do not
    // rewrite it or assume that an otherwise-valid derivative is authorized.
    parsed.search || parsed.hash
  ) return unchanged;

  const path = parsed.pathname.match(/^\/[a-zA-Z0-9_-]+\/image\/upload\/(.+)$/);
  if (!path) return unchanged;
  const parts = path[1].split("/");
  const versionIndex = parts.findIndex((part) => /^v\d+$/.test(part));
  if (versionIndex < 0 || versionIndex === parts.length - 1 || parts.some((part) => !part)) {
    return unchanged;
  }

  const transforms = parts.slice(0, versionIndex);
  if (!transforms.every((part) => part.split(",").every((token) => SIMPLE_TRANSFORM.test(token)))) {
    return unchanged;
  }

  // The final component must enforce JPEG after any existing f_auto/f_webp,
  // and the padding must come after existing size transforms. Prepending the
  // card transform could let a later source transform undo its guarantees.
  const alreadySocial = transforms.slice(-2).join("/") === SOCIAL_TRANSFORM.join("/");
  if (!alreadySocial) {
    const prefix = parsed.pathname.slice(0, -path[1].length);
    parsed.pathname = `${prefix}${[
      ...transforms,
      ...SOCIAL_TRANSFORM,
      ...parts.slice(versionIndex),
    ].join("/")}`;
  }

  return {
    url: alreadySocial ? input : parsed.href,
    type: "image/jpeg",
    width: 1200,
    height: 630,
  };
}
