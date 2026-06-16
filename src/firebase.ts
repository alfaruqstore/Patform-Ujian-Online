import { DEFAULT_PACKAGES, DEFAULT_QUESTIONS } from './data/sampleQuestions';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getFirestore, 
  collection as firestoreCollection, 
  doc as firestoreDoc, 
  query as firestoreQuery, 
  where as firestoreWhere, 
  getDocs as firestoreGetDocs, 
  getDoc as firestoreGetDoc, 
  setDoc as firestoreSetDoc, 
  deleteDoc as firestoreDeleteDoc, 
  onSnapshot as firestoreOnSnapshot,
  getDocFromServer as firestoreGetDocFromServer
} from 'firebase/firestore';

// Define Firebase Config Type
export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

// ---------------------------------------------------------
// 1. DYNAMIC FIREBASE RESOLUTION
// ---------------------------------------------------------
let firebaseApp: any = null;
let firestoreDb: any = null;
let isRealFirebase = false;

// Try to load from environment variables first (standard Vercel flow)
const envConfig: FirebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

// Try to load from localStorage (dynamic Admin input)
let savedConfig: FirebaseConfig | null = null;
const rawSaved = localStorage.getItem('katakita_firebase_config_keys');
if (rawSaved) {
  try {
    savedConfig = JSON.parse(rawSaved);
  } catch {
    savedConfig = null;
  }
}

const activeConfig = (envConfig.apiKey && envConfig.projectId) 
  ? envConfig 
  : (savedConfig && savedConfig.apiKey && savedConfig.projectId) 
    ? savedConfig 
    : null;

if (activeConfig) {
  try {
    if (getApps().length === 0) {
      firebaseApp = initializeApp(activeConfig);
    } else {
      firebaseApp = getApp();
    }
    firestoreDb = getFirestore(firebaseApp);
    isRealFirebase = true;
    console.log("🔥 Connected successfully to Cloud Firebase Firestore:", activeConfig.projectId);
  } catch (err) {
    console.error("❌ Failed to initialize Real Firebase with provided credentials. Falling back to Local Engine:", err);
    isRealFirebase = false;
  }
} else {
  console.log("✏️ No Firebase credentials found. Operating in Native Vercel Mock Local Database Mode.");
}

export function getActiveFirebaseConfig(): FirebaseConfig | null {
  return activeConfig;
}

export function saveDynamicFirebaseConfig(config: FirebaseConfig) {
  if (config.apiKey && config.projectId) {
    localStorage.setItem('katakita_firebase_config_keys', JSON.stringify(config));
    window.location.reload(); // Reload to trigger connection initialization
  }
}

export function removeDynamicFirebaseConfig() {
  localStorage.removeItem('katakita_firebase_config_keys');
  window.location.reload();
}

export { isRealFirebase };

// ---------------------------------------------------------
// 2. MOCK / LOCALSTORAGE DATABASE ENGINE BACKEND
// ---------------------------------------------------------
export const db = firestoreDb || { name: 'katakita-local-db' };

export const auth = {
  currentUser: null as any,
  onAuthStateChanged: (cb: (user: any) => void) => {
    setTimeout(() => cb(null), 0);
    return () => {};
  }
};

function getStorageKey(path: string): string {
  switch (path) {
    case 'packages': return 'katakita_packages';
    case 'questions': return 'katakita_questions';
    case 'locks': return 'katakita_subtest_locks';
    case 'attempts': return 'katakita_student_attempts';
    case 'users': return 'katakita_users';
    default: return `katakita_db_${path}`;
  }
}

// Global registry of mock onSnapshot listeners in this tab
const activeListeners: { [path: string]: Array<(snapshot: any) => void> } = {};

function notifyPathChange(path: string) {
  if (activeListeners[path]) {
    getDocs({ type: 'collection', path } as any).then(snapshot => {
      activeListeners[path].forEach(cb => {
        try {
          cb(snapshot);
        } catch (err) {
          console.error(`Error in onSnapshot helper for "${path}":`, err);
        }
      });
    });
  }
}

