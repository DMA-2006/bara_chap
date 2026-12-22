import hmac
import logging
import math
from datetime import datetime, timedelta

from sqlalchemy import and_, delete, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import verrouiller
from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.core.lots import Bilan
from app.core.securite import (
    empreinte_adresse,
    empreinte_code,
    empreinte_jeton,
    hacher_mot_de_passe,
    nouveau_code,
    nouveau_jeton,
    verifier_mot_de_passe,
)
from app.modules.auth.connexion_google import lier
from app.modules.auth.courriel import EnvoiCourriel
from app.modules.auth.models import (
    CodeOtp,
    InscriptionGoogle,
    SessionUtilisateur,
    TentativeConnexion,
)
from app.modules.auth.schemas import Inscription, Reinitialisation
from app.modules.auth.sessions import ouvrir_session, revoquer_sessions
from app.modules.comptes import service as comptes
from app.modules.comptes.models import Role, TypeClient, Utilisateur
from app.modules.reparateurs.models import Reparateur
from app.modules.reparateurs.schemas import InscriptionReparateur

logger = logging.getLogger(__name__)

GARDE_DES_CODES = timedelta(days=2)
# Après leur expiration ou leur révocation, pour pouvoir enquêter sur un abus récent.
GARDE_DES_SESSIONS = timedelta(days=7)


def _code_invalide() -> ErreurMetier:
    return ErreurMetier(400, "code_invalide", "Code invalide ou expiré")


def _trop_de_demandes(attente_secondes: float) -> ErreurMetier:
    attente = max(1, math.ceil(attente_secondes))
    return ErreurMetier(
        429,
        "trop_de_demandes",
        "Trop de demandes de code, réessayez plus tard",
        {"Retry-After": str(attente)},
    )


def _envois_depuis(db: Session, depuis: datetime, condition) -> list[datetime]:
    """Dates des codes envoyés depuis un instant, le plus récent d'abord."""
    requete = select(CodeOtp.cree_le).where(condition, CodeOtp.cree_le > depuis)
    return list(db.scalars(requete.order_by(CodeOtp.cree_le.desc())))


def _verifier_les_limites(db: Session, email: str, origine: str | None) -> None:
    """Par e-mail (délai, heure, jour) et par origine : la boîte d'autrui n'est pas inondée."""
    reglages = get_settings()
    instant = maintenant()
    un_jour, une_heure = timedelta(days=1), timedelta(hours=1)
    sur_un_jour = _envois_depuis(db, instant - un_jour, CodeOtp.email == email)
    sur_une_heure = [envoi for envoi in sur_un_jour if envoi > instant - une_heure]

    delai = timedelta(seconds=reglages.otp_delai_renvoi_secondes)
    if sur_un_jour and instant - sur_un_jour[0] < delai:
        raise _trop_de_demandes((sur_un_jour[0] + delai - instant).total_seconds())
    # La limite du jour d'abord : son attente est la plus longue. Elle borne aussi le
    # nombre de codes qu'on peut essayer de deviner sur un compte.
    if len(sur_un_jour) >= reglages.otp_max_par_jour:
        liberation = sur_un_jour[reglages.otp_max_par_jour - 1] + un_jour
        raise _trop_de_demandes((liberation - instant).total_seconds())
    if len(sur_une_heure) >= reglages.otp_max_par_heure:
        liberation = sur_une_heure[reglages.otp_max_par_heure - 1] + une_heure
        raise _trop_de_demandes((liberation - instant).total_seconds())

    if origine is None:
        return
    # Toujours pris après celui de l'adresse e-mail : deux demandes ne s'attendent jamais en rond.
    verrouiller(db, f"origine:{origine}")
    depuis_ladresse = _envois_depuis(db, instant - une_heure, CodeOtp.origine == origine)
    if len(depuis_ladresse) >= reglages.otp_max_par_ip_par_heure:
        liberation = depuis_ladresse[reglages.otp_max_par_ip_par_heure - 1] + une_heure
        raise _trop_de_demandes((liberation - instant).total_seconds())


