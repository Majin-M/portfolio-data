// Types des exports du projet Prénoms de France et fonctions sans dépendance
// serveur : importables depuis les composants client.

export type Sexe = "F" | "M";

export type LigneDiversite = {
  annee: number;
  sexe: Sexe;
  nombre_prenoms: number;
  nombre_naissances: number;
  part_top_10: number;
  nombre_prenoms_moitie_naissances: number;
  nombre_effectif_prenoms: number;
};

export type LigneEcart = {
  annee: number;
  nombre_naissances_france: number;
  nombre_naissances_regions: number;
  part_ecart: number;
};

/**
 * cycles_de_vie.json : format colonnes + lignes, une liste de valeurs par prénom.
 * Définitions du dépôt prenoms_france, reprises de Berger & Le Mens (2009).
 */
export type CycleDeVie = {
  prenom: string;
  sexe: Sexe;
  annee_pic: number;
  /** Part du prénom parmi les naissances du même sexe au pic (0 à 1). */
  part_pic: number;
  /** Croissance annuelle moyenne de la part sur les cinq ans qui précèdent le pic. */
  vitesse_adoption: number;
  /** Années de montée ; null si le prénom était déjà installé en 1900. */
  duree_montee: number | null;
  /** Années entre le pic et l'abandon ; null tant que l'abandon n'est pas observé. */
  duree_declin: number | null;
  /** Recul depuis le pic : jusqu'à l'abandon, ou jusqu'à la dernière année publiée. */
  duree_observee: number;
  est_abandonne: boolean;
  total_naissances: number;
};

export type ResumeCycles = {
  nombre_cycles: number;
  nombre_eligibles: number;
  nombre_abandonnes: number;
  nombre_censures: number;
  duree_montee_mediane: number;
  duree_declin_mediane: number;
  part_declin_plus_long: number;
  correlation_montee_declin: number;
  correlation_vitesse_total: number;
  vitesse_moyenne: Record<Sexe, number>;
};

export type GroupeVitesse = "lent" | "moyen" | "rapide";

export type GroupeSurvie = {
  groupe: GroupeVitesse;
  nombre_prenoms: number;
  vitesse_min: number;
  vitesse_max: number;
  /** Années au bout desquelles la moitié du groupe est retombée sous 10 % de son pic. */
  mediane_survie: number;
  survie_10_ans: number;
  survie_20_ans: number;
};

/**
 * survie_apres_le_pic.json : courbes de Kaplan-Meier.
 * Un point = [années depuis le pic, survie, prénoms encore suivis].
 */
export type Survie = {
  groupes: GroupeSurvie[];
  courbes: Record<GroupeVitesse, [number, number, number][]>;
};

export type Metadata = {
  genere_le: string;
  source: { producteur: string; sha256: string; charge_le: string };
  annees: { premiere: number; derniere: number };
  lignes: { source: number; series_exportees: number };
  perimetre: string;
  dbt: {
    commande: string;
    version: string;
    execute_le: string;
    duree_totale_s: number;
    modeles: { nom: string; statut: string; duree_s: number }[];
    tests: { total: number; pass?: number; warn?: number; fail?: number; error?: number };
  } | null;
};

/** Un fichier series/<INITIALE>.json : {"STEVEN": {"M": [[1946, 5], ...]}}. */
export type FichierSeries = Record<string, Partial<Record<Sexe, [number, number][]>>>;

/** Même règle que export.py : initiale sans accent, en majuscule (ÉLODIE -> E). */
export function initiale(prenom: string): string {
  return prenom.normalize("NFD")[0].toUpperCase();
}

const DIACRITIQUES = new RegExp("[\\u0300-\\u036f]", "g");

export function sansAccents(texte: string): string {
  return texte.normalize("NFD").replace(DIACRITIQUES, "");
}
