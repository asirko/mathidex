# 0038 — Démarrage rapide et hors ligne : cache Firestore persistant, accès contrôlé en arrière-plan, images en cache

- **Statut** : Acceptée
- **Date** : 2026-12-25

## Contexte

L'app pouvait mettre de longues secondes à s'ouvrir, et la collection ne s'affichait pas
hors ligne :

- au démarrage, les gardes de route attendaient **deux** lectures `getDocsFromServer` de
  « mes collections », l'une après l'autre : le contrôle d'accès d'`AuthService`
  ([ADR 0003](0003-liste-blanche-allowedusers.md)), puis le chargement de la collection
  active. Sur un Wi-Fi faible, aucune ne fixe de délai ; sans réseau, Firestore ne répond
  `unavailable` qu'au bout d'une dizaine de secondes ;
- Firestore n'avait qu'un cache en mémoire : à chaque ouverture, la liste des cartes
  attendait le réseau, et hors ligne elle restait vide ; les écritures en attente étaient
  perdues à la fermeture de l'app ;
- les images TCGdex (`assets.tcgdex.net`) ne dépendaient que du cache HTTP du navigateur.

Contraintes : plan Spark ([ADR 0002](0002-firebase-spark-sans-serveur.md)), tablette
partagée par plusieurs comptes de la famille.

## Décision

1. **Cache Firestore persistant** : `initializeFirestore` avec
   `persistentLocalCache({ tabManager: persistentMultipleTabManager() })`. Les cartes
   s'affichent depuis le cache dès l'ouverture puis se mettent à jour ; les écritures faites
   hors ligne survivent à la fermeture de l'app. Si IndexedDB est indisponible, le SDK
   retombe sur le cache en mémoire.
2. **Cache vidé à la déconnexion demandée** (menu, écran des collections, « changer de
   compte » d'une invitation) : `terminate` puis `clearIndexedDbPersistence`, puis la page
   est rechargée (l'instance Firestore terminée n'est plus utilisable). La déconnexion
   automatique d'un compte refusé ne vide rien : il n'a rien pu lire.
3. **Session restaurée ouverte sans attendre le serveur** : un utilisateur restauré par
   Firebase Auth est admis tout de suite (`autorise`) ; la lecture de contrôle part en
   arrière-plan et, si les règles la refusent, la session est fermée et le refus affiché
   comme avant. Une connexion par la popup reste contrôlée avant d'ouvrir l'app, et la page
   d'invitation garde le contrôle bloquant (un compte hors liste y reste connecté).
4. **Collection retenue ouverte sans attendre le serveur** : si une collection est retenue
   pour cet utilisateur (localStorage), elle s'ouvre aussitôt et la liste est relue en
   arrière-plan ; si elle n'en fait plus partie, la coquille renvoie au choix de la
   collection.
5. **Une seule lecture** : `CollectionsService` partage la lecture en cours pour un même
   utilisateur, si bien que le contrôle d'accès et la collection active n'en font qu'une.
6. **Images TCGdex en cache du service worker** : groupe de données `tcgdex-images`
   (`https://assets.tcgdex.net/**`, stratégie `performance`, 2 000 images, 1 an ; les
   images ne changent pas d'URL). Les balises `<img>` des cartes portent
   `crossorigin="anonymous"` : TCGdex répond `Access-Control-Allow-Origin: *`, les réponses
   sont donc lisibles et leur taille réelle comptée, au lieu de réponses opaques que le
   navigateur compte plusieurs mégaoctets chacune.

## Conséquences

- Ouverture sans lecture serveur bloquante quand la session et la collection sont connues ;
  la liste des cartes s'affiche depuis le cache.
- Un compte retiré de la liste blanche voit, le temps du contrôle (ou tant que la tablette
  est hors ligne), ce qui est déjà dans son cache local ; il ne peut rien lire de nouveau ni
  écrire : les règles Firestore protègent le serveur.
- Une déconnexion demandée hors ligne perd les écritures pas encore envoyées.
- Le cache Firestore et les images occupent de la place sur l'appareil (quelques dizaines de
  mégaoctets pour quelques centaines de cartes).
- Le scan hors ligne n'est pas visé : il affiche un message d'erreur.
- Coût Firebase inchangé : les lectures facturées restent les mêmes (une de moins au
  démarrage).
