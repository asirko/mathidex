# 0027 — Accès de Claude à Firestore en production : deux comptes de service

- **Statut** : Acceptée
- **Date** : 2026-12-24

## Contexte

Pour vérifier un comportement en production (une invitation acceptée, une collection créée)
ou corriger une donnée, Claude n'a aujourd'hui aucun accès à Firestore : il faut tout
regarder à la main dans la console. On veut que Claude puisse **lire** la base à tout
moment, et **écrire** ponctuellement, seulement quand on l'y autorise.

Contraintes : plan Spark ([ADR 0002](0002-firebase-spark-sans-serveur.md)), aucune clé dans
le dépôt ([ADR 0014](0014-aucune-cle-api-versionnee.md)), aucune installation globale.

Options écartées :

- **Serveur MCP Firebase** sur le `firebase login` du propriétaire : simple, mais Claude
  aurait les droits de propriétaire du projet ; la lecture seule ne tiendrait qu'aux règles
  de permission de Claude Code.
- **Jeton OAuth de la CLI Firebase** appelé en REST : même défaut.

## Décision

- Deux **comptes de service** Google Cloud, créés à la main dans la console :
  - `claude-lecture`, rôle **Lecteur Cloud Datastore** (`roles/datastore.viewer`) :
    lecture seule, **imposée par Google (IAM)** ;
  - `claude-ecriture`, rôle **Utilisateur Cloud Datastore** (`roles/datastore.user`) :
    lecture et écriture des documents, sans droit sur les règles, les index ni le projet.
- Leurs clés JSON vivent **hors du dépôt**, par défaut dans `~/.mathidex/claude-lecture.json`
  et `~/.mathidex/claude-ecriture.json` (variables `MATHIDEX_CLE_LECTURE` et
  `MATHIDEX_CLE_ECRITURE` pour un autre emplacement). Jamais dans un secret GitHub : la CI
  n'en a pas besoin.
- Un script `npm run firestore` (`scripts/firestore-prod.mjs`, `firebase-admin` en
  devDependency) :
  - `lire <chemin>` : un document, ou les documents d'une collection ; toujours avec la
    clé de lecture ;
  - `ecrire <chemin> <json>` (fusion par défaut, `--remplacer`) et `supprimer <chemin>` :
    seulement avec la clé d'écriture, après avoir affiché le document actuel.
- **Claude n'écrit que sur accord explicite**, au cas par cas : les règles de permission de
  Claude Code (`.claude/settings.json`) autorisent `npm run firestore -- lire` et
  demandent confirmation pour `ecrire` et `supprimer`.

## Conséquences

- Les vérifications en production ne passent plus par la console.
- Le SDK Admin **ignore `firestore.rules`** : une écriture peut produire un état que l'app
  n'aurait jamais écrit. D'où l'accord au cas par cas et l'affichage préalable du document.
- La base contient des données personnelles (e-mails de la liste blanche, noms affichés) :
  Claude les lit pour vérifier, ne les recopie ni dans le dépôt ni ailleurs.
- Deux clés à protéger sur le poste : les supprimer dans la console Google Cloud suffit à
  couper l'accès. La clé d'écriture peut n'être créée qu'au moment d'en avoir besoin.
- Les lectures comptent dans le quota gratuit de Firestore ; négligeable à cet usage.
