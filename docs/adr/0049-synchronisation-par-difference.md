# 0049 — Grosses collections, suite : synchronisation par différence, Séries et calculs incrémentaux

- **Statut** : Acceptée
- **Date** : 2026-12-26
- **Complète** : [0048](0048-grosses-collections.md) (sa section « Reporté » : lectures à
  l'ouverture), [0038](0038-demarrage-rapide-et-hors-ligne.md) (cache Firestore persistant)

## Contexte

L'[ADR 0048](0048-grosses-collections.md) règle le passage des prix (écritures seulement
quand le prix change, rotation, lots, plafond), l'écoute unique et la grille en défilement
virtuel. Elle reporte les **lectures à l'ouverture**. Une étude menée en parallèle à
50 000 lignes relève aussi des points qu'elle ne traite pas. Cet ADR les reprend, sans
revenir sur ce qu'elle décide.

**Taille visée** : l'utilisateur juge 50 000 lignes « probablement surestimé », mais une
collection réelle dépasse déjà 10 000 cartes. Les chiffres ci-dessous sont donnés pour
**15 000 lignes** (le haut de la fourchette de l'ADR 0048), et pour 50 000 comme marge.

### 1. Lectures à l'ouverture : le mur qui reste

`cartes.firebase.ts` écoute toute la sous-collection `cards`. D'après la documentation de
facturation de Firestore, un écouteur **déconnecté plus de 30 minutes** est facturé comme une
nouvelle requête, même avec le cache persistant : **une lecture par ligne**. Le cache de l'ADR
0038 accélère l'affichage, pas la facture.

| | 15 000 lignes | 50 000 lignes |
| --- | ---: | ---: |
| Ouverture, ou retour après plus de 30 min (veille, app en arrière-plan) | 15 000 lectures | 50 000 lectures |
| Ouvertures complètes possibles par jour (quota Spark : 50 000) | **3**, tous appareils et membres confondus | **1** |
| Trafic sortant d'une ouverture (≈ 1 Ko par ligne) | ≈ 15 Mo | ≈ 50 Mo |

Avec une tablette et un téléphone qui reprennent chacun l'app deux fois par jour, une
collection de 15 000 lignes dépasse déjà le quota. Une fois le quota atteint, toutes les
lectures sont refusées jusqu'à 9 h (heure de Paris) : la liste reste sur le cache, mais le
scan (qui cherche les doublons sur le serveur), la fiche et les autres écrans échouent.

L'ADR 0048 ramène le passage des prix aux seules variations réelles : les lectures qu'il
provoque sur les autres appareils baissent d'autant. Le coût de l'ouverture, lui, ne
change pas.

### 2. Écran Séries : un coût en extensions × lignes

`vueBlocs` appelle `vueExtension` pour chaque extension, et chacune **refiltre toute la
collection** (`cartesDe`) puis la parcourt trois fois. Mesures sur le PC de développement,
170 extensions possédées (banc jetable, fonctions pures du dépôt) :

| | 15 000 lignes | 50 000 lignes |
| --- | ---: | ---: |
| `vueBlocs`, « Commencées » | 177 ms (≈ 0,7 s sur la tablette ×4) | 880 à 1 060 ms (≈ 4 s) |
| `detailExtension` (une extension) | 1,3 ms | 5 ms |

Le calcul est refait à chaque nouvelle liste. Il n'est pas couvert par l'ADR 0048 ni par
`npm run perf`.

### 3. Écran Collection : ce qui reste après le défilement virtuel

Le défilement virtuel (ADR 0048) règle le DOM. Les calculs restent faits sur toute la
liste à chaque instantané : ≈ 62 ms à 15 000 lignes et ≈ 280 ms à 50 000 sur PC, pour la
page entière (conversion non comprise ; même ordre de grandeur que `perf/README.md`).
`regrouperParCarte` y est fait deux fois, le tri par nom compare des chaînes avec
`Intl.Collator` à chaque fois, et la recherche recalcule tout à chaque touche. Chaque
instantané reconvertit aussi **tous** les documents (`snap.docs.map(d => d.data())`, puis
`versCartes`), même quand une seule ligne a changé.

C'est désormais le coût principal du passage des prix. Avec les lots de l'ADR 0048 (50 lignes,
car un `writeBatch` de k lignes coûte k² au SDK quand le cache est persistant), un passage de
5 000 lignes prend 4 min 20 sur la tablette ×4 au lieu d'environ 1 h 40. L'app reste pourtant
bloquée **80 % du temps** : chaque lot relance la conversion de toute la collection et les
calculs de l'écran (mesures de la session « performance », branche `feat/e10-passage-prix`).

### 4. Passage des prix et cache TCGdex

- Les fiches TCGdex sont lues **une par une** (≈ 140 ms chacune, 2 à 3,7 Ko) : à
  15 000 lignes, environ 9 000 versions, soit ≈ 20 min de réseau les jours où toutes sont
  relues. La rotation de l'ADR 0048 en retire une partie.
- Le cache IndexedDB des réponses TCGdex n'est **jamais purgé** : `purgeExpired` existe mais
  n'est appelé nulle part. Il garde une fiche par carte jamais relue (≈ 3 Ko chacune).
- La marge que l'ADR 0048 laisse sous le quota d'écritures dépend de la part des prix qui
  bougent de 5 % et 0,10 € d'un jour à l'autre. Cette part n'a pas été mesurée.

## Décision

### A. Synchronisation par différence

L'utilisateur l'accepte sur le principe (« c'est acceptable de ne relire que les prix qui
ont changé »). Elle remplace l'écoute de toute la collection :

1. **`updatedAt`** (horodatage serveur, `serverTimestamp()`) est écrit à **chaque** création
   ou modification d'une ligne, lots du passage des prix compris. Les règles Firestore
   l'exigent égal à `request.time`. L'ADR 0048 l'appelait provisoirement `majLe` ; le nom
   anglais suit les autres champs de la carte (`addedAt`, `fetchedAt`).
2. **Suppression logique** : retirer une ligne écrit `deletedAt` (et `updatedAt`) au lieu de
   supprimer le document, car une requête par différence ne voit pas un document supprimé.
   Les lignes marquées sont écartées partout : liste, `chercher` (doublons au scan), fiche,
   Séries, Trésor. Le propriétaire les supprime pour de bon **30 jours** après, en tâche de
   fond, par lots de la même taille que ceux du passage des prix (50), sous le plafond de
   l'ADR 0048. Supprimer toute une collection
   ([ADR 0045](0045-gestion-des-collections.md)) reste une vraie suppression.
   Fait (E11-08) : `supprimer` écrit `deletedAt` et `updatedAt` (heure du serveur). Le repository
   écarte toute ligne qui porte `deletedAt`, même encore `null` avant l'accord du serveur :
   l'écoute en profite pour tous les écrans, `chercher` les filtre à part. Les règles
   refusent une ligne créée supprimée, une date choisie par l'appareil, et une suppression
   annulée ou redatée ; effacer un document est réservé au owner (purge, suppression de
   la collection). La purge (`PurgeSuppressionsService`) tourne chez le owner une fois par
   jour et par appareil ; son plafond d'écritures est le même compteur que le passage des
   prix.
3. **Lecture à l'ouverture** :
   - les lignes viennent du cache local (`getDocsFromCache`), sans lecture facturée ;
   - puis une écoute des seules lignes `updatedAt > repère`, où le repère est le plus grand
     `updatedAt` reçu, moins une marge de 5 minutes ;
   - le repère est gardé par appareil et par collection (`localStorage`). Il n'est posé
     qu'après une lecture complète venue du serveur. Il manque sur un appareil neuf, après
     un cache vidé à la déconnexion (ADR 0038) ou s'il date de plus de 30 jours : on relit
     alors toute la collection une fois.

   Fait (E11-09), dans l'adaptateur (`cartes.firebase.ts`) et `synchro-cartes.ts` :
   - les 30 jours se comptent depuis la **dernière lecture confirmée par le serveur**
     (`synchroLe`, heure de l'appareil), pas depuis le dernier changement : une collection
     calme n'est pas relue en entier chaque jour, et une marque de suppression ne peut pas
     être purgée (30 jours après la suppression) avant que l'appareil l'ait vue ;
   - le repère vaut 0 tant qu'aucune ligne n'est horodatée (lignes d'avant E11-07) : la
     requête demande alors toutes les lignes horodatées, les autres viennent du cache ;
   - un cache vide malgré un repère fait relire toute la collection ;
   - en mode différence, un document qui « sort » de la requête est ignoré : le SDK en
     signale aussi quand il réinitialise une écoute, et une ligne effacée pour de bon a
     toujours été marquée supprimée avant (E11-08) ;
   - l'écoute inclut les changements de métadonnées : sans eux, la confirmation du serveur
     sans aucun changement, cas courant, n'arrive jamais et le repère n'avance pas. Un
     instantané sans changement ni passage du cache au serveur n'est pas transmis ;
   - les repères sont oubliés avec le cache, à la déconnexion.
4. **Cache sans plafond** : `cacheSizeBytes: CACHE_SIZE_UNLIMITED`. C'est obligatoire et
   pas seulement prudent : l'écoute ne porte plus sur toute la collection, donc le ramasse-
   miettes du SDK pourrait évincer des lignes que plus aucune requête ne tient. Cela remplace
   la vérification « 40 Mo » de E10-08 (ADR 0048).
5. **Pas de migration des documents** : les lignes existantes n'ont pas d'`updatedAt`, mais
   chaque appareil les reçoit par sa première lecture complète ; toute modification
   ultérieure pose le champ. En revanche, une ancienne version de l'app écrirait sans
   `updatedAt`, ce que les nouvelles règles refusent : la mise en ligne s'appuie sur la
   modale de mise à jour ([ADR 0037](0037-mise-a-jour-et-nouveautes.md)).
   Fait (E11-07) : l'adaptateur ajoute `updatedAt: serverTimestamp()` à chaque création,
   modification, incrément et lot ; une suppression n'en a pas besoin. Entre le déploiement
   et le rechargement par la modale, un onglet resté sur l'ancienne version voit ses
   écritures refusées : le passage des prix les reprend le lendemain.
6. **Contrat inchangé** : `CollectionRepository.ecouter()` émet toujours **la liste complète**
   des `CollectionCard` de la collection, sans les lignes supprimées. Le Trésor (ADR 0047)
   et les écrans n'ont rien à changer. Tout se passe dans l'adaptateur et le repository.

Effet attendu à 15 000 lignes : une ouverture coûte les lignes changées depuis la
précédente, souvent quelques dizaines, plus 15 000 lectures une seule fois par appareil
neuf. Le quota de lectures n'est plus un mur.

### B. Cartes tenues à jour par différence en mémoire

Le repository garde une `Map<id, CollectionCard>` par collection écoutée et n'applique que
`docChanges()` : seules les lignes ajoutées, modifiées ou retirées sont reconverties. Il
émet ensuite la liste complète (point A.6). C'est le même code que la fusion du cache et des
changements de A.3 : il peut venir avant A et le préparer. C'est la tâche la plus utile de
cet ADR pour la fluidité, puisqu'elle retire l'essentiel du blocage qui reste pendant le
passage des prix (constat 3).

### C. Écran Séries indexé par extension

Les lignes sont rangées **une fois** par extension (`Map<setId, lignes>`) avant
`vueBlocs` et `detailExtension` : le coût suit le nombre de lignes, plus le produit
extensions × lignes. Attendu : quelques millisecondes à 15 000 lignes. La mesure entre dans
`npm run perf`.

Fait (E11-01) : `parExtension`, calculé une fois par liste dans la page (changer de filtre
ne le refait pas). Au banc, 200 extensions : 115 → 9 ms à 10 000 lignes, 607 → 32 ms à
30 000 (PC). `detailExtension` ne lit qu'une extension en un seul parcours : inchangé.

### D. Écran Collection : calculer une fois par liste

Un seul `regrouperParCarte` par liste (la liste filtrée réutilise les groupes), une clé de
tri par nom calculée une fois par carte, une recherche différée de 150 ms. À faire après
le défilement virtuel (E10-07), qui touche la même page.

Fait (E11-03) : sans filtre par version, la grille reprend les groupes de toute la
collection. La « clé » de tri par nom est un rang par carte, `rangsParNom`, tiré d'un seul
tri par le comparateur français ; il ne sert qu'au tri par nom, que la recherche et les
filtres réutilisent ensuite. Les autres tris gardent le comparateur pour départager les
égalités : un tri complet par nom à chaque liste les ralentissait d'un tiers au banc. Un
champ vidé s'applique sans attendre.

### E. Passage des prix et cache TCGdex

- Fiches TCGdex lues **4 à la fois** (ordre de grandeur : ≈ 20 min → ≈ 5 min). Ça ne
  coûte rien de plus en écritures, qui partent par lots (ADR 0048).
  Fait (E11-04) : lectures lancées à l'avance, au plus 4 en vol, traitées et écrites dans
  l'ordre des versions. Non mesuré sur le vrai réseau.
- `purgeExpired` du cache TCGdex au démarrage, en arrière-plan.
  Fait (E11-05) autrement que prévu : une entrée périmée sert encore de secours hors ligne
  (une fiche n'est fraîche qu'un jour, l'index des cartes du scan sept jours). Le ménage
  n'efface donc que les entrées périmées depuis plus de 30 jours, en ligne seulement, une
  fois par jour, 30 s après le démarrage.
- Mesure, hors dépôt, sur une semaine de relevés TCGdex : part des versions dont le prix
  franchit le seuil de 5 % et 0,10 €. Elle confirme, ou corrige, la marge sous le quota
  d'écritures.

### Écarté

- **Paginer la lecture** : Collection, Séries et Trésor ont besoin de toutes les lignes.
- **Agrégats tenus par le client** (totaux dans un document) : sans transaction hors ligne
  ni Cloud Functions, ils dérivent. `count()` et `sum()` ne savent pas faire prix × quantité.
- **Lignes regroupées par paquets dans de gros documents** : quelques dizaines de lectures
  au lieu de milliers, mais un tout autre modèle de données et des conflits d'écriture. À
  garder en réserve si A ne suffit pas.
- **Plan Blaze** : hors des contraintes du projet ([ADR 0002](0002-firebase-spark-sans-serveur.md)).

## Conséquences

- Deux nouveaux champs par ligne (`updatedAt`, `deletedAt`), de nouvelles règles et leurs
  tests. Toutes les écritures de cartes passent par le repository, qui pose `updatedAt`.
- Une ligne supprimée occupe sa place 30 jours de plus, et sa suppression définitive compte
  dans le quota de suppressions (20 000 par jour, à part des écritures).
- Le cache local grossit sans plafond (≈ 15 Mo à 15 000 lignes) : c'est le prix de lectures
  presque nulles. Le vider (déconnexion) coûte une lecture complète au retour.
- Un appareil absent plus de 30 jours relit tout : c'est rare et sans danger.
- Une ancienne version de l'app ne peut plus écrire de cartes tant qu'elle n'est pas mise
  à jour.
- B, C, D et E sont internes (ni donnée ni règle nouvelle) et peuvent partir sans attendre A.
- Les chiffres « tablette » de cet ADR sont extrapolés (×4) depuis le PC.
