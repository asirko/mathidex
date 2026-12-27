# 0051 — Écran « Pokédex » : Pokémon retrouvés d'après le nom de la carte

- **Statut** : Acceptée
- **Date** : 2026-12-27
- **Complète** : [0047](0047-ecran-tresor.md) (barre de navigation)

## Contexte

L'utilisateur veut voir tous les Pokémon dans l'ordre officiel, avec pour chacun les séries
et versions présentes dans la collection, et un « ? » quand aucune de ses cartes n'y est.
Une carte de la collection ne porte pas le numéro de Pokédex du Pokémon : il est dans la
fiche TCGdex (`dexId`), pas dans Firestore. Il faut aussi la liste complète des noms
français, que TCGdex ne donne pas.

## Décision

- **Liste des Pokémon** : les 1 025 noms français, dans l'ordre national, dans un fichier du
  dépôt généré par `npm run pokedex` depuis PokéAPI (données publiques, sans clé). L'app
  n'appelle jamais PokéAPI. Script à relancer à chaque nouvelle génération.
- **Rapprochement par le nom** de la carte, en mots entiers, sans accents, le nom le plus long
  d'abord. Une petite table corrige les graphies propres à TCGdex (« Élector »,
  « PrimoKyogre »). Vérifié le 2026-12-27 : même résultat que `dexId` pour les 16 777 cartes
  Pokémon françaises qui en ont un, hors TCG Pocket ; il trouve aussi celles qui n'en ont pas.
- Une carte à deux Pokémon compte pour chacun. Un Dresseur ou une Énergie qui cite un Pokémon
  ne compte pas (`details.category`, [ADR 0034](0034-details-tcgdex-dans-la-carte.md)).
- **Écran** `/pokedex`, ouvert à tous les rôles : grille en défilement virtuel (celle de
  Collection), filtres « Tous », « Ceux que j'ai », « Il me manque ». Un Pokémon possédé
  montre sa carte la plus récente et ses séries ; un manquant garde son nom et son numéro sous
  le « ? », comme les cartes manquantes d'une série. Filtre et défilement
  sont gardés ([ADR 0050](0050-etat-des-ecrans-garde.md)). Toucher un Pokémon possédé ouvre
  `/pokedex/:numero` : ses cartes par série, avec leurs versions.
- **Navigation à 5 entrées** : Collection · Pokédex | Scanner | Séries · Trésor.

## Conséquences

- Aucun champ ni règle Firestore de plus, aucune reprise des cartes existantes ; l'écran
  marche hors ligne (sans les noms de séries en cache, il montre leur id).
- Écartée : recopier `dexId` dans `details`. Il aurait fallu relire et réécrire toutes les
  lignes, pour un résultat identique.
- Une nouvelle faute de frappe de TCGdex dans un nom laisse le Pokémon en « ? » jusqu'à
  l'ajout d'une ligne à la table.
- Une carte Dresseur pas encore complétée par le passage quotidien peut compter à tort,
  jusqu'à ce passage.
