"""Automated unit tests for Phase 7 Step 2 Knowledge Graph Extraction (all 13 scenarios)."""

from __future__ import annotations

import json
import unittest
from unittest.mock import MagicMock, patch

from app.services.graph_extractor import (
    GraphExtractionError,
    extract_graph_for_memory,
    normalize_entity_name,
)
from app.services.supabase_rest import SupabaseAccessError


class FakeUserScopedSupabase:
    """In-memory RLS-enforcing fake strictly scoped to user_id for unit tests."""

    def __init__(self, memories: list[dict], chunks: list[dict]) -> None:
        self.memories = {m["id"]: m for m in memories}
        self.chunks = chunks
        self.entities: dict[str, dict] = {}
        self.relationships: set[tuple[str, str, str, str]] = set()
        self.links: set[tuple[str, str, str, str]] = set()
        self.entity_seq = 0
        self.activities: list[tuple[str, str, str]] = []

    def fetch_memory(self, memory_id: str, user_id: str) -> dict:
        mem = self.memories.get(memory_id)
        if not mem or mem["user_id"] != user_id:
            raise SupabaseAccessError("Memory not found or access denied.")
        return mem

    def fetch_memory_chunks(self, memory_id: str, user_id: str) -> list[dict]:
        return [
            c for c in self.chunks if c["memory_id"] == memory_id and c["user_id"] == user_id
        ]

    def list_user_entities(self, user_id: str) -> list[dict]:
        return [e for e in self.entities.values() if e["user_id"] == user_id]

    def list_user_relationships(self, user_id: str) -> list[dict]:
        return [
            {
                "source_entity_id": s,
                "target_entity_id": t,
                "relationship_type": r,
            }
            for (u, s, t, r) in self.relationships
            if u == user_id
        ]

    def list_memory_entity_links(self, memory_id: str, user_id: str) -> list[dict]:
        return [
            {"entity_id": e, "location_ref": loc}
            for (u, e, m, loc) in self.links
            if u == user_id and m == memory_id
        ]

    def insert_entities_batch(self, rows: list[dict]) -> list[dict]:
        out = []
        for r in rows:
            res, _ = self.insert_entity(
                user_id=r["user_id"],
                name=r["name"],
                normalized_name=r["normalized_name"],
                entity_type=r["entity_type"],
                description=r.get("description"),
                confidence=r.get("confidence", 0.8),
            )
            if res:
                out.append(res)
        return out

    def insert_relationships_batch(self, rows: list[dict]) -> int:
        count = 0
        for r in rows:
            if self.insert_relationship(
                user_id=r["user_id"],
                source_entity_id=r["source_entity_id"],
                target_entity_id=r["target_entity_id"],
                relationship_type=r["relationship_type"],
                confidence=r.get("confidence", 0.8),
                evidence=r.get("evidence"),
                source_memory_id=r["source_memory_id"],
            ):
                count += 1
        return count

    def insert_entity_memory_links_batch(self, rows: list[dict]) -> int:
        count = 0
        for r in rows:
            if self.insert_entity_memory_link(
                user_id=r["user_id"],
                entity_id=r["entity_id"],
                memory_id=r["memory_id"],
                location_ref=r.get("location_ref"),
                excerpt=r.get("excerpt"),
                confidence=r.get("confidence", 0.8),
            ):
                count += 1
        return count

    def insert_entity(
        self,
        user_id: str,
        name: str,
        normalized_name: str,
        entity_type: str,
        description: str | None,
        confidence: float,
    ) -> tuple[dict | None, bool]:
        for e in self.entities.values():
            if e["user_id"] == user_id and e["normalized_name"] == normalized_name:
                return e, False
        self.entity_seq += 1
        row = {
            "id": f"ent-{self.entity_seq}",
            "user_id": user_id,
            "name": name,
            "normalized_name": normalized_name,
            "entity_type": entity_type,
            "description": description,
            "confidence": confidence,
        }
        self.entities[row["id"]] = row
        return row, True

    def update_entity_metadata(
        self,
        entity_id: str,
        user_id: str,
        description: str | None = None,
        confidence: float | None = None,
    ) -> None:
        ent = self.entities.get(entity_id)
        if not ent or ent["user_id"] != user_id:
            raise SupabaseAccessError("Cross-user entity update blocked.")
        if description is not None:
            ent["description"] = description
        if confidence is not None:
            ent["confidence"] = confidence

    def insert_relationship(
        self,
        user_id: str,
        source_entity_id: str,
        target_entity_id: str,
        relationship_type: str,
        confidence: float,
        evidence: str | None,
        source_memory_id: str,
    ) -> bool:
        if source_entity_id == target_entity_id:
            return False
        s = self.entities.get(source_entity_id)
        t = self.entities.get(target_entity_id)
        if not s or not t or s["user_id"] != user_id or t["user_id"] != user_id:
            raise SupabaseAccessError("Cross-user relationship blocked.")
        key = (user_id, source_entity_id, target_entity_id, relationship_type)
        if key in self.relationships:
            return False
        self.relationships.add(key)
        return True

    def insert_entity_memory_link(
        self,
        user_id: str,
        entity_id: str,
        memory_id: str,
        location_ref: str | None,
        excerpt: str | None,
        confidence: float,
    ) -> bool:
        key = (user_id, entity_id, memory_id, location_ref or "")
        if key in self.links:
            return False
        self.links.add(key)
        return True

    def log_activity(self, user_id: str, action: str, description: str) -> None:
        self.activities.append((user_id, action, description))