def demander_code(
    db: Session, courriel: EnvoiCourriel, email: str, adresse: str | None = None
) -> None:
    reglages = get_settings()
    # Verrou par adresse : des demandes simultanées ne contournent pas les limites.
    verrouiller(db, email)
    origine = empreinte_adresse(adresse) if adresse else None
    _verifier_les_limites(db, email, origine)

    instant = maintenant()
    code = nouveau_code()
    ligne = CodeOtp(
        email=email,
        origine=origine,
        empreinte=empreinte_code(email, code),
        cree_le=instant,
        expire_le=instant + timedelta(minutes=reglages.otp_duree_minutes),
    )
    db.add(ligne)
    db.commit()

    try:
        courriel.envoyer(
            email,
            "BARA'CHAP : votre code de vérification",
            "Bonjour,\n\n"
            "Voici votre code de vérification BARA'CHAP :\n\n"
            f"{code}\n\n"
            f"Il est valable {reglages.otp_duree_minutes} minutes. Ne le communiquez à "
            "personne : BARA'CHAP ne vous le demandera jamais.\n\n"
            "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : "
            "personne ne peut utiliser votre adresse sans ce code.",
        )
    except Exception as erreur:
        logger.exception("Échec de l'envoi d'un e-mail")
        # Un e-mail non parti ne doit pas bloquer la tentative suivante.
        db.delete(ligne)
        db.commit()
        raise ErreurMetier(503, "courriel_indisponible", "Envoi d'e-mails indisponible") from erreur


def _consommer_code(db: Session, email: str, code: str) -> CodeOtp:
    """Le dernier code envoyé à cette adresse, s'il est bon : il ne resservira pas."""
    reglages = get_settings()
    # FOR UPDATE : des essais simultanés sont comptés un par un.
    ligne = db.scalar(
        select(CodeOtp)
        .where(CodeOtp.email == email)
        .order_by(CodeOtp.cree_le.desc())
        .limit(1)
        .with_for_update()
    )
    instant = maintenant()
    if ligne is None or ligne.utilise_le is not None or ligne.expire_le <= instant:
        raise _code_invalide()
    if ligne.essais >= reglages.otp_max_essais:
        raise ErreurMetier(429, "trop_d_essais", "Trop d'essais, demandez un nouveau code")

    ligne.essais += 1
    if not hmac.compare_digest(ligne.empreinte, empreinte_code(email, code)):
        db.commit()  # l'essai raté doit être conservé
        raise _code_invalide()

    ligne.utilise_le = instant
    return ligne


def verifier_code(db: Session, email: str, code: str) -> tuple[Utilisateur | None, str]:
    """Renvoie (utilisateur, jeton de session) ou (None, jeton d'inscription)."""
    reglages = get_settings()
    ligne = _consommer_code(db, email, code)
    instant = maintenant()
    utilisateur = comptes.trouver_par_email(db, email)
    if utilisateur is None:
        jeton = nouveau_jeton()
        ligne.empreinte_inscription = empreinte_jeton(jeton)
        ligne.inscription_expire_le = instant + timedelta(
            minutes=reglages.inscription_duree_minutes
        )
        db.commit()
        return None, jeton

    if not utilisateur.actif:
        db.commit()
        raise ErreurMetier(403, "compte_desactive", "Ce compte est désactivé")
    jeton = ouvrir_session(db, utilisateur.id)
    db.commit()
    return utilisateur, jeton


def _identifiants_invalides() -> ErreurMetier:
    # Même réponse que le compte existe ou non : l'adresse d'un client ne se devine pas ici.
    return ErreurMetier(401, "identifiants_invalides", "Adresse e-mail ou mot de passe incorrect")


def _compte_bloque(jusqu_au: datetime) -> ErreurMetier:
    attente = max(1, math.ceil((jusqu_au - maintenant()).total_seconds()))
    minutes = math.ceil(attente / 60)
    return ErreurMetier(
        429,
        "compte_bloque",
        f"Trop d'essais : réessayez dans {minutes} min, ou choisissez un nouveau mot de passe",
        {"Retry-After": str(attente)},
    )


