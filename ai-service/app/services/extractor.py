"""Document content extraction preserving structural references (page, slide, sheet)."""

from __future__ import annotations

import csv
import io
import json
import os
import re
import shutil
import subprocess
import tempfile
import time
import zipfile
from dataclasses import dataclass
from pathlib import Path

from bs4 import BeautifulSoup
from google.genai import types

from app.config import settings
from app.services.gemini_client import classify_gemini_error, get_gemini_client


class ExtractionError(Exception):
    """Raised when a file cannot be extracted cleanly."""


@dataclass
class ExtractedSection:
    content: str
    location_ref: str | None = None


def _get_extension(file_name: str) -> str:
    parts = file_name.rsplit(".", 1)
    return parts[1].lower() if len(parts) == 2 else ""


IMAGE_UNDERSTANDING_PROMPT = """Analyze this image and return strictly valid JSON with these fields:
{
  "category": "personal_photo | travel | study_diagram | screenshot | document_scan | sports | animal | vehicle | object_scene | other",
  "ocr_text": "string or null",
  "visual_description": "string or null",
  "objects_and_subjects": ["string"],
  "topics": ["string"],
  "has_useful_content": true
}

STRICT RULES:
1. If readable text is visible (documents, screenshots, diagrams, signs, labels, jerseys, slides), transcribe it accurately into "ocr_text" preserving headings and lists. Otherwise set "ocr_text" to null.
2. Provide a detailed, factual "visual_description" (2-4 sentences) describing visible scenes, objects, colors, activities, charts/diagrams, and settings.
3. Populate "objects_and_subjects" with concrete visible items (e.g., "dog", "red car", "cricket bat", "stadium", "Java class hierarchy diagram", "person").
4. Populate "topics" with relevant search topics or categories (e.g., "cricket", "sports", "beach", "travel", "Java inheritance", "object-oriented programming", "personal photo").
5. PRIVACY GUARDRAIL: NEVER identify private individuals by name, NEVER guess personal relationships (e.g., do not claim someone is a spouse, parent, or friend), and NEVER infer sensitive attributes (race, religion, politics, health, age). Describe people neutrally (e.g., "two people standing outdoors"). Do not claim a specific person's identity unless reliably established by visible text/context.
6. If the image is blank, solid color, pure noise, or has no recognizable text or visual content, set "has_useful_content" to false and all text/list fields to null/empty.
7. Do not invent details that are not clearly visible."""


def _understand_image_bytes(data: bytes, mime_type: str, context_label: str) -> str:
    """Use Gemini Vision to extract OCR text and a concise neutral visual description."""
    if not settings.gemini_configured:
        raise ExtractionError(
            f"Image understanding required for {context_label}, but GEMINI_API_KEY is not configured."
        )
    client = get_gemini_client()
    response = None
    last_safe_msg = "AI service timed out or is temporarily unavailable. Please try again shortly."

    for attempt in range(1, 3):
        try:
            response = client.models.generate_content(
                model=settings.gemini_model,
                contents=[
                    types.Part.from_bytes(data=data, mime_type=mime_type),
                    IMAGE_UNDERSTANDING_PROMPT,
                ],
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.1,
                    max_output_tokens=1500,
                ),
            )
            break
        except Exception as exc:
            safe_msg, should_retry, _status = classify_gemini_error(exc)
            last_safe_msg = safe_msg
            if not should_retry or attempt >= 2:
                raise ExtractionError(f"Image analysis failed for {context_label}: {last_safe_msg}") from exc
            time.sleep(1.5)

    try:
        raw_text = (response.text or "").strip() if response else ""
        if not raw_text:
            return "No readable text or recognizable visual details were detected in this image."

        cleaned = re.sub(r"^```(?:json)?\s*", "", raw_text, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned).strip()
        parsed = json.loads(cleaned)
        if not isinstance(parsed, dict):
            return raw_text

        category = str(parsed.get("category") or "").strip()
        ocr_text = str(parsed.get("ocr_text") or "").strip()
        visual_desc = str(parsed.get("visual_description") or "").strip()
        objects = [
            str(x).strip()
            for x in (parsed.get("objects_and_subjects") or [])
            if isinstance(x, (str, int, float)) and str(x).strip()
        ][:20]
        topics = [
            str(x).strip()
            for x in (parsed.get("topics") or [])
            if isinstance(x, (str, int, float)) and str(x).strip()
        ][:15]
        has_content = parsed.get("has_useful_content", True)

        if not has_content and not ocr_text and not visual_desc and not objects and not topics:
            return "No readable text or recognizable visual details were detected in this image."

        parts: list[str] = []
        if category:
            parts.append(f"Category: {category}")
        if visual_desc:
            parts.append(f"Visual Description: {visual_desc}")
        if objects:
            parts.append(f"Visible Objects & Subjects: {', '.join(objects)}")
        if topics:
            parts.append(f"Topics: {', '.join(topics)}")
        if ocr_text:
            parts.append(f"Extracted Text (OCR):\n{ocr_text}")

        return "\n\n".join(parts) if parts else "No readable text or recognizable visual details were detected in this image."
    except ExtractionError:
        raise
    except json.JSONDecodeError:
        fallback = (response.text or "").strip() if response else ""
        return fallback or "No readable text or recognizable visual details were detected in this image."


