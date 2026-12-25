# 更新 js/vendor/firebase.js
在空資料夾 `npm i firebase esbuild`，建立 e.js：
```js
export { initializeApp } from 'firebase/app';
export { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserPopupRedirectResolver, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';
export { getFirestore, doc, getDoc, setDoc, collection, getDocs, deleteDoc, runTransaction } from 'firebase/firestore/lite';
```
`npx esbuild e.js --bundle --format=esm --minify --target=safari15 --legal-comments=none --outfile=out.js`，再把 out.js 加上版權註解放回來。
安全規則（Firebase 主控台 → Firestore → 規則）見 docs/firestore.rules。
