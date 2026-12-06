(function (global) {
  'use strict';

  var SAVE_KEY = 'moon-cleaner-save-v1';
  var AUDIO_KEY = 'moon-cleaner-audio-v1';
  var LANG_KEY = 'moon-janitor-lang';
  var CLOUD_KEY = 'moonCleanerSave';
  var STORAGE_KEYS = [SAVE_KEY, AUDIO_KEY, LANG_KEY];
  var REWARD_SELECTOR = '#menuAdReward, #shopRandomAd, [data-ad-take], [data-bg-ad]';
  var CONTROL_STATE = typeof WeakMap === 'function' ? new WeakMap() : null;
  var bridge = null;
  var initPromise = null;
  var rewardCheckPromise = null;
  var rewardCheckTimer = 0;
  var adInProgress = false;
  var adCheckIntervalMs = 30000;
  var requestTimeoutMs = 12000;

  function normalizeLocale(value) {
    return String(value || '').toLowerCase().indexOf('ru') === 0 ? 'ru' : 'en';
  }

  function getStorage() {
    try { return global.localStorage || null; }
    catch (error) { return null; }
  }

  function storageGet(key) {
    if (STORAGE_KEYS.indexOf(key) === -1) return null;
    var storage = getStorage();
    if (!storage || typeof storage.getItem !== 'function') return null;
    try { return storage.getItem(key); }
    catch (error) { return null; }
  }

  function storageSet(key, value) {
    if (STORAGE_KEYS.indexOf(key) === -1) return Promise.resolve(false);
    var storage = getStorage();
    if (!storage || typeof storage.setItem !== 'function') return Promise.resolve(false);
    try {
      storage.setItem(key, String(value));
      return Promise.resolve(true);
    } catch (error) {
      console.warn('[Moon Janitor VK] Local storage write failed:', error);
      return Promise.resolve(false);
    }
  }

  function withTimeout(promise, timeoutMs, label) {
    return new Promise(function (resolve, reject) {
      var settled = false;
      var timer = global.setTimeout(function () {
        if (settled) return;
        settled = true;
        reject(new Error((label || 'VK Bridge request') + ' timed out'));
      }, timeoutMs);
      Promise.resolve(promise).then(function (value) {
        if (settled) return;
        settled = true;
        global.clearTimeout(timer);
        resolve(value);
      }, function (error) {
        if (settled) return;
        settled = true;
        global.clearTimeout(timer);
        reject(error);
      });
    });
  }

  function send(method, params, timeoutMs) {
    if (!bridge || typeof bridge.send !== 'function') {
      return Promise.reject(new Error('VK Bridge send() is unavailable'));
    }
    var request;
    try { request = bridge.send(method, params || {}); }
    catch (error) { return Promise.reject(error); }
    return withTimeout(request, timeoutMs || requestTimeoutMs, method);
  }

  function saveControlState(element) {
    if (!CONTROL_STATE || CONTROL_STATE.has(element)) return;
    var style = element.style;
    CONTROL_STATE.set(element, {
      hidden: element.hidden,
      hadDisabled: 'disabled' in element,
      disabled: element.disabled,
      ariaHidden: element.getAttribute('aria-hidden'),
      display: style && typeof style.getPropertyValue === 'function' ? style.getPropertyValue('display') : '',
      displayPriority: style && typeof style.getPropertyPriority === 'function' ? style.getPropertyPriority('display') : ''
    });
  }

  function restoreControlState(element) {
    if (!CONTROL_STATE || !CONTROL_STATE.has(element)) return;
    var state = CONTROL_STATE.get(element);
    element.hidden = state.hidden;
    if (state.hadDisabled) element.disabled = state.disabled;
    else {
      try { delete element.disabled; } catch (error) { element.disabled = undefined; }
    }
    if (state.ariaHidden === null) element.removeAttribute('aria-hidden');
    else element.setAttribute('aria-hidden', state.ariaHidden);
    if (element.style && typeof element.style.setProperty === 'function') {
      if (state.display) element.style.setProperty('display', state.display, state.displayPriority);
      else element.style.removeProperty('display');
    }
    CONTROL_STATE.delete(element);
  }

  function syncRewardControls() {
    if (!global.document || typeof global.document.querySelectorAll !== 'function') return;
    var controls;
    try { controls = global.document.querySelectorAll(REWARD_SELECTOR); }
    catch (error) { return; }
    Array.prototype.forEach.call(controls, function (element) {
      if (Portal.adsAvailable) {
        restoreControlState(element);
        return;
      }
      saveControlState(element);
      element.hidden = true;
      if ('disabled' in element) element.disabled = true;
      element.setAttribute('aria-hidden', 'true');
      if (element.style && typeof element.style.setProperty === 'function') {
        element.style.setProperty('display', 'none', 'important');
      }
    });
  }

  function setRewardAvailability(available) {
    Portal.adsAvailable = available === true;
    Portal.rewardedAvailable = Portal.adsAvailable;
    syncRewardControls();
  }

  function scheduleRewardCheck(delayMs) {
    if (rewardCheckTimer) global.clearTimeout(rewardCheckTimer);
    rewardCheckTimer = global.setTimeout(function () {
      rewardCheckTimer = 0;
      refreshRewardAvailability();
    }, delayMs || adCheckIntervalMs);
  }

  function refreshRewardAvailability() {
    if (Portal.platform !== 'vk' || !bridge) return Promise.resolve(false);
    if (rewardCheckPromise) return rewardCheckPromise;
    rewardCheckPromise = send('VKWebAppCheckNativeAds', { ad_format: 'reward' }, requestTimeoutMs)
      .then(function (response) {
        setRewardAvailability(Boolean(response && response.result === true));
        return Portal.adsAvailable;
      })
      .catch(function (error) {
        console.warn('[Moon Janitor VK] Rewarded ad availability check failed:', error);
        setRewardAvailability(false);
        return false;
      })
      .then(function (available) {
        rewardCheckPromise = null;
        scheduleRewardCheck(adCheckIntervalMs);
        return available;
      });
    return rewardCheckPromise;
  }

  function initializeVk() {
    if (initPromise) return initPromise;
    bridge = global.vkBridge || global.vkConnect || null;
    if (!bridge || typeof bridge.send !== 'function') {
      Portal.platform = 'none';
      setRewardAvailability(false);
      initPromise = Promise.resolve('none');
      return initPromise;
    }

    initPromise = send('VKWebAppInit', {}, requestTimeoutMs)
      .then(function (response) {
        if (!response || response.result !== true) throw new Error('VKWebAppInit was not confirmed');
        Portal.platform = 'vk';
        var browserLocale = global.navigator && global.navigator.language;
        Portal.locale = normalizeLocale(browserLocale || Portal.locale);
        return refreshRewardAvailability().then(function () { return 'vk'; });
      })
      .catch(function (error) {
        console.warn('[Moon Janitor VK] VK initialization failed; ads are disabled:', error);
        Portal.platform = 'none';
        setRewardAvailability(false);
        return 'none';
      });
    return initPromise;
  }

  function failRewardedAd(error) {
    if (error) console.warn('[Moon Janitor VK] Rewarded ad failed:', error);
    setRewardAvailability(false);
    scheduleRewardCheck(5000);
    return { completed: false, rewarded: false, shown: false };
  }

  function runAd(kind) {
    if (kind !== 'rewarded' && kind !== 'interstitial') {
      return Promise.resolve({ completed: false, rewarded: false, shown: false });
    }
    if (kind === 'rewarded' && !Portal.adsAvailable) {
      return Promise.resolve({ completed: false, rewarded: false, shown: false });
    }
    if (Portal.platform !== 'vk' || adInProgress) {
      return Promise.resolve({ completed: false, rewarded: false, shown: false });
    }
    adInProgress = true;
    var adParams = { ad_format: kind === 'rewarded' ? 'reward' : 'interstitial' };
    if (kind === 'rewarded') adParams.use_waterfall = false;
    return send('VKWebAppShowNativeAds', adParams, 120000)
      .then(function (response) {
        adInProgress = false;
        var shown = Boolean(response && response.result === true);
        if (kind === 'rewarded') {
          if (!shown) return failRewardedAd();
          scheduleRewardCheck(adCheckIntervalMs);
          return { completed: true, rewarded: true, shown: true };
        }
        return { completed: shown, rewarded: false, shown: shown };
      })
      .catch(function (error) {
        adInProgress = false;
        if (kind === 'rewarded') return failRewardedAd(error);
        console.warn('[Moon Janitor VK] Interstitial ad failed:', error);
        return { completed: false, rewarded: false, shown: false };
      });
  }

  var Portal = {
    version: 'vk-stage-1.0.0',
    debug: false,
    platform: 'none',
    platformLabel: 'vk',
    initialized: false,
    adsAvailable: false,
    rewardedAvailable: false,
    locale: normalizeLocale(global.navigator && global.navigator.language),
    _readyCalled: false,
    _inGameplay: false,

    init: function () {
      var self = this;
      return initializeVk().then(function (platform) {
        self.initialized = true;
        return platform;
      });
    },

    ready: function () { this._readyCalled = true; },
    gameplayStart: function () { this._inGameplay = true; },
    gameplayStop: function () { this._inGameplay = false; },
    happytime: function () {},

    showAd: function (kind) {
      var self = this;
      return this.init().then(function () {
        return runAd(kind);
      }).catch(function (error) {
        if (kind === 'rewarded') return failRewardedAd(error);
        return { completed: false, rewarded: false, shown: false };
      }).then(function (result) {
        self.gameplayStart();
        return result;
      });
    },

    save: function (data) {
      var payload = data && Object.prototype.hasOwnProperty.call(data, CLOUD_KEY) ? data[CLOUD_KEY] : null;
      if (payload === null || payload === undefined) return Promise.resolve(false);
      var raw;
      try { raw = typeof payload === 'string' ? payload : JSON.stringify(payload); }
      catch (error) { return Promise.reject(error); }
      return storageSet(SAVE_KEY, raw);
    },

    load: function () {
      var raw = storageGet(SAVE_KEY);
      var result = {};
      if (raw !== null && raw !== undefined && raw !== '') result[CLOUD_KEY] = raw;
      return Promise.resolve(result);
    },

    player: function () { return Promise.resolve(null); },
    isMobile: function () { return /Android|iPhone|iPad|iPod|Mobile/i.test((global.navigator && global.navigator.userAgent) || ''); },
    refreshRewardAvailability: refreshRewardAvailability
  };

  if (global.document && typeof global.document.addEventListener === 'function') {
    global.document.addEventListener('click', function (event) {
      if (Portal.adsAvailable || !event.target || typeof event.target.closest !== 'function') return;
      if (!event.target.closest(REWARD_SELECTOR)) return;
      event.preventDefault();
      event.stopPropagation();
      if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
    }, true);

    if (typeof global.MutationObserver === 'function' && global.document.documentElement) {
      var observer = new global.MutationObserver(syncRewardControls);
      observer.observe(global.document.documentElement, { childList: true, subtree: true });
    }
    global.document.addEventListener('DOMContentLoaded', syncRewardControls, { once: true });
  }

  if (global.addEventListener) {
    global.addEventListener('pagehide', function () {
      if (rewardCheckTimer) global.clearTimeout(rewardCheckTimer);
      rewardCheckTimer = 0;
    });
  }

  global.Portal = Portal;
  initializeVk();
  syncRewardControls();
})(typeof window !== 'undefined' ? window : this);
