// @sync deploy-marker 2026-06-08-everything0626-key-v1
const VERSION = '4.2.462';
const BUILD_ID = '4.2.462+critical-paint-v1';
/** Network fetches in SW must not hang on airplane mode / captive Wi‑Fi. */
const SW_FETCH_TIMEOUT_MS = 4000;
/** Large offline pack assets (Vosk speech models, etc.) — must exceed slow mobile download time. */
const SW_PACK_FETCH_TIMEOUT_MS = 180000;
/** Always derive from VERSION so cache bucket and VERSION cannot drift (hyphenated patch segment). */
const CACHE_NAME = `switchblade-v${VERSION.replace(/\./g, '-')}-data`;

/**
 * IMPORTANT:
 * - Keep SW install precache SMALL (boot + unlock UI only).
 * - Download paid/locked assets only after unlock via PRECACHE_PACK messages.
 */
try {
    importScripts('./js/pwa/generated-core-precache.js');
} catch (e) {
    console.warn('[SW] generated core precache load failed:', e && e.message ? e.message : e);
}

const CORE_PRECACHE = Array.isArray(self.__SB_CORE_PRECACHE) && self.__SB_CORE_PRECACHE.length
    ? self.__SB_CORE_PRECACHE.slice()
    : [
        './styles.css',
        './manifest.json',
        './build-manifest.json',
        './icon-192.png',
        './icon-512.png',
        './icon.png',
        './instructions.html',
        './js/bootstrap/app-shell-loader.js',
        './js/bootstrap/app-entry.js',
        './js/pwa/register-sw.js',
        './js/pwa/force-fullscreen.js',
        './js/pwa/faux-lockscreen.js',
        './js/auth/auth-gate.js',
        './js/licensing/feature-keys.js',
        './js/persistence/keys.js',
        './js/bootstrap/app-main-loader.js',
        './js/pwa/generated-core-precache.js',
        './js/app-main.js',
        './js/config/tilt-nav-constants.js',
        './js/tilt-nav.js',
        './js/themes/registry-snapshot.js',
        './js/themes/theme-registry.js',
        './js/themes/data/lgbt-history.js',
        './js/themes/data/lgbt-history-details.js',
        './js/licensing/entitlement-access.js',
        './js/voxel/voxel-version.js',
        './js/voxel/voxel-locale.js',
        './js/voxel/voxel-flat-themes.js',
        './js/voxel/voxel-lazy.js',
        './js/voxel/voxel-deps.js',
        './js/voxel/voxel-grammar.js',
        './js/voxel/voxel-wordlist.js',
        './js/voxel/voxel-wordlist-source.js',
        './js/voxel/generated-voxel-wordlists.js',
        './js/voxel/voxel-numbers-phrases.js',
        './js/voxel/voxel-numbers-phrases-de.js',
        './js/voxel/voxel-theme-phrases.js',
        './js/voxel/voxel-lexicon.js',
        './js/voxel/voxel-match.js',
        './js/voxel/voxel-pack.js',
        './js/voxel/voxel-engine.js',
        './js/voxel/voxel-audio.js',
        './js/voxel/voxel-orientation.js',
        './js/voxel/voxel-prefs.js',
        './js/voxel/voxel-session.js'
    ];

/** Binary assets download in core-elements-assets; boot pack mirrors full JS precache list. */
function isBootPackBinaryAsset(url) {
    return /\.(webp|png|jpe?g|gif|ico|bmp|avif|ttf|woff2?|tar\.gz)$/i.test(String(url || ''));
}

const CORE_ELEMENTS_BOOT_JS = CORE_PRECACHE.filter((url) => !isBootPackBinaryAsset(url));

const CORE_ELEMENTS_ASSET_FILES = [
        './assets/Roboto-VariableFont_wdth,wght.ttf',
        './assets/images/animals.webp',
        './assets/images/animals2.webp',
        './assets/images/blurry.webp',
        './assets/images/casino.webp',
        './assets/images/fastfood.webp',
        './assets/images/fruitandveg.webp',
        './assets/images/fruitandveg2.webp',
        './assets/images/games.webp',
        './assets/images/games2.webp',
        './assets/images/gestures.webp',
        './assets/images/geometry.webp',
        './assets/images/instruments.webp',
        './assets/images/landmarks.webp',
        './assets/images/LGBThistory.webp',
        './assets/images/dutch1.webp',
        './assets/images/dutch2.webp',
        './assets/images/dutch3.webp',
        './assets/images/mcbg.webp',
        './assets/images/monsters.webp',
        './assets/images/origami.webp',
        './assets/images/paper.webp',
        './assets/images/pirates.webp',
        './assets/images/scrabble.webp',
        './assets/images/shapes.webp',
        './assets/images/stonebg.webp',
        './assets/images/tools.webp',
        './assets/images/water.webp',
        './assets/images/barbg.webp',
        './assets/images/tornmask-01.webp',
        './assets/images/tornmask-02.webp',
        './assets/images/tornmask-03.webp',
        './assets/images/tornmask-04.webp',
        './assets/images/tornmask-05.webp',
        './assets/images/tornmask-06.webp',
        './assets/images/tornmask-07.webp',
        './assets/images/tornmask-08.webp',
        './assets/images/tornmask-09.webp',
        './assets/images/tornmask-10.webp',
    ];