def _compteur_d_echecs(db: Session, email: str) -> Utilisateur | TentativeConnexion:
    """Le compte, verrouillé ; sans compte, le compteur de l'adresse, créé au besoin.

    Les deux se bloquent de la même façon : le blocage ne dit pas si le compte existe.
    """
    utilisateur = db.scalar(select(Utilisateur).where(Utilisateur.email == email).with_for_update())
    if utilisateur is not None:
        return utilisateur
    db.execute(insert(TentativeConnexion).values(email=email).on_conflict_do_nothing())
    return db.scalars(
        select(TentativeConnexion).where(TentativeConnexion.email == email).with_for_update()
    ).one()


def connecter(db: Session, email: str, mot_de_passe: str) -> tuple[Utilisateur, str]:
    """Connexion par mot de passe. Après plusieurs échecs, l'adresse est bloquée un moment."""
    reglages = get_settings()
    compteur = _compteur_d_echecs(db, email)
    instant = maintenant()
    if compteur.bloque_jusqu_au and compteur.bloque_jusqu_au > instant:
        db.commit()
        raise _compte_bloque(compteur.bloque_jusqu_au)

    utilisateur = compteur if isinstance(compteur, Utilisateur) else None
    valide = verifier_mot_de_passe(mot_de_passe, utilisateur.mot_de_passe if utilisateur else None)
    if utilisateur is None or not valide:
        compteur.echecs_connexion += 1
        if compteur.echecs_connexion >= reglages.connexion_max_echecs:
            compteur.echecs_connexion = 0
            compteur.bloque_jusqu_au = instant + timedelta(
                minutes=reglages.connexion_blocage_minutes
            )
        if isinstance(compteur, TentativeConnexion):
            compteur.maj_le = instant
        db.commit()  # l'échec doit être compté
        raise _identifiants_invalides()

    if not utilisateur.actif:
        raise ErreurMetier(403, "compte_desactive", "Ce compte est désactivé")
    utilisateur.echecs_connexion = 0
    utilisateur.bloque_jusqu_au = None
    jeton = ouvrir_session(db, utilisateur.id)
    db.commit()
    return utilisateur, jeton


def reinitialiser_mot_de_passe(db: Session, donnees: Reinitialisation) -> tuple[Utilisateur, str]:
    """Nouveau mot de passe, avec un code reçu par e-mail. Les autres sessions sont fermées."""
    _consommer_code(db, donnees.email, donnees.code)
    utilisateur = comptes.trouver_par_email(db, donnees.email)
    if utilisateur is None:
        db.commit()  # le code est consommé
        raise ErreurMetier(404, "compte_introuvable", "Aucun compte avec cette adresse e-mail")
    if not utilisateur.actif:
        db.commit()
        raise ErreurMetier(403, "compte_desactive", "Ce compte est désactivé")
    utilisateur.mot_de_passe = hacher_mot_de_passe(donnees.mot_de_passe)
    utilisateur.echecs_connexion = 0
    utilisateur.bloque_jusqu_au = None
    revoquer_sessions(db, utilisateur.id)
    jeton = ouvrir_session(db, utilisateur.id)
    db.commit()
    return utilisateur, jeton


def purger(db: Session) -> Bilan:
    """Efface les codes, connexions et compteurs qui ne servent plus à rien."""
    instant = maintenant()
    # Deux jours : les limites d'envoi regardent les dernières 24 heures.
    codes = db.execute(delete(CodeOtp).where(CodeOtp.cree_le < instant - GARDE_DES_CODES))
    inscriptions = db.execute(
        delete(InscriptionGoogle).where(InscriptionGoogle.expire_le < instant - GARDE_DES_CODES)
    )
    tentatives = db.execute(
        delete(TentativeConnexion).where(
            TentativeConnexion.maj_le < instant - GARDE_DES_CODES,
            or_(
                TentativeConnexion.bloque_jusqu_au.is_(None),
                TentativeConnexion.bloque_jusqu_au < instant,
            ),
        )
    )
    limite = instant - GARDE_DES_SESSIONS
    sessions = db.execute(
        delete(SessionUtilisateur).where(
            or_(SessionUtilisateur.expire_le < limite, SessionUtilisateur.revoquee_le < limite)
        )
    )
    db.commit()
    total = codes.rowcount + inscriptions.rowcount + tentatives.rowcount + sessions.rowcount
    return Bilan(traites=total)


