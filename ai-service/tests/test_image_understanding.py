"""Unit tests for Phase 10 AI Image Understanding (OCR + Visual Description + Error Handling)."""

from __future__ import annotations

import io
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from PIL import Image, ImageDraw

AI_SERVICE_ROOT = Path(__file__).resolve().parents[1]
if str(AI_SERVICE_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_SERVICE_ROOT))

from app.services.chunker import chunk_sections
from app.services.extractor import ExtractionError, extract_document_sections


def _make_png_bytes(color: tuple[int, int, int] = (245, 245, 245), text: str | None = None) -> bytes:
    img = Image.new("RGB", (320, 180), color=color)
    if text:
        draw = ImageDraw.Draw(img)
        draw.text((20, 70), text, fill=(20, 20, 20))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _mock_vision_response(payload: dict) -> MagicMock:
    resp = MagicMock()
    resp.text = json.dumps(payload)
    return resp


class TestImageUnderstanding(unittest.TestCase):
    def test_1_family_and_travel_photo_without_text(self) -> None:
        png = _make_png_bytes((200, 220, 240))
        client = MagicMock()
        client.models.generate_content.return_value = _mock_vision_response(
            {
                "category": "travel",
                "ocr_text": None,
                "visual_description": "Several people standing together on a sandy beach near ocean waves at sunset.",
                "objects_and_subjects": ["people", "sandy beach", "ocean waves"],
                "topics": ["beach", "travel", "sunset"],
                "has_useful_content": True,
            }
        )
        with (
            patch("app.services.extractor.settings.gemini_api_key", "test-key"),
            patch("app.services.extractor.get_gemini_client", return_value=client),
        ):
            sections = extract_document_sections(png, file_name="beach.png", mime_type="image/png")

        self.assertEqual(len(sections), 1)
        self.assertEqual(sections[0].location_ref, "Image Analysis")
        self.assertIn("Category: travel", sections[0].content)
        self.assertIn("Visual Description:", sections[0].content)
        self.assertIn("Visible Objects & Subjects:", sections[0].content)
        self.assertIn("Topics:", sections[0].content)
        self.assertIn("sandy beach", sections[0].content)

        chunks = chunk_sections(sections, file_name="beach.png")
        self.assertEqual(len(chunks), 1)
        self.assertEqual(chunks[0].location_ref, "Image Analysis")

    def test_2_screenshot_ocr_only(self) -> None:
        png = _make_png_bytes(text="public class Main { }")
        client = MagicMock()
        client.models.generate_content.return_value = _mock_vision_response(
            {
                "ocr_text": "public class Main { System.out.println(\"Java\"); }",
                "visual_description": None,
                "has_useful_content": True,
            }
        )
        with (
            patch("app.services.extractor.settings.gemini_api_key", "test-key"),
            patch("app.services.extractor.get_gemini_client", return_value=client),
        ):
            sections = extract_document_sections(png, file_name="java_screen.jpg", mime_type="image/jpeg")

        self.assertIn("Extracted Text (OCR):", sections[0].content)
        self.assertIn("Java", sections[0].content)

    def test_3_mixed_text_and_visual_content(self) -> None:
        png = _make_png_bytes(text="STOP")
        client = MagicMock()
        client.models.generate_content.return_value = _mock_vision_response(
            {
                "ocr_text": "STOP",
                "visual_description": "A red octagonal street sign on a city street corner.",
                "has_useful_content": True,
            }
        )
        with (
            patch("app.services.extractor.settings.gemini_api_key", "test-key"),
            patch("app.services.extractor.get_gemini_client", return_value=client),
        ):
            sections = extract_document_sections(png, file_name="sign.webp", mime_type="image/webp")

        self.assertIn("Visual Description:", sections[0].content)
        self.assertIn("Extracted Text (OCR):", sections[0].content)
        self.assertIn("STOP", sections[0].content)

    def test_4_blank_image_without_useful_content_graceful(self) -> None:
        png = _make_png_bytes((255, 255, 255))
        client = MagicMock()
        client.models.generate_content.return_value = _mock_vision_response(
            {
                "ocr_text": None,
                "visual_description": None,
                "has_useful_content": False,
            }
        )
        with (
            patch("app.services.extractor.settings.gemini_api_key", "test-key"),
            patch("app.services.extractor.get_gemini_client", return_value=client),
        ):
            sections = extract_document_sections(png, file_name="blank.png", mime_type="image/png")

        self.assertEqual(len(sections), 1)
        self.assertIn("No readable text or recognizable visual details", sections[0].content)

    def test_5_corrupted_image_and_missing_key_and_api_error(self) -> None:
        with self.assertRaises(ExtractionError) as ctx:
            extract_document_sections(b"not-an-image", file_name="broken.png", mime_type="image/png")
        self.assertIn("Invalid or corrupted", str(ctx.exception))

        png = _make_png_bytes()
        with patch("app.services.extractor.settings.gemini_api_key", ""):
            with self.assertRaises(ExtractionError) as ctx2:
                extract_document_sections(png, file_name="photo.jpg", mime_type="image/jpeg")
            self.assertIn("GEMINI_API_KEY", str(ctx2.exception))

        bad_client = MagicMock()
        bad_client.models.generate_content.side_effect = RuntimeError("401 API_KEY_INVALID: secret-123")
        with (
            patch("app.services.extractor.settings.gemini_api_key", "test-key"),
            patch("app.services.extractor.get_gemini_client", return_value=bad_client),
        ):
            with self.assertRaises(ExtractionError) as ctx3:
                extract_document_sections(png, file_name="photo.jpg", mime_type="image/jpeg")
            self.assertNotIn("secret-123", str(ctx3.exception))


if __name__ == "__main__":
    unittest.main()
