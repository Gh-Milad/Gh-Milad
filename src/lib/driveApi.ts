export const DEFAULT_FOLDER_ID = '1aDBigpEpz2ZTbw7WxVkyWAveW0M1JYae';
export const DEFAULT_FOLDER_URL = `https://drive.google.com/drive/folders/${DEFAULT_FOLDER_ID}`;

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface DriveFolderMeta {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
}

export const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';

export function extractDriveFolderId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch) return folderMatch[1];

  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParamMatch) return idParamMatch[1];

  if (/^[a-zA-Z0-9_-]{10,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export class DriveAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DriveAuthError';
  }
}

async function driveFetch(url: string, accessToken: string): Promise<Response> {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401) {
    throw new DriveAuthError('Your Google session expired. Please sign in again.');
  }

  if (!res.ok) {
    let detail = `Google Drive request failed (${res.status})`;
    try {
      const errJson = await res.json();
      if (errJson?.error?.message) {
        detail = errJson.error.message;
      }
    } catch {
      // ignore JSON parse error
    }
    throw new Error(detail);
  }

  return res;
}

export async function fetchFolderMeta(
  folderId: string,
  accessToken: string
): Promise<DriveFolderMeta> {
  const params = new URLSearchParams({
    fields: 'id,name,mimeType,webViewLink',
    supportsAllDrives: 'true',
  });
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?${params}`,
    accessToken
  );
  return res.json();
}

export async function listFolderFiles(
  folderId: string,
  accessToken: string
): Promise<DriveFileItem[]> {
  const safeId = folderId.replace(/'/g, "\\'");
  const params = new URLSearchParams({
    q: `'${safeId}' in parents and trashed = false`,
    fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink)',
    orderBy: 'folder,name',
    pageSize: '100',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?${params}`,
    accessToken
  );
  const data = await res.json();
  return Array.isArray(data.files) ? data.files : [];
}

export function isPreviewableFile(file: DriveFileItem): boolean {
  if (file.mimeType === FOLDER_MIME_TYPE) return false;
  if (
    file.mimeType === 'application/vnd.google-apps.document' ||
    file.mimeType === 'application/vnd.google-apps.spreadsheet'
  ) {
    return true;
  }
  if (file.mimeType.startsWith('text/')) return true;
  if (
    file.mimeType === 'application/json' ||
    file.mimeType === 'application/javascript' ||
    file.mimeType === 'application/xml'
  ) {
    return true;
  }
  const lower = file.name.toLowerCase();
  return /\.(r|rmd|qmd|py|ipynb|md|txt|csv|tsv|json|yml|yaml|sql|sh|html|css|ts|tsx|js)$/.test(
    lower
  );
}

export async function fetchFilePreviewText(
  file: DriveFileItem,
  accessToken: string
): Promise<string> {
  if (file.mimeType === 'application/vnd.google-apps.document') {
    const res = await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        file.id
      )}/export?mimeType=text/plain`,
      accessToken
    );
    return res.text();
  }

  if (file.mimeType === 'application/vnd.google-apps.spreadsheet') {
    const res = await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        file.id
      )}/export?mimeType=text/csv`,
      accessToken
    );
    return res.text();
  }

  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      file.id
    )}?alt=media&supportsAllDrives=true`,
    accessToken
  );
  const text = await res.text();
  const maxChars = 100_000;
  return text.length > maxChars
    ? `${text.slice(0, maxChars)}\n\n... (preview truncated)`
    : text;
}