const PACK_ASSETS = {
    // JS/CSS only — gates Offline Ready. Images are core-elements-assets (background).
    "core-elements": CORE_ELEMENTS_BOOT_JS,
    "core-elements-assets": CORE_ELEMENTS_ASSET_FILES,
    "primer": [
        './js/themes/data/emojis.js',
        './js/themes/data/cards.js',
        './js/themes/data/numbers.js',
        './js/themes/data/nl.js',
        './js/themes/data/nl-details.js',
        './assets/images/dutch1.webp',
        './assets/images/dutch2.webp',
        './assets/images/dutch3.webp',
        './assets/images/barbg.webp',
    ],
    "weddings": [
        './assets/images/wedlux1.webp',
        './assets/images/wedlux2.webp',
        './assets/images/wedrustic1.webp',
        './assets/images/wedrustic2.webp',
        './assets/images/wedindian1.webp',
        './assets/images/wedindian2.webp',
        './assets/images/wedgoth1.webp',
        './assets/images/wedgoth2.webp'
    ],
    "mike": [
        './js/powerglitch.min.js',
        './assets/images/militaryitems1.webp',
        './assets/images/militaryitems2.webp',
        './assets/images/militaryterrain.webp'
    ],
    "watson": [
        './assets/images/JWmax1.jpg',
        './assets/images/JWmax2.jpg',
        './js/themes/data/urban-shaman-watson-notes-global.js'
    ],
    "daws": [
        './assets/images/deadbutton.webp',
        './assets/images/deadbuttonpush.webp',
        './assets/images/jd alive.webp',
        './assets/images/jd dead.webp',
        './assets/images/tornmask-01.webp',
        './assets/images/tornmask-02.webp',
        './assets/images/tornmask-03.webp',
        './assets/images/tornmask-04.webp',
        './assets/images/tornmask-05.webp',
        './assets/images/tornmask-06.webp',
        './assets/images/tornmask-07.webp',
        './assets/images/tornmask-08.webp',
        './assets/images/tornmask-09.webp',
        './assets/images/tornmask-10.webp'
    ],
    "demian": [
    ],
    "mnemojic": [],
    "jngl": [
        './assets/images/junglejumble.webp'
    ],
    "fish": [
        './assets/images/fish1.webp',
        './assets/images/fish2.webp'
    ],
    "minecraft": [
        './assets/images/minecraft1.webp',
        './assets/images/minecraft2.webp'
    ],
    "cars": [
        './assets/images/cars1.webp',
        './assets/images/cars2.webp'
    ],
    "movies": [
        './assets/images/movies-action-1.webp',
        './assets/images/movies-action-2.webp',
        './assets/images/movies-comedy-1.webp',
        './assets/images/movies-comedy-2.webp',
        './assets/images/movies-drama-1.webp',
        './assets/images/movies-drama-2.webp',
        './assets/images/movies-family-1.webp',
        './assets/images/movies-family-2.webp',
        './assets/images/movies-fantasy-1.webp',
        './assets/images/movies-fantasy-2.webp',
        './assets/images/movies-horror-1.webp',
        './assets/images/movies-horror-2.webp',
        './assets/images/movies-romance-1.webp',
        './assets/images/movies-romance-2.webp',
        './assets/images/movies-scifi-1.webp',
        './assets/images/movies-scifi-2.webp',
        './assets/images/movies-thriller-1.webp',
        './assets/images/movies-thriller-2.webp',
        './assets/images/movies1.webp',
        './assets/images/movies2.webp',
        './assets/images/movies3.webp',
        './assets/images/movies4.webp',
        './assets/movie-posters/12-angry-men-1957.webp',
        './assets/movie-posters/12-years-a-slave-2013.webp',
        './assets/movie-posters/2001-a-space-odyssey-1968.webp',
        './assets/movie-posters/21-jump-street-2012.webp',
        './assets/movie-posters/28-days-later-2002.webp',
        './assets/movie-posters/300-2006.webp',
        './assets/movie-posters/500-days-of-summer-2009.webp',
        './assets/movie-posters/a-beautiful-mind-2001.webp',
        './assets/movie-posters/a-clockwork-orange-1971.webp',
        './assets/movie-posters/a-nightmare-on-elm-street-1984.webp',
        './assets/movie-posters/a-quiet-place-2018.webp',
        './assets/movie-posters/a-separation-2011.webp',
        './assets/movie-posters/a-star-is-born-2018.webp',
        './assets/movie-posters/a-walk-to-remember-2002.webp',
        './assets/movie-posters/about-time-2013.webp',
        './assets/movie-posters/actionbg.webp',
        './assets/movie-posters/airplane-1980.webp',
        './assets/movie-posters/akira-1988.webp',
        './assets/movie-posters/aladdin-1992.webp',
        './assets/movie-posters/alice-in-wonderland-2010.webp',
        './assets/movie-posters/alien-1979.webp',
        './assets/movie-posters/alien-romulus-2024.webp',
        './assets/movie-posters/aliens-1986.webp',
        './assets/movie-posters/all-about-eve-1950.webp',
        './assets/movie-posters/amadeus-1984.webp',
        './assets/movie-posters/amelie-2001.webp',
        './assets/movie-posters/american-beauty-1999.webp',
        './assets/movie-posters/american-history-x-1998.webp',
        './assets/movie-posters/american-pie-1999.webp',
        './assets/movie-posters/american-psycho-2000.webp',
        './assets/movie-posters/amour-2012.webp',
        './assets/movie-posters/an-affair-to-remember-1957.webp',
        './assets/movie-posters/an-american-werewolf-in-london-1981.webp',
        './assets/movie-posters/an-officer-and-a-gentleman-1982.webp',
        './assets/movie-posters/anatomy-of-a-fall-2023.webp',
        './assets/movie-posters/anchorman-the-legend-of-ron-burgundy-2004.webp',
        './assets/movie-posters/animal-house-1978.webp',
        './assets/movie-posters/annie-hall-1977.webp',
        './assets/movie-posters/annihilation-2018.webp',
        './assets/movie-posters/apocalypse-now-1979.webp',
        './assets/movie-posters/arrival-2016.webp',
        './assets/movie-posters/atonement-2007.webp',
        './assets/movie-posters/audition-1999.webp',
        './assets/movie-posters/avatar-2009.webp',
        './assets/movie-posters/avengers-endgame-2019.webp',
        './assets/movie-posters/baby-driver-2017.webp',
        './assets/movie-posters/back-to-the-future-1985.webp',
        './assets/movie-posters/bambi-1942.webp',
        './assets/movie-posters/basic-instinct-1992.webp',
        './assets/movie-posters/beale-broadcast-1976.webp',
        './assets/movie-posters/beauty-and-the-beast-1946.webp',
        './assets/movie-posters/beauty-and-the-beast-1991.webp',
        './assets/movie-posters/before-midnight-2013.webp',
        './assets/movie-posters/before-sunrise-1995.webp',
        './assets/movie-posters/before-sunset-2004.webp',
        './assets/movie-posters/being-john-malkovich-1999.webp',
        './assets/movie-posters/best-in-show-2000.webp',
        './assets/movie-posters/bicycle-thieves-1948.webp',
        './assets/movie-posters/big-1988.webp',
        './assets/movie-posters/big-fish-2003.webp',
        './assets/movie-posters/black-panther-2018.webp',
        './assets/movie-posters/black-swan-2010.webp',
        './assets/movie-posters/blade-runner-1982.webp',
        './assets/movie-posters/blade-runner-2049-2017.webp',
        './assets/movie-posters/blazing-saddles-1974.webp',
        './assets/movie-posters/blow-out-1981.webp',
        './assets/movie-posters/blue-velvet-1986.webp',
        './assets/movie-posters/booksmart-2019.webp',
        './assets/movie-posters/borat-2006.webp',
        './assets/movie-posters/boyhood-2014.webp',
        './assets/movie-posters/braveheart-1995.webp',
        './assets/movie-posters/brazil-1985.webp',
        './assets/movie-posters/bride-of-frankenstein-1935.webp',
        './assets/movie-posters/bridesmaids-2011.webp',
        './assets/movie-posters/brief-encounter-1945.webp',
        './assets/movie-posters/brokeback-mountain-2005.webp',
        './assets/movie-posters/bullitt-1968.webp',
        './assets/movie-posters/caddyshack-1980.webp',
        './assets/movie-posters/call-me-by-your-name-2017.webp',
        './assets/movie-posters/candyman-1992.webp',
        './assets/movie-posters/cape-fear-1962.webp',
        './assets/movie-posters/captain-america-civil-war-2016.webp',
        './assets/movie-posters/carol-2015.webp',
        './assets/movie-posters/carrie-1976.webp',
        './assets/movie-posters/cars-2006.webp',
        './assets/movie-posters/casablanca-1942.webp',
        './assets/movie-posters/case-file-sf-2007.webp',
        './assets/movie-posters/casino-royale-2006.webp',
        './assets/movie-posters/challengers-2024.webp',
        './assets/movie-posters/children-of-men-2006.webp',
        './assets/movie-posters/chinatown-1974.webp',
        './assets/movie-posters/chitty-chitty-bang-bang-1968.webp',
        './assets/movie-posters/cinema-paradiso-1988.webp',
        './assets/movie-posters/citizen-kane-1941.webp',
        './assets/movie-posters/city-lights-1931.webp',
        './assets/movie-posters/city-of-god-2002.webp',
        './assets/movie-posters/civil-war-2024.webp',
        './assets/movie-posters/clerks-1994.webp',
        './assets/movie-posters/close-encounters-of-the-third-kind-1977.webp',
        './assets/movie-posters/clueless-1995.webp',
        './assets/movie-posters/coco-2017.webp',
        './assets/movie-posters/collateral-2004.webp',
        './assets/movie-posters/come-and-see-1985.webp',
        './assets/movie-posters/comedybg.webp',
        './assets/movie-posters/coming-to-america-1988.webp',
        './assets/movie-posters/conan-the-barbarian-1982.webp',
        './assets/movie-posters/contact-1997.webp',
        './assets/movie-posters/crouching-tiger-2000.webp',
        './assets/movie-posters/crouching-tiger-hidden-dragon-2000.webp',
        './assets/movie-posters/dark-city-1998.webp',
        './assets/movie-posters/das-boot-1981.webp',
        './assets/movie-posters/dawn-of-the-dead-1978.webp',
        './assets/movie-posters/dead-poets-society-1989.webp',
        './assets/movie-posters/deliverance-1972.webp',
        './assets/movie-posters/die-hard-1988.webp',
        './assets/movie-posters/dirty-dancing-1987.webp',
        './assets/movie-posters/dirty-harry-1971.webp',
        './assets/movie-posters/district-9-2009.webp',
        './assets/movie-posters/do-the-right-thing-1989.webp',
        './assets/movie-posters/doctor-zhivago-1965.webp',
        './assets/movie-posters/dog-day-afternoon-1975.webp',
        './assets/movie-posters/donnie-darko-2001.webp',
        './assets/movie-posters/double-indemnity-1944.webp',
        './assets/movie-posters/dr-strangelove-1964.webp',
        './assets/movie-posters/dragonheart-1996.webp',
        './assets/movie-posters/dramabg.webp',
        './assets/movie-posters/drive-2011.webp',
        './assets/movie-posters/duck-soup-1933.webp',
        './assets/movie-posters/dumb-and-dumber-1994.webp',
        './assets/movie-posters/dumbo-1941.webp',
        './assets/movie-posters/dune-part-one-2021.webp',
        './assets/movie-posters/dune-part-two-2024.webp',
        './assets/movie-posters/dungeons-dragons-honor-among-thieves-2023.webp',
        './assets/movie-posters/edge-of-tomorrow-2014.webp',
        './assets/movie-posters/edward-scissorhands-1990.webp',
        './assets/movie-posters/encanto-2021.webp',
        './assets/movie-posters/enter-the-dragon-1973.webp',
        './assets/movie-posters/et-the-extra-terrestrial-1982.webp',
        './assets/movie-posters/eternal-sunshine-of-the-spotless-mind-2004.webp',
        './assets/movie-posters/everything-everywhere-all-at-once-2022.webp',
        './assets/movie-posters/ex-machina-2014.webp',
        './assets/movie-posters/excalibur-1981.webp',
        './assets/movie-posters/eyes-without-a-face-1960.webp',
        './assets/movie-posters/faceoff-1997.webp',
        './assets/movie-posters/familybg.webp',
        './assets/movie-posters/fantasybg.webp',
        './assets/movie-posters/fargo-1996.webp',
        './assets/movie-posters/fast-five-2011.webp',
        './assets/movie-posters/fatal-attraction-1987.webp',
        './assets/movie-posters/ferris-buellers-day-off-1986.webp',
        './assets/movie-posters/fight-club-1999.webp',
        './assets/movie-posters/filmstrip.webp',
        './assets/movie-posters/finding-nemo-2003.webp',
        './assets/movie-posters/first-blood-1982.webp',
        './assets/movie-posters/forbidden-planet-1956.webp',
        './assets/movie-posters/forrest-gump-1994.webp',
        './assets/movie-posters/forrest-gump-1995.webp',
        './assets/movie-posters/frankenstein-1931.webp',
        './assets/movie-posters/friday-1995.webp',
        './assets/movie-posters/full-metal-jacket-1987.webp',
        './assets/movie-posters/furiosa-a-mad-max-saga-2024.webp',
        './assets/movie-posters/get-out-2017.webp',
        './assets/movie-posters/ghost-1990.webp',
        './assets/movie-posters/ghost-in-the-shell-1995.webp',
        './assets/movie-posters/ghostbusters-1984.webp',
        './assets/movie-posters/gladiator-2000.webp',
        './assets/movie-posters/glass-onion-a-knives-out-mystery-2022.webp',
        './assets/movie-posters/goldfinger-1964.webp',
        './assets/movie-posters/gone-girl-2014.webp',
        './assets/movie-posters/gone-with-the-wind-1939.webp',
        './assets/movie-posters/good-will-hunting-1997.webp',
        './assets/movie-posters/goodfellas-1990.webp',
        './assets/movie-posters/grave-of-the-fireflies-1988.webp',
        './assets/movie-posters/gravity-2013.webp',
        './assets/movie-posters/grease-1978.webp',
        './assets/movie-posters/groundhog-day-1993.webp',
        './assets/movie-posters/halloween-1978.webp',
        './assets/movie-posters/happy-gilmore-1996.webp',
        './assets/movie-posters/harakiri-1962.webp',
        './assets/movie-posters/hard-boiled-1992.webp',
        './assets/movie-posters/harry-potter-and-the-prisoner-of-azkaban-2004.webp',
        './assets/movie-posters/harry-potter-and-the-sorcerers-stone-2001.webp',
        './assets/movie-posters/harvey-1950.webp',
        './assets/movie-posters/heat-1995.webp',
        './assets/movie-posters/hellraiser-1987.webp',
        './assets/movie-posters/her-2013.webp',
        './assets/movie-posters/hercules-1997.webp',
        './assets/movie-posters/hereditary-2018.webp',
        './assets/movie-posters/high-and-low-1963.webp',
        './assets/movie-posters/his-girl-friday-1940.webp',
        './assets/movie-posters/home-alone-1990.webp',
        './assets/movie-posters/homeward-bound-the-incredible-journey-1993.webp',
        './assets/movie-posters/hook-1991.webp',
        './assets/movie-posters/horrorbg.webp',
        './assets/movie-posters/hot-fuzz-2007.webp',
        './assets/movie-posters/how-to-train-your-dragon-2010.webp',
        './assets/movie-posters/howls-moving-castle-2004.webp',
        './assets/movie-posters/ikiru-1952.webp',
        './assets/movie-posters/in-the-mood-for-love-2000.webp',
        './assets/movie-posters/inception-2010.webp',
        './assets/movie-posters/indiana-jones-and-the-last-crusade-1989.webp',
        './assets/movie-posters/inglourious-basterds-2009.webp',
        './assets/movie-posters/inside-out-2015.webp',
        './assets/movie-posters/insomnia-2002.webp',
        './assets/movie-posters/interstellar-2014.webp',
        './assets/movie-posters/invasion-of-the-body-snatchers-1956.webp',
        './assets/movie-posters/iron-man-2008.webp',
        './assets/movie-posters/it-follows-2014.webp',
        './assets/movie-posters/it-happened-one-night-1934.webp',
        './assets/movie-posters/its-a-wonderful-life-1946.webp',
        './assets/movie-posters/jason-and-the-argonauts-1963.webp',
        './assets/movie-posters/jaws-1975.webp',
        './assets/movie-posters/jerry-maguire-1996.webp',
        './assets/movie-posters/john-wick-2014.webp',
        './assets/movie-posters/john-wick-chapter-4-2023.webp',
        './assets/movie-posters/jumanji-1995.webp',
        './assets/movie-posters/jurassic-park-1993.webp',
        './assets/movie-posters/kikis-delivery-service-1989.webp',
        './assets/movie-posters/kill-bill-vol-1-2003.webp',
        './assets/movie-posters/killers-of-the-flower-moon-2023.webp',
        './assets/movie-posters/kingdom-of-the-planet-of-the-apes-2024.webp',
        './assets/movie-posters/kingsman-the-secret-service-2014.webp',
        './assets/movie-posters/klaus-2019.webp',
        './assets/movie-posters/la-confidential-1997.webp',
        './assets/movie-posters/la-la-land-2016.webp',
        './assets/movie-posters/labyrinth-1986.webp',
        './assets/movie-posters/lawrence-of-arabia-1962.webp',
        './assets/movie-posters/legend-1985.webp',
        './assets/movie-posters/leon-the-professional-1994.webp',
        './assets/movie-posters/let-the-right-one-in-2008.webp',
        './assets/movie-posters/life-is-beautiful-1997.webp',
        './assets/movie-posters/life-of-brian-1979.webp',
        './assets/movie-posters/life-of-pi-2012.webp',
        './assets/movie-posters/little-miss-sunshine-2006.webp',
        './assets/movie-posters/logan-2017.webp',
        './assets/movie-posters/looper-2012.webp',
        './assets/movie-posters/love-story-1970.webp',
        './assets/movie-posters/m-1931.webp',
        './assets/movie-posters/mad-max-2-the-road-warrior-1981.webp',
        './assets/movie-posters/mad-max-fury-road-2015.webp',
        './assets/movie-posters/madagascar-2005.webp',
        './assets/movie-posters/magnolia-1999.webp',
        './assets/movie-posters/manchester-by-the-sea-2016.webp',
        './assets/movie-posters/marathon-man-1976.webp',
        './assets/movie-posters/mary-poppins-1964.webp',
        './assets/movie-posters/matilda-1996.webp',
        './assets/movie-posters/mean-girls-2004.webp',
        './assets/movie-posters/memento-2000.webp',
        './assets/movie-posters/memories-of-murder-2003.webp',
        './assets/movie-posters/metropolis-1927.webp',
        './assets/movie-posters/midnight-in-paris-2011.webp',
        './assets/movie-posters/midsommar-2019.webp',
        './assets/movie-posters/million-dollar-baby-2004.webp',
        './assets/movie-posters/minority-report-2002.webp',
        './assets/movie-posters/misery-1990.webp',
        './assets/movie-posters/mission-impossible---fallout-2018.webp',
        './assets/movie-posters/mission-impossible-1996.webp',
        './assets/movie-posters/moana-2016.webp',
        './assets/movie-posters/modern-times-1936.webp',
        './assets/movie-posters/monsters-inc-2001.webp',
        './assets/movie-posters/monty-python-and-the-holy-grail-1975.webp',
        './assets/movie-posters/moon-2009.webp',
        './assets/movie-posters/moonlight-2016.webp',
        './assets/movie-posters/mulan-1998.webp',
        './assets/movie-posters/mulholland-drive-2001.webp',
        './assets/movie-posters/my-neighbor-totoro-1988.webp',
        './assets/movie-posters/mystic-river-2003.webp',
        './assets/movie-posters/napoleon-dynamite-2004.webp',
        './assets/movie-posters/night-of-the-living-dead-1968.webp',
        './assets/movie-posters/nightcrawler-2014.webp',
        './assets/movie-posters/no-country-for-old-men-2007.webp',
        './assets/movie-posters/nope-2022.webp',
        './assets/movie-posters/north-by-northwest-1959.webp',
        './assets/movie-posters/nosferatu-1922.webp',
        './assets/movie-posters/notting-hill-1999.webp',
        './assets/movie-posters/office-space-1999.webp',
        './assets/movie-posters/oldboy-2003.webp',
        './assets/movie-posters/once-2007.webp',
        './assets/movie-posters/once-upon-a-time-in-america-1984.webp',
        './assets/movie-posters/once-upon-a-time-in-the-west-1968.webp',
        './assets/movie-posters/one-flew-over-the-cuckoos-nest-1975.webp',
        './assets/movie-posters/oppenheimer-2023.webp',
        './assets/movie-posters/paddington-2014.webp',
        './assets/movie-posters/pans-labyrinth-2006.webp',
        './assets/movie-posters/paranormal-activity-2007.webp',
        './assets/movie-posters/parasite-2019.webp',
        './assets/movie-posters/paris-cabaret-2001.webp',
        './assets/movie-posters/past-lives-2023.webp',
        './assets/movie-posters/paths-of-glory-1957.webp',
        './assets/movie-posters/pinocchio-1940.webp',
        './assets/movie-posters/pinocchio-2022.webp',
        './assets/movie-posters/pirates-of-the-caribbean-the-curse-of-the-black-pearl-2003.webp',
        './assets/movie-posters/planet-of-the-apes-1968.webp',
        './assets/movie-posters/platoon-1986.webp',
        './assets/movie-posters/poltergeist-1982.webp',
        './assets/movie-posters/portrait-of-a-lady-on-fire-2019.webp',
        './assets/movie-posters/predator-1987.webp',
        './assets/movie-posters/pretty-woman-1990.webp',
        './assets/movie-posters/pride-prejudice-2005.webp',
        './assets/movie-posters/prisoners-2013.webp',
        './assets/movie-posters/promising-young-woman-2020.webp',
        './assets/movie-posters/psycho-1960.webp',
        './assets/movie-posters/pulp-fiction-1994.webp',
        './assets/movie-posters/raging-bull-1980.webp',
        './assets/movie-posters/raiders-of-the-lost-ark-1981.webp',
        './assets/movie-posters/ratatouille-2007.webp',
        './assets/movie-posters/rear-window-1954.webp',
        './assets/movie-posters/repulsion-1965.webp',
        './assets/movie-posters/requiem-for-a-dream-2000.webp',
        './assets/movie-posters/reservoir-dogs-1992.webp',
        './assets/movie-posters/ring-ringu-1998.webp',
        './assets/movie-posters/robocop-1987.webp',
        './assets/movie-posters/roma-2018.webp',
        './assets/movie-posters/roman-holiday-1953.webp',
        './assets/movie-posters/romancebg.webp',
        './assets/movie-posters/romeo-juliet-1996.webp',
        './assets/movie-posters/rosemarys-baby-1968.webp',
        './assets/movie-posters/rrr-2022.webp',
        './assets/movie-posters/rushmore-1998.webp',
        './assets/movie-posters/rye-lane-2023.webp',
        './assets/movie-posters/saltburn-2023.webp',
        './assets/movie-posters/saving-private-ryan-1998.webp',
        './assets/movie-posters/saw-2004.webp',
        './assets/movie-posters/say-anything-1989.webp',
        './assets/movie-posters/schindlers-list-1993.webp',
        './assets/movie-posters/scifibg.webp',
        './assets/movie-posters/scream-1996.webp',
        './assets/movie-posters/se7en-1995.webp',
        './assets/movie-posters/seven-samurai-1954.webp',
        './assets/movie-posters/shakespeare-in-love-1998.webp',
        './assets/movie-posters/shaun-of-the-dead-2004.webp',
        './assets/movie-posters/shrek-2001.webp',
        './assets/movie-posters/shutter-island-2010.webp',
        './assets/movie-posters/sicario-2015.webp',
        './assets/movie-posters/silver-linings-playbook-2012.webp',
        './assets/movie-posters/singin-in-the-rain-1952.webp',
        './assets/movie-posters/skyfall-2012.webp',
        './assets/movie-posters/sleepless-in-seattle-1993.webp',
        './assets/movie-posters/snow-white-and-the-seven-dwarfs-1937.webp',
        './assets/movie-posters/snowpiercer-2013.webp',
        './assets/movie-posters/solaris-1972.webp',
        './assets/movie-posters/some-like-it-hot-1959.webp',
        './assets/movie-posters/speed-1994.webp',
        './assets/movie-posters/spider-man-2-2004.webp',
        './assets/movie-posters/spider-man-into-the-spider-verse-2018.webp',
        './assets/movie-posters/spirited-away-2001.webp',
        './assets/movie-posters/spotlight-2015.webp',
        './assets/movie-posters/star-wars-episode-iv---a-new-hope-1977.webp',
        './assets/movie-posters/star-wars-episode-v---the-empire-strikes-back-1980.webp',
        './assets/movie-posters/star-wars-episode-vi---return-of-the-jedi-1983.webp',
        './assets/movie-posters/stardust-2007.webp',
        './assets/movie-posters/step-brothers-2008.webp',
        './assets/movie-posters/sunrise-a-song-of-two-humans-1927.webp',
        './assets/movie-posters/sunset-boulevard-1950.webp',
        './assets/movie-posters/sunshine-2007.webp',
        './assets/movie-posters/superbad-2007.webp',
        './assets/movie-posters/superman-1978.webp',
        './assets/movie-posters/suspiria-1977.webp',
        './assets/movie-posters/taken-2008.webp',
        './assets/movie-posters/talk-to-me-2022.webp',
        './assets/movie-posters/tangled-2010.webp',
        './assets/movie-posters/tar-2022.webp',
        './assets/movie-posters/taxi-driver-1976.webp',
        './assets/movie-posters/tenet-2020.webp',
        './assets/movie-posters/terminator-2-judgment-day-1991.webp',
        './assets/movie-posters/the-40-year-old-virgin-2005.webp',
        './assets/movie-posters/the-400-blows-1959.webp',
        './assets/movie-posters/the-apartment-1960.webp',
        './assets/movie-posters/the-avengers-2012.webp',
        './assets/movie-posters/the-babadook-2014.webp',
        './assets/movie-posters/the-batman-2022.webp',
        './assets/movie-posters/the-big-lebowski-1998.webp',
        './assets/movie-posters/the-birds-1963.webp',
        './assets/movie-posters/the-blair-witch-project-1999.webp',
        './assets/movie-posters/the-bourne-identity-2002.webp',
        './assets/movie-posters/the-boy-and-the-heron-2023.webp',
        './assets/movie-posters/the-cabin-in-the-woods-2011.webp',
        './assets/movie-posters/the-chronicles-of-narnia-the-lion-the-witch-and-the-wardrobe-2005.webp',
        './assets/movie-posters/the-conjuring-2013.webp',
        './assets/movie-posters/the-conversation-1974.webp',
        './assets/movie-posters/the-creator-2023.webp',
        './assets/movie-posters/the-dark-crystal-1982.webp',
        './assets/movie-posters/the-dark-knight-2008.webp',
        './assets/movie-posters/the-day-the-earth-stood-still-1951.webp',
        './assets/movie-posters/the-departed-2006.webp',
        './assets/movie-posters/the-descent-2005.webp',
        './assets/movie-posters/the-elephant-man-1980.webp',
        './assets/movie-posters/the-evil-dead-1981.webp',
        './assets/movie-posters/the-exorcist-1973.webp',
        './assets/movie-posters/the-fifth-element-1997.webp',
        './assets/movie-posters/the-fly-1986.webp',
        './assets/movie-posters/the-french-connection-1971.webp',
        './assets/movie-posters/the-fugitive-1993.webp',
        './assets/movie-posters/the-game-1997.webp',
        './assets/movie-posters/the-general-1927.webp',
        './assets/movie-posters/the-godfather-1972.webp',
        './assets/movie-posters/the-godfather-part-ii-1974.webp',
        './assets/movie-posters/the-good-the-bad-and-the-ugly-1966.webp',
        './assets/movie-posters/the-goonies-1985.webp',
        './assets/movie-posters/the-graduate-1967.webp',
        './assets/movie-posters/the-great-dictator-1940.webp',
        './assets/movie-posters/the-green-mile-1999.webp',
        './assets/movie-posters/the-hangover-2009.webp',
        './assets/movie-posters/the-hobbit-an-unexpected-journey-2012.webp',
        './assets/movie-posters/the-incredibles-2004.webp',
        './assets/movie-posters/the-iron-giant-1999.webp',
        './assets/movie-posters/the-lion-king-1994.webp',
        './assets/movie-posters/the-little-mermaid-1989.webp',
        './assets/movie-posters/the-lord-of-the-rings-the-fellowship-of-the-ring-2001.webp',
        './assets/movie-posters/the-lord-of-the-rings-the-return-of-the-king-2003.webp',
        './assets/movie-posters/the-lord-of-the-rings-the-two-towers-2002.webp',
        './assets/movie-posters/the-martian-2015.webp',
        './assets/movie-posters/the-matrix-1999.webp',
        './assets/movie-posters/the-muppet-movie-1979.webp',
        './assets/movie-posters/the-neverending-story-1984.webp',
        './assets/movie-posters/the-nightmare-before-christmas-1993.webp',
        './assets/movie-posters/the-notebook-2004.webp',
        './assets/movie-posters/the-omen-1976.webp',
        './assets/movie-posters/the-prestige-2006.webp',
        './assets/movie-posters/the-princess-bride-1987.webp',
        './assets/movie-posters/the-raid-redemption-2011.webp',
        './assets/movie-posters/the-ring-2002.webp',
        './assets/movie-posters/the-shape-of-water-2017.webp',
        './assets/movie-posters/the-shawshank-redemption-1994.webp',
        './assets/movie-posters/the-shining-1980.webp',
        './assets/movie-posters/the-silence-of-the-lambs-1991.webp',
        './assets/movie-posters/the-sixth-sense-1999.webp',
        './assets/movie-posters/the-social-network-2010.webp',
        './assets/movie-posters/the-sound-of-music-1965.webp',
        './assets/movie-posters/the-sting-1973.webp',
        './assets/movie-posters/the-super-mario-bros-movie-2023.webp',
        './assets/movie-posters/the-terminator-1984.webp',
        './assets/movie-posters/the-texas-chain-saw-massacre-1974.webp',
        './assets/movie-posters/the-thing-1982.webp',
        './assets/movie-posters/the-third-man-1949.webp',
        './assets/movie-posters/the-treasure-of-the-sierra-madre-1948.webp',
        './assets/movie-posters/the-tree-of-life-2011.webp',
        './assets/movie-posters/the-usual-suspects-1995.webp',
        './assets/movie-posters/the-way-we-were-1973.webp',
        './assets/movie-posters/the-wicker-man-1973.webp',
        './assets/movie-posters/the-witch-2015.webp',
        './assets/movie-posters/the-wizard-of-oz-1939.webp',
        './assets/movie-posters/the-wolf-of-wall-street-2013.webp',
        './assets/movie-posters/there-will-be-blood-2007.webp',
        './assets/movie-posters/thief-of-bagdad-1940.webp',
        './assets/movie-posters/this-is-spinal-tap-1984.webp',
        './assets/movie-posters/thrillerbg.webp',
        './assets/movie-posters/titanic-1997.webp',
        './assets/movie-posters/to-kill-a-mockingbird-1962.webp',
        './assets/movie-posters/tokyo-story-1953.webp',
        './assets/movie-posters/tootsie-1982.webp',
        './assets/movie-posters/top-gun-maverick-2022.webp',
        './assets/movie-posters/total-recall-1990.webp',
        './assets/movie-posters/toy-story-1995.webp',
        './assets/movie-posters/training-day-2001.webp',
        './assets/movie-posters/tropic-thunder-2008.webp',
        './assets/movie-posters/twelve-monkeys-1995.webp',
        './assets/movie-posters/uncut-gems-2019.webp',
        './assets/movie-posters/up-2009.webp',
        './assets/movie-posters/vertigo-1958.webp',
        './assets/movie-posters/wall bg.webp',
        './assets/movie-posters/wall-e-2008.webp',
        './assets/movie-posters/west-side-story-1961.webp',
        './assets/movie-posters/when-harry-met-sally-1989.webp',
        './assets/movie-posters/whiplash-2014.webp',
        './assets/movie-posters/willow-1988.webp',
        './assets/movie-posters/willy-wonka-the-chocolate-factory-1971.webp',
        './assets/movie-posters/witness-for-the-prosecution-1957.webp',
        './assets/movie-posters/wonka-2023.webp',
        './assets/movie-posters/zoolander-2001.webp',
        './assets/movie-posters/zootopia-2016.webp',
        './js/themes/data/movies-action-details.js',
        './js/themes/data/movies-action.js',
        './js/themes/data/movies-comedy-details.js',
        './js/themes/data/movies-comedy.js',
        './js/themes/data/movies-details.js',
        './js/themes/data/movies-drama-details.js',
        './js/themes/data/movies-drama.js',
        './js/themes/data/movies-family-details.js',
        './js/themes/data/movies-family.js',
        './js/themes/data/movies-fantasy-details.js',
        './js/themes/data/movies-fantasy.js',
        './js/themes/data/movies-horror-details.js',
        './js/themes/data/movies-horror.js',
        './js/themes/data/movies-romance-details.js',
        './js/themes/data/movies-romance.js',
        './js/themes/data/movies-scifi-details.js',
        './js/themes/data/movies-scifi.js',
        './js/themes/data/movies-thriller-details.js',
        './js/themes/data/movies-thriller.js',
        './js/themes/data/movies.js',
    ],
    "sports": [
        './assets/images/wcbg.webp',
        './assets/images/flags.webp',
        './assets/images/premiereship.webp',
        './assets/images/nba.webp',
        './assets/images/nfl.webp',
        './assets/images/nhl.webp',
        './assets/images/mlb.webp',
        './assets/images/rugby-league.webp',
        './assets/images/rugby-union.webp',
        './js/themes/data/football-nations.js',
        './js/themes/data/premier.js',
        './js/themes/data/nba.js',
        './js/themes/data/nfl.js',
        './js/themes/data/nhl.js',
        './js/themes/data/mlb.js',
        './js/themes/data/rugby-league.js',
        './js/themes/data/rugby-union.js',
        './js/themes/data/sport-team-colors.js'
    ],
    "voxel": [
    /* AUTO-GENERATED voxel-shared-pack START */
        './js/pt-br.js',
        './vendor/vosk-browser/dist/vosk.js',
        './js/voxel/generated-voxel-locales.js',
        './js/voxel/generated-voxel-wordlists.js',
        './js/voxel/voxel-audio.js',
        './js/voxel/voxel-deps.js',
        './js/voxel/voxel-engine.js',
        './js/voxel/voxel-flat-themes.js',
        './js/voxel/voxel-grammar.js',
        './js/voxel/voxel-lazy.js',
        './js/voxel/voxel-lexicon.js',
        './js/voxel/voxel-locale.js',
        './js/voxel/voxel-match.js',
        './js/voxel/voxel-numbers-phrases-ar.js',
        './js/voxel/voxel-numbers-phrases-cn.js',
        './js/voxel/voxel-numbers-phrases-cs.js',
        './js/voxel/voxel-numbers-phrases-de.js',
        './js/voxel/voxel-numbers-phrases-es.js',
        './js/voxel/voxel-numbers-phrases-fr.js',
        './js/voxel/voxel-numbers-phrases-hi.js',
        './js/voxel/voxel-numbers-phrases-it.js',
        './js/voxel/voxel-numbers-phrases-ja.js',
        './js/voxel/voxel-numbers-phrases-nl.js',
        './js/voxel/voxel-numbers-phrases-pt.js',
        './js/voxel/voxel-numbers-phrases-sv.js',
        './js/voxel/voxel-numbers-phrases.js',
        './js/voxel/voxel-orientation.js',
        './js/voxel/voxel-pack.js',
        './js/voxel/voxel-session.js',
        './js/voxel/voxel-theme-phrases.js',
        './js/voxel/voxel-version.js',
        './js/voxel/voxel-wordlist-source.js',
        './js/voxel/voxel-wordlist.js',
    /* AUTO-GENERATED voxel-shared-pack END */
    ],
    /* AUTO-GENERATED voxel-model-packs START */
    "voxel-model-en-gb": [
        './assets/vosk/vosk-model-small-en-gb-0.15.tar.gz'
    ],
    "voxel-model-en-us": [
        './assets/vosk/vosk-model-small-en-us-0.15.tar.gz'
    ],
    "voxel-model-de": [
        './assets/vosk/vosk-model-small-de-0.15.tar.gz'
    ],
    "voxel-model-fr": [
        './assets/vosk/vosk-model-small-fr-0.22.tar.gz'
    ],
    "voxel-model-es": [
        './assets/vosk/vosk-model-small-es-0.42.tar.gz'
    ],
    "voxel-model-it": [
        './assets/vosk/vosk-model-small-it-0.22.tar.gz'
    ],
    "voxel-model-pt": [
        './assets/vosk/vosk-model-small-pt-0.3.tar.gz'
    ],
    "voxel-model-nl": [
        './assets/vosk/vosk-model-small-nl-0.22.tar.gz'
    ],
    "voxel-model-cs": [
        './assets/vosk/vosk-model-small-cs-0.4-rhasspy.tar.gz'
    ],
    "voxel-model-sv": [
        './assets/vosk/vosk-model-small-sv-rhasspy-0.15.tar.gz'
    ],
    "voxel-model-ar": [
        './assets/vosk/vosk-model-small-ar-0.3.tar.gz'
    ],
    "voxel-model-cn": [
        './assets/vosk/vosk-model-small-cn-0.22.tar.gz'
    ],
    "voxel-model-ja": [
        './assets/vosk/vosk-model-small-ja-0.22.tar.gz'
    ],
    "voxel-model-hi": [
        './assets/vosk/vosk-model-small-hi-0.22.tar.gz'
    ],
    /* AUTO-GENERATED voxel-model-packs END */
    "fmp": [
        './js/fmp/fmp-version.js',
        './js/fmp/fmp-lazy.js',
        './js/fmp/fmp-deps.js',
        './js/fmp/fmp-catalog.js',
        './js/fmp/fmp-chrome.js',
        './js/fmp/fmp-session.js',
        './js/fmp/fmp-zip.js',
        './js/fmp/fmp-custom-store.js',
        './js/fmp/fmp-import.js',
        './js/fmp/fmp-gap-panel.js',
        './js/themes/data/fmp.js',
        './assets/fmp/balloon-01.webp',
        './assets/fmp/balloon-02.webp',
        './assets/fmp/balloon-03.webp',
        './assets/fmp/balloon-04.webp',
        './assets/fmp/balloon-05.webp',
        './assets/fmp/balloon-06.webp',
        './assets/fmp/balloon-07.webp',
        './assets/fmp/balloon-08.webp',
        './assets/fmp/balloon-09.webp',
        './assets/fmp/balloon-10.webp',
        './assets/fmp/balloon-11.webp',
        './assets/fmp/balloon-12.webp',
        './assets/fmp/balloon-13.webp',
        './assets/fmp/balloon-14.webp',
        './assets/fmp/balloon-15.webp',
        './assets/fmp/balloon-16.webp',
        './assets/fmp/balloon-source.webp',
        './assets/fmp/boat-01.webp',
        './assets/fmp/boat-02.webp',
        './assets/fmp/boat-03.webp',
        './assets/fmp/boat-04.webp',
        './assets/fmp/boat-05.webp',
        './assets/fmp/boat-06.webp',
        './assets/fmp/boat-07.webp',
        './assets/fmp/boat-08.webp',
        './assets/fmp/boat-09.webp',
        './assets/fmp/boat-10.webp',
        './assets/fmp/boat-11.webp',
        './assets/fmp/boat-12.webp',
        './assets/fmp/boat-13.webp',
        './assets/fmp/boat-14.webp',
        './assets/fmp/boat-15.webp',
        './assets/fmp/boat-16.webp',
        './assets/fmp/boat-source.webp',
        './assets/fmp/boy-01.webp',
        './assets/fmp/boy-02.webp',
        './assets/fmp/boy-03.webp',
        './assets/fmp/boy-04.webp',
        './assets/fmp/boy-05.webp',
        './assets/fmp/boy-06.webp',
        './assets/fmp/boy-07.webp',
        './assets/fmp/boy-08.webp',
        './assets/fmp/boy-09.webp',
        './assets/fmp/boy-10.webp',
        './assets/fmp/boy-11.webp',
        './assets/fmp/boy-12.webp',
        './assets/fmp/boy-13.webp',
        './assets/fmp/boy-14.webp',
        './assets/fmp/boy-15.webp',
        './assets/fmp/boy-16.webp',
        './assets/fmp/boy-source.webp',
        './assets/fmp/cat-01.webp',
        './assets/fmp/cat-02.webp',
        './assets/fmp/cat-03.webp',
        './assets/fmp/cat-04.webp',
        './assets/fmp/cat-05.webp',
        './assets/fmp/cat-06.webp',
        './assets/fmp/cat-07.webp',
        './assets/fmp/cat-08.webp',
        './assets/fmp/cat-09.webp',
        './assets/fmp/cat-10.webp',
        './assets/fmp/cat-11.webp',
        './assets/fmp/cat-12.webp',
        './assets/fmp/cat-13.webp',
        './assets/fmp/cat-14.webp',
        './assets/fmp/cat-15.webp',
        './assets/fmp/cat-16.webp',
        './assets/fmp/cat-source.webp',
        './assets/fmp/corridor-01.webp',
        './assets/fmp/corridor-02.webp',
        './assets/fmp/corridor-03.webp',
        './assets/fmp/corridor-04.webp',
        './assets/fmp/corridor-05.webp',
        './assets/fmp/corridor-06.webp',
        './assets/fmp/corridor-07.webp',
        './assets/fmp/corridor-08.webp',
        './assets/fmp/corridor-09.webp',
        './assets/fmp/corridor-10.webp',
        './assets/fmp/corridor-11.webp',
        './assets/fmp/corridor-12.webp',
        './assets/fmp/corridor-13.webp',
        './assets/fmp/corridor-14.webp',
        './assets/fmp/corridor-15.webp',
        './assets/fmp/corridor-16.webp',
        './assets/fmp/corridor-source.webp',
        './assets/fmp/dog-01.webp',
        './assets/fmp/dog-02.webp',
        './assets/fmp/dog-03.webp',
        './assets/fmp/dog-04.webp',
        './assets/fmp/dog-05.webp',
        './assets/fmp/dog-06.webp',
        './assets/fmp/dog-07.webp',
        './assets/fmp/dog-08.webp',
        './assets/fmp/dog-09.webp',
        './assets/fmp/dog-10.webp',
        './assets/fmp/dog-11.webp',
        './assets/fmp/dog-12.webp',
        './assets/fmp/dog-13.webp',
        './assets/fmp/dog-14.webp',
        './assets/fmp/dog-15.webp',
        './assets/fmp/dog-16.webp',
        './assets/fmp/dog-source.webp',
        './assets/fmp/doghat-01.webp',
        './assets/fmp/doghat-02.webp',
        './assets/fmp/doghat-03.webp',
        './assets/fmp/doghat-04.webp',
        './assets/fmp/doghat-05.webp',
        './assets/fmp/doghat-06.webp',
        './assets/fmp/doghat-07.webp',
        './assets/fmp/doghat-08.webp',
        './assets/fmp/doghat-09.webp',
        './assets/fmp/doghat-10.webp',
        './assets/fmp/doghat-11.webp',
        './assets/fmp/doghat-12.webp',
        './assets/fmp/doghat-13.webp',
        './assets/fmp/doghat-14.webp',
        './assets/fmp/doghat-15.webp',
        './assets/fmp/doghat-16.webp',
        './assets/fmp/doghat-source.webp',
        './assets/fmp/donuts-01.webp',
        './assets/fmp/donuts-02.webp',
        './assets/fmp/donuts-03.webp',
        './assets/fmp/donuts-04.webp',
        './assets/fmp/donuts-05.webp',
        './assets/fmp/donuts-06.webp',
        './assets/fmp/donuts-07.webp',
        './assets/fmp/donuts-08.webp',
        './assets/fmp/donuts-09.webp',
        './assets/fmp/donuts-10.webp',
        './assets/fmp/donuts-11.webp',
        './assets/fmp/donuts-12.webp',
        './assets/fmp/donuts-13.webp',
        './assets/fmp/donuts-14.webp',
        './assets/fmp/donuts-15.webp',
        './assets/fmp/donuts-16.webp',
        './assets/fmp/donuts-source.webp',
        './assets/fmp/horse-01.webp',
        './assets/fmp/horse-02.webp',
        './assets/fmp/horse-03.webp',
        './assets/fmp/horse-04.webp',
        './assets/fmp/horse-05.webp',
        './assets/fmp/horse-06.webp',
        './assets/fmp/horse-07.webp',
        './assets/fmp/horse-08.webp',
        './assets/fmp/horse-09.webp',
        './assets/fmp/horse-10.webp',
        './assets/fmp/horse-11.webp',
        './assets/fmp/horse-12.webp',
        './assets/fmp/horse-13.webp',
        './assets/fmp/horse-14.webp',
        './assets/fmp/horse-15.webp',
        './assets/fmp/horse-16.webp',
        './assets/fmp/horse-source.webp',
        './assets/fmp/kitchen-01.webp',
        './assets/fmp/kitchen-02.webp',
        './assets/fmp/kitchen-03.webp',
        './assets/fmp/kitchen-04.webp',
        './assets/fmp/kitchen-05.webp',
        './assets/fmp/kitchen-06.webp',
        './assets/fmp/kitchen-07.webp',
        './assets/fmp/kitchen-08.webp',
        './assets/fmp/kitchen-09.webp',
        './assets/fmp/kitchen-10.webp',
        './assets/fmp/kitchen-11.webp',
        './assets/fmp/kitchen-12.webp',
        './assets/fmp/kitchen-13.webp',
        './assets/fmp/kitchen-14.webp',
        './assets/fmp/kitchen-15.webp',
        './assets/fmp/kitchen-16.webp',
        './assets/fmp/kitchen-source.webp',
        './assets/fmp/laundrette-01.webp',
        './assets/fmp/laundrette-02.webp',
        './assets/fmp/laundrette-03.webp',
        './assets/fmp/laundrette-04.webp',
        './assets/fmp/laundrette-05.webp',
        './assets/fmp/laundrette-06.webp',
        './assets/fmp/laundrette-07.webp',
        './assets/fmp/laundrette-08.webp',
        './assets/fmp/laundrette-09.webp',
        './assets/fmp/laundrette-10.webp',
        './assets/fmp/laundrette-11.webp',
        './assets/fmp/laundrette-12.webp',
        './assets/fmp/laundrette-13.webp',
        './assets/fmp/laundrette-14.webp',
        './assets/fmp/laundrette-15.webp',
        './assets/fmp/laundrette-16.webp',
        './assets/fmp/laundrette-source.webp',
        './assets/fmp/leaf-01.webp',
        './assets/fmp/leaf-02.webp',
        './assets/fmp/leaf-03.webp',
        './assets/fmp/leaf-04.webp',
        './assets/fmp/leaf-05.webp',
        './assets/fmp/leaf-06.webp',
        './assets/fmp/leaf-07.webp',
        './assets/fmp/leaf-08.webp',
        './assets/fmp/leaf-09.webp',
        './assets/fmp/leaf-10.webp',
        './assets/fmp/leaf-11.webp',
        './assets/fmp/leaf-12.webp',
        './assets/fmp/leaf-13.webp',
        './assets/fmp/leaf-14.webp',
        './assets/fmp/leaf-15.webp',
        './assets/fmp/leaf-16.webp',
        './assets/fmp/leaf-source.webp',
        './assets/fmp/market-01.webp',
        './assets/fmp/market-02.webp',
        './assets/fmp/market-03.webp',
        './assets/fmp/market-04.webp',
        './assets/fmp/market-05.webp',
        './assets/fmp/market-06.webp',
        './assets/fmp/market-07.webp',
        './assets/fmp/market-08.webp',
        './assets/fmp/market-09.webp',
        './assets/fmp/market-10.webp',
        './assets/fmp/market-11.webp',
        './assets/fmp/market-12.webp',
        './assets/fmp/market-13.webp',
        './assets/fmp/market-14.webp',
        './assets/fmp/market-15.webp',
        './assets/fmp/market-16.webp',
        './assets/fmp/market-source.webp',
        './assets/fmp/noodles-01.webp',
        './assets/fmp/noodles-02.webp',
        './assets/fmp/noodles-03.webp',
        './assets/fmp/noodles-04.webp',
        './assets/fmp/noodles-05.webp',
        './assets/fmp/noodles-06.webp',
        './assets/fmp/noodles-07.webp',
        './assets/fmp/noodles-08.webp',
        './assets/fmp/noodles-09.webp',
        './assets/fmp/noodles-10.webp',
        './assets/fmp/noodles-11.webp',
        './assets/fmp/noodles-12.webp',
        './assets/fmp/noodles-13.webp',
        './assets/fmp/noodles-14.webp',
        './assets/fmp/noodles-15.webp',
        './assets/fmp/noodles-16.webp',
        './assets/fmp/noodles-source.webp',
        './assets/fmp/rice-01.webp',
        './assets/fmp/rice-02.webp',
        './assets/fmp/rice-03.webp',
        './assets/fmp/rice-04.webp',
        './assets/fmp/rice-05.webp',
        './assets/fmp/rice-06.webp',
        './assets/fmp/rice-07.webp',
        './assets/fmp/rice-08.webp',
        './assets/fmp/rice-09.webp',
        './assets/fmp/rice-10.webp',
        './assets/fmp/rice-11.webp',
        './assets/fmp/rice-12.webp',
        './assets/fmp/rice-13.webp',
        './assets/fmp/rice-14.webp',
        './assets/fmp/rice-15.webp',
        './assets/fmp/rice-16.webp',
        './assets/fmp/rice-source.webp',
        './assets/fmp/tacos-01.webp',
        './assets/fmp/tacos-02.webp',
        './assets/fmp/tacos-03.webp',
        './assets/fmp/tacos-04.webp',
        './assets/fmp/tacos-05.webp',
        './assets/fmp/tacos-06.webp',
        './assets/fmp/tacos-07.webp',
        './assets/fmp/tacos-08.webp',
        './assets/fmp/tacos-09.webp',
        './assets/fmp/tacos-10.webp',
        './assets/fmp/tacos-11.webp',
        './assets/fmp/tacos-12.webp',
        './assets/fmp/tacos-13.webp',
        './assets/fmp/tacos-14.webp',
        './assets/fmp/tacos-15.webp',
        './assets/fmp/tacos-16.webp',
        './assets/fmp/tacos-source.webp'
    ],
};

