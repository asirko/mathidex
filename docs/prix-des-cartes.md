# Combien vaut ma carte ? 💰

Quand tu ajoutes une carte à ta collection, Mathidex affiche un **prix estimé**. Cette page
explique d'où vient ce prix et comment l'app le choisit.

## D'où viennent les prix ?

Les cartes Pokémon s'achètent et se vendent sur des sites internet, un peu comme un grand
marché. Le plus connu en Europe s'appelle **Cardmarket**. Chaque jour, il regarde à quel
prix les gens vendent chaque carte.

Mathidex ne va pas sur Cardmarket directement. Il demande à **TCGdex**, une grande
encyclopédie des cartes Pokémon, qui recopie les prix de Cardmarket (en euros 💶). TCGdex
donne aussi les prix d'un site américain, **TCGplayer**, mais ils sont en dollars et pour les
États-Unis : Mathidex ne s'en sert que pour les cartes **Édition 1** (voir plus bas).

## Les prix que donne Cardmarket

Pour une même carte, Cardmarket ne donne pas un seul prix, mais plusieurs :

| Nom | Ce que ça veut dire |
| --- | --- |
| `low` | Le prix le **moins cher** proposé en ce moment. |
| `avg` | Le prix **moyen** des cartes vendues. |
| `trend` | La **tendance** : le prix « normal » de la carte, calculé par Cardmarket. |
| `avg1` | Le prix moyen des ventes d'**hier** (1 jour). |
| `avg7` | Le prix moyen des ventes de la **dernière semaine** (7 jours). |
| `avg30` | Le prix moyen des ventes du **dernier mois** (30 jours). |

Chaque prix existe en deux versions :

- sans rien à la fin (`trend`, `avg30`…) : le prix de la carte elle-même ;
- avec `-holo` à la fin (`trend-holo`, `avg30-holo`…) : le prix de la **reverse**, la version
  dont le fond brille.

> **Exemple** : pour une carte qui vaut quelques centimes, `low` peut être à 0,02 €,
> `trend` à 0,11 € et `avg1-holo` à 0,90 € parce qu'une seule reverse a été vendue cher hier.
> Tu vois que les prix peuvent être très différents !

## Le prix choisi par Mathidex

Mathidex prend la **tendance** (`trend`). S'il n'y en a pas, il prend la **moyenne du
dernier mois** (`avg30`).

Pourquoi ceux-là ?

- `low` est souvent **trop bas** : c'est parfois une carte abîmée, ou un vendeur pressé.
- `avg` et `avg1` **bougent trop** : une seule vente bizarre suffit à les faire sauter.
- `trend` est le prix que Cardmarket montre en premier, et il reste **calme** d'un jour à
  l'autre. `avg30` aussi, puisqu'il regarde tout un mois.

Selon la version de ta carte :

| Ta carte est… | Prix utilisé |
| --- | --- |
| normale | `trend` (ou `avg30`) |
| holo (l'image brille) | `trend` (ou `avg30`) : pour cette carte, la holo *est* la carte |
| reverse (le fond brille) | `trend-holo` (ou `avg30-holo`) |
| Édition 1 | un prix **approximatif**, avec le signe **≈** devant |

## Le prix approximatif des Éditions 1

Cardmarket ne donne pas de prix à part pour les Éditions 1. Mathidex fait donc un calcul :
aux États-Unis, combien de fois l'Édition 1 est-elle plus chère que la carte ordinaire ? On
multiplie ensuite le prix de Cardmarket par ce nombre.

> **Exemple** : aux États-Unis, le Pyroli de Jungle vaut environ 3,2 fois plus cher en
> Édition 1. Sur Cardmarket, la carte vaut 38,64 €. Son prix approximatif est donc
> **≈ 124,11 €**.

Ce n'est qu'une **idée** du prix : les cartes françaises ne se vendent pas comme les
américaines. Pour connaître le vrai prix, touche le prix de ta carte, puis **Voir les
Éditions 1 sur Cardmarket** (avec un adulte), et écris le prix que tu as trouvé.

## Quand il n'y a pas de prix

Parfois, Mathidex n'affiche **aucun prix**. C'est voulu : plutôt que d'écrire « 0 € » ou un
prix faux, l'app préfère ne rien dire. Ça arrive pour :

- certaines cartes **Édition 1**, comme celles du Set de Base, quand les prix américains
  manquent ou semblent faux ;
- les reverses que Cardmarket ne note pas à part ;
- les cartes que personne n'a vendues récemment.

Tu peux alors entrer toi-même un **prix vérifié** (par exemple après avoir regardé sur
Cardmarket avec un adulte). Le prix vérifié passe toujours **avant** le prix estimé.

## Entrer un prix vérifié

1. Ouvre la fiche de ta carte.
2. Dans « Tes exemplaires », touche le prix de la ligne (par exemple « 0,11 € l'une »).
3. Écris le prix d'**un** exemplaire, comme `12,50`, puis touche **OK**.

Un petit rond avec une coche **✓** apparaît à côté du prix. Touche-le pour voir le jour où
tu as entré ce prix. Chaque ligne a son propre prix : une carte abîmée ne vaut pas autant qu'une carte neuve.

Les prix bougent avec le temps. Quand ton prix vérifié a plus de **3 mois**, le rond
devient **orange** : c'est le moment de regarder de nouveau sur Cardmarket.

Et si Cardmarket donne un prix **très différent** du tien (au moins moitié plus, ou moitié
moins, et au moins 2 € d'écart), un message avec un triangle orange apparaît sous le
tableau. Ton prix est peut-être dépassé, ou tu as fait une faute de frappe : vérifie ! (Pas pour les
Éditions 1 : leur prix estimé est trop approximatif.)

Tu t'es trompé ? Touche de nouveau le prix, puis **Reprendre le prix de Cardmarket**.

## Pour aller plus loin

- Les décisions techniques : [ADR 0022](adr/0022-prix-estime-cardmarket.md) (prix estimé),
  [ADR 0053](adr/0053-prix-approximatif-edition-1.md) (prix approximatif des Éditions 1),
  [ADR 0042](adr/0042-saisie-prix-verifie.md) (prix vérifié),
  [ADR 0044](adr/0044-badge-prix-verifie.md) (pastille du prix vérifié),
  [ADR 0046](adr/0046-alerte-ecart-prix.md) (alerte quand les prix sont très différents).
- Le code : [`prix-estime.ts`](../src/app/data/prix/prix-estime.ts).
