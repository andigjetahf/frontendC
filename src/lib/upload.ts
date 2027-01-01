import { apiRequest } from './api-client';
import type { StoredFileItem } from './types';

type InitiateResponse = {
  file_id: string;
  logical_file_key: string;
  version_seq: number;
  bucket: string;
  object_key: string;
  upload_url: string;
  method: string;
  required_headers: Record<string, string>;
  expires_in_seconds: number;
};

type CompleteResponse = {
  file: StoredFileItem;
};

function putWithProgress(
  url: string,
  file: File,
  headers: Record<string, string>,
  onProgress?: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url, true);
    // Mos dergo cookies te Presigned URL e S3/MinIO (respekton CORS + SigV4)
    xhr.withCredentials = false;

    for (const [key, value] of Object.entries(headers)) {
      xhr.setRequestHeader(key, value);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
      } else {
        reject(new Error(`Ngarkimi në storage dështoi (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Gabim rrjeti gjatë ngarkimit të skedarit në storage.'));
    };

    xhr.send(file);
  });
}

/**
 * Rrjedha 2-fazore e ngarkimit ne MinIO:
 *   1) POST /api/v1/uploads/initiate -> merr Presigned PUT URL
 *   2) HTTP PUT direkt ne storage.klubet.harryfultz.local me progress bar
 *   3) POST /api/v1/uploads/:fileId/complete -> HeadObject & VersionId
 */
export async function uploadFileTwoPhase(input: {
  clubId?: string | null;
  ownerType: 'material' | 'submission' | 'school_material' | 'club_report' | 'purchase_order';
  ownerId: string;
  file: File;
  logicalFileKey?: string;
  onProgress?: (percent: number) => void;
}): Promise<StoredFileItem> {
  const mimeType = input.file.type || 'application/octet-stream';

  const initiated = await apiRequest<InitiateResponse>('/uploads/initiate', {
    method: 'POST',
    body: JSON.stringify({
      ...(input.clubId ? { club_id: input.clubId } : {}),
      owner_type: input.ownerType,
      owner_id: input.ownerId,
      ...(input.logicalFileKey ? { logical_file_key: input.logicalFileKey } : {}),
      original_filename: input.file.name,
      mime_type: mimeType,
      size_bytes: input.file.size,
    }),
  });

  await putWithProgress(
    initiated.upload_url,
    input.file,
    initiated.required_headers,
    input.onProgress,
  );

  const completed = await apiRequest<CompleteResponse>(
    `/uploads/${initiated.file_id}/complete`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
  );

  return completed.file;
}