// Cross-tab synchronization trigger
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key && event.key.startsWith('katakita_')) {
      // Find matching path
      let matchPath: string | null = null;
      if (event.key === 'katakita_packages') matchPath = 'packages';
      else if (event.key === 'katakita_questions') matchPath = 'questions';
      else if (event.key === 'katakita_subtest_locks') matchPath = 'locks';
      else if (event.key === 'katakita_student_attempts') matchPath = 'attempts';
      else if (event.key === 'katakita_users') matchPath = 'users';

      if (matchPath && activeListeners[matchPath]) {
        notifyPathChange(matchPath);
      }
    }
  });
}

// ---------------------------------------------------------
// 3. EXPORT UNIFIED DATABASE PRIMITIVES (FIRESTORE OR MOCK)
// ---------------------------------------------------------
export function collection(dbInstance: any, path: string) {
  if (isRealFirebase) {
    return firestoreCollection(firestoreDb, path);
  }
  return { type: 'collection', path };
}

export function doc(dbInstance: any, path: string, docId?: string) {
  if (isRealFirebase) {
    return firestoreDoc(firestoreDb, path, docId || '');
  }
  return { type: 'doc', path, id: docId };
}

export function query(collectionRef: any, ...constraints: any[]) {
  if (isRealFirebase) {
    return firestoreQuery(collectionRef, ...constraints);
  }
  return {
    ...collectionRef,
    constraints: [...(collectionRef.constraints || []), ...constraints]
  };
}

export function where(field: string, operator: string, val: any) {
  if (isRealFirebase) {
    return firestoreWhere(field, operator as any, val);
  }
  return { type: 'where', field, operator, val };
}

export async function getDocs(ref: any): Promise<any> {
  if (isRealFirebase) {
    return firestoreGetDocs(ref);
  }

  const path = ref.path;
  const key = getStorageKey(path);
  const raw = localStorage.getItem(key);
  let items: any[] = [];

  if (raw) {
    try {
      items = JSON.parse(raw);
    } catch {
      items = [];
    }
  } else {
    // Seed standard defaults if not present
    if (path === 'packages') {
      items = [...DEFAULT_PACKAGES];
      localStorage.setItem(key, JSON.stringify(items));
    } else if (path === 'questions') {
      items = [...DEFAULT_QUESTIONS];
      localStorage.setItem(key, JSON.stringify(items));
    } else if (path === 'locks') {
      const initialLocks: { packageId: string; isPremium: boolean }[] = DEFAULT_PACKAGES.map(p => ({
        packageId: p.id,
        isPremium: !!p.isPremium
      }));
      items = initialLocks;
      localStorage.setItem(key, JSON.stringify(items));
    } else {
      items = [];
    }
  }

  // Filter items matching query mock constraints
  if (ref.constraints && ref.constraints.length > 0) {
    items = items.filter((item: any) => {
      return ref.constraints.every((c: any) => {
        if (!c || c.type !== 'where') return true;
        const itemVal = item[c.field];
        if (c.operator === '==') {
          if (c.field === 'email' && typeof itemVal === 'string' && typeof c.val === 'string') {
            return itemVal.toLowerCase().trim() === c.val.toLowerCase().trim();
          }
          return itemVal === c.val;
        }
        return true;
      });
    });
  }

  const docs = items.map((item: any) => {
    const id = item.id || item.packageId || 'default-id';
    return {
      id,
      data: () => item
    };
  });

  return {
    empty: docs.length === 0,
    docs,
    forEach: (cb: any) => docs.forEach(cb)
  };
}

export async function getDoc(docRef: any): Promise<any> {
  if (isRealFirebase) {
    return firestoreGetDoc(docRef);
  }

  const { path, id } = docRef;
  const key = getStorageKey(path);
  const raw = localStorage.getItem(key);
  let items: any[] = [];
  
  if (raw) {
    try {
      items = JSON.parse(raw);
    } catch {
      items = [];
    }
  } else {
    if (path === 'packages') items = [...DEFAULT_PACKAGES];
    else if (path === 'questions') items = [...DEFAULT_QUESTIONS];
  }

  const found = items.find((item: any) => (item.id === id || item.packageId === id));

  return {
    exists: () => !!found,
    id,
    data: () => found
  };
}

