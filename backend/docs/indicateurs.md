# Indicateurs de réussite

`GET /api/v1/admin/indicateurs?mois=2026-11` (administrateur) calcule les dix indicateurs de
la section 11 du cahier des charges. Sans `mois`, c'est le mois en cours. Rien n'est saisi
ni enregistré : tout se lit dans les dossiers.

Le cahier ne précise pas comment compter. Les définitions ci-dessous sont **des choix à
valider** ; le code est dans `app/modules/indicateurs/service.py`.

## Définitions

Un dossier est rattaché à un mois par l'événement de la colonne « Dossiers du mois ».

| Clé | Dossiers du mois | Calcul | Cible |
|---|---|---|---|
| `demandes_recues` | Demandes créées | Leur nombre, annulées comprises | Au moins 60 |
| `acceptation_devis` | Devis initiaux envoyés | Acceptés ÷ devis ayant reçu une issue | Au moins 40 % |
| `clients_fideles` | Entreprises ayant une demande | Part de celles qui en ont une autre dans les 60 jours suivant leur première du mois | Au moins 30 % |
| `delai_devis` | Demandes créées | Médiane des minutes ouvrées jusqu'au premier devis | Moins de 30 min |
| `delai_intervention` | Dossiers passés à `ACCEPTEE` (accord et acompte) | Médiane des heures jusqu'au début des travaux | Moins de 24 h |
| `sans_retour_garantie` | Interventions validées | Part sans retour sous garantie | Plus de 90 % |
| `dossiers_en_litige` | Dossiers affectés pour la première fois | Part passée en litige | Moins de 5 % |
| `reparateurs_actifs` | Missions commencées | Réparateurs encore validés, comptés une fois | Au moins 15 |
| `marge_moyenne` | Interventions validées | Moyenne des taux de marge par dossier | Au moins 25 % |
| `delai_encaissement` | Factures émises | Moyenne des jours jusqu'au paiement complet | Au plus 5 jours |

Précisions :

- **Devis** : un devis retiré pour être corrigé ne compte pas ; un devis accepté puis annulé
  avec la demande compte comme accepté ; un devis sans réponse attend.
- **Retour sous garantie** : un retour refusé (panne non couverte) ne compte pas.
- **Litiges** : le calcul porte sur les dossiers affectés, car un litige n'est possible
  qu'ensuite.
- **Heures ouvrées** : du lundi au samedi de 8 h à 18 h, sans les jours fériés (réglables).
- **Délai du devis** : les dossiers avec diagnostic payant comptent aussi. L'attente de la
  visite allonge leur délai.
- **Marge** : celle de `GET /demandes/{id}/finances`, avec les frais de paiement saisis.

## Lire la réponse

| Champ | Sens |
|---|---|
| `valeur` | Vide s'il n'y a rien à mesurer |
| `unite` | `nombre`, `pour_mille` (270 = 27 %), `minutes`, `heures`, `jours` |
| `cible`, `sens` | `au_moins`, `plus_de`, `au_plus`, `moins_de` |
| `atteint` | Comparaison de la valeur avec la cible |
| `base` | Nombre de dossiers mesurés : un taux sur 3 dossiers dit peu de chose |
| `en_attente` | Dossiers du mois qui ne comptent pas encore (sans devis, impayés…) |
| `provisoire` | La valeur peut encore changer : mois en cours, garantie ouverte, factures impayées… |
| `montant_moyen` | Pour la marge : sa moyenne en FCFA |

Un délai calculé alors que des dossiers attendent encore paraît **meilleur** qu'il ne sera :
lire `en_attente` avec la valeur.

Les cibles à 3 mois sont des hypothèses du cahier ; elles se règlent avec les paramètres
`cible_…` (`PUT /admin/parametres/{cle}`).
