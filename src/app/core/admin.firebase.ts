import { inject } from '@angular/core';
import { Firestore, doc, getDocFromServer } from '@angular/fire/firestore';

import type { AdminFirestore } from './admin.service';

/** Adaptateur Firestore de `admins/{uid}`, importé à la demande (ADR 0026). */
export function adminFirestore(): AdminFirestore {
  const firestore = inject(Firestore);
  return {
    existe: async (uid) => (await getDocFromServer(doc(firestore, 'admins', uid))).exists(),
  };
}