function precacheFetchTimeoutMs(url) {
    const u = String(url || '');
    if (u.includes('/assets/vosk/') || u.endsWith('.tar.gz')) {
        return SW_PACK_FETCH_TIMEOUT_MS;
    }
    return SW_FETCH_TIMEOUT_MS;
}

function precacheUrls(cache, urls, packId) {
    const scope = self.registration && self.registration.scope
        ? self.registration.scope
        : self.location.origin + '/';
    const total = urls.length;
    let done = 0;
    const CONCURRENCY = 10;

    function broadcastProgress(currentUrl) {
        if (!packId) return;
        try {
            self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
                for (const client of clients) {
                    try {
                        client.postMessage({
                            type: 'PACK_PROGRESS',
                            packId,
                            done,
                            total,
                            currentUrl: currentUrl || '',
                        });
                    } catch { /* ignore */ }
                }
            });
        } catch { /* ignore */ }
    }

    function tickProgress(url) {
        done += 1;
        broadcastProgress(url);
    }

    async function precacheOne(url) {
        const absKey = new URL(url, scope).toString();
        const versionedKey = absKey +
            (absKey.includes('?') ? '&' : '?') +
            'v=' + encodeURIComponent(VERSION);
        try {
            const versionedHit = await cache.match(versionedKey, { ignoreVary: true });
            if (versionedHit && versionedHit.ok) {
                tickProgress(url);
                return true;
            }
            const absHit = await cache.match(absKey, { ignoreVary: true });
            if (absHit && absHit.ok) {
                await cache.put(versionedKey, absHit.clone());
                tickProgress(url);
                return true;
            }
        } catch {
            /* ignore cache probe errors */
        }
        const bustUrl = url + (url.includes('?') ? '&' : '?') + '_swv=' + VERSION;
        try {
            const response = await fetchWithTimeout(bustUrl, precacheFetchTimeoutMs(url), { cache: 'no-store' });
            if (!response || response.status !== 200) {
                console.warn('[SW] precache bad status:', url, response && response.status);
                tickProgress(url);
                return false;
            }
            const cloneA = response.clone();
            const cloneB = response.clone();
            await cache.put(absKey, cloneA);
            await cache.put(versionedKey, cloneB);
            tickProgress(url);
            return true;
        } catch (err) {
            console.warn('[SW] precache skipped:', url, err && err.message);
            tickProgress(url);
            return false;
        }
    }

    if (total === 0) return Promise.resolve(true);

    broadcastProgress('');

    const results = [];
    let chain = Promise.resolve();
    for (let i = 0; i < urls.length; i += CONCURRENCY) {
        const batch = urls.slice(i, i + CONCURRENCY);
        chain = chain.then(() =>
            Promise.all(batch.map((url) => precacheOne(url))).then((batchResults) => {
                results.push(...batchResults);
            }),
        );
    }
    return chain.then(() => results.every(Boolean));
}

