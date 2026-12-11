"""
AI Haute Couture Stylist - Ensemble Matching, Color Harmony & Trend Engine Unit Tests
"""
import os
import sys
import unittest

SERVICE_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if SERVICE_ROOT not in sys.path:
    sys.path.insert(0, SERVICE_ROOT)

from stylist_ai import HauteCoutureStylist
from color_harmony import (
    LUXURY_PALETTES,
    calculate_contrast_ratio,
    evaluate_ensemble_harmony,
    hex_to_rgb,
)
from trend_forecaster import TrendForecaster


class TestHauteCoutureStylist(unittest.TestCase):
    def setUp(self):
        self.stylist = HauteCoutureStylist()

    def test_curate_capsule_returns_up_to_four_pieces_and_valid_total(self):
        result = self.stylist.curate_capsule(
            aesthetic="Architectural Brutalist",
            occasion="Evening Gala",
            budget_range="Luxury",
            climate="Winter",
        )
        ensemble = result["recommended_ensemble"]
        self.assertEqual(len(ensemble), 4)
        self.assertEqual(
            result["total_investment_usd"],
            sum(piece["price"] for piece in ensemble),
        )
        self.assertIn("Architectural Brutalist", result["editorial_critique"])
        self.assertGreater(result["ai_confidence_index"], 0.95)

    def test_brutalist_winter_prioritizes_outerwear_and_knitwear(self):
        result = self.stylist.curate_capsule(
            aesthetic="Minimalist Brutalist",
            occasion="Gallery Opening",
            budget_range="High",
            climate="Winter",
        )
        categories = [piece["category"] for piece in result["recommended_ensemble"]]
        self.assertIn("Outerwear", categories)


class TestColorHarmony(unittest.TestCase):
    def test_hex_to_rgb_and_contrast_ratio(self):
        self.assertEqual(hex_to_rgb("#000000"), (0, 0, 0))
        self.assertEqual(hex_to_rgb("FFFFFF"), (255, 255, 255))
        contrast = calculate_contrast_ratio("#000000", "#FFFFFF")
        self.assertEqual(contrast, 21.0)

    def test_evaluate_ensemble_harmony_modes(self):
        empty_eval = evaluate_ensemble_harmony([])
        self.assertEqual(empty_eval["curated_mood"], "Minimalist Pure")

        mono_eval = evaluate_ensemble_harmony(["#111111"])
        self.assertEqual(mono_eval["curated_mood"], "Monochromatic Solitude")

        high_contrast = evaluate_ensemble_harmony(["#000000", "#FFFFFF"])
        self.assertEqual(high_contrast["curated_mood"], "Architectural High Contrast")
        self.assertEqual(high_contrast["recommended_finishing_metal"], "24k Yellow Gold")

        tonal = evaluate_ensemble_harmony(LUXURY_PALETTES["OBSIDIAN_MONOLITH"][1:3])
        self.assertEqual(tonal["curated_mood"], "Tone-on-Tone Haute Elegance")

        nuanced = evaluate_ensemble_harmony(LUXURY_PALETTES["OBSIDIAN_MONOLITH"][:2])
        self.assertEqual(nuanced["curated_mood"], "Nuanced Editorial Balance")
        self.assertEqual(nuanced["recommended_finishing_metal"], "Palladium Silver")


class TestTrendForecaster(unittest.TestCase):
    def test_predict_macro_trends_structure(self):
        forecaster = TrendForecaster()
        report = forecaster.predict_macro_trends()
        self.assertGreaterEqual(len(report["macro_trends"]), 3)
        self.assertTrue(report["generated_at"].endswith("Z"))
        trend_names = [t["trend_name"] for t in report["macro_trends"]]
        self.assertIn("Monumental Brutalism", trend_names)


if __name__ == "__main__":
    unittest.main()
