import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { MetaTags } from "../meta-tags";

afterEach(() => {
  cleanup();
  document.head.querySelectorAll('link[rel="canonical"], meta[property^="og:"], meta[name^="twitter:"], meta[name="robots"]').forEach((node) => node.remove());
});

describe("MetaTags canonical URLs", () => {
  it("removes search parameters and fragments from the default canonical", async () => {
    window.history.replaceState({}, "", "/products?category=filters#results");
    render(<MetaTags title="المتجر" />);

    await waitFor(() => {
      expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute("href", "https://www.aquavoiq.com/products");
      expect(document.querySelector('meta[property="og:url"]')).toHaveAttribute("content", "https://www.aquavoiq.com/products");
    });
  });

  it("keeps a 404 noindex, follow without canonical or social metadata after hydration", async () => {
    document.head.insertAdjacentHTML("beforeend", '<link rel="canonical" href="https://www.aquavoiq.com/unknown"><meta property="og:url" content="https://www.aquavoiq.com/unknown"><meta name="twitter:title" content="Unknown">');
    render(<MetaTags title="الصفحة غير موجودة | AQUAVO" noIndex notFound />);

    await waitFor(() => {
      expect(document.title).toBe("الصفحة غير موجودة | AQUAVO");
      expect(document.querySelector('meta[name="robots"]')).toHaveAttribute("content", "noindex, follow");
      expect(document.querySelector('link[rel="canonical"]')).toBeNull();
      expect(document.querySelector('meta[property^="og:"]')).toBeNull();
      expect(document.querySelector('meta[name^="twitter:"]')).toBeNull();
    });
  });
});

describe("product social image metadata", () => {
  const raw = "https://res.cloudinary.com/dyczh8ogv/image/upload/v1792621511/aquavo/products/background-removed-20261022/houyi-activated-carbon.png";
  const social = "https://res.cloudinary.com/dyczh8ogv/image/upload/c_pad,w_1200,h_630,b_white/f_jpg,q_80/v1792621511/aquavo/products/background-removed-20261022/houyi-activated-carbon.png";

  it("keeps the lightweight social image and its real dimensions after hydration", async () => {
    window.history.replaceState({}, "", "/products/houyi-activated-carbon");
    render(<MetaTags title="كربون نشط" type="product" image={raw} />);

    await waitFor(() => {
      expect(document.querySelector('meta[property="og:image"]')).toHaveAttribute("content", social);
      expect(document.querySelector('meta[name="twitter:image"]')).toHaveAttribute("content", social);
      expect(document.querySelector('meta[property="og:image:secure_url"]')).toHaveAttribute("content", social);
      expect(document.querySelector('meta[property="og:image:type"]')).toHaveAttribute("content", "image/jpeg");
      expect(document.querySelector('meta[property="og:image:width"]')).toHaveAttribute("content", "1200");
      expect(document.querySelector('meta[property="og:image:height"]')).toHaveAttribute("content", "630");
      expect(document.querySelectorAll('meta[property="og:image"]')).toHaveLength(1);
    });
  });

  it("clears transformed-image properties on a local image and clears all social metadata on a 404", async () => {
    window.history.replaceState({}, "", "/products/houyi-activated-carbon");
    const { rerender } = render(<MetaTags title="كربون نشط" type="product" image={raw} />);
    const local = "https://www.aquavoiq.com/images/products/local.jpg";
    rerender(<MetaTags title="منتج محلي" type="product" image={local} />);

    await waitFor(() => {
      expect(document.querySelector('meta[property="og:image"]')).toHaveAttribute("content", local);
      expect(document.querySelector('meta[name="twitter:image"]')).toHaveAttribute("content", local);
      for (const property of ["secure_url", "type", "width", "height"]) {
        expect(document.querySelector(`meta[property="og:image:${property}"]`)).toBeNull();
      }
    });

    rerender(<MetaTags title="الصفحة غير موجودة" noIndex notFound />);
    await waitFor(() => {
      expect(document.querySelector('meta[property^="og:"]')).toBeNull();
      expect(document.querySelector('meta[name^="twitter:"]')).toBeNull();
    });
  });

  it("does not apply the product social card to an article", async () => {
    window.history.replaceState({}, "", "/blog/carbon");
    render(<MetaTags title="دليل الكربون" type="article" image={raw} />);

    await waitFor(() => {
      expect(document.querySelector('meta[property="og:image"]')).toHaveAttribute("content", raw);
      expect(document.querySelector('meta[name="twitter:image"]')).toHaveAttribute("content", raw);
      expect(document.querySelector('meta[property="og:image:width"]')).toBeNull();
    });
  });
});
