import { sql } from "drizzle-orm";
import { products } from "../../shared/schema.js";

// Older catalog snapshots predate the visibility flag. A row is hidden only
// when its owner explicitly disabled it, as in the checkout snapshot reader.
export const storefrontVisible = sql`COALESCE((to_jsonb("products")->>'is_storefront_visible')::boolean, true)`;

// Match the purchase rules used by the cart when ranking a public listing before LIMIT.
export const availabilityRank = sql<boolean>`CASE WHEN ${products.hasVariants} THEN
    COALESCE(jsonb_typeof(${products.variants}) = 'array' AND jsonb_path_exists(
        ${products.variants},
        '$[*] ? (@.price.double() > 0 && @.stock.double() >= 1 &&
            @.stock.double().floor() == @.stock.double() &&
            !exists(@.isArchived ? (@ == true)) &&
            !exists(@.priceStatus ? (@ == "pending")) &&
            !exists(@.availabilityStatus ? (@ == "coming_soon")))',
        '{}', true
    ), false)
ELSE COALESCE(${products.stock} > 0 AND ${products.price} > 0, false) END`;
