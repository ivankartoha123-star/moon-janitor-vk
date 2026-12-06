/*!
 * Moon Janitor — tiny DOM localization layer (RU / EN).
 *
 * Language priority: ?lang= → saved choice (localStorage) → Portal.locale
 * (only after Portal.init()) → navigator.language. Russian stays the source
 * language of the game, so switching back to RU restores the original text.
 *
 * Every translated text node is remembered in a Map (a text node cannot carry
 * a data-* attribute), and every translated attribute is mirrored into
 * data-i18n-ru-<attr> so the original attribute value is always recoverable.
 */
(function (global) {
  'use strict';

  var LANG_KEY = 'moon-janitor-lang';
  var CYRILLIC = /[А-Яа-яЁё]/;
  var ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];
  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, CODE: 1, PRE: 1 };
  var observer = null;
  var locale = 'ru';
  var applied = false;
  var textOriginals = new Map();
  var attrOriginals = new Map();
  var MAX_ORIGINALS = 6000;

  var META = {
    ru: {
      title: 'Moon Janitor — Лунный уборщик v3.1.1',
      description: 'Moon Janitor — игра про очистку лунных и космических зон. Собирайте пыль, ищите клады, открывайте скины, ежедневные награды и звёздный престиж.'
    },
    en: {
      title: 'Moon Janitor v3.1.1 — Cosmic Cleaning Game',
      description: 'Moon Janitor is a cosmic cleaning game. Sweep moondust, find hidden treasures, unlock robot skins and brushes, collect daily rewards, and prestige among the stars.'
    }
  };

  var DICT = {
    /* ---------- menu / HUD ---------- */
    'Лунный': 'Moon',
    'Уборщик': 'Janitor',
    'Лунный уборщик': 'Moon Janitor',
    'Лунный Уборщик': 'Moon Janitor',
    'Классическая Луна, космическая экспедиция или гравитационный коллапс. Собирайте пыль, находите клады и превращайте каждый забег в звёздную пыль.': 'Classic Moon, space expedition, or gravitational collapse. Collect dust, find treasures, and turn every run into stardust.',
    'Играть': 'Play',
    'Выбрать режим': 'Choose mode',
    'Классика': 'Classic',
    'Магазин': 'Shop',
    'Скины, кисти и обстановка': 'Skins, brushes & scenery',
    '14 скинов': '14 skins',
    'Ежедневный бонус': 'Daily bonus',
    'День 1 · доступно': 'Day 1 · available',
    'Престиж': 'Prestige',
    'Ранг 0 · 0 звёздной пыли': 'Rank 0 · 0 stardust',
    'Достижения': 'Achievements',
    'Награда': 'Reward',
    'за рекламу': 'for an ad',
    'Настройки': 'Settings',
    'Об игре': 'About',
    'Апгрейдер': 'Upgrader',
    'Пыль, звёздная пыль или 2 косметики → предмет выше': 'Dust, stardust, or 2 cosmetics → one tier higher',
    'Новая экспедиция': 'New expedition',
    'Новый забег': 'New run',
    'Новый коллапс': 'New collapse',
    'Зона 1': 'Zone 1',
    'Очищено': 'Cleaned',
    'Лунная пыль': 'Moondust',
    '×2 доход · 05:00': '×2 income · 05:00',
    '◉ гравитация': '◉ gravity',
    'Пауза': 'Pause',
    'Сброс': 'Reset',
    'Зажми и проведи по пыли': 'Hold and drag across the dust',
    'ЛКМ / палец': 'LMB / finger',
    'Орбитальный ангар': 'Orbital hangar',
    'Снаряжение для лунной уборки. 25 уровней на каждый модуль — выбирайте, во что вкладывать пыль.': 'Equipment for lunar cleaning. 25 levels per module — choose where to invest your dust.',
    'Снаряжение для уборки. 25 уровней на каждый модуль — выбирайте, во что вкладывать пыль.': 'Equipment for lunar cleaning. 25 levels per module — choose where to invest your dust.',
    'В контейнере': 'In container',
    'Получить случайный предмет за рекламу': 'Get a random item for watching an ad',
    'Третья реклама подряд открывает Божественный скин · 30 секунд кулдаун': 'Three ads in a row unlock a Divine skin · 30-second cooldown',
    'Улучшения': 'Upgrades',
    'Скины робота': 'Robot skins',
    'Инструменты': 'Tools',
    'Обстановка': 'Scenery',
    'Ранг': 'Rank',
    'Бонус дохода': 'Income bonus',
    'звёздной пыли': 'stardust',
    'Скины покупаются за звёздную пыль и сохраняются навсегда. Выбранный корпус сразу появляется на роботе, а его редкость даёт пассивный бонус. Божественные скины усиливают все характеристики на 25%.': 'Skins are bought with stardust and saved forever. The selected chassis appears on the robot immediately, and its rarity grants a passive bonus. Divine skins boost all stats by 25%.',
    'Кисти меняют только внешний вид курсора и следа очистки. Никаких баффов — чистый стиль. Покупаются за звёздную пыль и сохраняются навсегда.': 'Brushes only change the look of your cursor and cleaning trail. No buffs — pure style. Bought with stardust and saved forever.',
    'Обстановка меняет фон главного меню. Любой фон можно открыть за звёздную пыль или за просмотр рекламы.': 'Scenery changes the main menu background. Any background can be unlocked with stardust or by watching an ad.',
    'Автосохранение включено · скины, кисти и фоны сохраняются': 'Autosave on · skins, brushes, and scenery are saved',

    /* ---------- dialogs ---------- */
    'Начать заново?': 'Start over?',
    'Очищенная поверхность, накопленная пыль, зона и все улучшения забега будут стёрты. Звёздная пыль, престиж, скины, кисти, фоны, тема, ежедневный бонус и достижения сохранятся.': 'The cleaned surface, accumulated dust, zone, and all run upgrades will be erased. Stardust, prestige, skins, brushes, scenery, theme, daily bonus, and achievements will be kept.',
    'Оставить прогресс': 'Keep progress',
    'Сбросить забег': 'Reset run',
    'Сектор зачищен · Зона': 'Sector cleared · Zone',
    'Зона очищена!': 'Zone cleaned!',
    'Лунная пыль собрана. Впереди — новый участок, более плотная пыль и ещё более щедрые находки.': 'Moondust collected. Ahead lies a new sector with denser dust and richer finds.',
    'Добыто пыли': 'Dust collected',
    'Найдено кладов': 'Treasures found',
    'Перейти на следующий уровень': 'Go to next level',
    'Следующая зона: больше пыли, выше награда.': 'Next zone: more dust, bigger rewards.',
    'Пауза ·': 'Pause ·',
    'Уборка приостановлена': 'Cleaning paused',
    'Можно перевести дыхание. Пыль, робот и таймеры ждут вашего возвращения.': 'Take a breath. The dust, robot, and timers are waiting for you.',
    'Продолжить': 'Continue',
    'Выйти в главное меню': 'Exit to main menu',

    /* ---------- settings ---------- */
    'Аудиосистема': 'Audio',
    'Звуки': 'Sound',
    'Тихо': 'Quiet',
    'Громко': 'Loud',
    'Музыка': 'Music',
    'Эмбиент': 'Ambient',
    'Музыкальный трек': 'Music track',
    'Орбита': 'Orbit',
    'Туманность': 'Nebula',
    'Глубокий космос': 'Deep space',
    'Цветовая тема': 'Color theme',
    'Марс': 'Mars',
    'Токсик': 'Toxic',
    'Язык / Language': 'Language',
    'Язык интерфейса': 'Interface language',
    'Выбор языка интерфейса': 'Interface language selection',
    'Язык': 'Language',
    'язык': 'language',
    'Русский': 'Russian',
    'Английский': 'English',
    'Переключить язык': 'Switch language',
    'Гости меню': 'Menu guests',
    'Пасхалки': 'Easter eggs',
    'Показывать Рика и Морти': 'Show Rick and Morty',
    'Диорама в главном меню': 'Main menu diorama',
    'Звук включён': 'Sound on',
    'Звук выключен': 'Sound off',
    'Все эффекты синтезируются в браузере': 'All effects are synthesized in your browser',
    'Нажмите, чтобы вернуть все эффекты': 'Tap to bring all effects back',
    'Громкость сохраняется отдельно от игрового прогресса и применяется сразу.': 'Volume is saved separately from game progress and applies instantly.',
    'Portal SDK: локальный режим': 'Portal SDK: local mode',

    /* ---------- about ---------- */
    'Экспедиция «Moon Janitor»': 'Moon Janitor Expedition',
    'Луна, четыре экспедиционных мира и горизонт событий покрыты плотным слоем пыли, а под ней спрятаны клады. Очищайте сектор за сектором, находите артефакты, открывайте скины, кисти и меняйте обстановку меню.': 'The Moon, four expedition worlds, and the event horizon are covered in a thick layer of dust, hiding treasures beneath. Clean sector by sector, find artifacts, unlock skins and brushes, and change the menu scenery.',
    'Управление': 'Controls',
    'Зажать и провести мышью или пальцем': 'Hold and drag with mouse or finger',
    'Режимы': 'Modes',
    'Классика, Космическая Экспедиция или Коллапс': 'Classic, Space Expedition, or Collapse',
    'Цель': 'Goal',
    'Очистить зону и перейти дальше': 'Clean the zone and move on',
    'Навсегда': 'Permanent',
    'Престиж, звёздная пыль, скины, фоны, кисти, темы, бонусы': 'Prestige, stardust, skins, backgrounds, brushes, themes, bonuses',
    '7 улучшений · 25 уровней · 14 скинов · 4 кисти · 7 фонов · 6 редкостей · 20 достижений · 3 режима · 3 музыкальных трека · рулетка и круговой апгрейдер · Portal SDK': '7 upgrades · 25 levels · 14 skins · 4 brushes · 7 backgrounds · 6 rarities · 20 achievements · 3 modes · 3 music tracks · roulette and circular upgrader · Portal SDK',
    'Версия 3.1.1 · Canvas 2D · Web Audio API · Portal SDK · без внешних библиотек': 'Version 3.1.1 · Canvas 2D · Web Audio API · Portal SDK · no external libraries',
    'Понятно': 'Got it',

    /* ---------- prestige ---------- */
    'Постоянный прогресс': 'Permanent progress',
    'Обменяйте текущий забег на звёздную пыль. Она открывает бонусы, которые остаются навсегда.': 'Trade your current run for stardust. It unlocks bonuses that last forever.',
    'Звёздная пыль': 'Stardust',
    'Ранг престижа': 'Prestige rank',
    'Бонус дохода': 'Income bonus',
    'Заработано за забег': 'Earned this run',
    'Зона': 'Zone',
    '· улучшения сбросятся': '· upgrades will reset',
    'Можно получить': 'You can earn',
    'Ранг даст ещё +10% к доходу': 'Rank grants another +10% income',
    'Совершить престиж': 'Prestige',
    'Звёздный магазин': 'Stardust shop',
    'Постоянные бонусы': 'Permanent bonuses',
    'Покупаются за ✦': 'Bought with ✦',
    'Начать престиж?': 'Start prestige?',
    'Пыль, карта, зона и все улучшения текущего забега будут сброшены. Вы получите': 'Dust, map, zone, and all current run upgrades will be reset. You will receive',
    'и новый ранг. Постоянные бонусы останутся.': 'and a new rank. Permanent bonuses remain.',
    'Вернуться': 'Back',
    'Получить звёзды': 'Claim stars',

    /* ---------- modes ---------- */
    'Выбор маршрута': 'Choose route',
    'Куда летим?': 'Where to?',
    'Классика — бесконечная Луна. Экспедиция — новые планеты каждые 5 зон. Коллапс — чёрная дыра, которая тянет пыль, камни и ваш курсор.': 'Classic — endless Moon. Expedition — a new planet every 5 zones. Collapse — a black hole pulling dust, rocks, and your cursor.',
    'Бесконечный режим': 'Endless mode',
    'Только Луна. Знакомые кратеры, ровный прогресс и бесконечные зоны.': 'Just the Moon. Familiar craters, steady progress, and endless zones.',
    'Кампания · 4 мира': 'Campaign · 4 worlds',
    'Космическая Экспедиция': 'Space Expedition',
    'Марс, Европа, Венера и Планета Икс. Каждые 5 зон — новая планета и новая пыль.': 'Mars, Europa, Venus, and Planet X. Every 5 zones brings a new planet and new dust.',
    'Выживание · гравитация': 'Survival · gravity',
    'Гравитационный коллапс': 'Gravitational Collapse',
    'В центре карты — чёрная дыра. Она притягивает пыль, камни и курсор. Удерживайте палец и очистите карту, пока притяжение не усилилось.': 'A black hole sits at the center. It pulls dust, rocks, and your cursor. Hold and clean the map before gravity intensifies.',
    'Текущий режим: Классика': 'Current mode: Classic',
    'Сменить режим?': 'Change mode?',
    'Текущий забег начнётся заново: пыль, карта, зона и улучшения сбросятся.': 'The current run will restart: dust, map, zone, and upgrades will reset.',
    'Престиж, звёздная пыль, скины, кисти, фоны, тема, ежедневный бонус и достижения сохранятся.': 'Prestige, stardust, skins, brushes, scenery, theme, daily bonus, and achievements will be kept.',
    'Остаться': 'Stay',
    'Сменить режим': 'Change mode',

    /* ---------- daily / achievements ---------- */
    'Неделя на орбите': 'Week in orbit',
    'Заходите каждый день: награды растут от пыли до звёздной валюты и скинов. Пропуск дня начинает неделю заново.': 'Come back every day: rewards grow from dust to stardust and skins. Skipping a day restarts the week.',
    'День 1 доступен': 'Day 1 available',
    '500 пыли': '500 dust',
    'Стартовая порция реголита.': 'A starter portion of regolith.',
    'Забрать награду': 'Claim reward',
    'Награда выдаётся один раз в день по местному времени. Серия не сгорает при престиже или смене режима.': 'The reward is granted once a day by local time. The streak is not lost on prestige or mode change.',
    'Личный архив': 'Personal archive',
    'Открываются навсегда. Счётчики не сбрасываются ни престижем, ни новым забегом.': 'Unlocked forever. Counters are not reset by prestige or a new run.',
    '0 из 8': '0 of 8',

    /* ---------- ad reward ---------- */
    'Бонус за просмотр': 'Watch bonus',
    'Награда за рекламу': 'Ad reward',
    'Выберите один бонус. Повторная награда — через 30 секунд.': 'Choose one bonus. The next reward is available in 30 seconds.',
    'Локальный режим: награда выдаётся сразу.': 'Local mode: reward granted instantly.',
    'Реклама готова': 'Ad ready',
    '5 минут': '5 minutes',
    'Двойной доход': 'Double income',
    'Вся пыль и клады приносят в 2 раза больше. Таймер идёт и в меню.': 'All dust and treasures give twice as much. The timer runs in the menu too.',
    'Выбрать': 'Choose',
    'Мгновенно': 'Instant',
    'Мега-щётка': 'Mega brush',
    'Очищает 100% текущей карты, ломает камни и собирает все клады.': 'Cleans 100% of the current map, breaks rocks, and collects all treasures.',
    'Рулетка': 'Roulette',
    'Сундук удачи': 'Lucky chest',
    'Пыль, джекпот или косметика любой редкости. Лента крутится и останавливается на награде.': 'Dust, jackpot, or cosmetics of any rarity. The reel spins and stops on your reward.',
    'Гарантированно': 'Guaranteed',
    'Осколок звезды': 'Star shard',
    '10 звёздной пыли без случайности — на любую покупку в магазине.': '10 stardust with no randomness — for any shop purchase.',
    'Шансы выпадения': 'Drop rates',
    'Сундук удачи открывается сразу после рекламы. Лента замедляется и останавливается на выпавшем предмете.': 'The Lucky Chest opens right after the ad. The reel slows and stops on the item you won.',
    '1 000–10 000 пыли': '1,000–10,000 dust',
    '30 000 пыли · джекпот': '30,000 dust · jackpot',
    '10–15 звёздной пыли · джекпот': '10–15 stardust · jackpot',
    'Косметика · скин или фон': 'Cosmetic · skin or background',
    'Божественный скин · отдельный шанс': 'Divine skin · separate chance',
    '1% на Божественный скин проверяется до основного броска сундука. Обычную косметику можно получить бесплатно за рекламу, а три просмотра подряд гарантируют Божественный сундук. Дубликаты не выпадают: сначала открываются недостающие предметы.': 'The 1% Divine skin chance is checked before the main chest roll. Regular cosmetics can be earned for free by watching ads, and three ad views in a row guarantee a Divine chest. No duplicates: missing items are unlocked first.',

    /* ---------- upgrader ---------- */
    'Лаборатория риска': 'Risk lab',
    'Круговое колесо: вложите пыль, звёздную пыль или две косметики. Успех — 50%, неудача забирает вложенное. «Максимальный апгрейд» подставляет всё доступное.': 'Circular wheel: stake dust, stardust, or two cosmetics. Success chance is 50%; failure consumes the stake. “Max upgrade” fills in everything available.',
    'Пыль': 'Dust',
    'Косметика': 'Cosmetics',
    'Апгрейдер не трогает престиж и предметы, которые вы не вложили. Шанс успеха фиксирован — 50%. Божественный ранг здесь недоступен: его даёт сундук или третья реклама подряд.': 'The upgrader never touches prestige or items you did not stake. Success chance is fixed at 50%. Divine rank is not available here: it comes from the chest or three ads in a row.',
    'Рулетка наград': 'Reward roulette',
    'Реклама просмотрена. Крутим ленту…': 'Ad watched. Spinning the reel…',
    'Забрать': 'Claim',
    'Готово': 'Done',
    'Продолжайте уборку.': 'Keep cleaning.',
    'Первый запуск · шаг 1': 'First launch · step 1',
    'Зажми и води мышкой': 'Hold and drag',
    'Очищайте лунную пыль. Робот-помощник тоже работает — улучшайте его в магазине.': 'Clean the moondust. Your helper robot works too — upgrade it in the shop.',
    'Очищайте лунную пыль: зажмите кнопку мыши или палец и проведите по поверхности. Робот-помощник работает сам.': 'Clean the moondust: hold the mouse button or touch the screen and drag across the surface. Your helper robot works on its own.',
    'Лунная поверхность. Зажмите и проведите по пыли, чтобы очистить участок.': 'Lunar surface. Hold and drag across the dust to clean the sector.',
    'Показываем рекламу…': 'Showing ad…',
    'Третья реклама подряд: гарантированный Божественный сундук': 'Third ad in a row: guaranteed Divine chest',
    'Третья реклама подряд · гарантированный Божественный сундук': 'Third ad in a row · guaranteed Divine chest',
    'В этой зоне есть твёрдые камни. Купите кирку, чтобы их расколоть.': 'This zone has hard rocks. Buy a pickaxe to split them.',
    'Откройте «Скины робота», чтобы надеть его.': 'Open Robot skins to equip it.',
    ' Откройте «Скины робота», чтобы надеть его.': ' Open Robot skins to equip it.',
    'Белая броня ударного отряда.': 'White assault-squad armor.',
    'Реклама Yandex Games: награда после просмотра.': 'Platform ad: reward after watching.',
    ' млн': 'M',
    ' тыс.': 'K',
    'Пропустить': 'Skip',
    'Дальше': 'Next',
    'Открой магазин': 'Open the shop',
    'В магазине — улучшения щётки, контейнера и робота. Откройте вкладку улучшений, чтобы уборка стала быстрее.': 'The shop has brush, container, and robot upgrades. Open the upgrades tab to clean faster.',
    'Открыть магазин': 'Open shop',
    'Купи улучшение': 'Buy an upgrade',
    'Купите первое улучшение за лунную пыль. Если пыли мало — закройте магазин и почистите ещё немного.': 'Buy your first upgrade with moondust. If you are short, close the shop and clean a little more.',

    /* ---------- rarities / buffs ---------- */
    'Обычный': 'Common',
    'Необычный': 'Uncommon',
    'Редкий': 'Rare',
    'Эпический': 'Epic',
    'Легендарный': 'Legendary',
    'Божественный': 'Divine',
    'Без бонуса': 'No bonus',
    '+5% к доходу пыли': '+5% dust income',
    '+10% к радиусу очистки': '+10% cleaning radius',
    '+15% к скорости робота': '+15% robot speed',
    '+20% к шансу звёздной пыли': '+20% stardust chance',
    '+25% ко всем характеристикам': '+25% to all stats',

    /* ---------- skins ---------- */
    'Серийный дрон': 'Standard Drone',
    'Базовый корпус станции. Чистый металл и голубой визор.': 'Standard station chassis. Clean metal and a blue visor.',
    'Астро-Дроид': 'Astro Droid',
    'Бело-синяя броня исследователя дальних орбит.': 'White-and-blue armor of a deep-orbit explorer.',
    'Валли': 'Wally',
    'Жёлтый ремонтный робот на гусеницах. Собирает пыль бережно, как растения.': 'A yellow tracked repair robot. It collects dust as gently as it would plants.',
    'Штурмовик': 'Assault Trooper',
    'Белая броня ударного отряда. Строго, быстро, безупречно.': 'White assault-squad armor. Strict, fast, flawless.',
    'Зелёный Мастер': 'Green Master',
    'Экспериментальный биокорпус с мирным зелёным свечением.': 'Experimental bio-chassis with a calm green glow.',
    'Спартанец': 'Spartan',
    'Зелёная боевая броня с гребнем и наплечниками. Держит строй даже в гравитации.': 'Green combat armor with a crest and pauldrons. Holds the line even under gravity.',
    'Золотой Протокол': 'Golden Protocol',
    'Лимитированная серия из чистого солнца. Роскошь в каждом шарнире.': 'A limited series forged from pure sun. Luxury in every joint.',
    'Тёмный Лорд': 'Dark Lord',
    'Чёрно-красный корпус. Пыль сама уходит с дороги.': 'Black-and-red chassis. Dust gets out of its way.',
    'Терминатор': 'Terminator',
    'Металлический скелет с красным сканирующим глазом. Никогда не останавливается.': 'Metal skeleton with a red scanning eye. It never stops.',
    'Трансформер': 'Transformer',
    'Сине-красная модульная броня. Собирается на ходу и чистит с размахом.': 'Blue-and-red modular armor. Assembles on the move and cleans in style.',
    'Голограмма': 'Hologram',
    'Полупрозрачный синий робот из чистого света. Оставляет за собой цифровой след.': 'A translucent blue robot made of pure light. Leaves a digital trail.',
    'Зеленый Пришелец': 'Green Alien',
    'Эпический гость из другого измерения: зелёные щупальца, три глаза и очень много слюны.': 'An epic guest from another dimension: green tentacles, three eyes, and a lot of drool.',
    'Безумный Гений': 'Mad Genius',
    'Божественный учёный: голубые волосы, белый халат, монобровь и капля слюны. Изобретает пылесос на ходу.': 'A divine scientist: blue hair, white coat, unibrow, and a drop of drool. Invents a vacuum on the go.',
    'Подросток': 'Teenager',
    'Божественный напарник: жёлтая футболка, синие штаны и вечно испуганные глаза. Хочет домой.': 'A divine sidekick: yellow shirt, blue pants, and permanently worried eyes. Wants to go home.',

    /* ---------- brushes ---------- */
    'Стандарт': 'Standard',
    'Белая пунктирная окружность. Классика станции.': 'A white dashed circle. Station classic.',
    'Лазерный луч': 'Laser beam',
    'Красно-синий неоновый контур с двойным свечением.': 'Red-and-blue neon outline with a double glow.',
    'Космическая губка': 'Space sponge',
    'Мягкое жёлтое свечение и пунктир из пузырьков.': 'Soft yellow glow and a trail of bubbles.',
    'Рука робота': 'Robot hand',
    'Механический прицел с делениями и перекрестием.': 'Mechanical reticle with tick marks and a crosshair.',

    /* ---------- backgrounds ---------- */
    'Луна': 'Moon',
    'Классическая орбита: пепельные кратеры и далёкая синева.': 'Classic orbit: ashen craters and distant blue.',
    'Бирюзовые и фиолетовые облака межзвёздного газа.': 'Turquoise and violet clouds of interstellar gas.',
    'Космическая станция': 'Space station',
    'Живой орбитальный порт с панелями и тёплыми огнями.': 'A living orbital port with panels and warm lights.',
    'Кольца Сатурна': "Saturn's rings",
    'Медленный гигант, где внутренние кольца обгоняют внешние.': 'A slow giant where inner rings outpace the outer ones.',
    'Земля и Луна': 'Earth and Moon',
    'Голубая Земля в центре, а вокруг по орбите идёт Луна — за горизонт и обратно.': 'Blue Earth at the center, with the Moon orbiting around it — over the horizon and back.',
    'Чёрная дыра': 'Black hole',
    'Чёрная сфера в ярком аккреционном диске. Свет огибает горизонт событий.': 'A black sphere in a bright accretion disk. Light bends around the event horizon.',
    'Белая дыра': 'White hole',
    'Ослепительный шар, выбрасывающий потоки света и частиц во все стороны.': 'A blinding sphere ejecting streams of light and particles in all directions.',

    /* ---------- planets ---------- */
    'Классическая орбита': 'Classic orbit',
    'Ржавый сектор': 'Rust sector',
    'Марсианская пыль': 'Martian dust',
    'Европа': 'Europa',
    'Ледяной сектор': 'Ice sector',
    'Ледяная пыль': 'Ice dust',
    'Венера': 'Venus',
    'Облачный сектор': 'Cloud sector',
    'Облачная пыль': 'Cloud dust',
    'Планета Икс': 'Planet X',
    'Аномальный сектор': 'Anomaly sector',
    'Аномальная пыль': 'Anomaly dust',
    'Горизонт событий': 'Event Horizon',
    'Искажённая пыль': 'Distorted dust',

    /* ---------- daily rewards ---------- */
    '1 200 пыли': '1,200 dust',
    'Больше пыли для первого апгрейда.': 'More dust for your first upgrade.',
    '3 звёздной пыли': '3 stardust',
    'Премиальная валюта для скинов.': 'Premium currency for skins.',
    '2 500 пыли': '2,500 dust',
    'Запас на серьёзное снаряжение.': 'Stock for serious equipment.',
    '6 звёздной пыли': '6 stardust',
    'Ещё немного блеска.': 'A little more sparkle.',
    '15 звёздной пыли': '15 stardust',
    'Финал недели — хватит на премиум-скин.': 'Week finale — enough for a premium skin.',
    'Скин «Штурмовик»': 'Assault Trooper skin',
    'Скин': 'Skin',
    'скин': 'skin',
    'Скины': 'Skins',
    'скины': 'skins',
    'Скинов': 'Skins',
    'скинов': 'skins',
    'Скина': 'Skin',
    'скина': 'skin',

    /* ---------- achievements ---------- */
    'Пять секторов': 'Five sectors',
    'Очистите 5 зон.': 'Clean 5 zones.',
    'Лунный ветеран': 'Lunar veteran',
    'Очистите 25 зон.': 'Clean 25 zones.',
    'Мастер снаряжения': 'Equipment master',
    'Купите 10 улучшений.': 'Buy 10 upgrades.',
    'Главный инженер': 'Chief engineer',
    'Купите 50 улучшений.': 'Buy 50 upgrades.',
    'Кладоискатель': 'Treasure hunter',
    'Найдите 10 кладов.': 'Find 10 treasures.',
    'Пылевой магнат': 'Dust magnate',
    'Заработайте 100 000 пыли за всё время.': 'Earn 100,000 dust lifetime.',
    'Звёздный шаг': 'Stellar step',
    'Совершите первый престиж.': 'Prestige for the first time.',
    'Коллекционер': 'Collector',
    'Откройте 3 скина робота.': 'Unlock 3 robot skins.',
    'Палец-турбина': 'Turbo finger',
    'Сделайте 1000 нажатий по лунной пыли.': 'Make 1,000 clicks on moondust.',
    'Пылевой король': 'Dust king',
    'Накопите 1 000 000 пыли на счету.': 'Hold 1,000,000 dust at once.',
    'Первый божественный': 'First divine',
    'Откройте первый божественный скин.': 'Unlock your first Divine skin.',
    'Божественная пара': 'Divine duo',
    'Соберите обоих божественных героев.': 'Collect both Divine heroes.',
    'Сто секторов': 'Hundred sectors',
    'Очистите 100 зон.': 'Clean 100 zones.',
    'Кладовщик': 'Quartermaster',
    'Найдите 50 кладов.': 'Find 50 treasures.',
    'Инженерный предел': 'Engineering limit',
    'Купите 100 улучшений.': 'Buy 100 upgrades.',
    'Пять раз в звёзды': 'Five times to the stars',
    'Совершите 5 престижей.': 'Prestige 5 times.',
    'Три рекламы': 'Three ads',
    'Посмотрите 3 рекламы и получите гарантированный сундук.': 'Watch 3 ads and get a guaranteed chest.',
    'Рекламный марафон': 'Ad marathon',
    'Посмотрите 10 рекламных роликов.': 'Watch 10 ads.',
    'Оценка по заслугам': 'Rated accordingly',
    'Оцените игру и получите Мега-Сундук.': 'Rate the game and get a Mega Chest.',
    'Десять корпусов': 'Ten chassis',
    'Откройте 10 скинов робота.': 'Unlock 10 robot skins.',

    /* ---------- upgrades ---------- */
    'Улучшенная щётка': 'Improved brush',
    'Широкий ворс захватывает больше реголита за один проход.': 'Wide bristles capture more regolith per pass.',
    'Контейнер': 'Container',
    'Плотнее утрамбовывает пыль: каждая очистка приносит больше ресурса.': 'Packs dust tighter: each cleaning yields more resources.',
    'Робот-помощник': 'Helper robot',
    'Дрон очищает случайные участки. С каждым уровнем летает чаще и чистит шире.': 'The drone cleans random spots. Each level makes it fly more often and clean wider.',
    'Кирка': 'Pickaxe',
    'Раскалывает твёрдые камни, которые появляются в новых зонах.': 'Splits hard rocks that appear in new zones.',
    'Магнит': 'Magnet',
    'Притягивает клады: повышает шанс находки в новых зонах.': 'Attracts treasures: increases find chance in new zones.',
    'Мутаген': 'Mutagen',
    'Меняет структуру кладов, увеличивая их ценность.': 'Alters treasure structure, increasing their value.',
    'Турбо-наддув': 'Turbo boost',
    'Разгоняет робота-помощника: он срабатывает заметно чаще.': 'Speeds up the helper robot: it activates noticeably more often.',
    'Звёздный катализатор': 'Stellar catalyst',
    '+15% к доходу за каждый уровень. Действует всегда.': '+15% income per level. Always active.',
    'Кладовая звезда': 'Treasure star',
    '+10% к ценности кладов за каждый уровень.': '+10% treasure value per level.',
    'Гравитационный резонанс': 'Gravitational resonance',
    '+6% к шансу клада за каждый уровень.': '+6% treasure chance per level.',
    'Кристалл': 'Crystal',
    'Древний артефакт': 'Ancient artifact',

    /* ---------- dynamic fragments ---------- */
    'Не хватает': 'Need',
    'не хватает': 'need',
    'открыт и надет': 'unlocked and equipped',
    'открыта и применена': 'unlocked and applied',
    'открыта и выбрана': 'unlocked and selected',
    'применена': 'applied',
    'выбрана': 'selected',
    'надет': 'equipped',
    'Включён': 'On',
    'В коллекции': 'In collection',
    'Надет': 'Equipped',
    'Активен': 'Active',
    'Активна': 'Active',
    'Базовый корпус': 'Base chassis',
    'Скин робота': 'Robot skin',
    'Купить': 'Buy',
    'Загрузка…': 'Loading…',
    'загрузка…': 'loading…',
    'За рекламу': 'For an ad',
    'за рекламу': 'for an ad',
    'Через': 'In',
    'через': 'in',
    'День': 'Day',
    'день': 'day',
    'Завтра': 'Tomorrow',
    'завтра': 'tomorrow',
    'Сегодня получено': 'Claimed today',
    'Уже получено сегодня': 'Already claimed today',
    'Следующая': 'Next',
    'доступно': 'available',
    'доступен': 'available',
    'Найдено': 'Found',
    'Добыто': 'Collected',
    'Стоимость': 'Cost',
    'Текущий радиус': 'Current radius',
    'Радиус': 'Radius',
    'радиус': 'radius',
    'Текущий доход': 'Current income',
    'Доход': 'Income',
    'Старт': 'Start',
    'Интервал': 'Interval',
    'Интервал робота': 'Robot interval',
    'Максимальный уровень': 'Max level',
    'Максимум': 'MAX',
    'Ур.': 'Lv.',
    'Урон по камням': 'Rock damage',
    'Шанс клада': 'Treasure chance',
    'Ценность кладов': 'Treasure value',
    'Камни блокируют пыль и завершение зоны. Нужна кирка.': 'Rocks block dust and zone completion. You need a pickaxe.',
    'Твёрдый камень. Купите кирку в магазине.': 'Hard rock. Buy a pickaxe in the shop.',
    'Камень расколот': 'Rock split',
    'Камень расколот — пыль под ним открыта.': 'Rock split — the dust underneath is exposed.',
    'ГОРИЗОНТ СОБЫТИЙ': 'EVENT HORIZON',
    'Робот-помощник запущен. Он будет очищать Луну сам.': 'Helper robot online. It will clean the Moon on its own.',
    'Робот-помощник: уровень': 'Helper robot: level',
    'Интервал —': 'Interval —',
    'Кирка готова. Теперь твёрдые камни можно раскалывать.': 'Pickaxe ready. You can now split hard rocks.',
    'Магнит настроен: в новых зонах станет больше кладов.': 'Magnet tuned: new zones will have more treasures.',
    'Мутаген активирован: клады будут ценнее.': 'Mutagen active: treasures will be more valuable.',
    'Турбо-наддув установлен: робот ускорился.': 'Turbo boost installed: the robot is faster.',
    'уровень': 'level',
    'Выберите два предмета одной редкости': 'Choose two items of the same rarity',
    'Этот ранг недоступен в апгрейдере': 'This rank is unavailable in the upgrader',
    'Выбрано': 'Selected',
    'Два предмета': 'Two items',
    'ОДНОЙ РЕДКОСТИ': 'OF THE SAME RARITY',
    'Выберите предметы': 'Choose items',
    'СЛЕДУЮЩИЙ РАНГ': 'NEXT RANK',
    'Оба предмета сгорают при неудаче': 'Both items are consumed on failure',
    'ПРИ УСПЕХЕ': 'ON SUCCESS',
    'Ставка сгорает при неудаче': 'Stake is consumed on failure',
    'Уменьшить ставку': 'Decrease stake',
    'Увеличить ставку': 'Increase stake',
    'Апгрейд': 'Upgrade',
    'Недостаточно ресурса': 'Not enough resources',
    'Купите или получите за рекламу хотя бы две косметики одной редкости.': 'Buy or earn at least two cosmetics of the same rarity.',
    'Божественный скин нельзя вложить в апгрейдер.': 'Divine skins cannot be staked in the upgrader.',
    'В апгрейдер можно вложить только два предмета.': 'You can stake only two items in the upgrader.',
    'Для апгрейда нужны два предмета одной редкости.': 'The upgrader needs two items of the same rarity.',
    'Недостаточно ресурса для апгрейда.': 'Not enough resources for the upgrade.',
    'Нет двух предметов одной редкости для максимального апгрейда.': 'No two items of the same rarity for a max upgrade.',
    'Недостаточно пыли для апгрейда.': 'Not enough dust for the upgrade.',
    'Недостаточно звёздной пыли для апгрейда.': 'Not enough stardust for the upgrade.',
    'пыли': 'dust',
    'звёздной пыли': 'stardust',
    'Выберите два предмета одной редкости.': 'Choose two items of the same rarity.',
    'Этот ранг нельзя получить в апгрейдере.': 'This rank cannot be obtained in the upgrader.',
    'Неудача. Оба предмета исчезли.': 'Failure. Both items vanished.',
    'Карта очищена на 100%': 'Map cleaned 100%',
    'Все клады собраны, камни расколоты.': 'All treasures collected, rocks split.',
    'Таймер уже идёт. Осталось': 'Timer already running. Left:',
    'Гарантированная награда без случайности.': 'Guaranteed reward with no randomness.',
    'Реклама не была показана. Награда не списана — попробуйте ещё раз.': 'Ad was not shown. Reward not consumed — try again.',
    'Реклама не была показана. Фон не открыт.': 'Ad was not shown. Background not unlocked.',
    'Новый фон открыт и сразу применён.': 'New background unlocked and applied.',
    'Реклама · обстановка': 'Ad · scenery',
    'Реклама · бонус': 'Ad · bonus',
    'Реклама · случайный предмет': 'Ad · random item',
    'Двойной доход на 5 минут': 'Double income for 5 minutes',
    '+10 звёздной пыли': '+10 stardust',
    'Джекпот сундука': 'Chest jackpot',
    'Пыль уже в контейнере': 'Dust already in the container',
    'Редкий джекпот': 'Rare jackpot',
    '+12 звёздной пыли': '+12 stardust',
    'Этот предмет уже был открыт': 'Item already unlocked',
    'Лента наград': 'Reward reel',
    '3 рекламы подряд · гарант': '3 ads in a row · guarantee',
    'Божественный сундук': 'Divine chest',
    'Реклама не была показана. Предмет не открыт.': 'Ad was not shown. Item not unlocked.',
    'Что попадётся?': 'What will you get?',
    'ПЫЛЬ': 'DUST',
    'ЗВЁЗДНАЯ ПЫЛЬ': 'STARDUST',
    'Продолжайте уборку.': 'Keep cleaning.',
    'Обучение пропущено. Играть можно сразу.': 'Tutorial skipped. You can play right away.',
    'Обучение завершено. Удачной уборки!': 'Tutorial complete. Happy cleaning!',
    'Не хватает пыли. Закройте магазин и почистите ещё немного.': 'Not enough dust. Close the shop and clean a little more.',
    'Прогресс сохранён. До встречи на орбите.': 'Progress saved. See you in orbit.',
    'Пока недостаточно пыли': 'Not enough dust yet',
    'Курс проложен': 'Course set',
    'Притяжение чёрной дыры усиливается со временем': 'Black hole gravity increases over time',
    'Очистка карты в режиме гравитационного коллапса': 'Map cleaning in gravitational collapse',
    'Экспедиция': 'Expedition',
    'Коллапс': 'Collapse',
    'Выбрать режим и начать': 'Choose mode and start',
    'Спасибо! Мега-Сундук уже получен': 'Thanks! Mega Chest already claimed',
    'Оценить игру на 5 звёзд · Мега-Сундук в награду': 'Rate the game 5 stars · Mega Chest reward',
    'Награда за оценку уже получена. Спасибо!': 'Rating reward already claimed. Thanks!',
    'Оценка сейчас недоступна. Попробуйте позже.': 'Rating unavailable now. Try again later.',
    'Оценка не отправлена. Мега-Сундук не выдан.': 'Rating not sent. Mega Chest not granted.',
    'Спасибо за оценку · Мега-Сундук': 'Thanks for rating · Mega Chest',
    'Локальный режим · Мега-Сундук': 'Local mode · Mega Chest',
    'Мега-Сундук': 'Mega Chest',
    'Спасибо за оценку! Крутим Мега-Сундук…': 'Thanks for rating! Spinning the Mega Chest…',
    'Фон меню': 'Menu background',
    'Достижение открыто': 'Achievement unlocked',
    'Достижение закреплено в вашем профиле.': 'Achievement pinned to your profile.',
    'Не удалось сохранить прогресс в этом браузере': 'Could not save progress in this browser',
    'Локальный режим · облако при публикации': 'Local mode · cloud on publish',
    'Локальный режим · прогресс сохраняется на устройстве': 'Local mode · progress saved on this device',
    'Подключаем Portal SDK…': 'Starting Portal SDK…',
    'Подключаем Yandex SDK…': 'Starting Portal SDK…',
    'Реклама площадки: награда после просмотра.': 'Platform ad: reward after watching.',
    'Локальный режим: награда выдаётся сразу.': 'Local mode: reward granted instantly.',
    'ик…': 'hic…',
    'О боже, Рик!': 'Oh my God, Rick!',
    'Смотри, я — робот!': "Look at me, I'm a robot!",
    'Нам надо домой, Рик!': 'We need to go home, Rick!',
    'Это научно!': "It's science!",
    'Спасибо за оценку. Мега-Сундук': 'Thanks for rating. Mega Chest',

    /* ---------- remaining labels and inflections ---------- */
    'Moon Janitor, версия 3.1.1': 'Moon Janitor, version 3.1.1',
    'Зажмите и проведите по пыли, чтобы очистить участок.': 'Hold and drag across the dust to clean the sector.',
    'Дополнительные разделы': 'More sections',
    'Получить награду за рекламу': 'Get ad reward',
    'Оценить игру на 5 звёзд': 'Rate the game 5 stars',
    'Очищено поверхности': 'Surface cleaned',
    'Ресурс Лунная пыль': 'Resource: Moondust',
    'Сброс прогресса': 'Reset progress',
    'Закрыть магазин': 'Close shop',
    'Разделы магазина': 'Shop sections',
    'Закрыть настройки': 'Close settings',
    'Громкость звуков': 'Sound volume',
    'Громкость космической музыки': 'Space music volume',
    'Выбор музыкального трека': 'Music track selection',
    'Цветовая тема интерфейса': 'Interface color theme',
    'Закрыть престиж': 'Close prestige',
    'Закрыть выбор режима': 'Close mode selection',
    'Закрыть ежедневный бонус': 'Close daily bonus',
    'Календарь наград на 7 дней': '7-day reward calendar',
    'Закрыть достижения': 'Close achievements',
    'Закрыть награды за рекламу': 'Close ad rewards',
    'Показать шансы выпадения': 'Show drop rates',
    'Закрыть апгрейдер': 'Close upgrader',
    'Что улучшать': 'What to upgrade',
    'Закрыть рулетку': 'Close roulette',
    'Четырнадцать корпусов шести редкостей. Чем выше ранг — тем дороже и эффектнее.': 'Fourteen chassis across six rarities. The higher the rank, the pricier and more impressive.',
    'Четыре кисти для курсора и следа очистки. Только внешний вид, без баффов.': 'Four brushes for your cursor and cleaning trail. Looks only, no buffs.',
    'Семь фонов: от Луны до белой дыры. Легендарные фоны доступны и за рекламу.': 'Seven backgrounds, from the Moon to a white hole. Legendary backgrounds are also available for ads.',
    'Вложение': 'Stake',
    'Получение': 'Payout',
    'Максимальный апгрейд': 'Max upgrade',
    'шанс успеха': 'success chance',
    'Успех 50% · выплата ×2': 'Success 50% · payout ×2',
    'Крутите колесо: сектор зелёный — победа, красный — ставка сгорает. Кнопка «Максимальный апгрейд» подставляет всё доступное.': 'Spin the wheel: a green sector wins, a red sector consumes the stake. “Max upgrade” fills in everything available.',
    'доступное': 'available',
    'Громкость': 'Volume',
    'версия': 'version',
    'поверхности': 'surface',
    'прогресса': 'progress',
    'Ресурс': 'Resource',
    'звёздной': 'stardust',
    'пыли': 'dust',
    'загрузка…': 'loading…',
    'Закрыть': 'Close',
    'магазин': 'shop',
    'настройки': 'settings',
    'престиж': 'prestige',
    'режима': 'mode',
    'ежедневный': 'daily',
    'бонус': 'bonus',
    'достижения': 'achievements',
    'награды': 'rewards',
    'рулетку': 'roulette',
    'апгрейдер': 'upgrader',
    'разделы': 'sections',
    'магазина': 'shop',
    'звуков': 'sounds',
    'музыки': 'music',
    'музыкального': 'music',
    'трека': 'track',
    'интерфейса': 'interface',
    'Дополнительные': 'More',
    'Получить': 'Get',
    'награду': 'reward',
    'Оценить': 'Rate',
    'игру': 'the game',
    'звёзд': 'stars',
    'космической': 'space',
    'Календарь': 'Calendar',
    'наград': 'rewards',
    'дней': 'days',
    'Показать': 'Show',
    'шансы': 'chances',
    'выпадения': 'drop',
    'шанс': 'chance',
    'успеха': 'success',
    'выплата': 'payout',
    'Что': 'What',
    'улучшать': 'to upgrade'
  };

  var PATTERNS = [
    [/^Зона (\d+)$/u, 'Zone $1'],
    [/^День (\d+) · доступно$/u, 'Day $1 · available'],
    [/^День (\d+) доступен$/u, 'Day $1 available'],
    [/^Ранг (\d+) · ([0-9][0-9\s.,]*) звёздной пыли$/u, 'Rank $1 · $2 stardust'],
    [/^(\d+) из (\d+)$/u, '$1 of $2'],
    [/^(\d+) скинов$/u, '$1 skins'],
    [/^(\d+) \/ (\d+) скинов$/u, '$1 / $2 skins'],
    [/^До гаранта: (\d+) (?:реклама|рекламы) · любой Divine скин$/u, 'Until guarantee: $1 ads · any Divine skin'],
    [/^До гаранта: (\d+) · награда сундука$/u, 'Until guarantee: $1 · chest reward'],
    [/^Награда за рекламу будет доступна через (.+)$/u, 'Ad reward available in $1'],
    [/^Случайный предмет за рекламу будет доступен через (.+)$/u, 'Random ad item available in $1'],
    [/^Следующая награда через (.+)$/u, 'Next reward in $1'],
    [/^Следующий предмет через (.+)$/u, 'Next item in $1'],
    [/^Следующая реклама через (.+)$/u, 'Next ad in $1'],
    [/^Стоимость: (.+) пыли$/u, 'Cost: $1 dust'],
    [/^Стоимость: (.+) звёздной пыли$/u, 'Cost: $1 stardust'],
    [/^([0-9][0-9\s.,]*) пыли$/u, '$1 dust'],
    [/^([0-9][0-9\s.,]*) звёздной пыли$/u, '$1 stardust'],
    [/^Ур\. (\d+) \/ (\d+)$/u, 'Lv. $1 / $2'],
    [/^([0-9.,]+) с$/u, '$1 s'],
    [/^\+([0-9][0-9\s.,]*) пыли$/u, '+$1 dust'],
    [/^\+([0-9][0-9\s.,]*) звёздной пыли$/u, '+$1 stardust'],
    [/^Бонус дохода: <b>\+(\d+)%<\/b>$/u, 'Income bonus: <b>+$1%</b>'],
    [/^Бонус дохода: <b>\+(\d+)%<\/b> → <b>\+(\d+)%<\/b>$/u, 'Income bonus: <b>+$1%</b> → <b>+$2%</b>'],
    [/^Совершить престиж · \+(.+)$/u, 'Prestige · +$1'],
    [/^Престиж! \+(.+) звёздной пыли\. Ранг (\d+)\.$/u, 'Prestige! +$1 stardust. Rank $2.'],
    [/^Зона (\d+) · (.+): награда ×(.+)\.$/u, 'Zone $1 · $2: reward ×$3.'],
    [/^Зона (\d+): притяжение сильнее, награда ×(.+)\.$/u, 'Zone $1: stronger gravity, reward ×$2.'],
    [/^Зона (\d+): больше пыли, награда ×(.+)\.$/u, 'Zone $1: more dust, reward ×$2.'],
    [/^Зона (\d+)\. Цвет пыли и ландшафт изменились\.$/u, 'Zone $1. Dust color and landscape changed.'],
    [/^Зона (\d+)\. Пыль плотнее, а награды ценнее\.$/u, 'Zone $1. Dust is denser and rewards are richer.'],
    [/^Новый участок: (.+)\. Мета-прогресс, скины и бонусы сохранены\.$/u, 'New sector: $1. Meta progress, skins, and bonuses are saved.'],
    [/^(.+) собрана\. Впереди — новый участок, более плотная пыль и ещё более щедрые находки\.$/u, '$1 collected. Ahead lies a new sector with denser dust and richer finds.'],
    [/^Экспедиция начата\. Первая остановка — (.+)\.$/u, 'Expedition started. First stop — $1.'],
    [/^Коллапс начался\. Гравитация тянет курсор к центру — удерживайте и чистите карту\.$/u, 'Collapse started. Gravity pulls your cursor to the center — hold and clean the map.'],
    [/^Классика выбрана\. Бесконечная Луна ждёт\.$/u, 'Classic selected. The endless Moon awaits.'],
    [/^Первый запуск · шаг (\d+) из (\d+)$/u, 'First launch · step $1 of $2'],
    [/^Скин «(.+)» открыт и надет\.$/u, 'Skin “$1” unlocked and equipped.'],
    [/^Скин «(.+)» надет\.$/u, 'Skin “$1” equipped.'],
    [/^Обстановка «(.+)» открыта и применена\.$/u, 'Scenery “$1” unlocked and applied.'],
    [/^Обстановка «(.+)» применена\.$/u, 'Scenery “$1” applied.'],
    [/^Кисть «(.+)» открыта и выбрана\.$/u, 'Brush “$1” unlocked and selected.'],
    [/^Кисть «(.+)» выбрана\.$/u, 'Brush “$1” selected.'],
    [/^Тема «(.+)» включена\.$/u, 'Theme “$1” enabled.'],
    [/^Скин «(.+)» добавлен в магазин\.$/u, 'Skin “$1” added to the shop.'],
    [/^Скин уже был в коллекции — начислено 8 звёздной пыли\.$/u, 'Skin was already in your collection — 8 stardust awarded.'],
    [/^Скин уже открыт — вместо него 8 звёздной пыли\.$/u, 'Skin already unlocked — 8 stardust instead.'],
    [/^День (\d+): (.+)$/u, 'Day $1: $2'],
    [/^Ежедневный бонус · день (\d+)$/u, 'Daily bonus · day $1'],
    [/^Сегодня получено · далее день (\d+)$/u, 'Claimed today · next day $1'],
    [/^Завтра: (.+)$/u, 'Tomorrow: $1'],
    [/^Следующая · день (\d+)$/u, 'Next · day $1'],
    [/^\+([0-9][0-9\s.,]*) пыли\. Можно вложить в снаряжение или скины\.$/u, '+$1 dust. Invest it in equipment or skins.'],
    [/^\+([0-9][0-9\s.,]*) звёздной пыли\. Премиальная валюта уже на счету\.$/u, '+$1 stardust. Premium currency added to your balance.'],
    [/^(.+) · зона (\d+)$/u, '$1 · zone $2'],
    [/^Коллапс · зона (\d+)$/u, 'Collapse · zone $1'],
    [/^Коллапс · (\d+)$/u, 'Collapse · $1'],
    [/^Сохранение · (.+)$/u, 'Save · $1'],
    [/^Продолжить · (.+)$/u, 'Continue · $1'],
    [/^Новая экспедиция · (.+) · зона 1$/u, 'New expedition · $1 · zone 1'],
    [/^Новый коллапс · Горизонт событий · зона 1$/u, 'New collapse · Event Horizon · zone 1'],
    [/^Новый забег · Классика · Луна · зона 1$/u, 'New run · Classic · Moon · zone 1'],
    [/^(.+) · ранг (.+)$/u, '$1 · rank $2'],
    [/^Ранг (\d+) · (.+) звёздной пыли$/u, 'Rank $1 · $2 stardust'],
    [/^Доступно \+([0-9\s.,]+) ✦ · ранг (.+)$/u, 'Available +$1 ✦ · rank $2'],
    [/^Текущий режим: (.+) · зона (\d+)$/u, 'Current mode: $1 · zone $2'],
    [/^Бонус дохода: <b>\+(\d+)%<\/b>(.*)$/u, 'Income bonus: <b>+$1%</b>$2'],
    [/^(.+): постоянный уровень (\d+)\.$/u, '$1: permanent level $2.'],
    [/^(.+): уровень (\d+)\.$/u, '$1: level $2.'],
    [/^Выпало: (.+)$/u, 'You got: $1'],
    [/^Успех! Получен предмет ранга «(.+)»\.$/u, 'Success! Received an item of “$1” rarity.'],
    [/^Успех! Получен предмет «(.+)» \((.+)\)\.$/u, 'Success! Received “$1” ($2).'],
    [/^Успех! Все предметы ранга «(.+)» уже открыты — начислено 8 звёздной пыли\.$/u, 'Success! All “$1” items are already unlocked — 8 stardust awarded.']
  ];

  function normalizeLocale(value) {
    var raw = String(value || '').toLowerCase();
    return raw.indexOf('ru') === 0 ? 'ru' : 'en';
  }

  function readLangParam() {
    try {
      var search = (global.location && global.location.search) || '';
      var match = /[?&]lang=([^&]+)/i.exec(search);
      if (!match) return '';
      var raw = decodeURIComponent(match[1]).toLowerCase();
      return raw.indexOf('ru') === 0 ? 'ru' : raw.indexOf('en') === 0 ? 'en' : '';
    } catch (error) {
      return '';
    }
  }

  function savedLocale() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(LANG_KEY);
      if (!raw) return '';
      var value = String(raw).toLowerCase();
      return value.indexOf('ru') === 0 ? 'ru' : value.indexOf('en') === 0 ? 'en' : '';
    } catch (error) {
      return '';
    }
  }

  function saveLocale(value) {
    var next = normalizeLocale(value);
    try {
      if (global.localStorage) global.localStorage.setItem(LANG_KEY, next);
    } catch (error) {
      /* localStorage can be unavailable (private mode); the choice still applies for this session. */
    }
    return next;
  }

  function detectLocale() {
    var fromQuery = readLangParam();
    if (fromQuery) return fromQuery;
    var saved = savedLocale();
    if (saved) return saved;
    var portal = global.Portal;
    if (portal && portal.initialized && portal.locale) return normalizeLocale(portal.locale);
    var languages = global.navigator && (global.navigator.languages || []);
    var raw = (languages && languages[0]) || (global.navigator && global.navigator.language) || 'en';
    return normalizeLocale(raw);
  }

  var fragments = Object.keys(DICT).sort(function (a, b) { return b.length - a.length; });

  function translatePhrase(input) {
    if (!input || !CYRILLIC.test(input)) return input;
    if (Object.prototype.hasOwnProperty.call(DICT, input)) return DICT[input];
    var out = input;
    for (var i = 0; i < PATTERNS.length; i += 1) {
      if (PATTERNS[i][0].test(out)) {
        out = out.replace(PATTERNS[i][0], PATTERNS[i][1]);
        if (!CYRILLIC.test(out)) break;
      }
    }
    if (CYRILLIC.test(out)) {
      for (var j = 0; j < fragments.length; j += 1) {
        var key = fragments[j];
        if (out.indexOf(key) === -1) continue;
        if (/^[А-Яа-яЁё-]+$/.test(key)) {
          var wordRe = new RegExp('(^|[^А-Яа-яЁё-])' + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[^А-Яа-яЁё-])', 'g');
          out = out.replace(wordRe, '$1' + DICT[key]);
        } else {
          out = out.split(key).join(DICT[key]);
        }
      }
    }
    out = out.replace(/«/g, '“').replace(/»/g, '”');
    out = out.replace(/[ \t]{2,}/g, ' ');
    out = out.replace(/\s+([,.;:!?])/g, '$1');
    return out;
  }

  function translateTextNode(node) {
    var parent = node.parentNode;
    if (!parent || (parent.nodeType === 1 && (SKIP_TAGS[parent.tagName] || parent.hasAttribute('data-i18n-ignore')))) return;
    var raw = node.nodeValue;
    if (!raw || !CYRILLIC.test(raw)) return;
    var lead = (raw.match(/^\s*/) || [''])[0];
    var trail = (raw.match(/\s*$/) || [''])[0];
    var core = raw.slice(lead.length, raw.length - trail.length);
    var translated = translatePhrase(core);
    if (translated === core) return;
    textOriginals.set(node, raw);
    node.nodeValue = lead + translated + trail;
  }

  function translateAttrElement(el) {
    for (var i = 0; i < ATTRS.length; i += 1) {
      var name = ATTRS[i];
      if (!el.hasAttribute || !el.hasAttribute(name)) continue;
      var raw = el.getAttribute(name);
      if (!raw || !CYRILLIC.test(raw)) continue;
      var translated = translatePhrase(raw);
      if (translated === raw) continue;
      var store = attrOriginals.get(el);
      if (!store) {
        store = {};
        attrOriginals.set(el, store);
      }
      store[name] = raw;
      // Mirror the original attribute value into the DOM so it survives
      // debugging and can be restored even if the Map is rebuilt.
      el.setAttribute('data-i18n-ru-' + name, raw);
      el.setAttribute(name, translated);
    }
  }

  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) {
      translateTextNode(root);
      return;
    }
    if (root.nodeType !== 1) return;
    if (SKIP_TAGS[root.tagName] || root.hasAttribute('data-i18n-ignore')) return;
    translateAttrElement(root);
    for (var child = root.firstChild; child; child = child.nextSibling) walk(child);
  }

  function applyMeta() {
    var meta = META[locale] || META.ru;
    document.title = meta.title;
    var desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute('content', meta.description);
    document.documentElement.lang = locale;
  }

  function startObserver() {
    if (observer || !document.body || !global.MutationObserver) return;
    observer = new MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i += 1) {
        var m = mutations[i];
        if (m.type === 'childList') {
          for (var j = 0; j < m.addedNodes.length; j += 1) walk(m.addedNodes[j]);
        } else if (m.type === 'characterData') {
          translateTextNode(m.target);
        } else if (m.type === 'attributes') {
          translateAttrElement(m.target);
        }
      }
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS
    });
  }

  function pruneOriginals() {
    textOriginals.forEach(function (value, node) {
      if (!node.isConnected) textOriginals.delete(node);
    });
    attrOriginals.forEach(function (value, el) {
      if (!el.isConnected) attrOriginals.delete(el);
    });
  }

  function restoreRu() {
    textOriginals.forEach(function (raw, node) {
      if (node.isConnected) node.nodeValue = raw;
    });
    textOriginals.clear();
    attrOriginals.forEach(function (store, el) {
      if (!el.isConnected) return;
      for (var name in store) {
        if (!Object.prototype.hasOwnProperty.call(store, name)) continue;
        el.setAttribute(name, store[name]);
        el.removeAttribute('data-i18n-ru-' + name);
      }
    });
    attrOriginals.clear();
  }

  function refresh() {
    if (locale !== 'en') {
      applyMeta();
      return locale;
    }
    pruneOriginals();
    if (document.body) walk(document.body);
    startObserver();
    applyMeta();
    return locale;
  }

  function setLocale(value) {
    var next = normalizeLocale(value);
    locale = next;
    applied = true;
    applyMeta();
    if (locale === 'en') {
      pruneOriginals();
      if (document.body) walk(document.body);
      startObserver();
    } else {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      restoreRu();
    }
    return locale;
  }

  var api = {
    setLocale: setLocale,
    detect: detectLocale,
    locale: function () { return locale; },
    saved: savedLocale,
    save: saveLocale,
    refresh: refresh,
    key: LANG_KEY,
    t: function (ru, en) { return locale === 'ru' ? ru : en; },
    translate: translatePhrase
  };
  global.MoonI18n = api;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setLocale(detectLocale()); }, { once: true });
  } else {
    setLocale(detectLocale());
  }
})(typeof window !== 'undefined' ? window : this);
