// Firebase 連線：登入與讀寫。這組設定是公開的（網頁一定看得到），資料由安全規則保護：每個人只能讀寫自己的 users/{uid}
import * as F from './vendor/firebase.js';
const app = F.initializeApp({ apiKey: 'AIzaSyDzJCM-K8KSMmz1qbocRBXvS6yTt_dx3Ng', authDomain: 'poker-trainer-2723a.firebaseapp.com', projectId: 'poker-trainer-2723a', appId: '1:760731330010:web:3dbb4f31aa59dbf42ecce3' });
const auth = F.initializeAuth(app, { persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence], popupRedirectResolver: F.browserPopupRedirectResolver }); auth.languageCode = 'zh-TW';
const db = F.getFirestore(app), P = uid => F.doc(db, 'users', uid, 'data', 'progress'), H = (uid, id) => F.doc(db, 'users', uid, 'hands', id);
const who = u => u && { uid: u.uid, name: u.displayName || u.email || '玩家', email: u.email || '' };
export const onUser = f => F.onAuthStateChanged(auth, u => f(who(u)));
export const login = async () => { const p = new F.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return who((await F.signInWithPopup(auth, p)).user); };
export const logout = () => F.signOut(auth);
export const getProgress = async uid => { const s = await F.getDoc(P(uid)); return s.exists() ? s.data() : null; };
export const updateProgress = (uid, f) => F.runTransaction(db, async t => { const s = await t.get(P(uid)), next = f(s.exists() ? s.data() : null); if (next) t.set(P(uid), next); return next; });
export const getChunk = async (uid, id) => { const s = await F.getDoc(H(uid, id)); return s.exists() ? s.data() : null; };
export const putChunk = (uid, id, data) => F.setDoc(H(uid, id), data);
export const dropChunks = async (uid, keep) => { const all = await F.getDocs(F.collection(db, 'users', uid, 'hands')); for (const d of all.docs) if (!keep(d.data())) await F.deleteDoc(d.ref); };
export const listAll = async name => (await F.getDocs(F.collection(db, name))).docs.map(d => d.data());   // 管理頁用；規則只准管理者讀
