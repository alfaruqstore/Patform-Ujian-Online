import { DEFAULT_PACKAGES, DEFAULT_QUESTIONS } from './data/sampleQuestions';

// Mock DB Instance
export const db = { name: 'katakita-local-db' };

// Mock Auth Instance
export const auth = {
  currentUser: null as any,
  onAuthStateChanged: (cb: (user: any) => void) => {
    // Invoke immediately with null for mock client context
    setTimeout(() => cb(null), 0);
    return () => {};
  }
};

// Map collection path to localStorage key to maintain consistency with existing data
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

// Global Registry of collection onSnapshot listeners for cross-component real-time updates
const activeListeners: { [path: string]: Array<(snapshot: any) => void> } = {};

function notifyPathChange(path: string) {
  if (activeListeners[path]) {
    getDocs({ type: 'collection', path } as any).then(snapshot => {
      activeListeners[path].forEach(cb => {
        try {
          cb(snapshot);
        } catch (err) {
          console.error(`Error in onSnapshot listener for path "${path}":`, err);
        }
      });
    });
  }
}

// Firebase core app mock
export function initializeApp() { return {}; }
export function getApps() { return [{}]; }
export function getApp() { return {}; }
export function getAuth() { return auth; }
export function getFirestore() { return db; }

// Firestore core functions mock
export function collection(dbInstance: any, path: string) {
  return { type: 'collection', path };
}

export function doc(dbInstance: any, path: string, docId?: string) {
  return { type: 'doc', path, id: docId };
}

export function query(collectionRef: any, ...constraints: any[]) {
  return {
    ...collectionRef,
    constraints: [...(collectionRef.constraints || []), ...constraints]
  };
}

export function where(field: string, operator: string, val: any) {
  return { type: 'where', field, operator, val };
}

// Get documents from localStorage with fallback seed data
export async function getDocs(ref: any) {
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
    // Seed initial data to local database if not present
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

  // Filter items matching query constraints (for user lookups etc.)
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
    // Generate/fetch standard identifier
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

// Get single doc helper
export async function getDoc(docRef: any) {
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

// Writes document directly with automatic propagation
export async function setDoc(docRef: any, data: any, options?: any) {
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
  // Keep key identifiers clean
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

// Deletes document directly with automatic propagation
export async function deleteDoc(docRef: any) {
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

// Handles real-time listener subscription
export function onSnapshot(ref: any, callback: any, errorCallback?: any) {
  const path = ref.path;
  if (!path) return () => {};

  if (!activeListeners[path]) {
    activeListeners[path] = [];
  }
  activeListeners[path].push(callback);

  // Trigger initial snapshot rendering immediately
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

  // Return unsubscribe cleanup handler
  return () => {
    activeListeners[path] = (activeListeners[path] || []).filter(cb => cb !== callback);
  };
}

// Mock test connection endpoint
export async function getDocFromServer(docRef: any) {
  return getDoc(docRef);
}

export async function testConnection() {
  console.log("Vercel-native local persistent DB initialized successfully.");
  return Promise.resolve();
}

testConnection();
