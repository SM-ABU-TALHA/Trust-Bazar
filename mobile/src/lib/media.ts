import { File } from 'expo-file-system';

import { apiData } from './api';
import type { MediaSignItem } from './types';

type Purpose = 'kyc' | 'listing' | 'profile';

/**
 * Direct-to-storage upload (API §13.2/13.3): sign → PUT the bytes → complete.
 * The image never passes through the API server.
 */
export async function uploadImage(input: {
  purpose: Purpose;
  uri: string;
  sizeBytes: number;
  contentType?: string;
}): Promise<string> {
  const contentType = input.contentType ?? 'image/jpeg';
  const signed = await apiData<{ uploads: MediaSignItem[] }>('/media/sign', {
    method: 'POST',
    body: {
      purpose: input.purpose,
      contentType,
      sizeBytes: input.sizeBytes > 0 ? input.sizeBytes : 1,
      count: 1,
    },
  });

  const upload = signed.uploads[0];
  if (!upload) throw new Error('No upload slot returned');

  const file = new File(input.uri);
  const response = await fetch(upload.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: file,
  });
  if (!response.ok) throw new Error('Upload failed');

  await apiData(`/media/${upload.mediaId}/complete`, { method: 'POST' });
  return upload.mediaId;
}