/** After activate, mirror unversioned /js/ entries under ?v=VERSION for offline cold start. */
function seedVersionedKeysFromPrecache() {
    const scope = self.registration && self.registration.scope
        ? self.registration.scope
        : self.location.origin + '/';
    return caches.open(CACHE_NAME).then(async (cache) => {
        const keys = await cache.keys();
        await Promise.all(
            keys.map(async (req) => {
                try {
                    const url = new URL(req.url);
                    if (url.search) return;
                    const p = url.pathname || '';
                    if (!p.includes('/js/') && !p.endsWith('/MEMDECK.js')) return;
                    const versioned = url.origin + url.pathname +
                        '?v=' + encodeURIComponent(VERSION);
                    if (versioned === req.url) return;
                    const existing = await cache.match(versioned);
                    if (existing) return;
                    const body = await cache.match(req);
                    if (body) await cache.put(versioned, body.clone());
                } catch {
                    /* ignore per-entry */
                }
            }),
        );
    });
}

self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) =>
            precacheUrls(cache, CORE_PRECACHE),
        ),
    );
});

function purgeCachedShellHtml() {
    /* Intentionally empty: deleting index.html on activate broke cold offline PWA start.
     * Fresh HTML when online is handled by network-first navigate + versioned ?v= assets. */
    return Promise.resolve();
}

