import { loadConfig, isFirebaseConfigured } from '../config.js';
import { DEFAULT_SCHEMES } from '../data/karnataka.js';

const LOCAL_DB_KEY = 'krishiai_real_db_v2';
const SESSION_KEY = 'krishiai_session_v1';
const CHANNEL_NAME = 'krishiai_realtime_sync';

const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;
const listeners = new Map();

let fb = {
  ready: false,
  app: null,
  auth: null,
  db: null,
  storage: null,
  mod: null,
};

function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Clean initial store with ZERO fabricated users, listings, orders, or chats.
 * Only official Karnataka & Central scheme references are pre-loaded.
 */
function createCleanInitialDb() {
  return {
    users: [],
    listings: [],
    orders: [],
    chats: [],
    messages: [],
    scans: [],
    reports: [],
    feedback: [],
    schemes: DEFAULT_SCHEMES.map((s) => ({ ...s, active: true })),
    farmLogs: [],
    wishlist: [],
    notifications: [],
  };
}

function readLocalDb() {
  try {
    const raw = localStorage.getItem(LOCAL_DB_KEY);
    if (!raw) {
      const init = createCleanInitialDb();
      localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(init));
      return init;
    }
    return JSON.parse(raw);
  } catch {
    const init = createCleanInitialDb();
    localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(init));
    return init;
  }
}

function writeLocalDb(dbState, changedCollection = '*') {
  localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(dbState));
  notifyCollection(changedCollection);
  if (channel) {
    channel.postMessage({ type: 'db_update', collection: changedCollection });
  }
}

function notifyCollection(collection) {
  for (const [col, subs] of listeners.entries()) {
    if (collection === '*' || col === collection) {
      const data = readLocalDb()[col] || [];
      subs.forEach((cb) => cb(structuredClone(data)));
    }
  }
}

if (channel) {
  channel.onmessage = (ev) => {
    if (ev.data?.type === 'db_update') {
      notifyCollection(ev.data.collection || '*');
    }
  };
}

export async function initDatabaseLayer() {
  const cfg = loadConfig();
  if (!isFirebaseConfigured(cfg)) {
    fb = { ready: false, app: null, auth: null, db: null, storage: null, mod: null };
    return { mode: 'local' };
  }
  try {
    const [appMod, authMod, fsMod, stMod] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js'),
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js'),
    ]);
    const existing = appMod.getApps();
    const app = existing.length ? existing[0] : appMod.initializeApp(cfg.firebase);
    const auth = authMod.getAuth(app);
    const db = fsMod.getFirestore(app);
    const storage = stMod.getStorage(app);
    try {
      await fsMod.enableIndexedDbPersistence(db);
    } catch {
      // Multi-tab persistence contention ignored
    }
    fb = { ready: true, app, auth, db, storage, mod: { appMod, authMod, fsMod, stMod } };
    return { mode: 'firebase' };
  } catch (err) {
    console.warn('Firebase initialization failed, using local storage mode:', err);
    fb = { ready: false, app: null, auth: null, db: null, storage: null, mod: null };
    return { mode: 'local', error: err.message };
  }
}

export function isFirebaseActive() {
  return fb.ready;
}

export function getSessionUser() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setSessionUser(user) {
  if (!user) localStorage.removeItem(SESSION_KEY);
  else localStorage.setItem(SESSION_KEY, JSON.stringify(user));
}

export async function loginUser(email, password) {
  if (fb.ready) {
    const cred = await fb.mod.authMod.signInWithEmailAndPassword(fb.auth, email, password);
    const snap = await fb.mod.fsMod.getDoc(fb.mod.fsMod.doc(fb.db, 'users', cred.user.uid));
    if (!snap.exists()) throw new Error('User profile not found in Firestore.');
    const profile = snap.data();
    if (profile.suspended) throw new Error('Account is suspended by administrator.');
    setSessionUser(profile);
    return profile;
  }
  const db = readLocalDb();
  const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password);
  if (!user) throw new Error('ಖಾತೆ ಕಂಡುಬಂದಿಲ್ಲ ಅಥವಾ ಪಾಸ್‌ವರ್ಡ್ ತಪ್ಪಾಗಿದೆ / Invalid email or password. Please create an account first.');
  if (user.suspended) throw new Error('Account is suspended by administrator.');
  const safeUser = { ...user };
  delete safeUser.password;
  setSessionUser(safeUser);
  return safeUser;
}

