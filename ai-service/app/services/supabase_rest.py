"""User-scoped Supabase REST & Storage client using the caller's JWT (RLS enforced)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import httpx

from app.config import settings

MEMORY_BUCKET = "memory-files"


class SupabaseAccessError(Exception):
    """Raised on Supabase authentication, Storage, or PostgREST errors."""


class UserScopedSupabaseClient:
    """Performs Storage and DB operations strictly under the authenticated user's JWT."""

    def __init__(self, user_jwt: str) -> None:
        if not settings.supabase_configured:
            raise SupabaseAccessError(
                "SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must be configured in ai-service/.env."
            )
        if not user_jwt.strip():
            raise SupabaseAccessError("Missing user authentication token.")

        self.base_url = settings.supabase_url.rstrip("/")
        self.headers = {
            "apikey": settings.supabase_publishable_key,
            "Authorization": f"Bearer {user_jwt}",
        }
        # Reuse a single pooled HTTP client across calls to avoid repeated TLS handshakes.
        self._client = httpx.Client(timeout=20.0, headers=self.headers)

    def close(self) -> None:
        self._client.close()

    def __enter__(self) -> UserScopedSupabaseClient:
        return self

    def __exit__(self, *_args: object) -> None:
        self.close()

    def get_authenticated_user_id(self) -> str:
        resp = self._client.get(f"{self.base_url}/auth/v1/user", timeout=10.0)
        if resp.status_code != 200:
            raise SupabaseAccessError("Invalid or expired authentication token.")
        data = resp.json()
        user_id = data.get("id")
        if not user_id:
            raise SupabaseAccessError("Authenticated user ID missing from token response.")
        return str(user_id)

    def fetch_memory(self, memory_id: str, user_id: str) -> dict[str, Any]:
        params = {
            "select": "id,user_id,title,file_name,file_type,mime_type,storage_path,processing_status",
            "id": f"eq.{memory_id}",
            "user_id": f"eq.{user_id}",
            "limit": "1",
        }
        with httpx.Client(timeout=15.0) as client:
            resp = client.get(f"{self.base_url}/rest/v1/memories", headers=self.headers, params=params)
        if resp.status_code != 200:
            raise SupabaseAccessError(f"Could not fetch memory record (HTTP {resp.status_code}).")
        rows = resp.json()
        if not rows:
            raise SupabaseAccessError("Memory not found or access denied.")
        return rows[0]

    def download_storage_object(self, storage_path: str) -> bytes:
        url = f"{self.base_url}/storage/v1/object/authenticated/{MEMORY_BUCKET}/{storage_path}"
        with httpx.Client(timeout=60.0) as client:
            resp = client.get(url, headers=self.headers)
        if resp.status_code != 200:
            raise SupabaseAccessError(
                f"Could not retrieve file from private storage (HTTP {resp.status_code})."
            )
        return resp.content

    def update_memory_status(
        self,
        memory_id: str,
        user_id: str,
        status: str,
        error_message: str | None = None,
        chunk_count: int | None = None,
    ) -> None:
        payload: dict[str, Any] = {
            "processing_status": status,
            "processing_error": error_message,
        }
        if status == "completed":
            payload["processed_at"] = datetime.now(timezone.utc).isoformat()
        if chunk_count is not None:
            payload["chunk_count"] = chunk_count

        params = {"id": f"eq.{memory_id}", "user_id": f"eq.{user_id}"}
        headers = {**self.headers, "Content-Type": "application/json", "Prefer": "return=minimal"}
        with httpx.Client(timeout=15.0) as client:
            resp = client.patch(
                f"{self.base_url}/rest/v1/memories",
                headers=headers,
                params=params,
                json=payload,
            )
        if resp.status_code not in (200, 204):
            raise SupabaseAccessError(
                f"Failed to update memory status (HTTP {resp.status_code}): {resp.text}"
            )

    def replace_memory_chunks(
        self,
        memory_id: str,
        user_id: str,
        rows: list[dict[str, Any]],
    ) -> None:
        """Delete previous chunks for this memory (retry-safe) and insert new chunks in batches."""
        delete_params = {"memory_id": f"eq.{memory_id}", "user_id": f"eq.{user_id}"}
        headers = {**self.headers, "Content-Type": "application/json", "Prefer": "return=minimal"}

        with httpx.Client(timeout=60.0) as client:
            del_resp = client.delete(
                f"{self.base_url}/rest/v1/memory_chunks",
                headers=headers,
                params=delete_params,
            )
            if del_resp.status_code not in (200, 204):
                raise SupabaseAccessError(
                    f"Failed to clear old chunks (HTTP {del_resp.status_code}): {del_resp.text}"
                )

            batch_size = 50
            for start in range(0, len(rows), batch_size):
                batch = rows[start : start + batch_size]
                ins_resp = client.post(
                    f"{self.base_url}/rest/v1/memory_chunks",
                    headers=headers,
                    json=batch,
                )
                if ins_resp.status_code not in (200, 201, 204):
                    raise SupabaseAccessError(
                        f"Failed to store chunks (HTTP {ins_resp.status_code}): {ins_resp.text}"
                    )

    def log_activity(self, user_id: str, action: str, description: str) -> None:
        headers = {**self.headers, "Content-Type": "application/json", "Prefer": "return=minimal"}
        try:
            with httpx.Client(timeout=10.0) as client:
                client.post(
                    f"{self.base_url}/rest/v1/activity_logs",
                    headers=headers,
                    json={"user_id": user_id, "action": action, "description": description},
                )
        except Exception:
            # Activity logging is best-effort and must not fail document processing.
            pass

    def match_memory_chunks(
        self,
        query_embedding: list[float],
        match_count: int = 6,
        similarity_threshold: float = 0.35,
        filter_file_type: str | None = None,
        filter_memory_id: str | None = None,
        filter_date_from: str | None = None,
    ) -> list[dict[str, Any]]:
        headers = {**self.headers, "Content-Type": "application/json"}
        payload: dict[str, Any] = {
            "query_embedding": f"[{','.join(f'{v:.8f}' for v in query_embedding)}]",
            "match_count": max(1, min(match_count, 20)),
            "similarity_threshold": similarity_threshold,
            "filter_file_type": filter_file_type,
            "filter_memory_id": filter_memory_id,
            "filter_date_from": filter_date_from,
        }
        with httpx.Client(timeout=20.0) as client:
            resp = client.post(
                f"{self.base_url}/rest/v1/rpc/match_memory_chunks",
                headers=headers,
                json=payload,
            )
        if resp.status_code != 200:
            raise SupabaseAccessError(
                f"Semantic search RPC failed (HTTP {resp.status_code}): {resp.text[:300]}"
            )
        return list(resp.json() or [])

    # ------------------------------------------------------------------
    # Phase 7: Knowledge Graph helpers (strictly user-JWT + RLS enforced)
    # ------------------------------------------------------------------

    def list_indexed_memories(self, user_id: str) -> list[dict[str, Any]]:
        params = {
            "select": "id,user_id,title,file_name,file_type,processing_status,chunk_count",
            "user_id": f"eq.{user_id}",
            "processing_status": "eq.completed",
            "order": "created_at.desc",
        }
        resp = self._client.get(f"{self.base_url}/rest/v1/memories", params=params, timeout=15.0)
        if resp.status_code != 200:
            raise SupabaseAccessError(f"Could not list indexed memories (HTTP {resp.status_code}).")
        return list(resp.json() or [])

    def fetch_memory_chunks(self, memory_id: str, user_id: str) -> list[dict[str, Any]]:
        params = {
            "select": "id,memory_id,user_id,chunk_index,file_name,location_ref,content",
            "memory_id": f"eq.{memory_id}",
            "user_id": f"eq.{user_id}",
            "order": "chunk_index.asc",
        }
        resp = self._client.get(f"{self.base_url}/rest/v1/memory_chunks", params=params, timeout=20.0)
        if resp.status_code != 200:
            raise SupabaseAccessError(f"Could not fetch memory chunks (HTTP {resp.status_code}).")
        return list(resp.json() or [])

    def list_user_entities(self, user_id: str) -> list[dict[str, Any]]:
        params = {
            "select": "id,user_id,name,normalized_name,entity_type,description,confidence",
            "user_id": f"eq.{user_id}",
        }
        resp = self._client.get(f"{self.base_url}/rest/v1/knowledge_entities", params=params, timeout=15.0)
        if resp.status_code != 200:
            raise SupabaseAccessError(f"Could not load knowledge entities (HTTP {resp.status_code}).")
        return list(resp.json() or [])

    def list_user_relationships(self, user_id: str) -> list[dict[str, Any]]:
        params = {
            "select": "id,source_entity_id,target_entity_id,relationship_type",
            "user_id": f"eq.{user_id}",
        }
        resp = self._client.get(
            f"{self.base_url}/rest/v1/knowledge_relationships", params=params, timeout=15.0
        )
        if resp.status_code != 200:
            raise SupabaseAccessError(f"Could not load relationships (HTTP {resp.status_code}).")
        return list(resp.json() or [])

    def list_memory_entity_links(self, memory_id: str, user_id: str) -> list[dict[str, Any]]:
        params = {
            "select": "entity_id,location_ref",
            "memory_id": f"eq.{memory_id}",
            "user_id": f"eq.{user_id}",
        }
        resp = self._client.get(
            f"{self.base_url}/rest/v1/knowledge_entity_memories", params=params, timeout=15.0
        )
        if resp.status_code != 200:
            raise SupabaseAccessError(f"Could not load entity-memory links (HTTP {resp.status_code}).")
        return list(resp.json() or [])

    def insert_entity(
        self,
        user_id: str,
        name: str,
        normalized_name: str,
        entity_type: str,
        description: str | None,
        confidence: float,
    ) -> tuple[dict[str, Any] | None, bool]:
        """Insert a new entity. Returns (row, created). Handles unique conflict cleanly."""
        headers = {"Content-Type": "application/json", "Prefer": "return=representation"}
        payload = {
            "user_id": user_id,
            "name": name,
            "normalized_name": normalized_name,
            "entity_type": entity_type,
            "description": description,
            "confidence": confidence,
        }
        resp = self._client.post(
            f"{self.base_url}/rest/v1/knowledge_entities",
            headers=headers,
            json=payload,
            timeout=15.0,
        )
        if resp.status_code in (200, 201):
            rows = resp.json() or []
            return (rows[0] if rows else None), True
        if resp.status_code == 409 or "23505" in resp.text:
            params = {
                "select": "id,user_id,name,normalized_name,entity_type,description,confidence",
                "user_id": f"eq.{user_id}",
                "normalized_name": f"eq.{normalized_name}",
                "limit": "1",
            }
            get_resp = self._client.get(
                f"{self.base_url}/rest/v1/knowledge_entities",
                params=params,
                timeout=15.0,
            )
            if get_resp.status_code == 200:
                rows = get_resp.json() or []
                return (rows[0] if rows else None), False
            return None, False
        raise SupabaseAccessError(
            f"Could not create knowledge entity (HTTP {resp.status_code})."
        )

    def insert_entities_batch(self, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Bulk-insert new entities in a single HTTP request; falls back to per-row on conflict."""
        if not rows:
            return []
        headers = {"Content-Type": "application/json", "Prefer": "return=representation"}
        resp = self._client.post(
            f"{self.base_url}/rest/v1/knowledge_entities",
            headers=headers,
            json=rows,
            timeout=25.0,
        )
        if resp.status_code in (200, 201):
            return list(resp.json() or [])
        if resp.status_code == 409 or "23505" in resp.text:
            out: list[dict[str, Any]] = []
            for row in rows:
                resolved, _ = self.insert_entity(
                    user_id=str(row["user_id"]),
                    name=str(row["name"]),
                    normalized_name=str(row["normalized_name"]),
                    entity_type=str(row["entity_type"]),
                    description=row.get("description"),
                    confidence=float(row.get("confidence", 0.8)),
                )
                if resolved:
                    out.append(resolved)
            return out
        raise SupabaseAccessError(f"Could not create knowledge entities (HTTP {resp.status_code}).")

    def update_entity_metadata(
        self,
        entity_id: str,
        user_id: str,
        description: str | None = None,
        confidence: float | None = None,
    ) -> None:
        payload: dict[str, Any] = {}
        if description is not None:
            payload["description"] = description
        if confidence is not None:
            payload["confidence"] = confidence
        if not payload:
            return
        params = {"id": f"eq.{entity_id}", "user_id": f"eq.{user_id}"}
        headers = {"Content-Type": "application/json", "Prefer": "return=minimal"}
        resp = self._client.patch(
            f"{self.base_url}/rest/v1/knowledge_entities",
            headers=headers,
            params=params,
            json=payload,
            timeout=15.0,
        )
        if resp.status_code not in (200, 204):
            raise SupabaseAccessError(
                f"Could not update knowledge entity (HTTP {resp.status_code})."
            )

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
        """Insert a relationship edge. Returns True if created, False if duplicate."""
        headers = {"Content-Type": "application/json", "Prefer": "return=minimal"}
        payload = {
            "user_id": user_id,
            "source_entity_id": source_entity_id,
            "target_entity_id": target_entity_id,
            "relationship_type": relationship_type,
            "confidence": confidence,
            "evidence": evidence,
            "source_memory_id": source_memory_id,
        }
        resp = self._client.post(
            f"{self.base_url}/rest/v1/knowledge_relationships",
            headers=headers,
            json=payload,
            timeout=15.0,
        )
        if resp.status_code in (200, 201, 204):
            return True
        if resp.status_code == 409 or "23505" in resp.text:
            return False
        raise SupabaseAccessError(
            f"Could not create knowledge relationship (HTTP {resp.status_code})."
        )

    def insert_relationships_batch(self, rows: list[dict[str, Any]]) -> int:
        if not rows:
            return 0
        headers = {"Content-Type": "application/json", "Prefer": "return=minimal"}
        resp = self._client.post(
            f"{self.base_url}/rest/v1/knowledge_relationships",
            headers=headers,
            json=rows,
            timeout=25.0,
        )
        if resp.status_code in (200, 201, 204):
            return len(rows)
        if resp.status_code == 409 or "23505" in resp.text:
            created = 0
            for r in rows:
                if self.insert_relationship(
                    user_id=str(r["user_id"]),
                    source_entity_id=str(r["source_entity_id"]),
                    target_entity_id=str(r["target_entity_id"]),
                    relationship_type=str(r["relationship_type"]),
                    confidence=float(r.get("confidence", 0.8)),
                    evidence=r.get("evidence"),
                    source_memory_id=str(r["source_memory_id"]),
                ):
                    created += 1
            return created
        raise SupabaseAccessError(
            f"Could not create knowledge relationships (HTTP {resp.status_code})."
        )

    def insert_entity_memory_link(
        self,
        user_id: str,
        entity_id: str,
        memory_id: str,
        location_ref: str | None,
        excerpt: str | None,
        confidence: float,
    ) -> bool:
        """Insert an entity-memory source link. Returns True if created, False if duplicate."""
        headers = {"Content-Type": "application/json", "Prefer": "return=minimal"}
        payload = {
            "user_id": user_id,
            "entity_id": entity_id,
            "memory_id": memory_id,
            "location_ref": location_ref,
            "excerpt": excerpt,
            "confidence": confidence,
        }
        resp = self._client.post(
            f"{self.base_url}/rest/v1/knowledge_entity_memories",
            headers=headers,
            json=payload,
            timeout=15.0,
        )
        if resp.status_code in (200, 201, 204):
            return True
        if resp.status_code == 409 or "23505" in resp.text:
            return False
        raise SupabaseAccessError(
            f"Could not link entity to memory (HTTP {resp.status_code})."
        )

    def insert_entity_memory_links_batch(self, rows: list[dict[str, Any]]) -> int:
        if not rows:
            return 0
        headers = {"Content-Type": "application/json", "Prefer": "return=minimal"}
        resp = self._client.post(
            f"{self.base_url}/rest/v1/knowledge_entity_memories",
            headers=headers,
            json=rows,
            timeout=25.0,
        )
        if resp.status_code in (200, 201, 204):
            return len(rows)
        if resp.status_code == 409 or "23505" in resp.text:
            created = 0
            for r in rows:
                if self.insert_entity_memory_link(
                    user_id=str(r["user_id"]),
                    entity_id=str(r["entity_id"]),
                    memory_id=str(r["memory_id"]),
                    location_ref=r.get("location_ref"),
                    excerpt=r.get("excerpt"),
                    confidence=float(r.get("confidence", 0.8)),
                ):
                    created += 1
            return created
        raise SupabaseAccessError(f"Could not link entities to memory (HTTP {resp.status_code}).")

    def get_memory_graph_status(self, memory_id: str, user_id: str) -> dict[str, int]:
        link_params = {
            "select": "entity_id",
            "memory_id": f"eq.{memory_id}",
            "user_id": f"eq.{user_id}",
        }
        rel_params = {
            "select": "id",
            "source_memory_id": f"eq.{memory_id}",
            "user_id": f"eq.{user_id}",
        }
        link_resp = self._client.get(
            f"{self.base_url}/rest/v1/knowledge_entity_memories",
            params=link_params,
            timeout=15.0,
        )
        rel_resp = self._client.get(
            f"{self.base_url}/rest/v1/knowledge_relationships",
            params=rel_params,
            timeout=15.0,
        )
        if link_resp.status_code != 200 or rel_resp.status_code != 200:
            raise SupabaseAccessError("Could not read graph status for this memory.")
        links = list(link_resp.json() or [])
        rels = list(rel_resp.json() or [])
        unique_entities = {str(r["entity_id"]) for r in links if r.get("entity_id")}
        return {
            "entity_count": len(unique_entities),
            "entity_memory_link_count": len(links),
            "relationship_count": len(rels),
        }
