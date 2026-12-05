import { describe, expect, it } from "vitest";
import { buildProductSocialImage } from "../../shared/social-image";

const SOURCE = "https://res.cloudinary.com/dyczh8ogv/image/upload/v1792621511/aquavo/products/background-removed-20261022/houyi-activated-carbon.png";
const SOCIAL = "https://res.cloudinary.com/dyczh8ogv/image/upload/c_pad,w_1200,h_630,b_white/f_jpg,q_80/v1792621511/aquavo/products/background-removed-20261022/houyi-activated-carbon.png";

describe("product social image delivery", () => {
  it("derives a bounded opaque JPEG from the actual carbon image without changing its asset identity", () => {
    expect(buildProductSocialImage(SOURCE)).toEqual({
      url: SOCIAL,
      type: "image/jpeg",
      width: 1200,
      height: 630,
    });
  });

  it("applies final card sizing and format after an existing delivery transform", () => {
    const input = SOURCE.replace("/upload/", "/upload/f_auto,q_auto:best,w_800,h_800,c_limit/");
    const expected = SOCIAL.replace("/upload/", "/upload/f_auto,q_auto:best,w_800,h_800,c_limit/");
    expect(buildProductSocialImage(input).url).toBe(expected);
  });

  it("is idempotent so server and client cannot stack the same transform", () => {
    const first = buildProductSocialImage(SOURCE);
    expect(buildProductSocialImage(first.url)).toEqual(first);
    const priorTransform = SOURCE.replace("/upload/", "/upload/f_webp,q_90/w_800,c_limit/");
    const derived = buildProductSocialImage(priorTransform);
    expect(buildProductSocialImage(derived.url)).toEqual(derived);
  });

  it("preserves an encoded public ID and its version", () => {
    const input = "https://res.cloudinary.com/aquavo/image/upload/v23/products/filter%20blue%2Bwhite.png";
    expect(buildProductSocialImage(input).url).toBe(
      "https://res.cloudinary.com/aquavo/image/upload/c_pad,w_1200,h_630,b_white/f_jpg,q_80/v23/products/filter%20blue%2Bwhite.png",
    );
  });

  it.each([
    "/images/products/filter.webp",
    "https://www.aquavoiq.com/brand/aquavo-v2-horizontal.png",
    "https://images.example.com/products/filter.png",
    "https://res.cloudinary.com.example.com/aquavo/image/upload/v1/filter.png",
    "https://example.com/res.cloudinary.com/aquavo/image/upload/v1/filter.png",
    "http://res.cloudinary.com/aquavo/image/upload/v1/filter.png",
    "https://res.cloudinary.com/aquavo/video/upload/v1/filter.png",
    "https://res.cloudinary.com/aquavo/image/authenticated/v1/filter.png",
    "https://res.cloudinary.com/aquavo/image/fetch/v1/filter.png",
    "not a URL",
    "",
  ])("leaves unsupported delivery URL unchanged without claiming JPEG dimensions: %s", (input) => {
    expect(buildProductSocialImage(input)).toEqual({ url: input });
  });

  it.each([
    "https://res.cloudinary.com/aquavo/image/upload/s--signature--/v1/filter.png",
    "https://res.cloudinary.com/aquavo/image/upload/v1/filter.png?__cld_token__=signature",
    "https://res.cloudinary.com/aquavo/image/upload/v1/filter.png?auth_token=signature",
    "https://res.cloudinary.com/aquavo/image/upload/v1/filter.png?custom=unknown",
    "https://res.cloudinary.com:8443/aquavo/image/upload/v1/filter.png",
    "https://res.cloudinary.com/aquavo/image/upload/products/filter.png",
    "https://res.cloudinary.com/aquavo/image/upload/t_custom/v1/filter.png",
    "https://res.cloudinary.com/aquavo/image/upload/products/v1/filter.png",
    "https://res.cloudinary.com/aquavo/image/upload/if_w_gt_100/v1/filter.png",
    "https://res.cloudinary.com/aquavo/image/upload/v1/",
    "https://res.cloudinary.com/aquavo/image/upload/v1/filter.png#fragment",
  ])("does not rewrite signed, tokenized or ambiguous delivery URLs: %s", (input) => {
    expect(buildProductSocialImage(input)).toEqual({ url: input });
  });

  it("does not rewrite a URL with user information", () => {
    // Construct synthetic user information without storing a credential URL.
    const input = new URL(SOURCE);
    input.username = "fixture-user";
    input.password = "not-a-real-password";
    expect(buildProductSocialImage(input.href)).toEqual({ url: input.href });
  });
});