export async function registerUser({ name, orgName = '', email, password, role, district, taluk, phone }) {
  const safeRole = ['farmer', 'buyer', 'admin'].includes(role) ? role : 'farmer';
  if (fb.ready) {
    const cred = await fb.mod.authMod.createUserWithEmailAndPassword(fb.auth, email, password);
    const profile = {
      uid: cred.user.uid,
      name,
      orgName,
      email,
      role: safeRole,
      district,
      taluk,
      phone,
      verified: false,
      trustScore: null,
      completedOrders: 0,
      subscriptionTier: 'free_ready',
      suspended: false,
      createdAt: Date.now(),
    };
    await fb.mod.fsMod.setDoc(fb.mod.fsMod.doc(fb.db, 'users', cred.user.uid), profile);
    setSessionUser(profile);
    return profile;
  }
  const db = readLocalDb();
  if (db.users.some((u) => u.email.toLowerCase() === email.trim().toLowerCase())) {
    throw new Error('ಈ ಇಮೇಲ್ ಈಗಾಗಲೇ ನೋಂದಾಯಿತವಾಗಿದೆ / Email already registered.');
  }
  const newUser = {
    uid: uid(safeRole),
    name,
    orgName,
    email: email.trim().toLowerCase(),
    password,
    role: safeRole,
    district,
    taluk,
    phone,
    verified: false,
    trustScore: null,
    completedOrders: 0,
    subscriptionTier: 'free_ready',
    suspended: false,
    createdAt: Date.now(),
  };
  db.users.push(newUser);
  writeLocalDb(db, 'users');
  const safeUser = { ...newUser };
  delete safeUser.password;
  setSessionUser(safeUser);
  return safeUser;
}

export async function logoutUser() {
  if (fb.ready && fb.auth) {
    try {
      await fb.mod.authMod.signOut(fb.auth);
    } catch {
      // Ignore signout errors
    }
  }
  setSessionUser(null);
}

export function subscribeCollection(collectionName, callback) {
  if (fb.ready) {
    return fb.mod.fsMod.onSnapshot(fb.mod.fsMod.collection(fb.db, collectionName), (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
  }
  if (!listeners.has(collectionName)) listeners.set(collectionName, new Set());
  listeners.get(collectionName).add(callback);
  callback(structuredClone(readLocalDb()[collectionName] || []));
  return () => listeners.get(collectionName)?.delete(callback);
}

export async function createDoc(collectionName, item, customId = null) {
  const id = customId || item.id || uid(collectionName.slice(0, 4));
  const payload = { ...item, id, createdAt: item.createdAt || Date.now() };
  if (fb.ready) {
    await fb.mod.fsMod.setDoc(fb.mod.fsMod.doc(fb.db, collectionName, id), payload);
    return payload;
  }
  const db = readLocalDb();
  if (!db[collectionName]) db[collectionName] = [];
  const existingIdx = db[collectionName].findIndex((x) => (x.id || x.uid) === id);
  if (existingIdx >= 0) db[collectionName][existingIdx] = payload;
  else db[collectionName].unshift(payload);
  writeLocalDb(db, collectionName);
  return payload;
}

export async function updateDocItem(collectionName, id, patch) {
  if (fb.ready) {
    await fb.mod.fsMod.updateDoc(fb.mod.fsMod.doc(fb.db, collectionName, id), { ...patch, updatedAt: Date.now() });
    return;
  }
  const db = readLocalDb();
  const list = db[collectionName] || [];
  const idx = list.findIndex((x) => x.id === id || x.uid === id);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...patch, updatedAt: Date.now() };
    writeLocalDb(db, collectionName);
  }
}

export async function deleteDocItem(collectionName, id) {
  if (fb.ready) {
    await fb.mod.fsMod.deleteDoc(fb.mod.fsMod.doc(fb.db, collectionName, id));
    return;
  }
  const db = readLocalDb();
  db[collectionName] = (db[collectionName] || []).filter((x) => x.id !== id && x.uid !== id);
  writeLocalDb(db, collectionName);
}

export async function compressAndUploadImage(file, storagePath = 'uploads') {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 900;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  if (fb.ready && fb.storage) {
    try {
      const ref = fb.mod.stMod.ref(fb.storage, `${storagePath}/${Date.now()}_${file.name}`);
      await fb.mod.stMod.uploadString(ref, dataUrl, 'data_url');
      return await fb.mod.stMod.getDownloadURL(ref);
    } catch {
      return dataUrl;
    }
  }
  return dataUrl;
}

export function getVisiblePhone(targetUserId, viewerUser, users, orders) {
  if (!targetUserId || !viewerUser) return null;
  const target = users.find((u) => u.uid === targetUserId || u.id === targetUserId);
  if (!target || !target.phone) return null;
  if (viewerUser.uid === targetUserId || viewerUser.role === 'admin') return target.phone;
  const hasAccepted = orders.some(
    (o) =>
      (o.status === 'accepted' || o.status === 'completed') &&
      ((o.farmerId === targetUserId && o.buyerId === viewerUser.uid) ||
        (o.buyerId === targetUserId && o.farmerId === viewerUser.uid))
  );
  return hasAccepted ? target.phone : null;
}

