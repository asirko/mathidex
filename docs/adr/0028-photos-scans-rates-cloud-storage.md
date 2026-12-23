# 0028 — Photos des scans ratés dans Cloud Storage, coût plafonné à 5 € par mois

- **Statut** : Proposée
- **Date** : 2026-12-24

## Contexte

L'OCR progresse grâce au banc `/ocr-bench` et aux photos de `dataset/photos`, ajoutées à la
main. Les scans qui ratent en vrai, sur la tablette de l'enfant, sont perdus : on ne sait ni
quelles cartes posent problème ni pourquoi (flou, reflet, mauvais contour, cartouche mal lu).

[ADR 0002](0002-firebase-spark-sans-serveur.md) interdit de stocker des photos et impose le
plan Spark. Or, depuis fin 2024, Cloud Storage pour Firebase demande le plan Blaze (paiement à
l'usage, carte bancaire associée au projet).

Volume attendu : une cinquantaine de scans par jour, dont environ 30 % ratés, soit environ
450 échecs par mois. Avec la carte redressée en JPEG (≤ 200 Ko), cela fait moins de
100 Mo par mois. Blaze garde une part gratuite pour un bucket dans une région américaine
(`us-central1`, `us-east1` ou `us-west1`) : environ 5 Go stockés, 5 000 envois et 100 Go
téléchargés par mois. Au-delà, environ 0,02 à 0,03 $ par Go et par mois. Chiffres à
revérifier sur la page des tarifs au moment de la mise en place.

Contrainte posée : **ne jamais dépasser 5 € par mois**, être alerté et couper l'envoi si ça
arrive.

## Décision

### Ce qu'on envoie

- **Quand** : seulement après un scan raté, c'est-à-dire quand l'enfant passe à la recherche
  manuelle ou choisit une carte qui n'était pas le premier candidat proposé.
- **Quoi** : la carte **redressée** (720 px de large, JPEG, ≤ 200 Ko), jamais la photo
  brute. Le fond (visage, main, pièce) est donc retiré. Avec elle, un document Firestore
  `scanEchecs/{id}` : texte lu brut, champs parsés (numéro, code, nom), carte finalement
  choisie (`tcgdexId`), version de l'application, date. Ni e-mail ni nom.
- **Où** : `scans-rates/{AAAA-MM}/{id}.jpg` dans le bucket par défaut, région `us-central1`
  pour profiter de la part gratuite.
- **Lecture** : réservée au super-admin (`admins/{uid}`, [ADR 0024](0024-invitations-par-lien.md)).
  L'application ne fait qu'écrire ; ni modification ni suppression côté client.
- Le SDK `firebase/storage` est chargé à la demande, comme le reste de Firebase
  ([ADR 0026](0026-firebase-a-la-demande.md)).

### Garde-fou 1 : un coût borné par construction

Le plafond est appliqué par les règles, pas par la bonne volonté du code client :

- **Quota mensuel** : un compteur `quotas/scansRates-{AAAA-MM}` `{ count }` est incrémenté
  dans le même `writeBatch` que `scanEchecs/{id}`. Les règles Firestore exigent
  `count == ancien + 1` et `count ≤ 2000`.
- **Envoi conditionné** : les règles Storage (qui peuvent lire Firestore) n'acceptent
  l'image que si `scanEchecs/{id}` existe, si l'utilisateur est sur la liste blanche, si le
  fichier est en `image/jpeg` et fait moins de 200 Ko, et si le chemin correspond au mois
  courant. Pas d'écrasement.
- **Durée de vie** : une règle de cycle de vie du bucket (réglée dans la console, sans code)
  supprime les images de plus de 12 mois.

Pire cas : 2 000 × 200 Ko = 0,4 Go par mois, soit 4,8 Go au plus après 12 mois. On reste
dans la part gratuite, et même hors part gratuite cela ferait environ 0,15 $ par mois.

### Garde-fou 2 : être alerté

- Un **budget Google Cloud de 5 €** par mois sur le compte de facturation du projet, avec des
  alertes par e-mail à 50 %, 90 % et 100 % (réel et prévisionnel).
- Un budget **prévient sans rien bloquer**, et les données de facturation arrivent avec
  jusqu'à environ un jour de retard. C'est pour ça que le garde-fou 1 est la vraie
  protection.

### Garde-fou 3 : couper

- **Automatiquement, l'envoi** : quand le quota du mois est atteint, les règles refusent les
  écritures. L'application l'ignore sans rien afficher : le scan et la collection continuent
  de marcher.
- **À la main, l'envoi, tout de suite** : un document `config/scansRates` `{ actif: bool }`,
  modifiable par le super-admin seul et vérifié par les règles. `actif: false` coupe l'envoi
  pour tous, sans redéployer.
- **À la main, toute facturation** : repasser le projet en Spark dans la console. Ça arrête
  tout paiement, mais Cloud Storage devient inaccessible. La procédure est décrite dans le
  README.

### Alternative écartée : couper automatiquement selon la facture

Le schéma décrit par Google (budget → Pub/Sub → Cloud Function qui désactive la facturation)
demande du code serveur, contraire à [ADR 0002](0002-firebase-spark-sans-serveur.md). Il
réagit avec le retard de la facturation, et désactiver la facturation peut casser d'autres
services du projet. Il reste possible plus tard, par un nouvel ADR, si les garde-fous
ci-dessus se révèlent insuffisants.

## Conséquences

- **Le plan Blaze enlève aussi les plafonds durs de Spark sur Firestore, Hosting et Auth** :
  au lieu d'être bloqué au-delà des quotas gratuits, un dépassement (par exemple une boucle
  de lectures Firestore à cause d'un bug) serait facturé. Seul le budget à 5 € le signale. À
  étudier lors de la mise en place : plafonner les quotas d'API dans la console Google Cloud.
- Une carte bancaire est associée au projet.
- Si cet ADR est accepté, il remplace en partie [ADR 0002](0002-firebase-spark-sans-serveur.md)
  (plan Blaze, photos des scans ratés seulement) ; il faudra mettre à jour 0002, le CLAUDE.md
  (contraintes non négociables, modèle de données) et le README (passage en Blaze, budget,
  cycle de vie, procédure de retour en Spark).
- Vie privée : seule la carte redressée part, mais une main ou un reflet peut rester sur le
  bord. Les images sont dans une région américaine et seul le super-admin peut les lire.
- Travail : émulateur Storage dans `npm run emulators`, tests des règles Storage et du quota
  dans `tests/rules/`, script ou page admin pour récupérer les images et les verser dans
  `dataset/photos`.
- Gain : des cas réels pour le banc d'essai, triés par carte attendue, au lieu des seules
  photos prises à la main.
