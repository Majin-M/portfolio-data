import type { Metadata } from "next";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Conteneur } from "@/components/conteneur";
import { Chapitre, Depliable, Figure, GrandsChiffres, Mesures, Ouverture, Statut } from "@/components/edition";
import { Espace } from "@/components/espace";
import { Logo } from "@/components/logos";
import { Courbes, type Annotation } from "@/components/graphiques/courbes";
import { Paysage } from "@/components/graphiques/paysage";
import { Revele } from "@/components/mouvement";
import { Recit, type EtapeRecit } from "@/components/recit";
import { RecherchePrenom } from "@/components/recherche-prenom";
import { SchemaPipelinePrenoms } from "@/components/schema-pipeline-prenoms";
import { date, decimal, nombre, pourcent } from "@/lib/format";
import {
  compterFichiersSeries,
  lireCyclesDeVie,
  lireDiversite,
  lireEcartRegions,
  lireEffetAccents,
  lireMetadata,
  lireMixite,
  lirePaysage,
  lireSurvie,
  lireUsages,
  type FichierSeries,
} from "@/lib/prenoms";
import {
  initiale as initialeSansAccent,
  sansAccents,
  type GroupeVitesse,
  type LigneDiversite,
  type Sexe,
} from "@/lib/prenoms-commun";

export const metadata: Metadata = {
  title: "Prénoms de France, 1900-2025",
  description:
    "Pipeline Python, DuckDB et dbt sur le fichier des prénoms de l'INSEE : 126 ans de naissances, 63 tests de qualité, séries interactives.",
};

const PRENOM_INITIAL = "STEVEN";
const EXEMPLES = ["MARIE", "JEAN", "NATHALIE", "KEVIN", "CAMILLE", "DOMINIQUE", "LÉA", "LIAM"];
const DEPOT = "https://github.com/Majin-M/prenoms_france";

// Repères communs aux séries annuelles.
const REPERES: Annotation[] = [
  { x: 1946, label: "1946 · exhaustivité garantie", court: "1946" },
  { x: 2012, label: "2012 · Mayotte", court: "2012" },
];

// Histoire de la mixité : prénoms dont le sexe dominant a changé.
const BASCULES = ["CAMILLE", "ANDREA", "CHARLIE", "EDEN"];

// Histoire des accents : l'exemple suivi, l'année où les accents reviennent, début du graphique.
const EXEMPLE_ACCENTS = "LÉA";
const ANNEE_RETOUR_ACCENTS = 2010;
const DEBUT_EXEMPLE = 1980;

// Cycles de vie : les courbes de survie s'arrêtent là où chaque groupe compte
// encore assez de prénoms pour que l'estimation veuille dire quelque chose.
const ANNEES_SURVIE = 40;
const GROUPES_VITESSE: { groupe: GroupeVitesse; label: string; couleur: string }[] = [
  { groupe: "lent", label: "Montée lente", couleur: "var(--serie-m)" },
  { groupe: "moyen", label: "Montée moyenne", couleur: "var(--serie-neutre)" },
  { groupe: "rapide", label: "Montée rapide", couleur: "var(--serie-f)" },
];
// Deux prénoms montés vite, deux montés lentement, pour donner à voir la courbe.
const EXEMPLES_CYCLES = ["DYLAN", "JENNIFER", "CHANTAL", "MATTHIEU"];

/**
 * Une croissance annuelle dit peu de chose ; le temps qu'il faut pour doubler
 * se visualise. Arrondi vers le bas (ou vers le haut) pour que la phrase
 * « plus de n ans », « moins de n ans » reste vraie.
 */
function anneesPourDoubler(croissanceAnnuelle: number, sens: "bas" | "haut" = "bas"): number {
  const annees = Math.log(2) / Math.log(1 + croissanceAnnuelle);
  return sens === "bas" ? Math.floor(annees) : Math.ceil(annees);
}

// Naissances de 2020 : mesure faite pendant l'exploration (NOTES.md du dépôt).
const NAISSANCES_2020_FICHIER = 677665;
const NAISSANCES_2020_INSEE = 735186;

function serieDiversite(lignes: LigneDiversite[], sexe: Sexe, colonne: keyof LigneDiversite) {
  return lignes.filter((l) => l.sexe === sexe).map((l) => [l.annee, l[colonne] as number] as [number, number]);
}

function lireSeries(initiale: string): FichierSeries {
  return JSON.parse(readFileSync(join(process.cwd(), "public", "data", "prenoms", "series", `${initiale}.json`), "utf-8"));
}

