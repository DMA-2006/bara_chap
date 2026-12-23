# Transitions de statut d'une demande

**État : appliqué dans le code depuis le lot 2.** Les décisions D1 à D5 suivent la
proposition ci-dessous et restent modifiables. `tests/test_statuts.py` compare ce
tableau au code (`app/modules/demandes/etats.py`) : modifier l'un oblige à modifier
l'autre.

Le cahier des charges v2 (section 5) liste les statuts et dit que seules les transitions
de cette section sont autorisées, sans les énumérer toutes. Ce tableau les complète.
La colonne « Origine » distingue ce qui vient du cahier (CDC) de ce qui est ajouté.

## Principes

- Toute transition absente de ce document est refusée par le serveur.
- Chaque transition écrit une ligne dans `journal_statut` (auteur, motif, date).
- L'administrateur peut faire tout ce que fait l'opérateur.
- « Système » désigne une action automatique : tâche planifiée ou effet d'un paiement.
- `ANNULEE` est définitif. `CLOTUREE` ne se rouvre que pour corriger un paiement (T24).

## Parcours normal

| N° | De | Vers | Qui | Conditions | Origine |
|---|---|---|---|---|---|
| T01 | (création) | `NOUVELLE` | Client | Aucune facture impayée depuis 15 jours ou plus (RG11) | CDC |
| T02 | `NOUVELLE` | `EN_QUALIFICATION` | Opérateur | L'opérateur devient responsable du dossier | CDC |
| T03 | `EN_QUALIFICATION` | `DEVIS_ENVOYE` | Opérateur | Offre retenue (RG1). Marge minimale respectée (RG2) ou dérogation de l'administrateur. Validité de 48 h (RG4). Aucun diagnostic en attente | CDC |
| T04 | `DEVIS_ENVOYE` | `ACCEPTEE` | Système | Devis accepté par le client **et** acompte enregistré (RG6). Plafond d'encours respecté (RG12) | CDC, précisé |
| T05 | `DEVIS_ENVOYE` | `DEVIS_REFUSE` | Client, ou Système | Refus du client, ou 48 h sans réponse | CDC |
| T06 | `DEVIS_REFUSE` | `EN_QUALIFICATION` | Opérateur | Relance avec un nouveau devis | CDC |
| T07 | `ACCEPTEE` | `AFFECTEE` | Opérateur | Réparateur validé, contrat signé. Acompte encaissé. Localisation et créneau renseignés | CDC |
| T08 | `AFFECTEE` | `EN_COURS` | Réparateur | Au moins 2 photos « avant » (RG8) | CDC |
| T09 | `EN_COURS` | `PREUVES_ENVOYEES` | Réparateur | Au moins 2 photos « après » (RG8). Aucun devis complémentaire en attente (RG5) | CDC |
| T10 | `PREUVES_ENVOYEES` | `VALIDEE` | Client, ou Système | Validation, ou 48 h sans réponse (RG9). La garantie de 30 jours démarre | CDC |
| T11 | `VALIDEE` | `FACTUREE` | Administrateur | Montant égal à la somme des devis acceptés | CDC |
| T12 | `FACTUREE` | `CLOTUREE` | Système | Total encaissé au moins égal au montant de la facture | CDC |

## Changement de réparateur

| N° | De | Vers | Qui | Conditions | Origine |
|---|---|---|---|---|---|
| T13 | `AFFECTEE` | `ACCEPTEE` | Opérateur | Désistement ou absence, motif obligatoire. Une nouvelle offre est retenue avant la réaffectation ; le prix client ne change pas. Les matériaux déjà avancés sont à récupérer | Ajout |

## Litiges

| N° | De | Vers | Qui | Conditions | Origine |
|---|---|---|---|---|---|
| T14 | `AFFECTEE`, `EN_COURS`, `PREUVES_ENVOYEES` | `EN_LITIGE` | Client, Réparateur, ou Opérateur pour eux | Motif obligatoire. La validation automatique est suspendue | CDC, précisé |
| T15 | `EN_LITIGE` | `AFFECTEE` | Administrateur | Litige ouvert avant le début des travaux, qui peuvent commencer | Ajout |
| T16 | `EN_LITIGE` | `EN_COURS` | Administrateur | Travail à poursuivre ou à refaire, avec de nouvelles photos « après » | Ajout |
| T17 | `EN_LITIGE` | `ACCEPTEE` | Administrateur | Changement de réparateur | Ajout |
| T18 | `EN_LITIGE` | `VALIDEE` | Administrateur | Travail jugé acceptable, photos « après » présentes | Ajout |
| T19 | `EN_LITIGE` | `ANNULEE` | Administrateur | Abandon, remboursement éventuel | Ajout |