function shellCacheCandidateUrls(req) {
    const scope = self.registration && self.registration.scope
        ? self.registration.scope
        : self.location.origin + '/';
    const indexUrl = new URL('./index.html', scope).toString();
    const rootUrl = new URL('./', scope).toString();
    const versionedIndex = indexUrl +
        (indexUrl.includes('?') ? '&' : '?') +
        'v=' + encodeURIComponent(VERSION);
    const out = new Set([req && req.url ? req.url : indexUrl, indexUrl, versionedIndex, rootUrl]);
    return Array.from(out);
}

function offlineShellFallbackResponse() {
    return new Response(
        '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Switchblade</title></head><body style="font-family:sans-serif;background:#010101;color:#fff;padding:24px"><h1>Switchblade</h1><p>Os arquivos ainda não estão salvos. Abra o Switchblade com internet e aguarde a confirmação de uso offline antes de ativar o modo avião</p></body></html>',
        {
            status: 503,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
        },
    );
}

async function matchCachedShellHtml(req) {
    const cache = await caches.open(CACHE_NAME);
    const candidates = shellCacheCandidateUrls(req);
    for (const key of candidates) {
        try {
            const hit = await cache.match(key);
            if (hit) return hit;
            const hitIgnore = await cache.match(key, { ignoreSearch: true });
            if (hitIgnore) return hitIgnore;
        } catch {
            /* ignore */
        }
    }
    const relaxed = await offlineCacheFallback(req);
    if (relaxed) return relaxed;
    try {
        const keys = await cache.keys();
        for (const cachedReq of keys) {
            const p = new URL(cachedReq.url).pathname || '';
            if (p.endsWith('/index.html') || p === '/' || p.endsWith('/')) {
                const hit = await cache.match(cachedReq);
                if (hit) return hit;
            }
        }
    } catch {
        /* ignore */
    }
    return null;
}

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames.map((cacheName) => {
                    if (cacheName !== CACHE_NAME && /^switchblade-v[\d-]+-data$/.test(cacheName)) {
                        console.log('Deleting old cache:', cacheName);
                        return caches.delete(cacheName);
                    }
                })
            );
        })
            .then(() => purgeCachedShellHtml())
            .then(() => seedVersionedKeysFromPrecache())
            .then(() => self.clients.claim())
    );
});