def _ocr_image_bytes(data: bytes, mime_type: str, context_label: str) -> str:
    """Use Gemini Vision to transcribe visible text from an image or scanned page."""
    if not settings.gemini_configured:
        raise ExtractionError(
            f"OCR required for {context_label}, but GEMINI_API_KEY is not configured."
        )
    try:
        client = get_gemini_client()
        response = client.models.generate_content(
            model=settings.gemini_model,
            contents=[
                types.Part.from_bytes(data=data, mime_type=mime_type),
                (
                    "Extract and transcribe all readable text from this image accurately. "
                    "Preserve headings, lists, and tables as plain text. "
                    "Do not add commentary or descriptions unless no text is present."
                ),
            ],
        )
        text = (response.text or "").strip()
        return text
    except Exception as exc:
        raise ExtractionError(f"OCR failed for {context_label}: {exc}") from exc


def _extract_pdf(data: bytes) -> list[ExtractedSection]:
    import pymupdf

    sections: list[ExtractedSection] = []
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        if doc.page_count == 0:
            raise ExtractionError("PDF file contains no pages.")
        for idx in range(doc.page_count):
            page = doc.load_page(idx)
            page_num = idx + 1
            text = (page.get_text("text") or "").strip()

            # Fallback to OCR if a page has very little selectable text (likely scanned)
            if len(text) < 20 and settings.gemini_configured:
                pix = page.get_pixmap(dpi=150)
                ocr_text = _ocr_image_bytes(
                    pix.tobytes("png"),
                    "image/png",
                    f"PDF page {page_num}",
                )
                if ocr_text:
                    text = ocr_text

            if text:
                sections.append(ExtractedSection(content=text, location_ref=f"Page {page_num}"))
    return sections


def _extract_docx(data: bytes) -> list[ExtractedSection]:
    from docx import Document

    doc = Document(io.BytesIO(data))
    blocks: list[str] = []

    for para in doc.paragraphs:
        text = para.text.strip()
        if not text:
            continue
        style_name = (para.style.name or "").lower() if para.style else ""
        if "heading" in style_name or "title" in style_name:
            blocks.append(f"## {text}")
        else:
            blocks.append(text)

    for table_idx, table in enumerate(doc.tables, start=1):
        rows: list[str] = []
        for row in table.rows:
            cells = [cell.text.strip().replace("\n", " ") for cell in row.cells]
            if any(cells):
                rows.append(" | ".join(cells))
        if rows:
            blocks.append(f"Table {table_idx}:\n" + "\n".join(rows))

    if not blocks:
        return []
    return [ExtractedSection(content="\n\n".join(blocks), location_ref="Document body")]


def _extract_pptx(data: bytes) -> list[ExtractedSection]:
    from pptx import Presentation

    prs = Presentation(io.BytesIO(data))
    sections: list[ExtractedSection] = []

    for idx, slide in enumerate(prs.slides, start=1):
        lines: list[str] = []
        for shape in slide.shapes:
            if shape.has_text_frame:
                for para in shape.text_frame.paragraphs:
                    text = para.text.strip()
                    if text:
                        lines.append(text)
            if shape.has_table:
                for row in shape.table.rows:
                    cells = [cell.text.strip().replace("\n", " ") for cell in row.cells]
                    if any(cells):
                        lines.append(" | ".join(cells))

        if slide.has_notes_slide and slide.notes_slide.notes_text_frame:
            notes = slide.notes_slide.notes_text_frame.text.strip()
            if notes:
                lines.append(f"Speaker notes: {notes}")

        if lines:
            sections.append(ExtractedSection(content="\n".join(lines), location_ref=f"Slide {idx}"))

    return sections


