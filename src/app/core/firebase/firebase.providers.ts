import { EnvironmentProviders } from '@angular/core';
import { getApp, initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { connectAuthEmulator, getAuth, provideAuth } from '@angular/fire/auth';
import {
  connectFirestoreEmulator,
  CACHE_SIZE_UNLIMITED,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  provideFirestore,
} from '@angular/fire/firestore';

import { environment } from '../../../environments/environment';
import { portsEmulateurs } from '../../../environments/firebase-config';

/**
 * Providers AngularFire (App, Auth, Firestore), branchés sur les émulateurs en
 * développement. Ce fichier n'est importé que dynamiquement, par `FirebaseService`
 * (ADR 0026) : Firebase reste hors du bundle initial.
 */
export const providersFirebase: EnvironmentProviders[] = [
  provideFirebaseApp(() => initializeApp(environment.firebase)),
  provideAuth(() => {
    const auth = getAuth();
    if (environment.useEmulators) {
      // Ports propres à cette copie du dépôt (ADR 0029), générés par scripts/firebase-config.mjs.
      connectAuthEmulator(auth, `http://localhost:${portsEmulateurs.auth}`, {
        disableWarnings: true,
      });
    }
    return auth;
  }),
  provideFirestore(() => {
    // Cache persistant dans IndexedDB (ADR 0038) : les cartes s'affichent dès l'ouverture et
    // hors ligne, les écritures attendent le retour du réseau même si l'app est fermée.
    // Sans IndexedDB (navigation privée…), le SDK retombe sur le cache en mémoire.
    const firestore = initializeFirestore(getApp(), {
      // Sans plafond (ADR 0049) : l'écoute ne porte plus que sur les lignes changées, le
      // ramasse-miettes du SDK pourrait sinon évincer des lignes qu'aucune requête ne tient.
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
        cacheSizeBytes: CACHE_SIZE_UNLIMITED,
      }),
    });
    if (environment.useEmulators) {
      connectFirestoreEmulator(firestore, 'localhost', portsEmulateurs.firestore);
    }
    return firestore;
  }),
];
