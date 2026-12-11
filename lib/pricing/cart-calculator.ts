/**
 * Deterministic cart & privilege-coupon pricing calculator for Lux.raw.
 * Operates in integer cents internally to prevent floating-point rounding drift.
 */

export type DiscountType = "PERCENTAGE" | "FIXED";

export interface CartLineInput {
  productId: string;
  unitPrice: number;
  quantity: number;
}

export interface PrivilegeCouponRule {
  code: string;
  discountType: DiscountType;
  discountValue: number;
  minOrderValue?: number;
  maxDiscount?: number | null;
  isActive?: boolean;
  expiresAt?: Date | string | null;
}

export interface CartCalculationOptions {
  coupon?: PrivilegeCouponRule | null;
  taxRate?: number;
  shippingFee?: number;
  freeShippingThreshold?: number;
  now?: Date;
}

export interface CouponValidationResult {
  valid: boolean;
  discountAmount: number;
  reason?: string;
}

export interface CartSummary {
  itemCount: number;
  subtotal: number;
  discount: number;
  shippingFee: number;
  tax: number;
  total: number;
  appliedCouponCode: string | null;
}

/** Round a monetary value to 2 decimal places using integer cent math. */
export function roundCurrency(amount: number): number {
  if (!Number.isFinite(amount)) {
    throw new RangeError("Monetary amount must be a finite number");
  }
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

/** Convert a major-unit dollar/euro amount to integer cents. */
export function toCents(amount: number): number {
  return Math.round(roundCurrency(amount) * 100);
}

/** Convert integer cents back to major currency units. */
export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

/** Compute the validated line total for a single cart entry. */
export function computeLineTotal(unitPrice: number, quantity: number): number {
  if (!Number.isFinite(unitPrice) || unitPrice < 0) {
    throw new RangeError("Unit price must be a non-negative finite number");
  }
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new RangeError("Quantity must be a non-negative integer");
  }
  return fromCents(toCents(unitPrice) * quantity);
}

/** Validate a privilege coupon against a cart subtotal and compute its discount. */
export function validatePrivilegeCoupon(
  coupon: PrivilegeCouponRule,
  subtotal: number,
  now: Date = new Date()
): CouponValidationResult {
  if (coupon.isActive === false) {
    return { valid: false, discountAmount: 0, reason: "Privilege code is inactive" };
  }

  if (coupon.expiresAt) {
    const expiry = coupon.expiresAt instanceof Date ? coupon.expiresAt : new Date(coupon.expiresAt);
    if (Number.isNaN(expiry.getTime()) || expiry.getTime() < now.getTime()) {
      return { valid: false, discountAmount: 0, reason: "Privilege code has expired" };
    }
  }

  const minOrder = coupon.minOrderValue ?? 0;
  if (subtotal < minOrder) {
    return {
      valid: false,
      discountAmount: 0,
      reason: `Minimum acquisition of ${roundCurrency(minOrder)} required`,
    };
  }

  const subtotalCents = toCents(subtotal);
  let discountCents = 0;

  if (coupon.discountType === "PERCENTAGE") {
    const clampedPct = Math.max(0, Math.min(100, coupon.discountValue));
    discountCents = Math.round((subtotalCents * clampedPct) / 100);
    if (coupon.maxDiscount != null && coupon.maxDiscount > 0) {
      discountCents = Math.min(discountCents, toCents(coupon.maxDiscount));
    }
  } else {
    discountCents = Math.max(0, Math.min(toCents(coupon.discountValue), subtotalCents));
  }

  return {
    valid: true,
    discountAmount: fromCents(discountCents),
  };
}

/** Compute full cart totals (subtotal, discount, shipping, tax, total). */
export function calculateCartSummary(
  items: CartLineInput[],
  options: CartCalculationOptions = {}
): CartSummary {
  const {
    coupon = null,
    taxRate = 0,
    shippingFee = 0,
    freeShippingThreshold,
    now = new Date(),
  } = options;

  if (taxRate < 0 || taxRate > 1) {
    throw new RangeError("taxRate must be between 0 and 1");
  }
  if (shippingFee < 0) {
    throw new RangeError("shippingFee must be non-negative");
  }

  let itemCount = 0;
  let subtotalCents = 0;

  for (const item of items) {
    const lineTotal = computeLineTotal(item.unitPrice, item.quantity);
    itemCount += item.quantity;
    subtotalCents += toCents(lineTotal);
  }

  const subtotal = fromCents(subtotalCents);

  let discount = 0;
  let appliedCouponCode: string | null = null;
  if (coupon && subtotalCents > 0) {
    const validation = validatePrivilegeCoupon(coupon, subtotal, now);
    if (validation.valid) {
      discount = validation.discountAmount;
      appliedCouponCode = coupon.code.toUpperCase().trim();
    }
  }

  const discountedCents = Math.max(0, subtotalCents - toCents(discount));
  const qualifiesForFreeShipping =
    itemCount === 0 ||
    (freeShippingThreshold !== undefined && subtotal >= freeShippingThreshold);
  const appliedShippingCents = qualifiesForFreeShipping ? 0 : toCents(shippingFee);
  const taxCents = Math.round(discountedCents * taxRate);
  const totalCents = discountedCents + appliedShippingCents + taxCents;

  return {
    itemCount,
    subtotal,
    discount,
    shippingFee: fromCents(appliedShippingCents),
    tax: fromCents(taxCents),
    total: fromCents(totalCents),
    appliedCouponCode,
  };
}
