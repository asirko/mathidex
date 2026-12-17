import { FirebaseOptions } from 'firebase/app';

/**
 * Configuration web Firebase : elle n'est pas secrète (voir README, « Sécurité »).
 * L'accès aux données est protégé par firestore.rules.
 */
export const firebaseConfig: FirebaseOptions = {
  apiKey: 'AIzaSyAmFWBx2BYAVuIG_JuWphtTG4007B9Hw_k',
  authDomain: 'mathidex-5c8e4.firebaseapp.com',
  projectId: 'mathidex-5c8e4',
  storageBucket: 'mathidex-5c8e4.firebasestorage.app',
  messagingSenderId: '692071303943',
  appId: '1:692071303943:web:41eaf694323cc7e3c813a2',
};

export const environment = {
  production: true,
  useEmulators: false,
  firebase: firebaseConfig,
};
