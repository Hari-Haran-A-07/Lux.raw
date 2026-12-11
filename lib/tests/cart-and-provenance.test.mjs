import test from "node:test";
import assert from "node:assert/strict";

import {
  roundCurrency,
  computeLineTotal,
  validatePrivilegeCoupon,
  calculateCartSummary,
} from "../pricing/cart-calculator.ts";
import { generateCertificate, verifyCertificate } from "../provenance.ts";
import {
  formatCurrency,
  convertCurrency,
  getCurrencyDecimalPlaces,
} from "../currency-formatter.ts";

test("Cart Pricing Calculator", async (t) => {
  await t.test("avoids floating-point cent drift on decimal line items", () => {
    assert.equal(roundCurrency(0.1 + 0.2), 0.3);
    assert.equal(computeLineTotal(19.99, 3), 59.97);
  });

  await t.test("rejects negative prices and non-integer quantities", () => {
    assert.throws(() => computeLineTotal(-10, 1), RangeError);
    assert.throws(() => computeLineTotal(100, 1.5), RangeError);
  });

  await t.test("validates percentage coupons with maxDiscount cap", () => {
    const res = validatePrivilegeCoupon(
      {
        code: "RAWVIP20",
        discountType: "PERCENTAGE",
        discountValue: 20,
        minOrderValue: 500,
        maxDiscount: 300,
        isActive: true,
      },
      2500
    );

    assert.equal(res.valid, true);
    assert.equal(res.discountAmount, 300);
  });

  await t.test("rejects inactive, expired, and under-minimum coupons", () => {
    const fixedNow = new Date("2026-12-11T00:00:00Z");

    const inactive = validatePrivilegeCoupon(
      { code: "OLD10", discountType: "PERCENTAGE", discountValue: 10, isActive: false },
      1000,
      fixedNow
    );
    assert.equal(inactive.valid, false);

    const expired = validatePrivilegeCoupon(
      {
        code: "PAST20",
        discountType: "FIXED",
        discountValue: 100,
        expiresAt: "2026-11-01T00:00:00Z",
      },
      1000,
      fixedNow
    );
    assert.equal(expired.valid, false);

    const underMin = validatePrivilegeCoupon(
      {
        code: "MAISON500",
        discountType: "FIXED",
        discountValue: 100,
        minOrderValue: 1500,
      },
      900,
      fixedNow
    );
    assert.equal(underMin.valid, false);
  });

  await t.test("computes complete cart summary with shipping threshold and tax", () => {
    const summaryBelowThreshold = calculateCartSummary(
      [{ productId: "coat-1", unitPrice: 800, quantity: 1 }],
      {
        coupon: {
          code: " welcome100 ",
          discountType: "FIXED",
          discountValue: 100,
          isActive: true,
        },
        shippingFee: 45,
        freeShippingThreshold: 1000,
        taxRate: 0.1,
      }
    );

    assert.equal(summaryBelowThreshold.itemCount, 1);
    assert.equal(summaryBelowThreshold.subtotal, 800);
    assert.equal(summaryBelowThreshold.discount, 100);
    assert.equal(summaryBelowThreshold.shippingFee, 45);
    assert.equal(summaryBelowThreshold.tax, 70);
    assert.equal(summaryBelowThreshold.total, 815);
    assert.equal(summaryBelowThreshold.appliedCouponCode, "WELCOME100");

    const summaryFreeShipping = calculateCartSummary(
      [{ productId: "coat-1", unitPrice: 1200, quantity: 1 }],
      {
        shippingFee: 45,
        freeShippingThreshold: 1000,
      }
    );
    assert.equal(summaryFreeShipping.shippingFee, 0);
    assert.equal(summaryFreeShipping.total, 1200);
  });
});

test("Cryptographic Provenance Engine", async (t) => {
  await t.test("generates and verifies authentic certificate", () => {
    const cert = generateCertificate({
      sku: "LUX-MONOLITH-001",
      editionNumber: 1,
      totalEditions: 25,
      artisanMasterId: "ARTISAN-PARIS-07",
      atelierLocation: "Place Vendome",
      materialOrigin: "Tuscan Calfskin",
    });

    assert.match(cert.certificateId, /^LUX-CERT-[A-F0-9]{8}$/);
    assert.equal(verifyCertificate(cert), true);
  });

  await t.test("rejects tampered edition number or verification hash", () => {
    const cert = generateCertificate({
      sku: "LUX-SILK-009",
      editionNumber: 3,
      totalEditions: 10,
      artisanMasterId: "ARTISAN-LYON-03",
      atelierLocation: "Lyon Atelier",
      materialOrigin: "Mulberry Silk",
    });

    assert.equal(verifyCertificate({ ...cert, editionNumber: 2 }), false);
    assert.equal(verifyCertificate({ ...cert, verificationHash: "0000000000000000" }), false);
  });
});

test("Multi-Currency Formatter", async (t) => {
  await t.test("formats USD and JPY with expected decimal rules", () => {
    assert.equal(formatCurrency(1250.5, "USD", "en-US"), "$1,250.50");
    assert.equal(formatCurrency(99000, "JPY", "ja-JP"), "￥99,000");
    assert.equal(getCurrencyDecimalPlaces("JPY"), 0);
    assert.equal(getCurrencyDecimalPlaces("EUR"), 2);
  });

  await t.test("converts between currencies using exchange rate map", () => {
    const rates = { USD: 1.0, EUR: 0.92, GBP: 0.79 };
    assert.equal(convertCurrency(100, "USD", "EUR", rates), 92);
    assert.equal(convertCurrency(100, "EUR", "EUR", rates), 100);
  });
});