self.addEventListener('message', (event) => {
    if (event.data === 'SKIP_WAITING') {
        self.skipWaiting();
    } else if (event.data === 'CLAIM_CLIENTS' || (event.data && event.data.type === 'CLAIM_CLIENTS')) {
        event.waitUntil(self.clients.claim());
    } else if (event.data && event.data.type === 'GET_VERSION') {
        const port = event.ports && event.ports[0];
        if (port) {
            port.postMessage({ version: VERSION, buildId: BUILD_ID });
        }
    } else if (event.data && event.data.type === 'PRECACHE_PACK') {
        const packId = event.data && event.data.packId ? String(event.data.packId) : '';
        const knownPack = !!packId && Object.prototype.hasOwnProperty.call(PACK_ASSETS, packId);
        const urls = knownPack ? PACK_ASSETS[packId] : null;
        if (!knownPack || !Array.isArray(urls)) {
            try {
                event.source && event.source.postMessage({ type: 'PACK_DONE', packId, ok: false, reason: 'unknown-pack' });
            } catch { /* ignore */ }
            return;
        }
        if (urls.length === 0) {
            try {
                event.source && event.source.postMessage({ type: 'PACK_DONE', packId, ok: true, reason: 'no-assets' });
            } catch { /* ignore */ }
            return;
        }
        caches.open(CACHE_NAME).then((cache) => {
            return precacheUrls(cache, urls, packId);
        }).then((allOk) => {
            try {
                event.source && event.source.postMessage({
                    type: 'PACK_DONE',
                    packId,
                    ok: !!allOk,
                    reason: allOk ? undefined : 'precache-incomplete',
                });
            } catch { /* ignore */ }
        }).catch((e) => {
            try {
                event.source && event.source.postMessage({ type: 'PACK_DONE', packId, ok: false, reason: e && e.message ? e.message : String(e) });
            } catch { /* ignore */ }
        });
    } else if (event.data && event.data.type === 'FORCE_UPDATE') {
        // Force clear all caches and skip waiting
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames.map((cacheName) => caches.delete(cacheName))
            );
        }).then(() => {
            self.skipWaiting();
        });
    }
});