def _extract_xlsx(data: bytes) -> list[ExtractedSection]:
    import openpyxl

    wb = openpyxl.load_workbook(io.BytesIO(data), data_only=True, read_only=True)
    sections: list[ExtractedSection] = []
    try:
        for sheet_name in wb.sheetnames:
            ws = wb[sheet_name]
            lines: list[str] = []
            for row in ws.iter_rows(values_only=True):
                cells = [str(v).strip() for v in row if v is not None and str(v).strip() != ""]
                if cells:
                    lines.append(" | ".join(cells))
            if lines:
                sections.append(
                    ExtractedSection(content="\n".join(lines), location_ref=f"Sheet: {sheet_name}")
                )
    finally:
        wb.close()
    return sections


def _extract_xls(data: bytes) -> list[ExtractedSection]:
    import xlrd

    wb = xlrd.open_workbook(file_contents=data)
    sections: list[ExtractedSection] = []
    for sheet in wb.sheets():
        lines: list[str] = []
        for row_idx in range(sheet.nrows):
            cells = [
                str(sheet.cell_value(row_idx, col_idx)).strip()
                for col_idx in range(sheet.ncols)
                if str(sheet.cell_value(row_idx, col_idx)).strip() != ""
            ]
            if cells:
                lines.append(" | ".join(cells))
        if lines:
            sections.append(
                ExtractedSection(content="\n".join(lines), location_ref=f"Sheet: {sheet.name}")
            )
    return sections


def _extract_csv(data: bytes) -> list[ExtractedSection]:
    decoded = data.decode("utf-8", errors="replace")
    reader = csv.reader(io.StringIO(decoded))
    lines: list[str] = []
    for row in reader:
        cleaned = [cell.strip() for cell in row]
        if any(cleaned):
            lines.append(" | ".join(cleaned))
    if not lines:
        return []
    return [ExtractedSection(content="\n".join(lines), location_ref="CSV table")]


def _extract_rtf(data: bytes) -> list[ExtractedSection]:
    from striprtf.striprtf import rtf_to_text

    decoded = data.decode("utf-8", errors="replace")
    text = rtf_to_text(decoded).strip()
    if not text:
        return []
    return [ExtractedSection(content=text, location_ref="Document body")]


def _extract_html(data: bytes) -> list[ExtractedSection]:
    decoded = data.decode("utf-8", errors="replace")
    soup = BeautifulSoup(decoded, "html.parser")
    for tag in soup(["script", "style", "noscript", "svg"]):
        tag.decompose()
    text = soup.get_text(separator="\n")
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    if not lines:
        return []
    return [ExtractedSection(content="\n".join(lines), location_ref="Web document")]


def _extract_epub(data: bytes) -> list[ExtractedSection]:
    import ebooklib
    from ebooklib import epub

    book = epub.read_epub(io.BytesIO(data))
    sections: list[ExtractedSection] = []
    chapter_num = 0
    for item in book.get_items_of_type(ebooklib.ITEM_DOCUMENT):
        soup = BeautifulSoup(item.get_content(), "html.parser")
        for tag in soup(["script", "style"]):
            tag.decompose()
        lines = [line.strip() for line in soup.get_text(separator="\n").splitlines() if line.strip()]
        if lines:
            chapter_num += 1
            title = item.get_name() or f"Chapter {chapter_num}"
            sections.append(
                ExtractedSection(
                    content="\n".join(lines),
                    location_ref=f"Chapter {chapter_num} ({title})",
                )
            )
    return sections


def _extract_odf(data: bytes, ext: str) -> list[ExtractedSection]:
    """Extract text from OpenDocument files (.odt, .ods, .odp) via content.xml."""
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        if "content.xml" not in zf.namelist():
            raise ExtractionError(f"Invalid {ext.upper()} archive: missing content.xml.")
        xml_bytes = zf.read("content.xml")

    soup = BeautifulSoup(xml_bytes, "xml")
    if ext == "ods":
        sections: list[ExtractedSection] = []
        for table in soup.find_all("table:table"):
            sheet_name = table.get("table:name") or "Sheet"
            lines: list[str] = []
            for row in table.find_all("table:table-row"):
                cells = [p.get_text(" ", strip=True) for p in row.find_all("text:p")]
                cells = [c for c in cells if c]
                if cells:
                    lines.append(" | ".join(cells))
            if lines:
                sections.append(
                    ExtractedSection(content="\n".join(lines), location_ref=f"Sheet: {sheet_name}")
                )
        return sections

    if ext == "odp":
        sections = []
        for idx, page in enumerate(soup.find_all("draw:page"), start=1):
            lines = [p.get_text(" ", strip=True) for p in page.find_all("text:p")]
            lines = [c for c in lines if c]
            if lines:
                sections.append(
                    ExtractedSection(content="\n".join(lines), location_ref=f"Slide {idx}")
                )
        return sections

    # ODT
    lines = [el.get_text(" ", strip=True) for el in soup.find_all(["text:h", "text:p"])]
    lines = [c for c in lines if c]
    if not lines:
        return []
    return [ExtractedSection(content="\n".join(lines), location_ref="Document body")]