// Trigger initial cloud sync of default questions/packages on first launch of Real Firebase
async function checkAndSeedRealFirebase() {
  if (!isRealFirebase) return;
  try {
    const pkgsCol = firestoreCollection(firestoreDb, 'packages');
    const snap = await firestoreGetDocs(pkgsCol);
    if (snap.empty) {
      console.log('☁️ Real Database is empty. Seeding default content safely onto Firebase Cloud...');
      for (const p of DEFAULT_PACKAGES) {
        await firestoreSetDoc(firestoreDoc(firestoreDb, 'packages', p.id), p);
      }
      for (const q of DEFAULT_QUESTIONS) {
        await firestoreSetDoc(firestoreDoc(firestoreDb, 'questions', q.id), q);
      }
      for (const p of DEFAULT_PACKAGES) {
        await firestoreSetDoc(firestoreDoc(firestoreDb, 'locks', p.id), { packageId: p.id, isPremium: p.isPremium || false });
      }
      console.log('☁️ Seeding complete.');
    }
  } catch (err) {
    console.warn('Silent seeding warning:', err);
  }
}

setTimeout(checkAndSeedRealFirebase, 1000);

export async function setDoc(docRef: any, data: any, options?: any): Promise<any> {
  if (isRealFirebase) {
    return firestoreSetDoc(docRef, data, options);
  }

  const { path, id } = docRef;
  const key = getStorageKey(path);
  const raw = localStorage.getItem(key);
  let items: any[] = [];

  if (raw) {
    try {
      items = JSON.parse(raw);
    } catch {
      items = [];
    }
  } else {
    if (path === 'packages') items = [...DEFAULT_PACKAGES];
    else if (path === 'questions') items = [...DEFAULT_QUESTIONS];
    else if (path === 'locks') {
      items = DEFAULT_PACKAGES.map(p => ({
        packageId: p.id,
        isPremium: !!p.isPremium
      }));
    }
  }

  const record = { ...data };
  if (!record.id && path !== 'locks') {
    record.id = id;
  }

  const idx = items.findIndex((item: any) => (item.id === id || item.packageId === id));

  if (idx > -1) {
    if (options && options.merge) {
      items[idx] = { ...items[idx], ...record };
    } else {
      items[idx] = record;
    }
  } else {
    items.push(record);
  }

  localStorage.setItem(key, JSON.stringify(items));
  notifyPathChange(path);
  return Promise.resolve();
}

export async function deleteDoc(docRef: any): Promise<any> {
  if (isRealFirebase) {
    return firestoreDeleteDoc(docRef);
  }

  const { path, id } = docRef;
  const key = getStorageKey(path);
  const raw = localStorage.getItem(key);
  if (!raw) return Promise.resolve();

  let items: any[] = [];
  try {
    items = JSON.parse(raw);
  } catch {
    items = [];
  }

  items = items.filter((item: any) => (item.id !== id && item.packageId !== id));
  localStorage.setItem(key, JSON.stringify(items));
  notifyPathChange(path);
  return Promise.resolve();
}

export function onSnapshot(ref: any, callback: any, errorCallback?: any) {
  if (isRealFirebase) {
    return firestoreOnSnapshot(ref, callback, errorCallback);
  }

  const path = ref.path;
  if (!path) return () => {};

  if (!activeListeners[path]) {
    activeListeners[path] = [];
  }
  activeListeners[path].push(callback);

  // Trigger initial render cycle immediately
  setTimeout(() => {
    if (ref.type === 'collection') {
      getDocs(ref).then(snap => callback(snap)).catch(err => {
        if (errorCallback) errorCallback(err);
      });
    } else {
      getDoc(ref).then(snap => callback(snap)).catch(err => {
        if (errorCallback) errorCallback(err);
      });
    }
  }, 0);

  return () => {
    activeListeners[path] = (activeListeners[path] || []).filter(cb => cb !== callback);
  };
}

export async function getDocFromServer(docRef: any) {
  if (isRealFirebase) {
    return firestoreGetDocFromServer(docRef);
  }
  return getDoc(docRef);
}
