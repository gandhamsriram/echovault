import { getSupabaseClient } from '../lib/supabase';
import type { MemoryRow } from '../types/database';
import {
  buildStoragePath,
  deriveTitleFromFileName,
  MEMORY_BUCKET,
  resolveDisplayFileName,
  validateMemoryFile,
} from '../utils/fileValidation';

const MEMORY_COLUMNS =
  'id, user_id, title, description, file_type, file_name, file_size, mime_type, storage_path, source_type, processing_status, processing_error, processed_at, chunk_count, created_at, updated_at';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

async function requireAuthenticatedUserId(): Promise<string> {
  const client = getSupabaseClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) {
    throw new Error('You must be signed in to access Memory Vault.');
  }
  return data.user.id;
}

export async function listMemories(): Promise<MemoryRow[]> {
  const userId = await requireAuthenticatedUserId();
  const client = getSupabaseClient();

  const { data, error } = await client
    .from('memories')
    .select(MEMORY_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as MemoryRow[];
}

export async function uploadMemoryFile(
  file: File,
  existingFileNames: Set<string>,
  onProgress?: (percent: number) => void,
): Promise<MemoryRow> {
  const validation = validateMemoryFile(file);
  if (!validation.valid || !validation.info) {
    throw new Error(validation.error ?? 'Invalid file.');
  }

  const userId = await requireAuthenticatedUserId();
  const client = getSupabaseClient();
  const { fileType, mimeType, sanitizedFileName } = validation.info;

  const displayFileName = resolveDisplayFileName(file.name, existingFileNames);
  const storagePath = buildStoragePath(userId, sanitizedFileName);

  onProgress?.(20);

  // 1. Upload file binary to private Storage bucket under <user_id>/...
  const { error: uploadError } = await client.storage
    .from(MEMORY_BUCKET)
    .upload(storagePath, file, {
      contentType: mimeType,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Storage upload failed: ${uploadError.message}`);
  }

  onProgress?.(70);

  // 2. Insert metadata row in public.memories; roll back Storage object on failure
  const { data, error: dbError } = await client
    .from('memories')
    .insert({
      user_id: userId,
      title: deriveTitleFromFileName(displayFileName),
      description: null,
      file_type: fileType,
      file_name: displayFileName,
      file_size: file.size,
      mime_type: mimeType,
      storage_path: storagePath,
      source_type: 'upload',
    })
    .select(MEMORY_COLUMNS)
    .single();

  if (dbError) {
    // Cleanup orphaned Storage object so Storage and DB remain consistent
    await client.storage.from(MEMORY_BUCKET).remove([storagePath]);
    throw new Error(`Database record creation failed: ${dbError.message}`);
  }

  onProgress?.(100);
  return data as MemoryRow;
}

export async function getSignedPreviewUrl(
  storagePath: string,
  expiresInSeconds = 120,
): Promise<string> {
  await requireAuthenticatedUserId();
  const client = getSupabaseClient();

  const { data, error } = await client.storage
    .from(MEMORY_BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? 'Could not create secure preview URL.');
  }

  return data.signedUrl;
}

export async function downloadMemoryBlob(storagePath: string): Promise<Blob> {
  await requireAuthenticatedUserId();
  const client = getSupabaseClient();

  const { data, error } = await client.storage.from(MEMORY_BUCKET).download(storagePath);
  if (error || !data) {
    throw new Error(error?.message ?? 'File download failed.');
  }

  return data;
}

export async function downloadMemoryFile(memory: MemoryRow): Promise<void> {
  if (!memory.storage_path) {
    throw new Error('This memory does not have an attached file.');
  }

  const blob = await downloadMemoryBlob(memory.storage_path);
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = memory.file_name || memory.title || 'download';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export async function readTextMemoryPreview(
  storagePath: string,
  maxChars = 12_000,
): Promise<string> {
  const blob = await downloadMemoryBlob(storagePath);
  const text = await blob.text();
  if (text.length > maxChars) {
    return `${text.slice(0, maxChars)}\n\n… (preview truncated — download file to view full content)`;
  }
  return text;
}

export async function renameMemoryTitle(memoryId: string, newTitle: string): Promise<MemoryRow> {
  const trimmed = newTitle.trim();
  if (!trimmed) {
    throw new Error('Title cannot be empty.');
  }

  const userId = await requireAuthenticatedUserId();
  const client = getSupabaseClient();

  const { data, error } = await client
    .from('memories')
    .update({ title: trimmed })
    .eq('id', memoryId)
    .eq('user_id', userId)
    .select(MEMORY_COLUMNS)
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as MemoryRow;
}

export async function deleteMemory(memory: MemoryRow): Promise<void> {
  const userId = await requireAuthenticatedUserId();
  const client = getSupabaseClient();

  // Delete Storage object first when present so we never leave an orphaned file on error.
  if (memory.storage_path) {
    const { error: storageError } = await client.storage
      .from(MEMORY_BUCKET)
      .remove([memory.storage_path]);

    if (storageError) {
      throw new Error(`Could not delete file from storage: ${storageError.message}`);
    }
  }

  const { error: dbError } = await client
    .from('memories')
    .delete()
    .eq('id', memory.id)
    .eq('user_id', userId);

  if (dbError) {
    throw new Error(`File removed from storage, but database delete failed: ${dbError.message}`);
  }
}

export async function triggerMemoryProcessing(
  memoryId: string,
  forceRetry = false,
): Promise<{ status: string; message: string }> {
  const client = getSupabaseClient();
  const { data, error } = await client.auth.getSession();
  const accessToken = data.session?.access_token;

  if (error || !accessToken) {
    throw new Error('You must be signed in to process files.');
  }

  const response = await fetch(
    `${API_BASE_URL}/api/v1/memories/${encodeURIComponent(memoryId)}/process`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ force_retry: forceRetry }),
    },
  );

  const payload = (await response.json().catch(() => ({}))) as {
    status?: string;
    message?: string;
    detail?: string;
  };

  if (!response.ok) {
    throw new Error(payload.detail || payload.message || `Processing failed (HTTP ${response.status}).`);
  }

  return {
    status: payload.status ?? 'processing',
    message: payload.message ?? 'Processing started.',
  };
}

export async function fetchMemoryPreviewPdfBlob(memoryId: string): Promise<Blob> {
  const client = getSupabaseClient();
  const { data, error } = await client.auth.getSession();
  const accessToken = data.session?.access_token;

  if (error || !accessToken) {
    throw new Error('You must be signed in to preview this file.');
  }

  const response = await fetch(
    `${API_BASE_URL}/api/v1/memories/${encodeURIComponent(memoryId)}/preview-pdf`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as {
      detail?: string;
      message?: string;
    };
    throw new Error(payload.detail || payload.message || `Visual preview failed (HTTP ${response.status}).`);
  }

  return await response.blob();
}