def _extract_image(data: bytes, ext: str, mime_type: str | None) -> list[ExtractedSection]:
    from PIL import Image

    # Validate image binary first so corrupt/invalid images fail cleanly
    try:
        with Image.open(io.BytesIO(data)) as img:
            img.verify()
    except Exception as exc:
        raise ExtractionError(
            f"Invalid or corrupted {ext.upper()} image file."
        ) from exc

    allowed_image_mimes = {"image/png", "image/jpeg", "image/webp"}
    resolved_mime = (
        mime_type.lower().strip()
        if mime_type and mime_type.lower().strip() in allowed_image_mimes
        else ("image/jpeg" if ext in ("jpg", "jpeg") else f"image/{ext}")
    )
    text = _understand_image_bytes(data, resolved_mime, f"{ext.upper()} image")
    if not text:
        return []
    return [ExtractedSection(content=text, location_ref="Image Analysis")]


LIBREOFFICE_TIMEOUT_SECONDS = 60


def _find_libreoffice_binary() -> str | None:
    """Locate LibreOffice headless binary on PATH or standard Windows/Linux locations."""
    env_path = os.getenv("LIBREOFFICE_PATH", "").strip()
    if env_path and Path(env_path).is_file():
        return env_path

    for candidate in (
        "soffice",
        "libreoffice",
        r"C:\Program Files\LibreOffice\program\soffice.exe",
        r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
    ):
        found = shutil.which(candidate)
        if found:
            return found
        if Path(candidate).is_file():
            return candidate

    return None


def _convert_legacy_office(data: bytes, source_ext: str, target_ext: str, file_name: str) -> bytes:
    """Convert legacy binary .doc/.ppt to .docx/.pptx using LibreOffice headless in a temp dir."""
    soffice = _find_libreoffice_binary()
    if not soffice:
        raise ExtractionError(
            f"LibreOffice is not installed on this server to convert '.{source_ext}' files. "
            f"Install LibreOffice (e.g. 'winget install TheDocumentFoundation.LibreOffice') "
            f"or convert '{file_name}' to '.{target_ext}' / '.pdf' and retry."
        )

    with tempfile.TemporaryDirectory(prefix="ev_office_") as tmp_dir:
        tmp_path = Path(tmp_dir)
        in_path = tmp_path / f"input.{source_ext}"
        out_path = tmp_path / f"input.{target_ext}"
        profile_dir = tmp_path / "lo_profile"
        in_path.write_bytes(data)

        cmd = [
            soffice,
            "--headless",
            "--nologo",
            "--nolockcheck",
            f"-env:UserInstallation={profile_dir.as_uri()}",
            "--convert-to",
            target_ext,
            "--outdir",
            str(tmp_path),
            str(in_path),
        ]

        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=LIBREOFFICE_TIMEOUT_SECONDS,
                check=False,
            )
        except subprocess.TimeoutExpired as exc:
            raise ExtractionError(
                f"LibreOffice conversion timed out after {LIBREOFFICE_TIMEOUT_SECONDS}s for '{file_name}'."
            ) from exc

        if proc.returncode != 0 or not out_path.is_file() or out_path.stat().st_size == 0:
            stderr_msg = (proc.stderr or proc.stdout or "").strip()[:240]
            raise ExtractionError(
                f"LibreOffice conversion failed for '{file_name}'."
                + (f" Detail: {stderr_msg}" if stderr_msg else "")
            )

        converted_bytes = out_path.read_bytes()
        if not zipfile.is_zipfile(io.BytesIO(converted_bytes)):
            raise ExtractionError(
                f"Converted '.{target_ext}' output for '{file_name}' is invalid."
            )
        return converted_bytes


