/*!
 * yandex-shim.js — «эмулятор Яндекс SDK» поверх portal-sdk.js
 *
 * Зачем: все четыре твои игры написаны под `YaGames.init()` / `ysdk.adv.showFullscreenAdv()`.
 * Вместо того чтобы переписывать каждую игру, этот файл подсовывает им объект,
 * который выглядит как Яндекс SDK, а внутри вызывает Portal (CrazyGames, Poki,
 * Playgama, GameDistribution, GameMonetize…).
 *
 * Подключение ПЕРЕД кодом игры:
 *   <script src="portal-sdk.js"></script>
 *   <script src="yandex-shim.js"></script>
 *   <script> /* дальше код игры, который зовёт YaGames *\/ </script>
 *
 * Проверка: в консоли `YaGamesShim.active` → true, `Portal.platform` → площадка.
 *
 * На самих Яндекс Играх шим не мешает: настоящий SDK перезаписывает window.YaGames
 * при загрузке, и игра работает как раньше. Чтобы он не подменял настоящий SDK,
 * грузи шим только в сборке для «не-яндекс» площадок.
 */
(function (global) {
  'use strict';

  if (global.YaGamesShim && global.YaGamesShim.active) return;

  var P = global.Portal;
  if (!P) {
    console.warn('[YaShim] сначала подключи portal-sdk.js');
  }

  var sdkInstance = null;

  function log() {
    if (P && P.debug) {
      var a = Array.prototype.slice.call(arguments);
      a.unshift('[YaShim]');
      console.log.apply(console, a);
    }
  }

  function lang() {
    var l = (P && P.locale) || (navigator.language || 'ru');
    l = String(l).toLowerCase();
    return l.indexOf('ru') === 0 ? 'ru' : 'en';
  }

  /* ---------------------------------------------------------------- игрок */
  function makePlayer() {
    var cache = null;
    function read() {
      if (cache) return Promise.resolve(cache);
      if (!P) return Promise.resolve({});
      return P.load().then(function (d) { cache = d || {}; return cache; });
    }
    return {
      getMode: function () { return 'lite'; },
      isAuthorized: function () { return false; },
      getName: function () { return ''; },
      getUniqueID: function () { return ''; },
      getPhoto: function () { return ''; },
      getData: function (keys) {
        return read().then(function (d) {
          if (!keys || !keys.length) return d;
          var out = {};
          keys.forEach(function (k) { if (k in d) out[k] = d[k]; });
          return out;
        });
      },
      setData: function (data) {
        return read().then(function (d) {
          var merged = Object.assign({}, d, data);
          cache = merged;
          return P.save(merged).then(function () { return true; });
        });
      },
      getStats: function () { return Promise.resolve({}); },
      setStats: function () { return Promise.resolve(true); },
      incrementStats: function () { return Promise.resolve({}); }
    };
  }

  /* ----------------------------------------------------------- лидерборды */
  function makeLeaderboards() {
    var local = {};
    return {
      setLeaderboardScore: function (name, score) {
        local[name] = Math.max(local[name] || 0, score);
        log('leaderboard', name, score, '(локально)');
        return Promise.resolve();
      },
      setLeaderboardScoreImmediate: function (name, score) {
        return this.setLeaderboardScore(name, score);
      },
      getLeaderboardEntries: function (name) {
        return Promise.resolve({
          entries: local[name] ? [{ score: local[name], rank: 1, player: { publicName: 'you' } }] : [],
          userRank: local[name] ? 1 : 0
        });
      },
      getLeaderboards: function () { return Promise.resolve(this); }
    };
  }

  /* ------------------------------------------------------------ сам SDK */
  function makeSdk() {
    var player = makePlayer();
    var lb = makeLeaderboards();
    var loadingReady = false;

    return {
      environment: {
        i18n: { lang: lang(), tld: 'com' },
        app: { id: 'portal-shim' },
        browser: { lang: lang() },
        payload: ''
      },
      isAvailableMethod: function () { return Promise.resolve(true); },
      features: {
        LoadingAPI: {
          ready: function () {
            if (loadingReady) return;
            loadingReady = true;
            if (P) P.ready();
            log('LoadingAPI.ready → Portal.ready()');
          }
        },
        GameplayAPI: {
          start: function () { if (P) P.gameplayStart(); },
          stop: function () { if (P) P.gameplayStop(); }
        }
      },
      adv: {
        showFullscreenAdv: function (opts) {
          var cb = (opts && opts.callbacks) || {};
          if (cb.onOpen) { try { cb.onOpen(); } catch (e) { } }
          var done = function (shown) {
            if (cb.onClose) { try { cb.onClose(!!shown); } catch (e) { } }
          };
          if (!P) return done(false);
          P.showAd('interstitial').then(function (r) { done(r && r.completed); }, function () { done(false); });
        },
        showRewardedVideo: function (opts) {
          var cb = (opts && opts.callbacks) || {};
          if (cb.onOpen) { try { cb.onOpen(); } catch (e) { } }
          var close = function () { if (cb.onClose) { try { cb.onClose(); } catch (e) { } } };
          if (!P) { close(); return; }
          P.showAd('rewarded').then(function (r) {
            if (r && r.rewarded) {
              if (cb.onRewarded) { try { cb.onRewarded(); } catch (e) { } }
            } else if (cb.onError) {
              // не досмотрена — площадка не дала награду, игра должна это пережить
              try { cb.onError({ code: 'AD_NOT_REWARDED' }); } catch (e) { }
            }
            close();
          }, function (e) {
            if (cb.onError) { try { cb.onError(e || {}); } catch (err) { } }
            close();
          });
        },
        showBannerAdv: function () { },
        hideBannerAdv: function () { },
        getBannerAdvStatus: function () { return Promise.resolve({ stickyAdvIsShowing: false }); }
      },
      getPlayer: function () { return Promise.resolve(player); },
      getLeaderboards: function () { return Promise.resolve(lb); },
      auth: {
        openAuthDialog: function () { return Promise.resolve(); }
      },
      feedback: {
        canReview: function () { return Promise.resolve({ value: false, reason: 'no-sdk' }); },
        requestReview: function () { return Promise.resolve({ feedbackSent: false }); }
      },
      shortcut: {
        canShowPrompt: function () { return Promise.resolve({ canShow: false }); },
        showPrompt: function () { return Promise.resolve({ outcome: 'rejected' }); }
      },
      screen: {
        fullscreen: { enter: function () { }, exit: function () { } }
      },
      getStorage: function () {
        // облачные сохранения через Portal (в shim — localStorage)
        return {
          setItem: function (k, v) { return P ? P.save({ [k]: v }) : Promise.resolve(); },
          getItem: function (k) { return P ? P.load().then(function (d) { return (d && d[k]) || null; }) : Promise.resolve(null); },
          removeItem: function (k) { return Promise.resolve(); },
          clear: function () { return Promise.resolve(); }
        };
      }
    };
  }

  var shim = {
    active: true,
    init: function () {
      log('init() → Portal.init()');
      var boot = P ? P.init({ platform: 'auto' }) : Promise.resolve('none');
      return boot.then(function (platform) {
        log('площадка:', platform);
        if (!sdkInstance) sdkInstance = makeSdk();
        return sdkInstance;
      });
    }
  };

  // Не перетираем настоящий SDK, если он уже загрузился.
  if (!global.YaGames) {
    global.YaGames = shim;
    log('window.YaGames подменён шимом');
  } else {
    log('настоящий YaGames уже есть — шим не нужен');
  }
  global.YaGamesShim = shim;
})(typeof window !== 'undefined' ? window : this);
