// @ts-check

/**
 * @typedef {import("../generated/api").CartTransformRunInput} CartTransformRunInput
 * @typedef {import("../generated/api").CartTransformRunResult} CartTransformRunResult
 */

/**
 * @type {CartTransformRunResult}
 */
const NO_CHANGES = {
  operations: [],
};

/**
 * @param {CartTransformRunInput} input
 * @returns {CartTransformRunResult}
 */


export function cartTransformRun(input) {
  const lineItems = input.cart.lines;
  const metafieldObj = input.cartTransform?.metafield?.jsonValue;
  const metafieldItems = metafieldObj?.transform || [];

  const targetCartLineItem = lineItems.find(
    (item) =>
      item.merchandise.__typename === "ProductVariant" &&
      metafieldItems.some((m) => m.id === item.merchandise.id),
  );

  if (!targetCartLineItem || metafieldItems.length < 2) {
    console.log("Executed inner")
    return { operations: [] };
  }

  return {
    operations: [
      {
        lineExpand: { 
          cartLineId: targetCartLineItem.id,
          expandedCartItems: [
            {
              merchandiseId: targetCartLineItem.merchandise.id,
              quantity: targetCartLineItem.quantity, 
            },
            {
              merchandiseId: metafieldItems[1].id,
              quantity: targetCartLineItem.quantity,
            },
          ],
        },
      },
    ],
  };
}