def convert_office_to_pdf(data: bytes, file_name: str) -> bytes:
    """Convert an Office/OpenDocument/RTF file to PDF via LibreOffice headless preserving layout."""
    ext = _get_extension(file_name)
    if ext not in ("pptx", "ppt", "odp", "docx", "doc", "odt", "xlsx", "xls", "ods", "rtf"):
        raise ExtractionError(f"Visual PDF preview conversion is not supported for '.{ext}' files.")

    soffice = _find_libreoffice_binary()
    if not soffice:
        raise ExtractionError(
            "LibreOffice is not installed on this server to generate visual slide previews."
        )

    with tempfile.TemporaryDirectory(prefix="ev_pdf_prev_") as tmp_dir:
        tmp_path = Path(tmp_dir)
        in_path = tmp_path / f"input.{ext}"
        out_path = tmp_path / "input.pdf"
        profile_dir = tmp_path / "lo_profile"
        in_path.write_bytes(data)

        cmd = [
            soffice,
            "--headless",
            "--nologo",
            "--nolockcheck",
            f"-env:UserInstallation={profile_dir.as_uri()}",
            "--convert-to",
            "pdf",
            "--outdir",
            str(tmp_path),
            str(in_path),
        ]

        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=LIBREOFFICE_TIMEOUT_SECONDS,
                check=False,
            )
        except subprocess.TimeoutExpired as exc:
            raise ExtractionError(
                f"Slide preview conversion timed out after {LIBREOFFICE_TIMEOUT_SECONDS}s."
            ) from exc

        if proc.returncode != 0 or not out_path.is_file() or out_path.stat().st_size == 0:
            stderr_msg = (proc.stderr or proc.stdout or "").strip()[:240]
            raise ExtractionError(
                "LibreOffice PDF preview conversion failed."
                + (f" Detail: {stderr_msg}" if stderr_msg else "")
            )

        pdf_bytes = out_path.read_bytes()
        if not pdf_bytes.startswith(b"%PDF-"):
            raise ExtractionError("Converted preview output is not a valid PDF document.")
        return pdf_bytes


def extract_document_sections(
    data: bytes,
    file_name: str,
    mime_type: str | None = None,
) -> list[ExtractedSection]:
    """Extract structured text sections from a supported file's raw bytes."""
    if not data:
        raise ExtractionError(f"File '{file_name}' is empty.")

    ext = _get_extension(file_name)

    try:
        if ext == "pdf":
            sections = _extract_pdf(data)
        elif ext in ("docx", "doc", "odt", "rtf"):
            if ext in ("docx", "odt") and not zipfile.is_zipfile(io.BytesIO(data)):
                raise ExtractionError(
                    f"File '{file_name}' is not a valid {ext.upper()} archive."
                )
            # Prefer LibreOffice PDF pipeline when available so `Page {n}` matches preview 1-to-1.
            if _find_libreoffice_binary():
                pdf_bytes = convert_office_to_pdf(data, file_name=file_name)
                sections = _extract_pdf(pdf_bytes)
            else:
                # Serverless fallback (e.g. Vercel where LibreOffice is absent):
                # honestly emit section-level ("Document body") metadata — never fake page numbers.
                if ext == "docx":
                    sections = _extract_docx(data)
                elif ext == "rtf":
                    sections = _extract_rtf(data)
                elif ext == "odt":
                    sections = _extract_odf(data, "odt")
                else:
                    raise ExtractionError(
                        f"Legacy '.doc' files require LibreOffice for conversion, which is unavailable "
                        f"in this deployment environment. Please convert '{file_name}' to '.docx' or '.pdf' and retry."
                    )
        elif ext == "pptx":
            sections = _extract_pptx(data)
        elif ext == "xlsx":
            sections = _extract_xlsx(data)
        elif ext == "xls":
            sections = _extract_xls(data)
        elif ext == "csv":
            sections = _extract_csv(data)
        elif ext in ("html", "htm"):
            sections = _extract_html(data)
        elif ext == "epub":
            sections = _extract_epub(data)
        elif ext in ("ods", "odp"):
            sections = _extract_odf(data, ext)
        elif ext in ("txt", "md"):
            text = data.decode("utf-8", errors="replace").strip()
            sections = [ExtractedSection(content=text, location_ref="Text file")] if text else []
        elif ext in ("png", "jpg", "jpeg", "webp"):
            sections = _extract_image(data, ext, mime_type)
        elif ext == "ppt":
            converted = _convert_legacy_office(data, "ppt", "pptx", file_name)
            sections = _extract_pptx(converted)
        else:
            raise ExtractionError(f"Unsupported file format '.{ext}' for extraction.")
    except ExtractionError:
        raise
    except Exception as exc:
        raise ExtractionError(f"Failed to extract text from '{file_name}': {exc}") from exc

    if not sections:
        raise ExtractionError(
            f"No readable text could be extracted from '{file_name}'."
        )

    return sections