export function maskPhone(phone) {
  if (!phone) return '••••••••••';
  return `${phone.slice(0, 4)}••••${phone.slice(-2)}`;
}

export async function pushNotification({ userId, title, body, linkView = '' }) {
  if (!userId) return;
  await createDoc('notifications', {
    userId,
    title,
    body,
    linkView,
    read: false,
    createdAt: Date.now(),
  });
}

/**
 * Atomically accepts a buyer order, deducts inventory from the farmer's listing,
 * sets initial confirmed tracking stages, and notifies the buyer.
 */
export async function acceptOrderWithInventoryUpdate(order) {
  const now = Date.now();
  const baseHistory = Array.isArray(order.stageHistory) && order.stageHistory.length
    ? [...order.stageHistory]
    : [{ stage: 'request_submitted', timestamp: order.createdAt || now }];
  baseHistory.push({ stage: 'farmer_accepted', timestamp: now });
  baseHistory.push({ stage: 'order_confirmed', timestamp: now });

  if (fb.ready) {
    const orderRef = fb.mod.fsMod.doc(fb.db, 'orders', order.id);
    const listingRef = order.listingId ? fb.mod.fsMod.doc(fb.db, 'listings', order.listingId) : null;
    await fb.mod.fsMod.runTransaction(fb.db, async (tx) => {
      if (listingRef) {
        const lSnap = await tx.get(listingRef);
        if (lSnap.exists()) {
          const lData = lSnap.data();
          const avail = Number(lData.quantityQuintal || 0);
          const req = Number(order.quantityQuintal || 0);
          if (avail < req) {
            throw new Error(`Insufficient remaining crop inventory (${avail} qtl available, ${req} qtl requested).`);
          }
          const nextQty = Number((avail - req).toFixed(2));
          tx.update(listingRef, {
            quantityQuintal: nextQty,
            status: nextQty <= 0 ? 'sold' : lData.status,
            updatedAt: now,
          });
        }
      }
      tx.update(orderRef, {
        status: 'accepted',
        stageIndex: 2,
        stageHistory: baseHistory,
        updatedAt: now,
      });
    });
  } else {
    const db = readLocalDb();
    const lIdx = (db.listings || []).findIndex((l) => l.id === order.listingId);
    if (lIdx >= 0) {
      const avail = Number(db.listings[lIdx].quantityQuintal || 0);
      const req = Number(order.quantityQuintal || 0);
      if (avail < req) {
        throw new Error(`Insufficient remaining crop inventory (${avail} qtl available, ${req} qtl requested).`);
      }
      const nextQty = Number((avail - req).toFixed(2));
      db.listings[lIdx] = {
        ...db.listings[lIdx],
        quantityQuintal: nextQty,
        status: nextQty <= 0 ? 'sold' : db.listings[lIdx].status,
        updatedAt: now,
      };
    }
    const oIdx = (db.orders || []).findIndex((o) => o.id === order.id);
    if (oIdx >= 0) {
      db.orders[oIdx] = {
        ...db.orders[oIdx],
        status: 'accepted',
        stageIndex: 2,
        stageHistory: baseHistory,
        updatedAt: now,
      };
    }
    writeLocalDb(db, '*');
  }

  await pushNotification({
    userId: order.buyerId,
    title: 'Order Accepted / ಆರ್ಡರ್ ಸ್ವೀಕರಿಸಲಾಗಿದೆ',
    body: `${order.farmerName} accepted your ${order.quantityQuintal} qtl ${order.cropName} request.`,
    linkView: 'orders',
  });
}

export async function advanceOrderStage(order, nextIndex, stageKey, peerUserId, peerView) {
  const now = Date.now();
  const history = Array.isArray(order.stageHistory) ? [...order.stageHistory] : [{ stage: 'request_submitted', timestamp: order.createdAt || now }];
  if (!history.some((h) => h.stage === stageKey)) {
    history.push({ stage: stageKey, timestamp: now });
  }
  const patch = {
    stageIndex: nextIndex,
    stageHistory: history,
    status: nextIndex >= 7 ? 'completed' : 'accepted',
  };
  await updateDocItem('orders', order.id, patch);
  if (peerUserId) {
    await pushNotification({
      userId: peerUserId,
      title: 'Order Status Updated / ಆರ್ಡರ್ ಸ್ಥಿತಿ ಬದಲಾಗಿದೆ',
      body: `${order.cropName} (${order.quantityQuintal} qtl) moved to stage ${nextIndex + 1}/8.`,
      linkView: peerView,
    });
  }
}
