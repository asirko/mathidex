# Mathidex : coût et modèle économique

*Estimation du 26 décembre 2026.*

L'hébergement de Mathidex coûterait quelques centimes par utilisateur et par mois : environ
15 € par mois pour 1 000 utilisateurs. Les vrais coûts d'une version commerciale sont
ailleurs : une source de prix utilisable commercialement, les droits sur les cartes Pokémon,
le RGPD pour un public d'enfants, et le temps de support.

Mathidex est aujourd'hui une PWA familiale sur l'offre gratuite Firebase Spark (connexion
Google, Firestore, hébergement), avec un OCR qui tourne sur la tablette. Les chiffres
ci-dessous partent de ce que fait réellement son code.

## Coût technique sur Firebase

Sur l'offre payante Blaze, un utilisateur avec 500 cartes coûte environ 0,02 $ par mois. Les
écritures du rafraîchissement quotidien des prix pèsent le plus.

| Poste | Ce qui le déclenche dans Mathidex | Tarif |
| --- | --- | --- |
| Lectures Firestore | Chaque ouverture relit toutes les cartes de la collection ; le cache local ne compte plus après 30 min de déconnexion | 0,03 $ / 100 000 |
| Écritures Firestore | Le rafraîchissement quotidien réécrit chaque carte, chaque jour d'usage, même si son prix n'a pas bougé | 0,09 $ / 100 000 |
| Stockage Firestore | 2 à 3 Ko par carte, historique de prix compris | Négligeable |
| Hébergement | Environ 20 Mo au premier scan (OpenCV et Tesseract), puis quelques Mo à chaque mise en ligne | 0,15 $ / Go au-delà de 10 Go par mois |
| Connexion Google | Gratuite jusqu'à environ 50 000 utilisateurs actifs par mois (chiffre approximatif, non vérifié) | — |
| OCR | Tourne sur la tablette | 0 € |

L'exemple suppose 500 cartes, 2 ouvertures par jour et 20 jours d'usage par mois, soit
environ 20 000 lectures et 10 000 écritures par mois. Le palier gratuit (50 000 lectures et
20 000 écritures par jour) couvre à lui seul une soixantaine d'utilisateurs comme celui-ci.

| Utilisateurs actifs | Facture Firebase estimée |
| --- | --- |
| 100 | ≈ 0 € (palier gratuit) |
| 1 000 | ≈ 15 € par mois |
| 10 000 | ≈ 150 € par mois |

Ces montants prennent le tarif standard. Selon la région du projet Firestore, il peut être
jusqu'à 2 fois plus élevé : cela reste quelques centimes par utilisateur.

## Ce qui fait varier la facture

La facture Firebase suit à peu près le produit cartes × jours d'usage × appareils, et pas
seulement le nombre de cartes.

- **Cartes** : chaque ouverture relit toute la collection, et chaque jour d'usage réécrit
  chaque carte.
- **Jours d'usage et appareils** : un enfant et un parent qui ouvrent la même collection
  doublent les lectures.
- **Nouveaux appareils et mises en ligne** : ils pèsent sur l'hébergement (20 Mo au premier
  scan, quelques Mo par mise en ligne).

Le poste le plus lourd, l'écriture quotidienne de chaque carte, pourrait être fortement
réduit en n'écrivant que quand le prix change. L'appli devrait alors retenir autrement
qu'une carte a été relue aujourd'hui : c'est une petite décision d'architecture.

## Les coûts qui ne dépendent pas des cartes

Cinq postes pèsent plus lourd que l'hébergement, et aucun ne grandit avec le nombre de
cartes.

1. **Données de prix, le point bloquant.** Chaque tablette appelle
   [TCGdex](https://tcgdex.dev/faq) pour chaque carte, chaque jour. TCGdex est gratuit et
   tenu par des bénévoles, sans engagement de service : à grande échelle, ce serait abuser de
   son API. Il faudrait un relevé centralisé, une fois par jour pour toutes les cartes
   distinctes, ce qui oblige à quitter l'offre gratuite Spark (Cloud Functions ou Cloud Run).
   Les conditions de revente des prix issus de Cardmarket ne sont pas établies, et
   [Cardmarket n'accepte plus de nouvelles demandes d'accès à son API](https://help.cardmarket.com/en/cardmarket-api).
   Un fournisseur de prix payant serait probablement nécessaire ; ses tarifs restent à
   chiffrer.
2. **Propriété intellectuelle Pokémon.** Les images et les noms des cartes appartiennent à
   The Pokémon Company. Vendre une appli qui les affiche est un risque juridique, à faire
   valider par un juriste avant tout lancement.
3. **RGPD avec des enfants.** En France, un enfant de moins de 15 ans a besoin du
   consentement de ses parents. Il faut aussi des CGU, une politique de confidentialité et
   des mentions légales.
4. **Frais fixes.** Une structure (micro-entreprise), un nom de domaine, les frais de
   paiement (environ 1,5 % + 0,25 € avec Stripe, ou 15 à 30 % via les stores), et surtout le
   temps de support et de maintenance.
5. **Architecture.** L'accès passe aujourd'hui par une liste blanche et des invitations, et
   seul le super-admin crée une collection ([ADR 0045](adr/0045-gestion-des-collections.md)) :
   il faudrait une inscription libre.

## Modèles économiques possibles

Le freemium familial colle le mieux à l'appli telle qu'elle est : le partage d'une
collection entre un parent et un enfant existe déjà.

| Modèle | Principe | Pour | Contre |
| --- | --- | --- | --- |
| Freemium familial | Gratuit jusqu'à environ 200 cartes ; premium à 2-4 € par mois ou 20-30 € par an : cartes illimitées, historique, alertes de prix, plusieurs membres | Colle au partage de collection ; marge énorme face à des coûts de quelques centimes | En général, seuls 2 à 5 % des utilisateurs passent payants |
| Achat unique | 15 à 25 € à vie | Simple et rassurant pour les parents | Les données de prix coûtent tous les mois, pas une fois |
| Affiliation | Liens « acheter la carte qui te manque » vers un marchand | Rien à payer pour l'utilisateur | Délicat avec un public d'enfants ; programme à trouver |
| Publicité | Annonces dans l'appli | — | À éviter : public d'enfants, règles strictes, mauvaise image |
| B2B | Version pour boutiques ou clubs : inventaire, estimation | Clients qui paient davantage | Autre produit, autres besoins |

## Recommandation

Un abonnement familial en freemium, sans publicité, à lancer seulement une fois deux
préalables levés :

- [ ] Trouver une source de prix utilisable commercialement, et chiffrer son coût mensuel.
- [ ] Obtenir un avis juridique sur l'usage des images et des noms Pokémon dans une appli
  payante.

Tant que ces deux points restent ouverts, la facture Firebase n'est pas le sujet.

## Sources et limites

Les tarifs viennent des pages officielles, consultées le 26 décembre 2026 sous forme de
résultats de recherche. Les volumes d'usage sont des hypothèses, et le seuil gratuit de la
connexion Google est un chiffre de mémoire.

- [Tarifs de Firestore](https://cloud.google.com/firestore/pricing)
- [Quotas et tarifs de Firebase Hosting](https://firebase.google.com/docs/hosting/usage-quotas-pricing)
- [FAQ de TCGdex](https://tcgdex.dev/faq)
- [Prix des marchés sur TCGdex](https://tcgdex.dev/markets-prices)
- [API de Cardmarket](https://help.cardmarket.com/en/cardmarket-api)