export default function PagePrenoms() {
  const metadata = lireMetadata();
  const diversite = lireDiversite();
  const ecart = lireEcartRegions();
  const fichiersSeries = compterFichiersSeries();
  const { premiere, derniere } = metadata.annees;
  const paysage = lirePaysage(premiere, derniere);

  const ligne = (annee: number, sexe: Sexe) => {
    const l = diversite.find((d) => d.annee === annee && d.sexe === sexe);
    if (!l) throw new Error(`Pas de ligne de diversité pour ${annee} ${sexe}`);
    return l;
  };

  // Séries du prénom affiché au chargement et de ses autres orthographes (accents), préparées au build.
  const fichierInitial = lireSeries(PRENOM_INITIAL[0]);
  const seriesInitiales: FichierSeries = Object.fromEntries(
    Object.entries(fichierInitial).filter(([cle]) => sansAccents(cle) === sansAccents(PRENOM_INITIAL)),
  );

  // Dénominateurs des parts : naissances recensées par année et par sexe.
  const totaux: Record<number, Record<Sexe, number>> = {};
  for (const l of diversite) (totaux[l.annee] ??= { F: 0, M: 0 })[l.sexe] = l.nombre_naissances;

  // Chiffres du récit, lus dans les exports.
  const f1900 = ligne(premiere, "F");
  const f1970 = ligne(1970, "F");
  const m1970 = ligne(1970, "M");
  const fFin = ligne(derniere, "F");
  const mFin = ligne(derniere, "M");
  const pic = diversite.filter((l) => l.sexe === "M").reduce((a, b) => (b.part_top_10 > a.part_top_10 ? b : a));
  const marie1900 = lireSeries("M").MARIE?.F?.find(([a]) => a === premiere)?.[1];
  // Histoire de la mixité, calculée au build sur les séries (orthographes regroupées sans accent).
  const mixite = lireMixite(BASCULES);
  const mixiteFin = mixite.parAnnee[mixite.parAnnee.length - 1];
  const mixiteCreux = mixite.parAnnee.filter((p) => p.annee >= 1950).reduce((a, b) => (b.part < a.part ? b : a));
  const mixiteSommet = mixite.parAnnee.filter((p) => p.annee < mixiteCreux.annee).reduce((a, b) => (b.part > a.part ? b : a));
  const contributeurs = mixite.contributeurs(mixiteFin.annee, 4);
  const camilleFin = mixite.annee("CAMILLE", mixiteFin.annee);
  const LIBELLE_SEXE = { F: "filles prénommées", M: "garçons prénommés" } as const;
  const marieGarcons = lireSeries("M").MARIE?.M ?? [];
  const marieTotal = marieGarcons.reduce((t, [, n]) => t + n, 0);
  const marieDebut = marieGarcons.filter(([a]) => a < premiere + 10).reduce((t, [, n]) => t + n, 0);
  const kevinFilles = mixite.anneesPubliees("KEVIN", "F");
  const kevin = mixite.totaux("KEVIN");

  // Histoire des accents : LÉA seule, puis toutes ses orthographes additionnées.
  const effetAccents = lireEffetAccents();
  const fichierL = lireSeries(initialeSansAccent(EXEMPLE_ACCENTS));
  const naissancesF = (cle: string) => (fichierL[cle].F ?? []).reduce((t, [, n]) => t + n, 0);
  const orthographesExemple = Object.keys(fichierL)
    .filter((cle) => sansAccents(cle) === sansAccents(EXEMPLE_ACCENTS) && fichierL[cle].F)
    .sort((a, b) => naissancesF(b) - naissancesF(a));
  const exempleSeul = new Map(fichierL[EXEMPLE_ACCENTS].F);
  const exempleTotal = new Map<number, number>();
  for (const cle of orthographesExemple) for (const [a, n] of fichierL[cle].F ?? []) exempleTotal.set(a, (exempleTotal.get(a) ?? 0) + n);
  const anneesExemple = Array.from({ length: derniere - DEBUT_EXEMPLE + 1 }, (_, k) => DEBUT_EXEMPLE + k);
  const variation = (sexe: Sexe, colonne: "orthographes" | "formes") =>
    effetAccents.diversite[sexe].get(ANNEE_RETOUR_ACCENTS)![colonne] - effetAccents.diversite[sexe].get(ANNEE_RETOUR_ACCENTS - 1)![colonne];
  const signe = (n: number) => (n > 0 ? `+${nombre(n)}` : n < 0 ? `−${nombre(-n)}` : "0");
  // Cas d'usage, calculés au build sur les séries (orthographes exactes).
  const usages = lireUsages(derniere, ["NATHALIE", "KEVIN", "MARIE"]);
  const [nathalie, kevinAge, marieAge] = usages.fenetreAge.exemples;
  const couverture1970 = { F: usages.couverture(1970, "F"), M: usages.couverture(1970, "M") };
  const couvertureFin = { F: usages.couverture(derniere, "F"), M: usages.couverture(derniere, "M") };
  const ecartDebut = ecart[0];
  const ecartFin = ecart[ecart.length - 1];

  // Cycles de vie des prénoms : courbes de survie et chiffres du dépôt, affichés tels quels.
  const { cycles, resume: resumeCycles } = lireCyclesDeVie();
  const survie = lireSurvie();
  const groupeSurvie = (groupe: GroupeVitesse) => {
    const g = survie.groupes.find((s) => s.groupe === groupe);
    if (!g) throw new Error(`Pas de groupe de survie « ${groupe} »`);
    return g;
  };
  const survieLent = groupeSurvie("lent");
  const survieRapide = groupeSurvie("rapide");
  // Effectifs encore suivis à la fin des courbes : la légende les annonce.
  const restants = GROUPES_VITESSE.map(({ groupe }) => {
    const point = survie.courbes[groupe].find(([annees]) => annees === ANNEES_SURVIE);
    if (!point) throw new Error(`Courbe « ${groupe} » plus courte que ${ANNEES_SURVIE} ans`);
    return point[2];
  });
  const aRisqueFin = { min: Math.min(...restants), max: Math.max(...restants) };
  const cycleDe = (prenom: string) => {
    const cycle = cycles.find((c) => c.prenom === prenom && c.duree_declin !== null);
    if (!cycle) throw new Error(`Pas de cycle de vie terminé pour ${prenom}`);
    return cycle;
  };
  const exemplesCycles = EXEMPLES_CYCLES.map(cycleDe).sort((a, b) => b.vitesse_adoption - a.vitesse_adoption);
  // Les deux extrêmes de la liste, commentés sous le tableau.
  const [plusRapide, plusLent] = [exemplesCycles[0], exemplesCycles[exemplesCycles.length - 1]];

  const etapesTop10: EtapeRecit[] = [
    {
      id: "debut",
      surtitre: String(premiere),
      chiffres: [{ valeur: f1900.part_top_10, format: "pourcent", legende: "des filles" }],
      texte: `Dix prénoms suffisent pour nommer près d'une fille sur deux.${marie1900 ? ` Marie, à elle seule : ${pourcent(marie1900 / f1900.nombre_naissances)}.` : ""}`,
      jusqua: premiere + 15,
      reperes: [{ serie: "F", annee: premiere }],
    },
    {
      id: "pic",
      surtitre: String(pic.annee),
      chiffres: [{ valeur: pic.part_top_10, format: "pourcent", legende: "des garçons" }],
      texte: "Le sommet de la série : un garçon sur deux reçoit l'un des dix prénoms les plus donnés.",
      jusqua: pic.annee + 6,
      reperes: [{ serie: "M", annee: pic.annee }],
    },
    {
      id: "rencontre",
      surtitre: "Années 1970",
      chiffres: [
        { valeur: f1970.part_top_10, format: "pourcent", legende: "des filles, 1970" },
        { valeur: m1970.part_top_10, format: "pourcent", legende: "des garçons, 1970" },
      ],
      texte: "Les deux courbes se rejoignent, puis baissent ensemble.",
      jusqua: 1988,
      reperes: [
        { serie: "F", annee: 1970 },
        { serie: "M", annee: 1970 },
      ],
    },
    {
      id: "fin",
      surtitre: String(derniere),
      chiffres: [
        { valeur: fFin.part_top_10, format: "pourcent", legende: "des filles" },
        { valeur: mFin.part_top_10, format: "pourcent", legende: "des garçons" },
      ],
      texte: "Environ un enfant sur dix.",
      jusqua: derniere,
      reperes: [
        { serie: "F", annee: derniere },
        { serie: "M", annee: derniere },
      ],
    },
  ];

  const dbt = metadata.dbt;
  const durees = Object.fromEntries((dbt?.modeles ?? []).map((m) => [m.nom, m.duree_s]));
  const statut = dbt ? (
    <Statut>
      Dernière exécution le {date(dbt.execute_le)} · {dbt.tests.pass ?? 0}/{dbt.tests.total} tests · dbt {dbt.version}
    </Statut>
  ) : null;

  return (
    <Espace>
      <article>
        <Ouverture
          identifiant="Projet 01 · Batch ETL"
          source="INSEE / édition 2026"
          titre="Prénoms de France"
          periode={`${premiere}–${derniere}`}
          phrase={
            <p>
              {derniere - premiere + 1} ans de naissances, {nombre(metadata.lignes.source)} lignes. Chaque crête est un prénom qui
              a été, au moins une année, le plus donné en France.
            </p>
          }
          statut={statut}
          liens={[
            { label: "Dépôt GitHub", href: DEPOT },
            { label: "Source INSEE", href: "https://www.insee.fr/fr/statistiques/8595130" },
          ]}
          halo={false}
          visuel={<Paysage cretes={paysage} premiere={premiere} />}
          legendeVisuel={
            <>
              Les {paysage.length} prénoms arrivés en tête au moins une année, de {paysage[0].prenom} à{" "}
              {paysage[paysage.length - 1].prenom}, rangés par année de pic. Chaque courbe a sa propre échelle : sa hauteur montre
              la forme d&apos;une mode, pas son ampleur.
            </>
          }
        />

        <Conteneur>
          {/* L'histoire */}
          <section aria-labelledby="histoire-1" className="border-t border-trait pt-24">
            <Chapitre numero="L'histoire · 1" titre="La fin des prénoms dominants">
              <p id="histoire-1">Part des naissances portée par les dix prénoms les plus donnés de l&apos;année.</p>
            </Chapitre>
            <div className="mt-6">
              <Recit
                series={[
                  { id: "F", label: "Filles", couleur: "var(--serie-f)", points: serieDiversite(diversite, "F", "part_top_10") },
                  { id: "M", label: "Garçons", couleur: "var(--serie-m)", points: serieDiversite(diversite, "M", "part_top_10") },
                ]}
                format="pourcent"
                description={`Part des naissances portée par les 10 prénoms les plus donnés, filles et garçons, ${premiere}-${derniere}`}
                annotations={REPERES}
                etapes={etapesTop10}
              />
            </div>
          </section>

          <section className="border-t border-trait py-24">
            <Chapitre numero="L'histoire · 2" titre="Toujours plus de prénoms">
              <p>
                Combien de prénoms faut-il, du plus donné au moins donné, pour nommer la moitié des filles nées dans l&apos;année
                ?
              </p>
            </Chapitre>
            <Revele className="mt-14">
              <GrandsChiffres
                separateur="→"
                chiffres={[
                  { valeur: f1900.nombre_prenoms_moitie_naissances, legende: `prénoms en ${premiere}` },
                  { valeur: fFin.nombre_prenoms_moitie_naissances, legende: `prénoms en ${derniere}` },
                ]}
              />
            </Revele>
            <div className="mt-16">
              <Figure
                numero="01"
                source="mart_diversite_prenoms_par_annee"
                legende={
                  <>
                    Chez les garçons : {ligne(premiere, "M").nombre_prenoms_moitie_naissances} en {premiere},{" "}
                    {mFin.nombre_prenoms_moitie_naissances} en {derniere}. Les prénoms trop rares ne sont pas dans le fichier : la
                    diversité réelle est plus grande encore.
                  </>
                }
              >
                <Courbes
                  format="nombre"
                  hauteur={340}
                  description={`Nombre de prénoms couvrant la moitié des naissances, filles et garçons, ${premiere}-${derniere}`}
                  annotations={REPERES}
                  series={[
                    {
                      id: "F",
                      label: "Filles",
                      couleur: "var(--serie-f)",
                      points: serieDiversite(diversite, "F", "nombre_prenoms_moitie_naissances"),
                    },
                    {
                      id: "M",
                      label: "Garçons",
                      couleur: "var(--serie-m)",
                      points: serieDiversite(diversite, "M", "nombre_prenoms_moitie_naissances"),
                    },
                  ]}
                />
              </Figure>
            </div>
          </section>

          <section className="border-t border-trait py-24">
            <Chapitre numero="L'histoire · 3" titre="Ni tout à fait filles, ni tout à fait garçons">
              <p>
                Un prénom n&apos;a pas de sexe dans le fichier : c&apos;est l&apos;état civil qui le dit, naissance par naissance.
                Chaque année, des enfants reçoivent un prénom plus souvent donné à l&apos;autre sexe, et de plus en plus.
              </p>
            </Chapitre>
            <Revele className="mt-14">
              <GrandsChiffres
                chiffres={[
                  {
                    valeur: mixiteFin.part,
                    format: "pourcent",
                    decimales: 2,
                    legende: `des enfants nés en ${mixiteFin.annee} portent un prénom plus souvent donné à l'autre sexe`,
                  },
                ]}
              />
              <p className="mt-6 max-w-xl text-encre-2">
                {nombre(mixiteFin.enfants)} enfants :{" "}
                {contributeurs.map((c) => `${nombre(c.enfants)} ${LIBELLE_SEXE[c.sexe]} ${c.forme}`).join(", ")}…
                C&apos;est {Math.floor(mixiteFin.part / mixiteCreux.part)} fois plus qu&apos;en {mixiteCreux.annee}, le point le plus bas
                ({pourcent(mixiteCreux.part, 2)}), et presque autant qu&apos;en {mixiteSommet.annee}, au temps des DOMINIQUE (
                {pourcent(mixiteSommet.part, 2)}).
              </p>
            </Revele>

            <div className="mt-16">
              <Figure
                numero="02"
                titre="Part des enfants qui portent un prénom plus souvent donné à l'autre sexe"
                source="Séries nationales, orthographes regroupées sans accent"
                legende="Chaque année, pour chaque prénom, les naissances du sexe le moins fréquent cette année-là. Aucun seuil : un prénom ne bascule pas d'un coup de « mixte » à « non mixte ». Le sommet des années 1950 est celui de DOMINIQUE et de CLAUDE."
              >
                <Courbes
                  format="pourcent"
                  hauteur={300}
                  description={`Part des enfants qui portent un prénom plus souvent donné à l'autre sexe, ${premiere}-${derniere} : ${pourcent(mixiteSommet.part, 2)} en ${mixiteSommet.annee}, ${pourcent(mixiteCreux.part, 2)} en ${mixiteCreux.annee}, ${pourcent(mixiteFin.part, 2)} en ${mixiteFin.annee}`}
                  annotations={REPERES}
                  reperes={[
                    { serie: "mixte", annee: mixiteSommet.annee },
                    { serie: "mixte", annee: mixiteCreux.annee },
                  ]}
                  series={[
                    {
                      id: "mixte",
                      label: "Autre sexe",
                      couleur: "var(--accent)",
                      points: mixite.parAnnee.map((p) => [p.annee, p.part] as [number, number]),
                    },
                  ]}
                />
              </Figure>
            </div>

            <div className="mt-16">
              <Figure
                numero="03"
                titre="Quatre prénoms qui ont changé de sexe dominant"
                source="Part de filles, toutes orthographes"
                legende="Part de filles sur cinq ans glissants ; les années de moins de 50 naissances sur cinq ans ne sont pas tracées. Au-dessus de 50 %, le prénom est plus souvent donné à des filles."
              >
                <div className="grid gap-x-10 gap-y-12 sm:grid-cols-2">
                  {BASCULES.map((prenom) => {
                    const points = mixite.bascules[prenom];
                    const [debut, fin] = [points[0], points[points.length - 1]];
                    return (
                      <div key={prenom} className="min-w-0">
                        <p className="font-donnees text-lg text-encre">{prenom}</p>
                        <p className="mb-3 text-sm text-encre-2">
                          {pourcent(debut[1], 0)} de filles dans les années {debut[0]}, {pourcent(fin[1], 0)} dans les années{" "}
                          {fin[0]}
                        </p>
                        <Courbes
                          format="pourcent"
                          hauteur={170}
                          yMax={1}
                          pasAnnees={40}
                          description={`Part de filles parmi les ${prenom}, sur cinq ans glissants : ${pourcent(debut[1], 0)} dans les années ${debut[0]}, ${pourcent(fin[1], 0)} dans les années ${fin[0]}`}
                          series={[
                            { id: prenom, label: "Part de filles", couleur: "var(--serie-f)", points: mixite.basculesAnnuelles[prenom] },
                          ]}
                        />
                      </div>
                    );
                  })}
                </div>
              </Figure>
            </div>

            <div className="mt-16">
              <p className="label mb-6">Ce que montrent les données</p>
              <ul className="grid gap-x-10 gap-y-10 border-t border-trait pt-8 sm:grid-cols-2">
                <li>
                  <p className="font-donnees text-4xl leading-none text-encre">{nombre(marieTotal)}</p>
                  <p className="label mt-3">garçons prénommés MARIE</p>
                  <p className="mt-3 max-w-md text-encre-2">
                    Surtout au début du siècle : {nombre(marieDebut)} dans les années {premiere}. Une tradition catholique, qui
                    recule ensuite décennie après décennie, jusqu&apos;à moins de 50 garçons par décennie depuis 1980.
                  </p>
                </li>
                <li>
                  <p className="font-donnees text-4xl leading-none text-encre">
                    {mixite.top100GarconsAvecFilles} sur 100
                  </p>
                  <p className="label mt-3">prénoms de garçons les plus donnés aussi donnés à des filles</p>
                  <p className="mt-3 max-w-md text-encre-2">
                    Au moins une fois depuis {premiere}, et {mixite.top100FillesAvecGarcons} sur 100 dans l&apos;autre sens. Un
                    prénom « de garçon » ou « de fille » est une tendance, pas une règle.
                  </p>
                </li>
                <li>
                  <p className="font-donnees text-4xl leading-none text-encre">{nombre(kevin.F)}</p>
                  <p className="label mt-3">filles prénommées KEVIN</p>
                  <p className="mt-3 max-w-md text-encre-2">
                    En {kevinFilles.join(" et ")}, pour {nombre(kevin.M)} garçons. Elles ne figurent qu&apos;au
                    niveau national : réparties dans le pays, trop peu nombreuses pour être publiées dans une région.
                  </p>
                </li>
                <li>
                  <p className="font-donnees text-4xl leading-none text-encre">
                    {nombre(camilleFin.M)} / {nombre(camilleFin.F)}
                  </p>
                  <p className="label mt-3">garçons et filles prénommés CAMILLE en {mixiteFin.annee}</p>
                  <p className="mt-3 max-w-md text-encre-2">
                    Prénom de garçon au début du siècle, de fille à {pourcent(mixite.bascules.CAMILLE.find(([d]) => d === 1990)?.[1] ?? 0, 0)} dans
                    les années 1990, CAMILLE est de nouveau {camilleFin.M > camilleFin.F ? "plus souvent donné à des garçons" : "partagé"}.
                  </p>
                </li>
              </ul>
            </div>
          </section>

          <section className="border-t border-trait py-24">
            <Chapitre numero="L'histoire · 4" titre="Ce qui monte vite redescend vite">
              <p>
                Tout le monde a en tête un prénom qui a envahi une génération, puis que plus personne n&apos;a donné. La
                question est de savoir si la vitesse de la montée annonce la suite : un prénom qui s&apos;impose en quatre
                ans se démode-t-il plus vite qu&apos;un prénom qui a mis vingt ans à s&apos;installer ?
              </p>
              <p>
                Le fichier permet de trancher, parce qu&apos;il suit chaque prénom année par année depuis {premiere}. Pour
                chacun, on repère l&apos;année de son sommet, la vitesse à laquelle il y est monté, puis l&apos;année où on
                le donne dix fois moins qu&apos;à ce sommet. Disons qu&apos;il est alors oublié.
              </p>
            </Chapitre>
            <Revele className="mt-14">
              <GrandsChiffres
                separateur="→"
                chiffres={[
                  { valeur: survieLent.mediane_survie, legende: "ans avant l'oubli, montée lente" },
                  { valeur: survieRapide.mediane_survie, legende: "ans avant l'oubli, montée rapide" },
                ]}
              />
              <p className="mt-6 max-w-2xl text-encre-2">
                Le temps qu&apos;il faut pour que la moitié des prénoms du groupe soient dix fois moins donnés qu&apos;à
                leur sommet. Les montées lentes, ce sont les prénoms qui mettent plus de {anneesPourDoubler(survieLent.vitesse_max)} ans
                à doubler leur popularité ; les montées rapides, ceux qui y arrivent en moins de{" "}
                {anneesPourDoubler(survieRapide.vitesse_min, "haut")} ans.
              </p>
            </Revele>
            <div className="mt-16">
              <Figure
                numero="04"
                source="mart_survie_prenoms_apres_le_pic"
                titre="Les prénoms montés le plus vite sont les premiers à disparaître"
                legende={
                  <>
                    Les trois courbes partent de 100 % : l&apos;année du sommet, aucun prénom n&apos;a encore été délaissé.
                    Plus la courbe descend, plus les prénoms du groupe ont été oubliés. Une difficulté : un prénom qui a
                    culminé il y a cinq ans n&apos;a pas encore eu le temps de se démoder. L&apos;écarter laisserait le
                    passé décider seul, le compter comme vivant fausserait l&apos;autre sens ; il est donc suivi tant
                    qu&apos;on l&apos;observe, puis retiré du calcul sans être compté comme oublié. C&apos;est la méthode
                    des courbes de survie, celle qu&apos;on emploie en médecine quand l&apos;étude s&apos;arrête avant les
                    patients. Ici, {nombre(resumeCycles.nombre_eligibles)} prénoms, dont{" "}
                    {nombre(resumeCycles.nombre_censures)} dont l&apos;histoire n&apos;est pas finie. Les courbes
                    s&apos;arrêtent à {ANNEES_SURVIE} ans, où il reste entre {nombre(aRisqueFin.min)} et{" "}
                    {nombre(aRisqueFin.max)} prénoms par groupe.
                  </>
                }
              >
                <Courbes
                  format="pourcent"
                  hauteur={340}
                  yMax={1}
                  pasAnnees={10}
                  libelleX="Années depuis le pic"
                  uniteX="ans après le pic"
                  description={`Part des prénoms encore au-dessus de 10 % de leur pic, par vitesse d'adoption, jusqu'à ${ANNEES_SURVIE} ans après le pic`}
                  series={GROUPES_VITESSE.map(({ groupe, label, couleur }) => ({
                    id: groupe,
                    label,
                    couleur,
                    points: survie.courbes[groupe]
                      .filter(([annees]) => annees <= ANNEES_SURVIE)
                      .map(([annees, part]) => [annees, part] as [number, number]),
                  }))}
                />
              </Figure>
            </div>
            <div className="mt-16">
              <Mesures
                source="mart_cycles_de_vie_prenoms · cycles terminés"
                items={[
                  {
                    label: "Le temps de monter",
                    valeur: resumeCycles.duree_montee_mediane,
                    suffixe: " ans",
                    detail: "d'un prénom encore rare jusqu'à son sommet",
                  },
                  {
                    label: "Le temps de retomber",
                    valeur: resumeCycles.duree_declin_mediane,
                    suffixe: " ans",
                    detail: "du sommet jusqu'à dix fois moins donné",
                  },
                  {
                    label: "Retombent plus lentement qu'ils ne sont montés",
                    valeur: resumeCycles.part_declin_plus_long,
                    format: "pourcent",
                    detail: "des prénoms dont l'histoire est finie",
                  },
                  {
                    label: "Lien entre les deux durées",
                    valeur: "Faible",
                    detail: `${decimal(resumeCycles.correlation_montee_declin, 2)} sur une échelle de 0 à 1 : la montée ne dit presque rien de la chute`,
                  },
                ]}
              />
              <p className="mt-6 max-w-2xl text-encre-2">
                Monter vite écourte la suite, mais une vie de prénom n&apos;est pas symétrique : il s&apos;impose en treize
                ans et met dix-sept ans à s&apos;effacer. Et savoir combien de temps il a mis à monter ne dit pas combien
                de temps il mettra à tomber.
              </p>
            </div>
            <div className="mt-16">
              <h3 className="label mb-4">Quatre prénoms, quatre trajectoires</h3>
              <div className="overflow-x-auto">
                <table className="tableau">
                  <thead>
                    <tr>
                      <th scope="col">Prénom</th>
                      <th scope="col" className="num">
                        Sommet
                      </th>
                      <th scope="col" className="num">
                        Rythme de la montée
                      </th>
                      <th scope="col" className="num">
                        Temps de montée
                      </th>
                      <th scope="col" className="num">
                        Temps de chute
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {exemplesCycles.map((c) => (
                      <tr key={`${c.prenom}-${c.sexe}`}>
                        <th scope="row" className="border-b-trait font-donnees text-xs text-encre-2">
                          {c.prenom}
                        </th>
                        <td className="num">{c.annee_pic}</td>
                        <td className="num">+{pourcent(c.vitesse_adoption, 0)} par an</td>
                        <td className="num">{c.duree_montee} ans</td>
                        <td className="num">{c.duree_declin} ans</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-6 max-w-2xl text-encre-2">
                {plusRapide.prenom} gagne {pourcent(plusRapide.vitesse_adoption, 0)} de popularité par an et atteint son
                sommet en {plusRapide.duree_montee} ans ; {plusLent.prenom} avance de{" "}
                {pourcent(plusLent.vitesse_adoption, 0)} par an et met {plusLent.duree_montee} ans. Ces quatre-là donnent
                à voir, ils ne prouvent rien : un prénom pris isolément peut faire l&apos;inverse de son groupe.
              </p>
              <p className="mt-4 max-w-2xl text-encre-2">
                Et le fichier montre un lien, pas une cause. Le résultat a d&apos;abord été établi par deux chercheurs,
                Jonah Berger et Gaël Le Mens, sur ce même fichier arrêté en 2004 : les définitions employées ici sont les
                leurs, rejouées sur l&apos;édition {derniere + 1}. Ils l&apos;expliquent par la méfiance envers ce qui
                ressemble à une mode, mais ils le montrent en interrogeant de futurs parents, pas dans les registres de
                naissances.
              </p>
            </div>
            <div className="mt-16 border-t border-trait pt-8">
              <h3 className="label mb-5">Méthode et sources</h3>
              <dl className="grid max-w-4xl grid-cols-1 gap-x-10 gap-y-5 md:grid-cols-2">
                {[
                  {
                    terme: "On compte des parts, pas des effectifs",
                    texte: "Le nombre de naissances varie du simple au double en un siècle. Un prénom donné au même nombre d'enfants qu'en 1960 est aujourd'hui bien plus rare, rapporté aux naissances.",
                  },
                  {
                    terme: "Trois groupes de même taille",
                    texte: "Les prénoms sont rangés du plus lent au plus rapide, puis coupés en trois parts égales. Des seuils choisis à la main pourraient être placés après coup, là où ils arrangent la conclusion.",
                  },
                  {
                    terme: "Des médianes, pas des moyennes",
                    texte: "Quelques prénoms mettent un siècle à disparaître et tireraient une moyenne vers le haut. La médiane, elle, se lit sur la courbe : l'année où elle croise 50 %.",
                  },
                  {
                    terme: "Les histoires inachevées comptent quand même",
                    texte: "L'estimateur de Kaplan-Meier, celui des courbes de survie en médecine, suit un prénom tant qu'on l'observe puis le retire du calcul sans le compter comme oublié.",
                  },
                  {
                    terme: "Vérifié à génération comparable",
                    texte: "L'écart entre groupes a été recalculé sur les prénoms ayant culminé entre 1900 et 1970, 1970 et 1990, puis 1990 et 2005. Il s'y retrouve à chaque fois : il ne vient pas du seul fait que les prénoms récents montent plus vite.",
                  },
                  {
                    terme: "Un chiffre de contrôle",
                    texte: `La vitesse de montée moyenne mesurée ici est de ${pourcent(resumeCycles.vitesse_moyenne.F, 1)} pour les filles et ${pourcent(resumeCycles.vitesse_moyenne.M, 1)} pour les garçons ; l'article publié en annonce 19,5 % sur la même source arrêtée vingt ans plus tôt.`,
                  },
                ].map((m) => (
                  <div key={m.terme}>
                    <dt className="font-medium text-encre">{m.terme}</dt>
                    <dd className="mt-1 text-encre-2">{m.texte}</dd>
                  </div>
                ))}
              </dl>
              <h3 className="label mt-10 mb-4">Références</h3>
              <ul className="max-w-3xl space-y-3 text-encre-2">
                <li>
                  Berger, J. &amp; Le Mens, G. (2009). How adoption speed affects the abandonment of cultural tastes.{" "}
                  <em>Proceedings of the National Academy of Sciences</em>, 106(20).{" "}
                  <a className="lien" rel="noopener" href="https://www.pnas.org/doi/10.1073/pnas.0812647106">
                    pnas.org
                  </a>{" "}
                  — définitions de la vitesse d&apos;adoption et de l&apos;abandon, et résultat reproduit ici.
                </li>
                <li>
                  Kaplan, E. L. &amp; Meier, P. (1958). Nonparametric estimation from incomplete observations.{" "}
                  <em>Journal of the American Statistical Association</em>, 53(282), 457-481. — l&apos;estimateur qui
                  permet de tenir compte des histoires inachevées.
                </li>
                <li>
                  INSEE, <em>Fichier des prénoms</em>, édition {derniere + 1}, naissances {premiere}-{derniere}.{" "}
                  <a className="lien" rel="noopener" href="https://www.insee.fr/fr/statistiques/8595130">
                    insee.fr
                  </a>{" "}
                  — source unique de la page, avec ses règles de diffusion.
                </li>
              </ul>
              <p className="mt-6 max-w-3xl text-encre-3">
                Le détail des définitions, des limites et des travaux qui cadrent la question — de la dérive culturelle de
                Boyd et Richerson aux mesures de sélection de Newberry et Plotkin — est dans{" "}
                <a className="lien" rel="noopener" href={`${DEPOT}/blob/main/docs/methodes_et_sources.md`}>
                  méthodes et sources
                </a>
                , dans le dépôt.
              </p>
            </div>
          </section>

          <section className="border-t border-trait py-24">
            <Chapitre numero="L'histoire · 5" titre="Ce que le fichier ne dit pas">
              <p>
                Un prénom trop rare n&apos;est pas publié, et aucune ligne ne regroupe les prénoms écartés. Une somme de
                naissances n&apos;est donc pas un total de naissances.
              </p>
            </Chapitre>
            <Revele className="mt-14">
              <GrandsChiffres
                chiffres={[
                  {
                    valeur: (NAISSANCES_2020_INSEE - NAISSANCES_2020_FICHIER) / NAISSANCES_2020_INSEE,
                    format: "pourcent",
                    decimales: 1,
                    legende: "des naissances de 2020 absentes du fichier",
                  },
                ]}
              />
              <p className="mt-6 max-w-xl text-encre-2">
                {nombre(NAISSANCES_2020_FICHIER)} naissances dans le fichier, {nombre(NAISSANCES_2020_INSEE)} selon l&apos;INSEE :
                environ une sur treize manque.
              </p>
            </Revele>
            <div className="mt-16">
              <Figure
                numero="04"
                titre="Le même seuil s'applique à chaque région : la somme des régions n'atteint jamais le total France"
                source="mart_ecart_regions_france"
                legende={
                  <>
                    Part des naissances du total France absentes de la somme des régions : de {pourcent(ecartDebut.part_ecart)} en{" "}
                    {ecartDebut.annee} à {pourcent(ecartFin.part_ecart)} en {ecartFin.annee}. L&apos;écart va toujours dans le
                    même sens, ce qui écarte l&apos;arrondi à 5 comme cause.
                  </>
                }
              >
                <Courbes
                  format="pourcent"
                  hauteur={280}
                  description={`Écart entre le total France et la somme des régions, ${premiere}-${derniere}`}
                  annotations={REPERES}
                  series={[
                    {
                      id: "ecart",
                      label: "Écart",
                      couleur: "var(--accent)",
                      points: ecart.map((e) => [e.annee, e.part_ecart] as [number, number]),
                    },
                  ]}
                />
              </Figure>
            </div>
          </section>

          <section className="border-t border-trait py-24">
            <Chapitre numero="L'histoire · 6" titre="Quand l'INSEE change ses accents">
              <p>
                Le fichier compte chaque orthographe à part. Or la saisie des accents a changé deux fois : en 1999, beaucoup
                disparaissent ; en 2010-2012, ils reviennent. Des naissances passent alors d&apos;une orthographe à l&apos;autre
                sans que les parents aient changé de choix.
              </p>
            </Chapitre>
            <Revele className="mt-14">
              <GrandsChiffres
                chiffres={[{ valeur: effetAccents.fauxSauts, legende: "prénoms dont la courbe saute à tort" }]}
              />
              <p className="mt-6 max-w-xl text-encre-2">
                Leur orthographe la plus donnée gagne ou perd plus de 30 % en un an, alors que le total de leurs orthographes
                bouge de moins de 10 % (filles et garçons comptés à part). Ces sauts tombent en{" "}
                {effetAccents.anneesFauxSauts.map((a) => `${a.annee} (${a.prenoms} prénom${a.prenoms > 1 ? "s" : ""})`).join(", ")},
                un même prénom pouvant sauter plusieurs années. En {ANNEE_RETOUR_ACCENTS}, le fichier compte {signe(variation("F", "orthographes"))} prénoms de filles par
                rapport à l&apos;année précédente ; sans les accents, {signe(variation("F", "formes"))}.
              </p>
            </Revele>
            <div className="mt-16">
              <Figure
                numero="05"
                titre={`${EXEMPLE_ACCENTS} : ${nombre(exempleSeul.get(ANNEE_RETOUR_ACCENTS - 1) ?? 0)} naissances en ${ANNEE_RETOUR_ACCENTS - 1}, ${nombre(exempleSeul.get(ANNEE_RETOUR_ACCENTS) ?? 0)} en ${ANNEE_RETOUR_ACCENTS}. Toutes orthographes réunies, ${nombre(exempleTotal.get(ANNEE_RETOUR_ACCENTS - 1) ?? 0)} puis ${nombre(exempleTotal.get(ANNEE_RETOUR_ACCENTS) ?? 0)}`}
                source="Séries nationales, filles"
                legende={
                  <>
                    {orthographesExemple.join(", ")} additionnées. Dans la recherche ci-dessous, les orthographes d&apos;un
                    prénom sont additionnées par défaut ; un bouton les sépare.
                  </>
                }
              >
                <Courbes
                  format="nombre"
                  hauteur={320}
                  pasAnnees={10}
                  description={`Naissances de ${EXEMPLE_ACCENTS} seule et de toutes ses orthographes, filles, ${DEBUT_EXEMPLE}-${derniere}`}
                  annotations={[
                    { x: 1999, label: "1999 · accents retirés", court: "1999" },
                    { x: ANNEE_RETOUR_ACCENTS, label: `${ANNEE_RETOUR_ACCENTS} · accents rétablis`, court: String(ANNEE_RETOUR_ACCENTS) },
                  ]}
                  series={[
                    // LÉA seule d'abord : la courbe additionnée, tracée par-dessus, reste visible là où elles se confondent.
                    {
                      id: "seule",
                      label: `${EXEMPLE_ACCENTS} seule`,
                      couleur: "var(--serie-neutre)",
                      points: anneesExemple.map((a) => [a, exempleSeul.get(a) ?? 0] as [number, number]),
                    },
                    {
                      id: "toutes",
                      label: "Toutes les orthographes",
                      couleur: "var(--serie-f)",
                      points: anneesExemple.map((a) => [a, exempleTotal.get(a) ?? 0] as [number, number]),
                    },
                  ]}
                />
              </Figure>
            </div>
          </section>

          <section className="border-t border-trait py-24">
            <Chapitre numero="À vous" titre="Tape ton prénom">
              <p>Chaque année depuis {premiere}, combien d&apos;enfants l&apos;ont reçu.</p>
            </Chapitre>
            <div className="mt-12">
              <Figure
                numero="06"
                source={`Séries nationales · ${nombre(metadata.lignes.series_exportees)} lignes publiées`}
                legende={
                  <>
                    Effectifs arrondis à 5 par l&apos;INSEE. Une année non publiée vaut 0 : aucune naissance, ou trop peu pour
                    être diffusées. La part est calculée sur les naissances recensées dans le fichier : elle est légèrement
                    surestimée.
                  </>
                }
              >
                <RecherchePrenom
                  totaux={totaux}
                  premiere={premiere}
                  derniere={derniere}
                  prenomInitial={PRENOM_INITIAL}
                  seriesInitiales={seriesInitiales}
                  exemples={EXEMPLES}
                />
              </Figure>
            </div>
          </section>

          <section className="border-t border-trait py-24">
            <Chapitre numero="Cas d'usage" titre="Ce que le fichier vaut pour une entreprise">
              <p>
                Le même fichier répond à deux questions concrètes : que déduire d&apos;un prénom dans un fichier clients, et
                combien de prénoms garder en stock.
              </p>
            </Chapitre>
            <div className="mt-14 grid gap-16 lg:grid-cols-2">
              <div>
                <p className="label mb-6">Enrichir un fichier clients</p>
                <ul className="grid gap-y-10 border-t border-trait pt-8">
                  <li>
                    <p className="font-donnees text-4xl leading-none text-encre">{pourcent(usages.erreurSexe.adultes)}</p>
                    <p className="label mt-3">d&apos;erreur en déduisant la civilité du prénom</p>
                    <p className="mt-3 max-w-md text-encre-2">
                      Pour les adultes de 18 à 75 ans (nés de {usages.adultes.debut} à {usages.adultes.fin}), en donnant à chaque
                      orthographe son sexe le plus fréquent. Chez les mineurs (nés depuis {usages.erreurSexe.debutMineurs}),{" "}
                      {pourcent(usages.erreurSexe.mineurs)} : les prénoms donnés aux deux sexes progressent (histoire 3).
                    </p>
                  </li>
                  <li>
                    <p className="font-donnees text-4xl leading-none text-encre">{pourcent(usages.fenetreAge.partDixAns, 0)}</p>
                    <p className="label mt-3">des adultes ont un prénom qui les date à 10 ans près</p>
                    <p className="mt-3 max-w-md text-encre-2">
                      La moitié centrale de leurs homonymes est née sur 10 années au plus : {nathalie.prenom}{" "}
                      {nathalie.q1}-{nathalie.q3}, {kevinAge.prenom} {kevinAge.q1}-{kevinAge.q3}. Assez pour une tranche
                      d&apos;âge de campagne. {marieAge.prenom}, en revanche, s&apos;étale de {marieAge.q1} à {marieAge.q3} : le
                      prénom ne date pas tout le monde.
                    </p>
                  </li>
                </ul>
              </div>
              <div>
                <p className="label mb-6">Produits personnalisés : quel stock pré-imprimer ?</p>
                <ul className="grid gap-y-10 border-t border-trait pt-8">
                  <li>
                    <p className="font-donnees text-4xl leading-none text-encre">
                      {pourcent(couverture1970.F.top100, 0)} → {pourcent(couvertureFin.F.top100, 0)}
                    </p>
                    <p className="label mt-3">des filles couvertes par les 100 prénoms les plus donnés, en 1970 puis en {derniere}</p>
                    <p className="mt-3 max-w-md text-encre-2">
                      Chez les garçons, {pourcent(couverture1970.M.top100, 0)} puis {pourcent(couvertureFin.M.top100, 0)}. Un
                      présentoir de 100 prénoms laisse aujourd&apos;hui plus de la moitié des enfants sans le leur.
                    </p>
                  </li>
                  <li>
                    <p className="font-donnees text-4xl leading-none text-encre">
                      {nombre(couverture1970.F.pour80)} → {nombre(couvertureFin.F.pour80)}
                    </p>
                    <p className="label mt-3">prénoms pour couvrir 80 % des filles, en 1970 puis en {derniere}</p>
                    <p className="mt-3 max-w-md text-encre-2">
                      Et de {nombre(couverture1970.M.pour80)} à {nombre(couvertureFin.M.pour80)} pour les garçons. Un stock
                      pré-imprimé ne suit plus : la diversité des prénoms plaide pour l&apos;impression à la demande.
                    </p>
                  </li>
                </ul>
              </div>
            </div>
            <p className="mt-12 max-w-2xl text-sm text-encre-3">
              Limites : les prénoms trop rares ne sont pas publiés (environ une naissance sur treize) et restent sans réponse ;
              les parts portent sur les naissances publiées. Le calcul ignore la mortalité et les personnes nées à
              l&apos;étranger. Déduire le sexe ou l&apos;âge d&apos;un client est un traitement de données personnelles,
              soumis au RGPD : il doit être annoncé et justifié.
            </p>
          </section>

          {/* Sous le capot */}
          <section aria-labelledby="capot" className="border-t border-trait-fort py-24">
            <Chapitre numero="Sous le capot" titre="Le pipeline">
              <p id="capot">
                Une commande, <code className="code-inline">run.ps1</code>, enchaîne l&apos;ingestion, les modèles dbt et leurs
                tests, puis l&apos;export. À chaque push, GitHub Actions rejoue l&apos;ensemble sur Linux, avec le vrai fichier de
                l&apos;INSEE.
              </p>
            </Chapitre>
            {statut && <div className="mt-8">{statut}</div>}

            <div className="mt-12">
              <Figure numero="07" source={dbt ? `dbt ${dbt.version} · durées de la dernière exécution` : undefined}>
                <SchemaPipelinePrenoms durees={durees} fichiersSeries={fichiersSeries} />
              </Figure>
            </div>

            <div className="mt-12">
              <Mesures
                items={[
                  { label: "Lignes source", valeur: metadata.lignes.source },
                  {
                    label: "Lignes exportées",
                    valeur: metadata.lignes.series_exportees,
                    detail: "lignes publiées, sans les zéros complétés",
                  },
                  ...(dbt
                    ? [
                        { label: "Tests dbt réussis", valeur: `${dbt.tests.pass ?? 0} / ${dbt.tests.total}` },
                        {
                          label: "Durée de dbt build",
                          valeur: dbt.duree_totale_s,
                          format: "decimal" as const,
                          decimales: 1,
                          suffixe: " s",
                          detail: `${dbt.modeles.length} modèles`,
                        },
                      ]
                    : []),
                ]}
                source={`Lu dans metadata.json, écrit par export.py le ${date(metadata.genere_le)}.`}
              />
            </div>

            <div className="mt-20">
              <Depliable id="dataset" numero="01" titre="Le dataset" resume="INSEE, fichier des prénoms, un fichier Parquet">
                <table className="tableau max-w-3xl">
                  <tbody>
                    {[
                      ["Producteur", "INSEE, fichier des prénoms, édition juillet 2026"],
                      ["Format", "Parquet, un seul fichier"],
                      ["Période", `Naissances de ${premiere} à ${derniere} (${derniere - premiere + 1} années)`],
                      [
                        "Volume",
                        `${nombre(metadata.lignes.source)} lignes : France 724 645, régions 1 928 764, départements 3 969 540`,
                      ],
                      ["Grain", "Un prénom, un sexe, une année, une zone géographique"],
                      ["Périmètre", "France hors Mayotte avant 2012, Mayotte incluse à partir de 2012"],
                      ["Empreinte", `sha256 ${metadata.source.sha256.slice(0, 16)}…`],
                      ["Licence", "Licence Ouverte 2.0 (Etalab)"],
                    ].map(([cle, val]) => (
                      <tr key={cle}>
                        <th scope="row" className="w-32 border-b-trait">
                          {cle}
                        </th>
                        <td>{val}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-6 max-w-2xl">
                  Les effectifs sont arrondis à un multiple de 5, et une année sans naissance publiée n&apos;a pas de ligne : LIAM
                  n&apos;apparaît que sur 41 des 126 années. Une zone s&apos;identifie par deux colonnes : le code <code>11</code>{" "}
                  désigne l&apos;Île-de-France au niveau région, mais l&apos;Aude au niveau département.
                </p>
              </Depliable>

              <Depliable
                id="question"
                numero="02"
                titre="La question"
                resume="Diversification des prénoms, et limites du fichier"
              >
                <p className="max-w-2xl">
                  <strong>Les prénoms se sont-ils diversifiés, et à quel rythme ?</strong> Deux indicateurs du mart{" "}
                  <code>mart_diversite_prenoms_par_annee</code> y répondent : la part des naissances portée par les dix prénoms
                  les plus donnés, et le nombre de prénoms qui couvrent la moitié des naissances. La seconde question est née de
                  l&apos;exploration : que ne dit pas le fichier ?
                </p>
              </Depliable>

              <Depliable id="modele" numero="03" titre="Le modèle de données" resume="raw, staging, marts dans DuckDB">
                <p className="max-w-2xl">
                  <strong>raw</strong> est une copie fidèle de la source, avec sa date de chargement et son empreinte ;{" "}
                  <strong>staging</strong> renomme et type sans rien filtrer ; <strong>marts</strong> contient les tables prêtes
                  pour l&apos;analyse et l&apos;export.
                </p>
                <div className="mt-6 overflow-x-auto">
                  <table className="tableau min-w-[640px]">
                    <thead>
                      <tr>
                        <th scope="col">Couche</th>
                        <th scope="col">Objet</th>
                        <th scope="col">Grain</th>
                        <th scope="col" className="num">
                          Lignes
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        ["raw", "raw.prenoms", "table", "prénom, sexe, année, zone", 6622949],
                        ["staging", "stg_insee__prenoms", "vue", "prénom, sexe, année, zone", 6622949],
                        [
                          "marts",
                          "mart_prenoms_serie_nationale",
                          "table",
                          "prénom, sexe, année (années absentes complétées par 0)",
                          6594840,
                        ],
                        ["marts", "mart_diversite_prenoms_par_annee", "table", "année, sexe", 252],
                        ["marts", "mart_cycles_de_vie_prenoms", "table", "prénom, sexe", 6437],
                        [
                          "marts",
                          "mart_survie_prenoms_apres_le_pic",
                          "table",
                          "groupe de vitesse, années depuis le pic",
                          251,
                        ],
                        ["marts", "mart_ecart_regions_france", "table", "année", 126],
                      ].map(([couche, objet, type, grain, lignes]) => (
                        <tr key={objet as string}>
                          <td className="mono text-encre-3">{couche}</td>
                          <td>
                            <span className="mono">{objet}</span> <span className="text-sm text-encre-3">{type}</span>
                          </td>
                          <td className="text-encre-2">{grain}</td>
                          <td className="num">{nombre(lignes as number)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-6 max-w-2xl">
                  Un 0 ajouté par le pipeline ne veut pas dire la même chose qu&apos;une valeur publiée : la colonne{" "}
                  <code>est_publie</code> garde la différence dans la table, pas seulement dans la documentation.
                </p>
              </Depliable>

              <Depliable id="qualite" numero="04" titre="La qualité" resume="63 tests dbt, chacun vu en échec au moins une fois">
                <p className="max-w-2xl">
                  47 tests génériques (<code>not_null</code>, <code>unique</code>, <code>accepted_values</code>), 15 tests
                  singuliers bloquants et 1 avertissement. Chaque particularité découverte pendant l&apos;exploration est devenue
                  un test singulier, et chacun a été lancé une fois sur des données volontairement faussées : un test mal écrit
                  peut passer à tous les coups.
                </p>
                <div className="mt-6 overflow-x-auto">
                  <table className="tableau min-w-[640px]">
                    <thead>
                      <tr>
                        <th scope="col">Constat d&apos;exploration</th>
                        <th scope="col">Test</th>
                        <th scope="col">Sévérité</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        ["Tous les effectifs sont des multiples de 5, minimum 5", "assert_naissances_multiples_de_5", "bloquant"],
                        ["Aucun doublon sur prénom, sexe, année, niveau, zone", "assert_grain_unique", "bloquant"],
                        ["Rang numéroté de 1 à n, dans l'ordre des effectifs", "assert_rang_ordonne_par_effectif", "bloquant"],
                        ["126 années continues depuis 1900", "assert_annees_continues_depuis_1900", "bloquant"],
                        ["Chaque zone couverte chaque année, Mayotte à partir de 2012", "assert_couverture_zones", "bloquant"],
                        ["Le code géographique correspond à son niveau", "assert_geo_code_coherent_avec_niveau", "bloquant"],
                        ["Aucune ligne ne regroupe les prénoms rares", "assert_pas_de_prenoms_regroupes", "bloquant"],
                        [
                          "Série nationale complète : 126 années par prénom et sexe",
                          "assert_serie_nationale_complete",
                          "bloquant",
                        ],
                        [
                          "Aucune naissance perdue entre staging et mart",
                          "assert_serie_nationale_conserve_les_naissances",
                          "bloquant",
                        ],
                        ["Les parts d'une année et d'un sexe somment à 1", "assert_parts_somment_a_1", "bloquant"],
                        ["Indicateurs de diversité cohérents entre eux", "assert_diversite_coherente", "bloquant"],
                        [
                          "Jalons d'un cycle de vie dans l'ordre : entrée, pic, abandon",
                          "assert_cycles_jalons_ordonnes",
                          "bloquant",
                        ],
                        ["Un seul cycle de vie par prénom et par sexe", "assert_cycles_grain_unique", "bloquant"],
                        [
                          "Courbe de survie entre 0 et 1, jamais croissante",
                          "assert_survie_decroissante",
                          "bloquant",
                        ],
                        [
                          "Les trois groupes de vitesse couvrent exactement les prénoms étudiés",
                          "assert_survie_couvre_les_cycles",
                          "bloquant",
                        ],
                        [
                          "Écart régions / France sous 15 % (mesuré : 0,7 % à 11,6 %)",
                          "assert_regions_coherentes_avec_france",
                          "avertissement",
                        ],
                      ].map(([constat, test, severite]) => (
                        <tr key={test}>
                          <td>{constat}</td>
                          <td className="mono text-encre-2">{test}</td>
                          <td className={`mono ${severite === "bloquant" ? "text-encre-3" : "text-accent"}`}>{severite}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-6 max-w-2xl">
                  Le seuil de l&apos;avertissement a été fixé après mesure : à 1 %, il se serait déclenché sur 226 des 252 couples
                  année-sexe, et un avertissement permanent n&apos;est plus lu.
                </p>
              </Depliable>

              <Depliable
                id="decisions"
                numero="05"
                titre="Les décisions techniques"
                resume="DuckDB, couches, export par initiale"
              >
                <dl className="max-w-2xl space-y-6">
                  {[
                    [
                      "DuckDB dans un fichier local",
                      "Base analytique en colonnes, sans serveur. Elle lit le Parquet directement et traite les 6,6 millions de lignes en quelques secondes.",
                    ],
                    [
                      "raw est une copie fidèle, avec _loaded_at et _source_sha256",
                      "On sait toujours quelle version du fichier a été chargée, et quand. Tout nettoyage se fait dans dbt, où il est versionné et testé.",
                    ],
                    [
                      "Staging en vue, marts en tables",
                      "Le staging ne fait que renommer et typer : une vue suffit. La série nationale (6,6 millions de lignes, fonctions de fenêtre) est matérialisée pour ne pas être recalculée à chaque lecture.",
                    ],
                    [
                      "L'export n'envoie que les lignes publiées, découpées par initiale",
                      "89 % des lignes du mart sont des zéros complétés. Le site ne charge que le fichier de l'initiale tapée et complète lui-même les zéros.",
                    ],
                    [
                      "Parts calculées sur les naissances recensées",
                      "C'est le seul dénominateur disponible dans la source. La proportion neutralise l'effet du baby-boom, qui fausse les effectifs bruts.",
                    ],
                    [
                      "Une variable dbt derniere_annee",
                      "Une nouvelle édition de l'INSEE demande de changer une seule ligne, et une édition incomplète est détectée.",
                    ],
                  ].map(([titre, texte]) => (
                    <div key={titre}>
                      <dt className="font-medium text-encre">{titre}</dt>
                      <dd className="mt-1 text-encre-2">{texte}</dd>
                    </div>
                  ))}
                </dl>
              </Depliable>

              <Depliable
                id="ameliorations"
                numero="06"
                titre="Ce que j'améliorerais"
                resume="Un vrai dénominateur, une hypothèse à vérifier"
              >
                <ul className="max-w-2xl list-none space-y-4">
                  <li>
                    <strong>Un vrai dénominateur.</strong> Ajouter les naissances annuelles de l&apos;INSEE comme seconde source,
                    pour calculer les parts sur le nombre réel de naissances.
                  </li>
                  <li>
                    <strong>Vérifier une hypothèse.</strong> La part des naissances absentes du fichier augmente-t-elle avec la
                    diversification des prénoms ? Il faut refaire le calcul de 2020 sur 1950, 1980 et 2000.
                  </li>
                  <li>
                    <strong>Documenter les dépendances.</strong> Publier le graphe de <code>dbt docs</code> et ajouter un
                    référentiel des régions et départements (seed dbt).
                  </li>
                  <li>
                    <strong>Lire avec prudence avant 1946</strong> : l&apos;INSEE ne garantit pas l&apos;exhaustivité des données
                    antérieures, et le périmètre change en 2012 avec l&apos;entrée de Mayotte.
                  </li>
                </ul>
              </Depliable>
            </div>

            <a href={DEPOT} className="ui mt-12 inline-flex items-center gap-2 text-encre hover:text-accent" rel="noopener">
              <Logo nom="GitHub" className="size-4" />
              Tout le détail sur GitHub ↗
            </a>
          </section>
        </Conteneur>
      </article>
    </Espace>
  );
}