/**
 * Fetch strategy:
 * - NETWORK-FIRST for navigation requests, index.html, manifest.json, instructions.html,
 *   and version-carrier files (constants.js). These files contain the visible version
 *   label and PWA metadata; serving them stale from cache is what made updates "stick"
 *   on installed phones. We race a 3s timeout against the network and fall back to
 *   the cached copy so offline still works.
 * - CACHE-FIRST for everything else (assets, JS bundles, images). These are versioned
 *   via ?v=APP_VERSION_LABEL query strings in index.html, so a fresh HTML automatically
 *   produces fresh asset URLs that miss the cache and fetch from network.
 */
function cacheFirst(req) {
    return matchCachedWithVersionFallback(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((response) => {
            if (response && response.status === 200) {
                const responseClone = response.clone();
                caches.open(CACHE_NAME).then((cache) => {
                    cache.put(req, responseClone);
                });
            }
            return response;
        });
    });
}

function requestWithoutSearch(req) {
    try {
        const url = new URL(req.url);
        if (!url.search) return null;
        if (url.origin !== self.location.origin) return null;
        return url.origin + url.pathname;
    } catch {
        return null;
    }
}

/** APP_MAIN_SIBLING_SUFFIXES:BEGIN — auto-sync via node scripts/check-module-delivery.mjs --fix-sw */
const APP_MAIN_SIBLING_SUFFIXES = [
    '/MEMDECK.js',
    '/js/app-main.js',
    '/js/bootstrap/app-main-loader.js',
    '/js/camera/split-photo-grid.js',
    '/js/config/addon-purchase-urls.js',
    '/js/config/constants.js',
    '/js/config/movie-poster-themes.js',
    '/js/config/sport-composite-themes.js',
    '/js/config/tilt-nav-constants.js',
    '/js/core/grid-tap-contract.js',
    '/js/core/runtime-helpers.js',
    '/js/dev-gated-registry.js',
    '/js/dev-mode.js',
    '/js/fmp/fmp-lazy.js',
    '/js/help/mode-instructions.js',
    '/js/licensing/entitlement-access.js',
    '/js/licensing/feature-keys.js',
    '/js/modes/mode-controller.js',
    '/js/peek/emoji-official-names.js',
    '/js/peek/peek-quinta-source.js',
    '/js/persistence/booktest-books.js',
    '/js/persistence/camera-pack.js',
    '/js/persistence/keys.js',
    '/js/persistence/storage.js',
    '/js/persistence/user-photos.js',
    '/js/themes/data/animals.js',
    '/js/themes/data/camera.js',
    '/js/themes/data/cards.js',
    '/js/themes/data/cars.js',
    '/js/themes/data/casino.js',
    '/js/themes/data/celebs.js',
    '/js/themes/data/chess.js',
    '/js/themes/data/cities.js',
    '/js/themes/data/colors.js',
    '/js/themes/data/dead-or-alive.js',
    '/js/themes/data/emojis.js',
    '/js/themes/data/esp.js',
    '/js/themes/data/fastfood.js',
    '/js/themes/data/fish.js',
    '/js/themes/data/flags.js',
    '/js/themes/data/fmp.js',
    '/js/themes/data/football-nations.js',
    '/js/themes/data/fruitandveg.js',
    '/js/themes/data/games.js',
    '/js/themes/data/gestures.js',
    '/js/themes/data/instruments.js',
    '/js/themes/data/jngl.js',
    '/js/themes/data/landmarks.js',
    '/js/themes/data/lgbt-history-details.js',
    '/js/themes/data/lgbt-history.js',
    '/js/themes/data/military-terrain.js',
    '/js/themes/data/minecraft.js',
    '/js/themes/data/mlb.js',
    '/js/themes/data/movies-action-details.js',
    '/js/themes/data/movies-action.js',
    '/js/themes/data/movies-comedy-details.js',
    '/js/themes/data/movies-comedy.js',
    '/js/themes/data/movies-details.js',
    '/js/themes/data/movies-drama-details.js',
    '/js/themes/data/movies-drama.js',
    '/js/themes/data/movies-family-details.js',
    '/js/themes/data/movies-family.js',
    '/js/themes/data/movies-fantasy-details.js',
    '/js/themes/data/movies-fantasy.js',
    '/js/themes/data/movies-horror-details.js',
    '/js/themes/data/movies-horror.js',
    '/js/themes/data/movies-romance-details.js',
    '/js/themes/data/movies-romance.js',
    '/js/themes/data/movies-scifi-details.js',
    '/js/themes/data/movies-scifi.js',
    '/js/themes/data/movies-thriller-details.js',
    '/js/themes/data/movies-thriller.js',
    '/js/themes/data/movies.js',
    '/js/themes/data/names.js',
    '/js/themes/data/nba.js',
    '/js/themes/data/nfl.js',
    '/js/themes/data/nhl.js',
    '/js/themes/data/nl-details.js',
    '/js/themes/data/nl.js',
    '/js/themes/data/numbers.js',
    '/js/themes/data/origami.js',
    '/js/themes/data/pirates.js',
    '/js/themes/data/premier.js',
    '/js/themes/data/rugby-league.js',
    '/js/themes/data/rugby-union.js',
    '/js/themes/data/runes.js',
    '/js/themes/data/science.js',
    '/js/themes/data/shapes.js',
    '/js/themes/data/starsigns.js',
    '/js/themes/data/tactical.js',
    '/js/themes/data/tools.js',
    '/js/themes/data/urban-shaman.js',
    '/js/themes/data/user-photos.js',
    '/js/themes/data/user1.js',
    '/js/themes/data/user2.js',
    '/js/themes/data/user3.js',
    '/js/themes/data/wedding-goth.js',
    '/js/themes/data/wedding-indian.js',
    '/js/themes/data/wedding-lux.js',
    '/js/themes/data/wedding-rustique.js',
    '/js/themes/theme-registry.js',
    '/js/tilt-nav.js',
    '/js/ui/bindings.js',
    '/js/voxel/voxel-lazy.js',
];
/** APP_MAIN_SIBLING_SUFFIXES:END */

function isAppMainSiblingPath(pathname) {
    const p = String(pathname || "");
    if (p.includes("/js/voxel/")) return true;
    if (p.includes("/js/fmp/")) return true;
    return APP_MAIN_SIBLING_SUFFIXES.some((suffix) => p.endsWith(suffix));
}

function shouldRelaxSiblingCacheFallback() {
    try {
        if (self.navigator && self.navigator.onLine === false) return true;
    } catch {
        /* ignore */
    }
    return false;
}

function fetchWithTimeout(input, timeoutMs, init) {
    const ms = typeof timeoutMs === 'number' && timeoutMs > 0 ? timeoutMs : SW_FETCH_TIMEOUT_MS;
    return new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            reject(new Error('fetch timeout'));
        }, ms);
        fetch(input, init)
            .then((response) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                resolve(response);
            })
            .catch((err) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                reject(err);
            });
    });
}

