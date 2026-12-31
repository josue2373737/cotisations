import { useVue } from "../coti-vue";

type Fiche = { titre: string; vues?: string[]; etapes: string[] };

const FICHES: { groupe: string; fiches: Fiche[] }[] = [
  {
    groupe: "Pour bien commencer",
    fiches: [
      {
        titre: "Mettre l'application en route",
        vues: ["Administrateur"],
        etapes: [
          "Dans « Membres », créez une fiche par personne : nom, identifiant simple (ex. aminou), téléphone, rôles et date d'entrée. Seules les réunions tenues après cette date comptent dans ce que la personne doit.",
          "Cliquez sur « Créer les accès ». Les mots de passe provisoires s'affichent une seule fois : notez-les ou envoyez-les tout de suite.",
          "Chaque membre se connecte avec son identifiant et choisit son propre mot de passe.",
          "Quelqu'un a oublié son mot de passe ? « Nouveau mot de passe » sur sa ligne.",
          "Une personne quitte l'association : décochez « Membre actif ». Son historique est gardé, sa connexion est bloquée.",
        ],
      },
      {
        titre: "Reprendre les comptes d'avant",
        vues: ["Président", "Commissaire aux comptes"],
        etapes: [
          "Le président règle d'abord « Paramètres » : cotisation par séance, intérêts, plafond, barème des amendes.",
          "Comptez l'argent réellement en caisse, puis ajoutez ce que les membres doivent encore sur leurs prêts. C'est votre solde de départ.",
          "Dans « Finances », choisissez « Autre entrée d'argent », type « Autre recette », et saisissez ce solde avec le commentaire « Solde de départ ».",
          "Pour chaque prêt encore en cours, le membre envoie une demande du montant restant. Elle est validée puis accordée comme les autres : l'argent « ressort » et le prêt est suivi.",
          "Vérifiez que « Caisse disponible » est égale à l'argent compté.",
        ],
      },
      {
        titre: "Régler les règles de l'association",
        vues: ["Président"],
        etapes: [
          "Ouvrez « Paramètres ».",
          "Changez la cotisation, les intérêts, le plafond ou le barème, puis enregistrez.",
          "Les réunions déjà tenues et les prêts déjà accordés gardent leurs anciennes règles.",
        ],
      },
    ],
  },
  {
    groupe: "Tous les membres",
    fiches: [
      {
        titre: "Suivre mes cotisations",
        etapes: [
          "Choisissez la vue « Membre » (en haut à droite) si vous êtes aussi au bureau.",
          "« Mon espace » montre ce que vous avez cotisé, ce qu'il vous reste à payer, vos prêts et vos amendes.",
          "Votre historique personnel est juste en dessous. Vous seul et les responsables des finances le voyez.",
        ],
      },
      {
        titre: "Demander un prêt, une aide ou un secours",
        etapes: [
          "Ouvrez « Demandes », puis « Nouvelle demande ».",
          "Indiquez le montant, la raison et, pour un prêt, la durée. Le total à rembourser s'affiche.",
          "Le commissaire aux comptes examine la demande, puis le trésorier donne l'accord final. Vous êtes prévenu à chaque étape.",
          "Tant que personne n'a répondu, vous pouvez la retirer.",
        ],
      },
      {
        titre: "Changer mon mot de passe",
        etapes: [
          "Cliquez sur vos initiales en haut à droite.",
          "Choisissez « Changer mon mot de passe » : 8 caractères au moins.",
        ],
      },
      {
        titre: "Mettre coti sur mon téléphone",
        etapes: [
          "Android (Chrome) : menu ⋮, puis « Ajouter à l'écran d'accueil ».",
          "iPhone (Safari) : bouton Partager, puis « Sur l'écran d'accueil ».",
          "Les notifications se lisent dans l'application : ouvrez-la de temps en temps.",
        ],
      },
    ],
  },
  {
    groupe: "Le bureau",
    fiches: [
      {
        titre: "Enregistrer les cotisations d'une réunion",
        vues: ["Président", "Commissaire aux comptes"],
        etapes: [
          "Dans « Finances », cliquez sur « Cotisations d'une séance ».",
          "Choisissez la séance, vérifiez le montant et cochez les membres qui ont payé.",
          "Les membres déjà enregistrés sont grisés : on ne peut pas les compter deux fois.",
          "Quelqu'un paie une partie seulement ? Enregistrez-le à part avec « Autre entrée d'argent ».",
        ],
      },
      {
        titre: "Corriger une erreur",
        vues: ["Président", "Commissaire aux comptes"],
        etapes: [
          "Retrouvez l'opération dans « Finances » avec les filtres.",
          "Cliquez sur « Annuler » et expliquez pourquoi. L'opération reste visible, barrée.",
          "Saisissez ensuite la bonne opération.",
          "Une sortie d'argent (prêt, aide, cagnotte) ne s'annule pas : enregistrez l'argent rendu comme une recette ou un remboursement.",
        ],
      },
      {
        titre: "Examiner une demande",
        vues: ["Président", "Commissaire aux comptes", "Trésorier"],
        etapes: [
          "« À décider » dans « Demandes » liste ce qui vous attend.",
          "Le commissaire valide ou refuse avec une explication.",
          "Le trésorier accorde : l'argent sort alors de la caisse et l'échéancier est créé.",
          "Une même personne ne peut pas faire les deux, ni décider de sa propre demande.",
        ],
      },
      {
        titre: "Organiser le tour de tontine",
        vues: ["Président", "Commissaire aux comptes", "Trésorier"],
        etapes: [
          "Le commissaire ou le président fixe l'ordre dans « Tour de tontine ».",
          "À chaque séance, le trésorier remet la cagnotte au prochain bénéficiaire.",
          "Dès la première cagnotte remise, l'ordre du cycle ne change plus.",
        ],
      },
      {
        titre: "Préparer une réunion et son rapport",
        vues: ["Président", "Secrétaire"],
        etapes: [
          "Dans « Réunions & rapports », planifiez la réunion : les membres sont prévenus, puis rappelés la veille.",
          "Le jour même, notez les présences.",
          "Après la réunion, passez son état à « Tenue ». C'est ce qui la compte dans les cotisations attendues.",
          "Publiez le rapport avec ses photos ou son PDF. Choisissez « Le bureau seulement » pour un sujet réservé.",
        ],
      },
      {
        titre: "Signaler une amende",
        vues: ["Président", "Censeur", "Commissaire aux comptes"],
        etapes: [
          "Le censeur signale l'amende avec un motif du barème.",
          "Le commissaire aux comptes la valide : elle devient due.",
          "Quand le membre paie, le commissaire clique sur « Payée ».",
        ],
      },
      {
        titre: "Faire le bilan du mois",
        vues: ["Président", "Commissaire aux comptes"],
        etapes: [
          "Une fois le mois terminé, ouvrez « Bilans mensuels » et préparez-le.",
          "Relisez les chiffres et comparez-les à l'argent en caisse.",
          "Validez : le bilan est figé et plus aucune opération ne peut être datée de ce mois.",
          "« Imprimer ou PDF » donne une feuille à partager en réunion.",
        ],
      },
      {
        titre: "Remplacer un membre du bureau absent",
        vues: ["Président"],
        etapes: [
          "Dans « Paramètres », cliquez sur « Assurer un rôle ».",
          "Indiquez le rôle, les dates et la raison. Tout le bureau est prévenu.",
          "Le rôle s'arrête tout seul à la date de fin.",
        ],
      },
    ],
  },
];

export function Guide() {
  const { vue } = useVue();
  const visibles = FICHES.map((g) => ({
    ...g,
    fiches: g.fiches.filter((f) =>
      vue === "Administrateur" ? f.vues?.includes(vue) : !f.vues || f.vues.includes(vue),
    ),
  })).filter((g) => g.fiches.length);
  return (
    <div className="guide">
      {visibles.map((g) => (
        <section className="panel" key={g.groupe}>
          <div className="panel-heading">
            <h2>{g.groupe}</h2>
          </div>
          {g.fiches.map((f) => (
            <details key={f.titre}>
              <summary>{f.titre}</summary>
              <ol>
                {f.etapes.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ol>
            </details>
          ))}
        </section>
      ))}
    </div>
  );
}