def _inscription_expiree() -> ErreurMetier:
    return ErreurMetier(401, "inscription_expiree", "Inscription expirée, demandez un nouveau code")


def adresse_verifiee(db: Session, jeton_inscription: str) -> CodeOtp | InscriptionGoogle:
    """La preuve que l'adresse est vérifiée : par un code e-mail, ou par Google."""
    empreinte = empreinte_jeton(jeton_inscription)
    instant = maintenant()
    ligne = db.scalar(
        select(CodeOtp)
        .where(CodeOtp.empreinte_inscription == empreinte, CodeOtp.inscription_expire_le > instant)
        .with_for_update()
    )
    if ligne is not None:
        return ligne
    par_google = db.scalar(
        select(InscriptionGoogle)
        .where(
            and_(InscriptionGoogle.empreinte == empreinte, InscriptionGoogle.expire_le > instant)
        )
        .with_for_update()
    )
    if par_google is None:
        raise _inscription_expiree()
    return par_google


def consommer_preuve(
    db: Session, preuve: CodeOtp | InscriptionGoogle, utilisateur: Utilisateur
) -> None:
    """Le jeton d'inscription ne resservira pas. Inscrit par Google : le compte Google est lié."""
    if isinstance(preuve, CodeOtp):
        preuve.empreinte_inscription = None
        return
    preuve.empreinte = None
    lier(db, utilisateur, preuve.sub, preuve.email)


def inscrire_reparateur(db: Session, donnees: InscriptionReparateur) -> tuple[Utilisateur, str]:
    """Ouvre un dossier de candidat : aucune mission avant la validation."""
    ligne = adresse_verifiee(db, donnees.jeton_inscription)
    if donnees.reference_telephone == donnees.telephone:
        raise ErreurMetier(409, "reference_invalide", "La référence doit être une autre personne")
    # L'adresse vient du code vérifié, jamais du corps de la requête.
    utilisateur = comptes.ajouter_utilisateur(
        db, ligne.email, donnees.telephone, donnees.nom, Role.REPARATEUR
    )
    utilisateur.mot_de_passe = hacher_mot_de_passe(donnees.mot_de_passe)
    db.add(
        Reparateur(
            utilisateur=utilisateur,
            inscrit_le=maintenant(),
            derniere_action_le=maintenant(),
            **donnees.model_dump(exclude={"jeton_inscription", "nom", "telephone", "mot_de_passe"}),
        )
    )
    consommer_preuve(db, ligne, utilisateur)
    jeton = ouvrir_session(db, utilisateur.id)
    db.commit()
    return utilisateur, jeton


def inscrire_client(db: Session, donnees: Inscription) -> tuple[Utilisateur, str]:
    ligne = adresse_verifiee(db, donnees.jeton_inscription)
    # L'adresse vient du code vérifié, jamais du corps de la requête.
    utilisateur = comptes.ajouter_utilisateur(
        db, ligne.email, donnees.telephone, donnees.nom, Role.CLIENT
    )
    utilisateur.mot_de_passe = hacher_mot_de_passe(donnees.mot_de_passe)
    # Ancien parcours, gardé pour compatibilité : il n'inscrit que des entreprises.
    utilisateur.type_compte = TypeClient.ENTREPRISE
    comptes.ajouter_entreprise(db, utilisateur, donnees.entreprise)
    consommer_preuve(db, ligne, utilisateur)
    jeton = ouvrir_session(db, utilisateur.id)
    db.commit()
    return utilisateur, jeton