## Annulations

| N° | De | Vers | Qui | Conditions | Origine |
|---|---|---|---|---|---|
| T20 | `NOUVELLE`, `EN_QUALIFICATION`, `DEVIS_ENVOYE`, `DEVIS_REFUSE` | `ANNULEE` | Client ou Opérateur | Gratuit. Depuis `DEVIS_REFUSE`, c'est la clôture sans suite | CDC, précisé |
| T21 | `ACCEPTEE` | `ANNULEE` | Client ou Opérateur | Gratuit (RG14), acompte remboursé | CDC |
| T22 | `AFFECTEE` | `ANNULEE` | Client ou Opérateur | Si le client annule : 5 000 F (RG14) **plus les matériaux non récupérables**, reste de l'acompte remboursé. Si BARA'CHAP annule : aucuns frais | CDC, complété |

Depuis `EN_COURS` ou `PREUVES_ENVOYEES`, une annulation passe par un litige (T14 puis T19).

## Retrait d'un devis

| N° | De | Vers | Qui | Conditions | Origine |
|---|---|---|---|---|---|
| T23 | `DEVIS_ENVOYE` | `EN_QUALIFICATION` | Opérateur | Devis sans réponse, repris pour être corrigé. Motif obligatoire | Ajout |

## Correction d'un paiement

| N° | De | Vers | Qui | Conditions | Origine |
|---|---|---|---|---|---|
| T24 | `CLOTUREE` | `FACTUREE` | Administrateur | Un encaissement saisi à tort est annulé et la facture n'est plus payée. Motif obligatoire | Ajout |

## Événements qui ne changent pas le statut

| Événement | Traitement |
|---|---|
| Diagnostic payant | La demande reste `EN_QUALIFICATION`. Un acompte déjà couvert par le diagnostic fait passer à `ACCEPTEE` dès l'accord sur le devis (T04) |
| Devis complémentaire | La demande reste `EN_COURS`. Tant qu'il attend une réponse, T09 est bloquée. S'il est refusé ou expire, le réparateur termine le travail prévu, ou un litige est ouvert |
| Retour sous garantie | Un retour est suivi à part (signalé, planifié, puis réalisé, non honoré ou refusé), depuis `VALIDEE`, `FACTUREE` ou `CLOTUREE` |
| Retard de paiement | La facture s'affiche `en_retard`, la demande reste `FACTUREE` |
| Paiement du réparateur | Paiement sortant enregistré (RG10) |
| Remboursement | Paiement sortant enregistré, limité au trop-perçu |

## Actions disponibles

| Lot | Transitions |
|---|---|
| 2 | T01, T02, T20 |
| 3 | T03, T05, T06 |
| 4 | T04, T07 à T10, T13, T23 |
| 5 | T11, T12, T14 à T19, T21, T22, T24 |

- T01 refuse la demande d'un client dont une facture reste impayée (RG11).
- Le plafond d'encours de T04 (RG12) est vérifié **à l'accord du client** : il ne verse
  ainsi jamais un acompte qui serait ensuite refusé.
- Une demande annulée annule son devis, écarte les offres et retire la mission.

## Décisions à valider

| N° | Question | Proposition |
|---|---|---|
| D1 | Le client accepte mais l'acompte n'est pas encore saisi : quel statut ? | La demande reste `DEVIS_ENVOYE`, le devis n'expire plus. Si l'acompte n'arrive pas, l'opérateur annule (T20) |
| D2 | Annulation après affectation : qui supporte les matériaux déjà avancés ? | Le client, en plus des 5 000 F (T22) |
| D3 | Le client peut-il contester après la validation ? | Non, il passe par la garantie |
| D4 | Peut-on annuler directement des travaux commencés ? | Non, l'administrateur arbitre |
| D5 | Un réparateur se désiste : que devient le dossier ? | Retour à `ACCEPTEE` (T13) |
