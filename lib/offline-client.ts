"use client";

type StoredField = {
  name: string;
  value: string | Blob;
  fileName?: string;
};

type StoredUpload = {
  id: string;
  /** "<companyId>:<userId>" — uploads are only ever sent by the account that saved them. */
  owner?: string;
  endpoint: string;
  fields: StoredField[];
  createdAt: string;
};

const DB_NAME = "logipay-offline";

// Everything offline (queued actions, queued files, cached portal data) belongs to one company + user,
// so a second account on the same phone never sees or sends someone else's data.
let currentOwner = "";
export function setOfflineOwner(companyId: string, userId: string | number) {
  currentOwner = `${companyId}:${userId}`;
}
export function offlineOwner() {
  return currentOwner;
}

/** Result of a sync: sent, still waiting, rejected by the server, and whether the user must log in again. */
export type SyncResult = { sent: number; remaining: number; rejected: number; loginRequired: boolean };
const DB_VERSION = 1;

function openOfflineDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("uploads")) database.createObjectStore("uploads", { keyPath: "id" });
      if (!database.objectStoreNames.contains("snapshots")) database.createObjectStore("snapshots", { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Offline-Speicher nicht verfügbar"));
  });
}

function transactionDone(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("Offline-Speicherfehler"));
    transaction.onabort = () => reject(transaction.error || new Error("Offline-Speicher abgebrochen"));
  });
}

export async function queueOfflineUpload(endpoint: string, formData: FormData) {
  const database = await openOfflineDatabase();
  const fields: StoredField[] = [];
  for (const [name, value] of formData.entries()) {
    if (value instanceof File) fields.push({ name, value, fileName: value.name });
    else fields.push({ name, value: String(value) });
  }
  const transaction = database.transaction("uploads", "readwrite");
  transaction.objectStore("uploads").put({
    id: crypto.randomUUID(),
    owner: currentOwner,
    endpoint,
    fields,
    createdAt: new Date().toISOString(),
  } satisfies StoredUpload);
  await transactionDone(transaction);
  database.close();
}

async function readUploads() {
  const database = await openOfflineDatabase();
  const transaction = database.transaction("uploads", "readonly");
  const request = transaction.objectStore("uploads").getAll();
  const uploads = await new Promise<StoredUpload[]>((resolve, reject) => {
    request.onsuccess = () => resolve((request.result || []) as StoredUpload[]);
    request.onerror = () => reject(request.error);
  });
  await transactionDone(transaction);
  database.close();
  // Old entries without owner were saved before accounts were separated; they belong to whoever opens the app next.
  return uploads.filter((upload) => !upload.owner || upload.owner === currentOwner).sort((left, right) => left.createdAt.localeCompare(right.createdAt));
}

async function deleteUpload(id: string) {
  const database = await openOfflineDatabase();
  const transaction = database.transaction("uploads", "readwrite");
  transaction.objectStore("uploads").delete(id);
  await transactionDone(transaction);
  database.close();
}

export async function countOfflineUploads() {
  return (await readUploads()).length;
}

export async function flushOfflineUploads(): Promise<SyncResult> {
  const uploads = await readUploads();
  let sent = 0, rejected = 0, loginRequired = false;
  for (const upload of uploads) {
    const formData = new FormData();
    for (const field of upload.fields) {
      if (field.value instanceof Blob) formData.append(field.name, field.value, field.fileName || "upload");
      else formData.append(field.name, field.value);
    }
    let response: Response;
    try {
      response = await fetch(upload.endpoint, { method: "POST", body: formData });
    } catch {
      break; // still offline: keep everything for the next attempt
    }
    if (response.ok) { await deleteUpload(upload.id); sent += 1; continue; }
    // Session expired: keep the file and stop until the user has logged in again.
    if (response.status === 401) { loginRequired = true; break; }
    // Server busy or temporary problem: keep it.
    if (response.status >= 500 || response.status === 408 || response.status === 429) continue;
    // The server refused this upload for good (e.g. file too large, no permission): drop it, but report it.
    await deleteUpload(upload.id);
    rejected += 1;
  }
  return { sent, remaining: Math.max(0, uploads.length - sent - rejected), rejected, loginRequired };
}

export async function savePortalSnapshot(key: string, value: unknown) {
  const database = await openOfflineDatabase();
  const transaction = database.transaction("snapshots", "readwrite");
  transaction.objectStore("snapshots").put({ key: `${currentOwner}|${key}`, value, updatedAt: new Date().toISOString() });
  await transactionDone(transaction);
  database.close();
}

export async function loadPortalSnapshot<T>(key: string) {
  const database = await openOfflineDatabase();
  const transaction = database.transaction("snapshots", "readonly");
  const request = transaction.objectStore("snapshots").get(`${currentOwner}|${key}`);
  const result = await new Promise<{ value?: T } | undefined>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result as { value?: T } | undefined);
    request.onerror = () => reject(request.error);
  });
  await transactionDone(transaction);
  database.close();
  return result?.value;
}

/** On logout: forget this account's cached portal data (queued, unsent work stays and is sent after the next login). */
export async function clearPortalSnapshots() {
  const database = await openOfflineDatabase();
  const transaction = database.transaction("snapshots", "readwrite");
  const store = transaction.objectStore("snapshots");
  const request = store.getAllKeys();
  request.onsuccess = () => {
    for (const key of request.result) if (String(key).startsWith(`${currentOwner}|`) || !String(key).includes("|")) store.delete(key);
  };
  await transactionDone(transaction);
  database.close();
}

// ---- Queued portal actions (JSON), stored per account in localStorage ----

const LEGACY_QUEUE = "logipay_offline_queue";
const queueKey = () => `${LEGACY_QUEUE}:${currentOwner}`;

function readQueue(): Record<string, unknown>[] {
  try {
    const own = JSON.parse(localStorage.getItem(queueKey()) || "[]") as Record<string, unknown>[];
    const legacy = JSON.parse(localStorage.getItem(LEGACY_QUEUE) || "[]") as Record<string, unknown>[];
    if (legacy.length) { localStorage.removeItem(LEGACY_QUEUE); localStorage.setItem(queueKey(), JSON.stringify([...legacy, ...own].slice(-50))); return [...legacy, ...own].slice(-50); }
    return own;
  } catch { return []; }
}

export function queueOfflineAction(payload: Record<string, unknown>) {
  const queue = readQueue();
  queue.push(payload);
  localStorage.setItem(queueKey(), JSON.stringify(queue.slice(-50)));
}

export function countOfflineActions() {
  return readQueue().length;
}

export async function flushOfflineActions(): Promise<SyncResult> {
  const queue = readQueue();
  const remaining: Record<string, unknown>[] = [];
  let sent = 0, rejected = 0, loginRequired = false;
  for (const [index, payload] of queue.entries()) {
    if (loginRequired) { remaining.push(payload); continue; }
    let response: Response;
    try {
      response = await fetch("/api/portal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    } catch {
      remaining.push(...queue.slice(index)); break;
    }
    if (response.ok) sent += 1;
    else if (response.status === 401) { loginRequired = true; remaining.push(payload); }
    else if (response.status >= 500 || response.status === 408 || response.status === 429) remaining.push(payload);
    else rejected += 1;
  }
  localStorage.setItem(queueKey(), JSON.stringify(remaining));
  return { sent, remaining: remaining.length, rejected, loginRequired };
}
