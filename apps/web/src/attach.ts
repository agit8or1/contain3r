/** A file attached to something in the design: recorded by name, size and fingerprint, and stored with the project when that is on the server. */
import type { DocumentFile } from '@contain3r/model/v4';
import type { Editor } from './editor';
import { getLink, sha256Bytes, type ServerApi } from './server';

export const ATTACH_TYPES = '.pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.docx,.xlsx';

/** The record of the file, and what to tell about it (null: it is stored). */
export async function attachFile(ed: Editor, api: ServerApi | null | undefined, file: File, say: (text: string) => void): Promise<{ file: DocumentFile; note: string | null }> {
  say('Reading the file…');
  const buf = new Uint8Array(await file.arrayBuffer());
  const meta = { name: file.name.slice(0, 200) || 'document', mediaType: file.type || 'application/octet-stream', bytes: buf.length, sha256: await sha256Bytes(buf) };
  const link = await getLink(ed.repo, ed.store.doc.id);
  if (!api || !link) return { file: meta, note: 'Recorded by name, size and fingerprint; the file itself stays where you keep it (save the project to the server to store files with it).' };
  say('Storing the file with the project…');
  const r = await storeFile(api, link.projectId, meta.name, meta.mediaType, buf);
  return r.ok ? { file: { ...meta, storedId: r.id }, note: null } : { file: meta, note: `Not stored on the server (${r.error}); recorded by name, size and fingerprint.` };
}

async function storeFile(api: ServerApi, projectId: string, name: string, mediaType: string, buf: Uint8Array): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  const r = await api.req<{ id: string }>('POST', `projects/${encodeURIComponent(projectId)}/files`, { name, mediaType, dataBase64: btoa(bin) });
  return r.ok ? { ok: true, id: r.data.id } : { ok: false, error: r.error ?? 'refused' };
}

/** Download a stored file: the server always sends it as an attachment. */
export async function openStored(ed: Editor, api: ServerApi, file: DocumentFile): Promise<void> {
  const link = await getLink(ed.repo, ed.store.doc.id);
  if (!link || !file.storedId) return ed.toast('This project is not on the server here: the file is where it was stored first.');
  const a = document.createElement('a');
  a.href = `${api.base}projects/${encodeURIComponent(link.projectId)}/files/${encodeURIComponent(file.storedId)}`;
  a.download = file.name;
  a.click();
}