def _make_gemini_response(payload: dict | str) -> MagicMock:
    resp = MagicMock()
    resp.text = payload if isinstance(payload, str) else json.dumps(payload)
    return resp


class TestGraphExtractor(unittest.TestCase):
    def setUp(self) -> None:
        self.user_a = "user-a"
        self.user_b = "user-b"
        self.mem_a = {
            "id": "mem-a",
            "user_id": self.user_a,
            "title": "Internship PPT",
            "file_name": "Internship Project PPT.pptx",
            "processing_status": "completed",
        }
        self.mem_b = {
            "id": "mem-b",
            "user_id": self.user_b,
            "title": "Private Notes",
            "file_name": "private.pdf",
            "processing_status": "completed",
        }
        self.chunks_a = [
            {
                "id": "c1",
                "memory_id": "mem-a",
                "user_id": self.user_a,
                "chunk_index": 0,
                "file_name": "Internship Project PPT.pptx",
                "location_ref": "Slide 13",
                "content": "EchoVault uses React and Node.js with Gemini API.",
            }
        ]

    def _valid_payload(self) -> dict:
        return {
            "entities": [
                {"name": "React", "entity_type": "technology", "description": "UI library", "confidence": 0.95, "location_ref": "Slide 13"},
                {"name": "Node.js", "entity_type": "technology", "description": "Backend runtime", "confidence": 0.9, "location_ref": "Slide 13"},
            ],
            "relationships": [
                {"source_entity": "React", "target_entity": "Node.js", "relationship_type": "connects_to", "confidence": 0.85, "evidence": "React calls Node.js", "location_ref": "Slide 13"},
            ],
        }

    def test_01_02_12_valid_extraction_and_linking(self) -> None:
        sb = FakeUserScopedSupabase([self.mem_a], self.chunks_a)
        client = MagicMock()
        client.models.generate_content.return_value = _make_gemini_response(self._valid_payload())
        with patch("app.services.graph_extractor.get_gemini_client", return_value=client):
            res = extract_graph_for_memory(sb, self.user_a, "mem-a")
        self.assertEqual(res["entities_created"], 2)
        self.assertEqual(res["relationships_created"], 1)
        self.assertEqual(res["entity_memory_links_created"], 2)
        self.assertEqual(res["status"], "completed")
        self.assertIn(("user-a", "ent-1", "mem-a", "Slide 13"), sb.links)

    def test_03_malformed_gemini_json(self) -> None:
        sb = FakeUserScopedSupabase([self.mem_a], self.chunks_a)
        client = MagicMock()
        client.models.generate_content.return_value = _make_gemini_response("{not valid json")
        with patch("app.services.graph_extractor.get_gemini_client", return_value=client):
            with self.assertRaises(GraphExtractionError):
                extract_graph_for_memory(sb, self.user_a, "mem-a")

    def test_04_05_13_repeated_extraction_dedup_no_duplicates(self) -> None:
        sb = FakeUserScopedSupabase([self.mem_a], self.chunks_a)
        client = MagicMock()
        client.models.generate_content.return_value = _make_gemini_response(self._valid_payload())
        with patch("app.services.graph_extractor.get_gemini_client", return_value=client):
            r1 = extract_graph_for_memory(sb, self.user_a, "mem-a")
            r2 = extract_graph_for_memory(sb, self.user_a, "mem-a")
        self.assertEqual(r1["entities_created"], 2)
        self.assertEqual(r2["entities_created"], 0)
        self.assertEqual(r2["existing_entities_reused"], 2)
        self.assertEqual(r2["relationships_created"], 0)
        self.assertEqual(r2["entity_memory_links_created"], 0)
        self.assertEqual(len(sb.entities), 2)
        self.assertEqual(len(sb.relationships), 1)
        self.assertEqual(len(sb.links), 2)

    def test_06_missing_source_entity_skipped(self) -> None:
        sb = FakeUserScopedSupabase([self.mem_a], self.chunks_a)
        payload = {
            "entities": [{"name": "React", "entity_type": "technology", "confidence": 0.9}],
            "relationships": [
                {"source_entity": "GhostEntity", "target_entity": "React", "relationship_type": "uses", "confidence": 0.8},
                {"source_entity": "React", "target_entity": "React", "relationship_type": "uses", "confidence": 0.8},
            ],
        }
        client = MagicMock()
        client.models.generate_content.return_value = _make_gemini_response(payload)
        with patch("app.services.graph_extractor.get_gemini_client", return_value=client):
            res = extract_graph_for_memory(sb, self.user_a, "mem-a")
        self.assertEqual(res["relationships_created"], 0)
        self.assertEqual(res["skipped_items"], 2)

    def test_07_cross_user_entity_isolation(self) -> None:
        sb = FakeUserScopedSupabase([self.mem_a, self.mem_b], self.chunks_a)
        sb.insert_entity(self.user_b, "React", normalize_entity_name("React"), "technology", "User B private", 0.9)
        client = MagicMock()
        client.models.generate_content.return_value = _make_gemini_response(self._valid_payload())
        with patch("app.services.graph_extractor.get_gemini_client", return_value=client):
            res = extract_graph_for_memory(sb, self.user_a, "mem-a")
        # User A MUST create their own React entity instead of reusing User B's
        self.assertEqual(res["entities_created"], 2)
        self.assertEqual(res["existing_entities_reused"], 0)

    def test_08_cross_user_memory_rejected(self) -> None:
        sb = FakeUserScopedSupabase([self.mem_a, self.mem_b], self.chunks_a)
        with self.assertRaises(SupabaseAccessError):
            extract_graph_for_memory(sb, self.user_a, "mem-b")

    def test_09_missing_memory_chunks(self) -> None:
        sb = FakeUserScopedSupabase([self.mem_a], [])
        with self.assertRaises(GraphExtractionError) as ctx:
            extract_graph_for_memory(sb, self.user_a, "mem-a")
        self.assertEqual(ctx.exception.status_code, 400)

    def test_10_11_gemini_quota_and_retry_behavior(self) -> None:
        sb = FakeUserScopedSupabase([self.mem_a], self.chunks_a)
        client = MagicMock()
        client.models.generate_content.side_effect = [
            RuntimeError("429 RESOURCE_EXHAUSTED quota"),
            _make_gemini_response(self._valid_payload()),
        ]
        with patch("app.services.graph_extractor.get_gemini_client", return_value=client), \
             patch("app.services.graph_extractor.time.sleep") as mock_sleep:
            res = extract_graph_for_memory(sb, self.user_a, "mem-a")
        self.assertEqual(client.models.generate_content.call_count, 2)
        self.assertEqual(mock_sleep.call_count, 1)
        self.assertEqual(res["entities_created"], 2)

        # Invalid API key must fail fast (0 retries)
        sb2 = FakeUserScopedSupabase([self.mem_a], self.chunks_a)
        bad_client = MagicMock()
        bad_client.models.generate_content.side_effect = RuntimeError("401 API_KEY_INVALID")
        with patch("app.services.graph_extractor.get_gemini_client", return_value=bad_client), \
             patch("app.services.graph_extractor.time.sleep") as mock_sleep2:
            with self.assertRaises(GraphExtractionError) as ctx:
                extract_graph_for_memory(sb2, self.user_a, "mem-a")
        self.assertEqual(bad_client.models.generate_content.call_count, 1)
        self.assertEqual(mock_sleep2.call_count, 0)
        self.assertNotIn("401", str(ctx.exception))

    def test_14_resilient_json_fences_partial_items_and_retry(self) -> None:
        sb = FakeUserScopedSupabase([self.mem_a], self.chunks_a)
        fenced_payload = (
            "```json\n"
            + json.dumps(
                {
                    "entities": [
                        "invalid-string-entry",
                        {"name": "", "entity_type": "concept"},
                        {
                            "name": "React",
                            "entity_type": "technology",
                            "description": "UI " * 250,
                            "confidence": 1.7,
                            "location_ref": "Page 1",
                        },
                        {"name": "FastAPI", "entity_type": "technology", "confidence": 0.9},
                    ],
                    "relationships": [
                        {"source_entity": "React", "target_entity": "", "relationship_type": "uses"},
                        {
                            "source_entity": "React",
                            "target_entity": "FastAPI",
                            "relationship_type": "connects to",
                            "confidence": -0.2,
                            "evidence": "E" * 600,
                        },
                    ],
                }
            )
            + "\n```"
        )
        client = MagicMock()
        client.models.generate_content.side_effect = [
            _make_gemini_response("{truncated"),
            _make_gemini_response(fenced_payload),
        ]
        with patch("app.services.graph_extractor.get_gemini_client", return_value=client), \
             patch("app.services.graph_extractor.time.sleep") as mock_sleep:
            res = extract_graph_for_memory(sb, self.user_a, "mem-a")
        self.assertEqual(client.models.generate_content.call_count, 2)
        self.assertEqual(mock_sleep.call_count, 1)
        self.assertEqual(res["entities_created"], 2)
        self.assertEqual(res["relationships_created"], 1)


if __name__ == "__main__":
    unittest.main()
