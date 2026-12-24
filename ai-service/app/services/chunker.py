"""Text normalization and sentence-aware chunking with configurable token sizes."""

from __future__ import annotations

import re
from dataclasses import dataclass

from app.config import settings
from app.services.extractor import ExtractedSection

# Approximate conversion (~4 chars per English token) without requiring heavy tokenizer downloads.
CHARS_PER_TOKEN = 4


@dataclass
class TextChunk:
    chunk_index: int
    content: str
    location_ref: str | None
    file_name: str


def clean_text(text: str) -> str:
    """Normalize line endings, collapse excess whitespace, and preserve paragraph breaks."""
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    # Collapse horizontal whitespace inside lines
    lines = [re.sub(r"[ \t\u00a0]+", " ", line).strip() for line in normalized.split("\n")]
    joined = "\n".join(lines)
    # Collapse 3+ consecutive newlines down to 2
    joined = re.sub(r"\n{3,}", "\n\n", joined)
    return joined.strip()


def _split_into_sentences(text: str) -> list[str]:
    """Split text into paragraph/sentence units while avoiding unnecessary mid-sentence breaks."""
    units: list[str] = []
    for paragraph in text.split("\n\n"):
        para = paragraph.strip()
        if not para:
            continue
        # Keep headings or short lines intact
        if para.startswith("#") or len(para) <= 220:
            units.append(para)
            continue
        parts = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9\"'(])", para)
        units.extend(p.strip() for p in parts if p.strip())
    return units


def chunk_sections(
    sections: list[ExtractedSection],
    file_name: str,
    chunk_size_tokens: int | None = None,
    chunk_overlap_tokens: int | None = None,
) -> list[TextChunk]:
    """Split extracted document sections into overlapping, metadata-preserving chunks."""
    target_tokens = chunk_size_tokens or settings.chunk_size_tokens
    overlap_tokens = chunk_overlap_tokens if chunk_overlap_tokens is not None else settings.chunk_overlap_tokens

    max_chars = max(400, target_tokens * CHARS_PER_TOKEN)
    overlap_chars = max(0, min(overlap_tokens * CHARS_PER_TOKEN, max_chars // 2))

    chunks: list[TextChunk] = []
    chunk_index = 0

    for section in sections:
        cleaned = clean_text(section.content)
        if not cleaned:
            continue

        if len(cleaned) <= max_chars:
            chunks.append(
                TextChunk(
                    chunk_index=chunk_index,
                    content=cleaned,
                    location_ref=section.location_ref,
                    file_name=file_name,
                )
            )
            chunk_index += 1
            continue

        sentences = _split_into_sentences(cleaned)
        buffer: list[str] = []
        buffer_len = 0

        for unit in sentences:
            unit_len = len(unit)
            if buffer and buffer_len + unit_len + 1 > max_chars:
                chunks.append(
                    TextChunk(
                        chunk_index=chunk_index,
                        content="\n\n".join(buffer),
                        location_ref=section.location_ref,
                        file_name=file_name,
                    )
                )
                chunk_index += 1

                # Build overlap tail from the end of the previous buffer
                overlap_buf: list[str] = []
                overlap_len = 0
                for prev in reversed(buffer):
                    if overlap_len + len(prev) > overlap_chars and overlap_buf:
                        break
                    overlap_buf.insert(0, prev)
                    overlap_len += len(prev) + 1
                buffer = overlap_buf
                buffer_len = overlap_len

            # Handle single oversized sentence/block cleanly
            if unit_len > max_chars:
                start = 0
                while start < unit_len:
                    end = min(start + max_chars, unit_len)
                    slice_text = unit[start:end].strip()
                    if slice_text:
                        chunks.append(
                            TextChunk(
                                chunk_index=chunk_index,
                                content=slice_text,
                                location_ref=section.location_ref,
                                file_name=file_name,
                            )
                        )
                        chunk_index += 1
                    if end >= unit_len:
                        break
                    start = max(end - overlap_chars, start + 1)
                buffer = []
                buffer_len = 0
                continue

            buffer.append(unit)
            buffer_len += unit_len + 1

        if buffer:
            chunks.append(
                TextChunk(
                    chunk_index=chunk_index,
                    content="\n\n".join(buffer),
                    location_ref=section.location_ref,
                    file_name=file_name,
                )
            )
            chunk_index += 1

    return chunks
