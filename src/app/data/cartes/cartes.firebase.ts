import { inject } from '@angular/core';
import {
  Firestore,
  Query,
  Timestamp,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  getDocsFromCache,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from '@angular/fire/firestore';

import { versDate } from './collection-card.models';
import type { CartesFirestore, ChangementCarte } from './collection-repository';
import { MARGE_REPERE_MS, SuiviLignes, ecrireSynchro, lireSynchro } from './synchro-cartes';

/**
 * Horodatage serveur posé à chaque création ou modification d'une ligne : la
 * synchronisation par différence ne relira que les lignes changées (ADR 0049, A.1). Les
 * règles Firestore le refusent s'il n'est pas `request.time`.
 */
const horodate = () => ({ updatedAt: serverTimestamp() });

/** Adaptateur Firestore de `collections/{id}/cards`, importé à la demande (ADR 0026). */
export function cartesFirestore(): CartesFirestore {
  const firestore = inject(Firestore);
  const cartes = (collectionId: string) =>
    collection(firestore, 'collections', collectionId, 'cards');
  return {
    /**
     * Synchronisation par différence (ADR 0049, A.3). Avec un repère valide sur cet
     * appareil : les lignes du cache local d'abord (aucune lecture facturée), puis l'écoute
     * des seules lignes `updatedAt > repère − marge`. Sinon, ou si le cache est vide :
     * l'écoute de toute la collection, une fois. Le repère est reposé à chaque réponse du
     * serveur.
     */
    ecouter: (collectionId, suivant, erreur) => {
      const suivi = new SuiviLignes();
      let arreter: (() => void) | null = null;
      let fini = false;

      /**
       * `parDifference` : un document qui sort de la requête n'est pas pour autant effacé. Le
       * SDK en signale aussi quand il réinitialise une écoute ; une ligne effacée pour de bon
       * a toujours été marquée supprimée avant (E11-08), et cet appareil a vu la marque.
       */
      const ecouterRequete = (requete: Query, parDifference: boolean) => {
        let etaitDuCache: boolean | null = null;
        // Métadonnées comprises : la confirmation du serveur sans aucun changement, cas
        // courant d'une écoute par différence, ne serait sinon jamais signalée.
        return onSnapshot(
          requete,
          { includeMetadataChanges: true },
          (snap) => {
            const changements = snap
              .docChanges()
              .filter(({ type }) => !(parDifference && type === 'removed'))
              .map(({ type, doc: d }): ChangementCarte =>
                type === 'removed'
                  ? { type: 'retrait', id: d.id }
                  : { type: type === 'added' ? 'ajout' : 'modif', id: d.id, donnees: d.data() },
              );
            const depuisLeCache = snap.metadata.fromCache;
            // Rien de neuf (accusé d'une écriture locale…) : les écrans n'ont rien à refaire.
            if (changements.length === 0 && depuisLeCache === etaitDuCache) return;
            etaitDuCache = depuisLeCache;
            suivi.appliquer(changements);
            suivant({ ids: suivi.ids(), changements, depuisLeCache });
            // Repère 0 si aucune ligne n'est encore horodatée (lignes d'avant E11-07) : la
            // prochaine écoute demandera toutes les lignes horodatées, les autres viennent du cache.
            if (!depuisLeCache) {
              ecrireSynchro(collectionId, { repere: suivi.repere, synchroLe: Date.now() });
            }
          },
          erreur,
        );
      };
      const toutRelire = () => {
        if (!fini) arreter = ecouterRequete(query(cartes(collectionId)), false);
      };

      const synchro = lireSynchro(collectionId, Date.now());
      if (!synchro) {
        toutRelire();
      } else {
        getDocsFromCache(cartes(collectionId))
          .then((snap) => {
            if (fini) return;
            if (snap.empty) return toutRelire();
            const changements = snap.docs.map((d): ChangementCarte => ({
              type: 'ajout',
              id: d.id,
              donnees: d.data(),
            }));
            suivi.appliquer(changements);
            suivant({ ids: suivi.ids(), changements, depuisLeCache: true });
            const depuis = Timestamp.fromMillis(synchro.repere - MARGE_REPERE_MS);
            arreter = ecouterRequete(
              query(cartes(collectionId), where('updatedAt', '>', depuis)),
              true,
            );
          })
          .catch(toutRelire);
      }
      return () => {
        fini = true;
        arreter?.();
      };
    },
    // Une égalité : l'index automatique suffit.
    chercher: async (collectionId, tcgdexId) => {
      const snap = await getDocs(query(cartes(collectionId), where('tcgdexId', '==', tcgdexId)));
      return snap.docs.map((d) => ({ id: d.id, donnees: d.data() }));
    },
    // Id aléatoire (ADR 0036) : `doc()` sans chemin le tire.
    creer: async (collectionId, donnees) => {
      const ref = doc(cartes(collectionId));
      await setDoc(ref, { ...donnees, ...horodate() });
      return ref.id;
    },
    ajouterLot: (collectionId, { creations, increments }) => {
      const lot = writeBatch(firestore);
      for (const donnees of creations)
        lot.set(doc(cartes(collectionId)), { ...donnees, ...horodate() });
      for (const { carteId, n } of increments)
        lot.update(doc(cartes(collectionId), carteId), { quantity: increment(n), ...horodate() });
      return lot.commit();
    },
    majTcgdex: (collectionId, majs) => {
      const lot = writeBatch(firestore);
      for (const { carteId, champs } of majs)
        lot.update(doc(cartes(collectionId), carteId), { ...champs, ...horodate() });
      return lot.commit();
    },
    lirePrixRelusLe: async (collectionId) => {
      const snap = await getDoc(doc(firestore, 'collections', collectionId));
      return versDate(snap.get('prixRelusLe'));
    },
    noterPrixRelus: (collectionId, date) =>
      updateDoc(doc(firestore, 'collections', collectionId), { prixRelusLe: date }),
    modifier: (collectionId, carteId, { quantity, condition, verifiedPrice }) =>
      updateDoc(doc(cartes(collectionId), carteId), {
        ...(quantity !== undefined && { quantity }),
        ...(condition !== undefined && { condition: condition ?? deleteField() }),
        ...(verifiedPrice !== undefined && { verifiedPrice: verifiedPrice ?? deleteField() }),
        ...horodate(),
      }),
    // Le prix vérifié valait pour l'ancienne version : il est retiré.
    changerVersion: (collectionId, carteId, { variant, estimatedPrice, priceHistory }) =>
      updateDoc(doc(cartes(collectionId), carteId), {
        variant,
        estimatedPrice,
        priceHistory,
        verifiedPrice: deleteField(),
        ...horodate(),
      }),
    // Suppression logique (ADR 0049, A.2) : le document reste, marqué.
    supprimer: (collectionId, carteId) =>
      updateDoc(doc(cartes(collectionId), carteId), {
        deletedAt: serverTimestamp(),
        ...horodate(),
      }),
    // Une seule inégalité : l'index automatique suffit.
    supprimeesAvant: async (collectionId, avant) => {
      const snap = await getDocs(query(cartes(collectionId), where('deletedAt', '<', avant)));
      return snap.docs.map((d) => d.id);
    },
    effacer: (collectionId, carteIds) => {
      const lot = writeBatch(firestore);
      for (const id of carteIds) lot.delete(doc(cartes(collectionId), id));
      return lot.commit();
    },
  };
}
