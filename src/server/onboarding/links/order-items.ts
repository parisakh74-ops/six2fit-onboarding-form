import type { DealRequestView, DealView, OrderItemView, ProductScopeMap, ScopeMapping } from "./types";

/**
 * Orders of 6tofit.com keep every bought product as a row of the Deal subform `Order_Items`. Each row that has its own form gets
 * its own link (P2), its own question set (P3) and its own Request (P4). A Deal without rows never reaches this file.
 *
 * PM decisions behind the rules: Snack = workout questions only (scope `Training`); Cellulite = the Combo form with the cellulite
 * questions; Combo + Cellulite in one order share ONE form (the main one); GluteLab has no form; cycles done = Requests of the
 * Deal that carry the row's product.
 */
const SNACK: ScopeMapping = { scope: "Training", entitlements: [] };
const CELLULITE: ScopeMapping = { scope: "Combo", entitlements: ["cellulite"] };

/** The row is active and its product has a form this server can serve. */
export const hasOwnForm = (i: OrderItemView): boolean => !i.cancelled && i.requiresForm && (i.formType === "Main" || i.formType === "Snack" || i.formType === "Cellulite");

/** Questions of one row alone. Main products use the approved product table only; an unmapped one is `null` (never guessed). */
export function mappingOfItem(item: OrderItemView, deal: DealView, products: ProductScopeMap): ScopeMapping | null {
  if (item.formType === "Snack") return SNACK;
  if (item.formType === "Cellulite") return CELLULITE;
  if (item.formType !== "Main") return null;
  return products.map({ id: item.productId, name: item.productName, productRelatedTo: relatedToOf(item, deal) });
}

/** `Product_Related_To` of the row's Request: the Deal's own text for its main product, the product's service type for the rest. */
export const relatedToOf = (item: OrderItemView, deal: DealView): string | null => (item.productId === deal.productId ? (deal.productRelatedTo ?? item.serviceType) : item.serviceType);

/** Requests that belong to a product. One without a product (made before this feature) counts for the Deal's main product. */
export const requestsOf = (productId: string, deal: DealView, requests: readonly DealRequestView[]): DealRequestView[] =>
  requests.filter((r) => (r.productId ?? deal.productId) === productId);

/** Cycles still owed for a product: bought (months x quantity over its active rows) minus Requests made. */
export function remainingCycles(productId: string, deal: DealView, items: readonly OrderItemView[], requests: readonly DealRequestView[]): number {
  const bought = items.filter((i) => i.productId === productId && hasOwnForm(i)).reduce((n, i) => n + i.durationMonths * i.quantity, 0);
  return bought - requestsOf(productId, deal, requests).length;
}

/** Product name(s) one submitted item form was for: the row's own, plus Cellulite when the main form also carried its questions. */
export function formProductName(productId: string, entitlements: readonly string[], items: readonly OrderItemView[]): string | null {
  const item = items.find((i) => i.productId === productId);
  if (!item?.productName) return null;
  const shared = item.formType === "Main" && entitlements.includes("cellulite") ? items.find((i) => i.formType === "Cellulite" && hasOwnForm(i)) : undefined;
  return shared?.productName ? `${item.productName} + ${shared.productName}` : item.productName;
}

export type ItemForm = {
  item: OrderItemView;
  mapping: ScopeMapping;
  /** Products this one form is for: the row itself, plus Cellulite when it shares the main form. */
  covers: string[];
};
export type ItemRefusal = "ITEM_NOT_FOUND" | "ITEM_CANCELLED" | "ITEM_HAS_NO_FORM" | "PRODUCT_UNMAPPED";

/**
 * Which form serves the requested product? Without a requested product: the main form, else the only form of the order.
 * A Cellulite row is served by the main form while the main row still has cycles left.
 */
export function resolveItemForm(requested: string | undefined, deal: DealView, items: readonly OrderItemView[], requests: readonly DealRequestView[], products: ProductScopeMap): ItemForm | ItemRefusal {
  const withForm = items.filter(hasOwnForm);
  const due = (i: OrderItemView) => remainingCycles(i.productId, deal, items, requests) > 0;
  const mains = withForm.filter((i) => i.formType === "Main");
  const main = mains.find((i) => i.productId === deal.productId) ?? mains[0];

  let item: OrderItemView | undefined;
  if (requested === undefined) {
    item = main ?? (new Set(withForm.map((i) => i.productId)).size === 1 ? withForm[0] : undefined);
    if (!item) return "ITEM_NOT_FOUND";
  } else {
    const rows = items.filter((i) => i.productId === requested);
    if (rows.length === 0) return "ITEM_NOT_FOUND";
    if (rows.every((i) => i.cancelled)) return "ITEM_CANCELLED";
    item = rows.find(hasOwnForm);
    if (!item) return "ITEM_HAS_NO_FORM";
  }

  if (item.formType === "Cellulite" && main && due(main)) {
    const m = mappingOfItem(main, deal, products);
    if (!m) return "PRODUCT_UNMAPPED";
    if (m.scope === "Combo") item = main;
  }
  const mapping = mappingOfItem(item, deal, products);
  if (!mapping) return "PRODUCT_UNMAPPED";
  const cellulite = item === main && mapping.scope === "Combo" ? withForm.find((i) => i.formType === "Cellulite" && due(i)) : undefined;
  if (!cellulite) return { item, mapping, covers: [item.productId] };
  return { item, mapping: { ...mapping, entitlements: [...new Set([...mapping.entitlements, ...CELLULITE.entitlements])] }, covers: [item.productId, cellulite.productId] };
}

/**
 * Re-check of an issued item link against the order (every open and submit). Cycles are deliberately NOT checked here: after the
 * submission the count goes up and the customer must still see "already submitted" instead of "not eligible".
 */
export function itemLinkStillValid(productId: string, scope: string, entitlements: readonly string[], deal: DealView, items: readonly OrderItemView[], products: ProductScopeMap): boolean {
  const item = items.find((i) => i.productId === productId && hasOwnForm(i));
  const mapping = item ? mappingOfItem(item, deal, products) : null;
  if (!item || !mapping || mapping.scope !== scope) return false;
  const key = (e: readonly string[]) => [...new Set(e)].sort().join(",");
  if (key(entitlements) === key(mapping.entitlements)) return true;
  const shared = item.formType === "Main" && mapping.scope === "Combo" && items.some((i) => i.formType === "Cellulite" && hasOwnForm(i));
  return shared && key(entitlements) === key([...mapping.entitlements, ...CELLULITE.entitlements]);
}