function isStaleJsGuardPath(pathname) {
    const p = String(pathname || '');
    return isAppMainSiblingPath(p) || isCriticalBootScript(p);
}

function exactCacheMatch(req) {
    return caches.open(CACHE_NAME).then((cache) => cache.match(req, { ignoreVary: true }));
}

/** Network-first for /js/ when online; exact current-cache fallback only. */
function deliverCachedJs(req) {
    // Only immutable, explicitly version-pinned modules may use the warm cache.
    // New-release and unversioned requests retain the previous network policy.
    const u = new URL(req.url);
    if (u.search === '?v=' + encodeURIComponent(VERSION)) {
        return exactCacheMatch(req).then(hit => hit || fetchAndCacheJs(req));
    }
    return fetchAndCacheJs(req);
}
function fetchAndCacheJs(req) {
    if (shouldRelaxSiblingCacheFallback()) {
        return offlineCacheFallback(req).then((cached) => cached || offlineJsMissingResponse());
    }
    return fetchWithTimeout(req, SW_FETCH_TIMEOUT_MS, { cache: 'no-store' })
        .then((response) => {
            if (response && response.status === 200) {
                const clone = response.clone();
                caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
                return response;
            }
            return exactCacheMatch(req).then((cached) => cached || response || offlineJsMissingResponse());
        })
        .catch(() => {
            let pathname = '';
            try {
                pathname = new URL(req.url).pathname || '';
            } catch {
                /* ignore */
            }
            if (isStaleJsGuardPath(pathname)) {
                return exactCacheMatch(req).then((cached) => cached || offlineJsMissingResponse());
            }
            return offlineCacheFallback(req).then((cached) => cached || offlineJsMissingResponse());
        });
}

/**
 * @param {Request} req
 * @param {{ relaxSiblingGuard?: boolean }} [options]
 */
function matchCachedWithVersionFallback(req, options) {
    const relaxSiblingGuard = !!(options && options.relaxSiblingGuard) ||
        shouldRelaxSiblingCacheFallback();
    return caches.open(CACHE_NAME).then(async (cache) => {
        // ignoreVary: server sends "Vary: User-Agent" on some static assets (e.g. model
        // tarballs); strict Vary matching (iOS/WebKit) would miss the stored copy offline.
        let hit = await cache.match(req, { ignoreVary: true });
        if (hit) return hit;
        let pathname = '';
        try {
            pathname = new URL(req.url).pathname || '';
        } catch {
            /* ignore */
        }
        if (!relaxSiblingGuard && isStaleJsGuardPath(pathname)) {
            return null;
        }
        try {
            hit = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
            if (hit) return hit;
        } catch {
            /* ignore */
        }
        const noSearchUrl = requestWithoutSearch(req);
        if (noSearchUrl) {
            hit = await cache.match(noSearchUrl);
            if (hit) return hit;
        }
        if (!relaxSiblingGuard) {
            if (isAppMainSiblingPath(pathname)) {
                return null;
            }
        }
        try {
            const pathname = new URL(req.url).pathname || '';
            const keys = await cache.keys();
            for (const cachedReq of keys) {
                try {
                    if (new URL(cachedReq.url).pathname === pathname) {
                        hit = await cache.match(cachedReq);
                        if (hit) return hit;
                    }
                } catch {
                    /* ignore */
                }
            }
        } catch {
            /* ignore */
        }
        return caches.match(req).then((globalHit) => {
            if (globalHit) return globalHit;
            if (!noSearchUrl) return null;
            return caches.match(noSearchUrl);
        });
    });
}

function offlineCacheFallback(req) {
    return matchCachedWithVersionFallback(req, { relaxSiblingGuard: true });
}

function networkFirst(req, timeoutMs) {
    return new Promise((resolve) => {
        let settled = false;
        let timer = null;
        const settle = (response) => {
            if (settled) return;
            settled = true;
            resolve(response);
        };

        const useTimeout = typeof timeoutMs === 'number' && timeoutMs > 0;
        if (useTimeout) {
            timer = setTimeout(() => {
                matchCachedWithVersionFallback(req).then((cached) => {
                    settle(cached || null);
                }).catch(() => {
                    settle(null);
                });
            }, timeoutMs);
        }

        fetch(req).then((response) => {
            if (timer) clearTimeout(timer);
            if (response && response.status === 200) {
                const responseClone = response.clone();
                caches.open(CACHE_NAME).then((cache) => {
                    cache.put(req, responseClone);
                });
            }
            settle(response);
        }).catch(() => {
            if (timer) clearTimeout(timer);
            offlineCacheFallback(req).then((cached) => {
                settle(cached || new Response("Recurso indisponível offline", { status: 404 }));
            });
        });
    });
}

function isVersionCarrier(url) {
    const p = url.pathname || '';
    if (p === '/' || p.endsWith('/')) return true;
    if (p.endsWith('/index.html')) return true;
    if (p.endsWith('/manifest.json')) return true;
    if (p.endsWith('/instructions.html')) return true;
    // Mission-critical update policy:
    // serve all app JS via network-first so newly shipped themes/modes/features become visible
    // right after update, while still falling back to cache when offline.
    if (p.includes('/js/')) return true;
    return false;
}

/** Never serve stale cached HTML/404 for these — breaks dynamic import on desktop Chrome. */
function isCriticalBootScript(pathname) {
    const p = String(pathname || '');
    if (/\/js\/bootstrap\//i.test(p)) return true;
    if (/\/js\/pwa\//i.test(p)) return true;
    if (/\/js\/auth\//i.test(p)) return true;
    if (/\/js\/persistence\//i.test(p)) return true;
    if (/\/js\/licensing\/feature-keys\.js$/i.test(p)) return true;
    if (/\/js\/dev-mode\.js$/i.test(p)) return true;
    return (
        /\/app-entry\.js$/i.test(p) ||
        /\/auth-gate\.js$/i.test(p) ||
        isAppMainSiblingPath(p)
    );
}

/** Timed network-first; fall back to exact cached ?v= copy when offline or slow network. */
function criticalBootNetworkFirst(req) {
    return deliverCachedJs(req);
}

function offlineJsMissingResponse() {
    return new Response('// offline', {
        status: 503,
        headers: { 'Content-Type': 'application/javascript' },
    });
}

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') {
        return;
    }

    let url;
    try {
        url = new URL(req.url);
    } catch (e) {
        return;
    }

    if (url.pathname.endsWith('/version.json')) {
        event.respondWith(fetch(req, { cache: 'no-store' }));
        return;
    }
    const offlineClient = shouldRelaxSiblingCacheFallback();

    if (url.pathname.includes('/js/') || url.pathname.endsWith('/MEMDECK.js')) {
        event.respondWith(deliverCachedJs(req));
        return;
    }

    if (isCriticalBootScript(url.pathname)) {
        if (offlineClient) {
            event.respondWith(
                offlineCacheFallback(req).then(
                    (cached) => cached || offlineJsMissingResponse(),
                ),
            );
            return;
        }
        event.respondWith(criticalBootNetworkFirst(req));
        return;
    }

    if (req.mode === 'navigate') {
        const serveShell = () => matchCachedShellHtml(req);
        if (offlineClient) {
            event.respondWith(
                serveShell().then(
                    (cached) => cached || offlineShellFallbackResponse(),
                ),
            );
            return;
        }
        const networkShell = () =>
            fetchWithTimeout(req, SW_FETCH_TIMEOUT_MS, { cache: 'no-store' })
                .then(async (response) => {
                    if (response && response.status === 200) {
                        try {
                            const scope = self.registration && self.registration.scope
                                ? self.registration.scope
                                : self.location.origin + '/';
                            const indexUrl = new URL('./index.html', scope).toString();
                            const cache = await caches.open(CACHE_NAME);
                            const writes = [cache.put(indexUrl, response.clone())];
                            if (req.url !== indexUrl) writes.push(cache.put(req.url, response.clone()));
                            await Promise.all(writes);
                        } catch (_) { /* caching must not block a successful network response */ }
                    }
                    return response;
                })
                .catch(() =>
                    serveShell().then(
                        (cached) => cached || offlineShellFallbackResponse(),
                    ),
                );
        // Only use the shell belonging to this worker's own release. Explicit
        // newer version URLs still fetch from network, and version.json is never cached.
        const scope = new URL(self.registration.scope);
        const requested = url.searchParams.get('v');
        const isAppShell = url.origin === scope.origin &&
            (url.pathname === scope.pathname || url.pathname === new URL('index.html', scope).pathname);
        const isOlderStartUrl = !url.searchParams.has('t') &&
            /^\d+\.\d+\.\d+$/.test(requested || '') &&
            requested.split('.').map(Number).some((n, i, parts) =>
                parts.slice(0, i).every((p, j) => p === Number(VERSION.split('.')[j])) &&
                n < Number(VERSION.split('.')[i]));
        if (isAppShell && (!requested || requested === VERSION || isOlderStartUrl)) {
            event.respondWith((async () => {
                try {
                    const cache = await caches.open(CACHE_NAME);
                    const hit = await cache.match(new URL('index.html', scope).href, { ignoreVary: true });
                    if (hit && (await hit.clone().text()).includes('const __SB_BOOT_V = "' + VERSION + '"')) return hit;
                } catch (_) { /* normal network path */ }
                return networkShell();
            })());
        } else {
            event.respondWith(networkShell());
        }
        return;
    }

    if (isVersionCarrier(url)) {
        if (offlineClient) {
            event.respondWith(
                offlineCacheFallback(req).then(
                    (cached) =>
                        cached ||
                        new Response("Recurso indisponível offline", { status: 404 }),
                ),
            );
            return;
        }
        event.respondWith(
            networkFirst(req, SW_FETCH_TIMEOUT_MS).then((response) => {
                if (response) return response;
                return new Response("Recurso indisponível offline", { status: 404 });
            }),
        );
        return;
    }

    event.respondWith(
        cacheFirst(req).catch(() => {
            if (req.mode === 'navigate') {
                return caches.match(new URL('./index.html', self.registration.scope).toString());
            }
            return caches.match(req).then((r) => r || new Response("Recurso indisponível offline", { status: 404 }));
        })
    );
});
