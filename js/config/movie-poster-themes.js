/**
 * @file movie-poster-themes.js
 * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @purpose Shared ids for cinema poster themes (Top 100 + genre packs).
 * @depends None.
 * @sideEffects None.
 */

/** Entitlement id granted by SBMOVIES unlock key (not in core-elements or all-access). */
export const MOVIES_ENTITLEMENT_ID = "movies";

/** @type {ReadonlySet<string>} */
export const MOVIE_POSTER_THEME_IDS = new Set([
  "movies",
  "movies_action",
  "movies_comedy",
  "movies_drama",
  "movies_horror",
  "movies_scifi",
  "movies_fantasy",
  "movies_thriller",
  "movies_romance",
  "movies_family",
]);

/** Select Theme MOVIES section order (also default swipe block order within category). */
export const MOVIE_SELECTOR_ORDER = [
  "movies",
  "movies_action",
  "movies_comedy",
  "movies_drama",
  "movies_horror",
  "movies_scifi",
  "movies_fantasy",
  "movies_thriller",
  "movies_romance",
  "movies_family",
];

/** @type {Record<string, string>} */
export const MOVIE_THEME_SELECTOR_LABELS = {
  movies: "TOP 100",
  movies_action: "AÇÃO",
  movies_comedy: "COMÉDIA",
  movies_drama: "DRAMA",
  movies_horror: "TERROR",
  movies_scifi: "FICÇÃO CIENTÍFICA",
  movies_fantasy: "FANTASIA",
  movies_thriller: "SUSPENSE",
  movies_romance: "ROMANCE",
  movies_family: "FAMÍLIA",
};

/** Genre pack wall backgrounds (Top 100 keeps brick `wall bg.webp` via CSS default). */
export const MOVIE_GENRE_BACKGROUND_FILES = {
  movies_action: "actionbg.webp",
  movies_comedy: "comedybg.webp",
  movies_drama: "dramabg.webp",
  movies_horror: "horrorbg.webp",
  movies_scifi: "scifibg.webp",
  movies_fantasy: "fantasybg.webp",
  movies_thriller: "thrillerbg.webp",
  movies_romance: "romancebg.webp",
  movies_family: "familybg.webp",
};

/** Body class toggled with `movies-active` for genre wall art. */
export const MOVIE_GENRE_BG_BODY_CLASSES = Object.fromEntries(
  Object.keys(MOVIE_GENRE_BACKGROUND_FILES).map((id) => [
    id,
    `movies-bg-${id.replace(/^movies_/, "")}`,
  ]),
);

/** @param {string} mode */
export function isMoviePosterTheme(mode) {
  return MOVIE_POSTER_THEME_IDS.has(String(mode));
}

/** @param {string} themeId */
export function isMoviePosterThemeId(themeId) {
  return isMoviePosterTheme(themeId);
}

/** @param {string} mode */
export function isMovieGenreTheme(mode) {
  return Object.prototype.hasOwnProperty.call(MOVIE_GENRE_BACKGROUND_FILES, String(mode));
}

/** @param {string} mode */
export function getMovieGenreBgBodyClass(mode) {
  return MOVIE_GENRE_BG_BODY_CLASSES[String(mode)] || null;
}
