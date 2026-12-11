/* ==========================================================================
   Grand Tokyu Hotel — cookie consent + AdSense loader (Google Consent Mode v2)
   --------------------------------------------------------------------------
   Google AdSense may set advertising cookies and read identifiers. For
   visitors in the EEA, the UK and Switzerland, Google requires prior consent
   obtained through a Google-certified Consent Management Platform.

   To keep the site self-contained, this script acts as the site's own consent
   layer for Google Consent Mode v2:

     • Before any choice is made, ad_storage / ad_user_data / ad_personalization
       / analytics_storage are all DENIED. No advertising cookies are set and
       no personalised ads are requested.
     • After "Accept", the four signals are UPDATED to granted and the AdSense
       library is loaded.
     • After "Reject", everything stays denied and AdSense is never loaded —
       no ads, no ad cookies.

   The choice is remembered in localStorage (key: gth-consent-v1) and can be
   changed at any time from "Cookie settings" in the footer, which calls
   window.gthConsent.open().

   NOTE ON THE CMP: this is a good-faith, Consent-Mode-v2-native implementation
   for a small hotel site. It is NOT a Google-certified CMP. Google's EEA/UK
   policy for AdSense requires a Google-certified CMP (e.g. Google's own
   "Privacy & messaging" consent message, configured in the AdSense dashboard).
   Once that is switched on, it will take over consent automatically; this
   script can then either be left in place (it only loads AdSense after an
   explicit accept here) or removed. See README.md → "Advertising (AdSense)".
   ========================================================================== */
(function () {
  'use strict';

  var STORE_KEY = 'gth-consent-v1';
  /* Fallback publisher ID. tools/build.js also injects window.GTH_ADSENSE from
     its ADSENSE config and fails the build if the two ever disagree. */
  var DEFAULT_CLIENT = 'ca-pub-9117572925263537';
  var config = window.GTH_ADSENSE || {};
  var client = config.client || DEFAULT_CLIENT;
  var ADSENSE_SRC =
    config.src || 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + client;

  var SIGNALS = ['ad_storage', 'ad_user_data', 'ad_personalization', 'analytics_storage'];

  function readChoice() {
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      var val = JSON.parse(raw);
      return val && (val.ads === 'granted' || val.ads === 'denied') ? val : null;
    } catch (err) {
      return null;
    }
  }

  function saveChoice(granted) {
    try {
      window.localStorage.setItem(
        STORE_KEY,
        JSON.stringify({ ads: granted ? 'granted' : 'denied', at: new Date().toISOString() })
      );
    } catch (err) {
      /* private mode / storage disabled — the choice still applies for this page view */
    }
  }

  /* One gtag shim for the whole page: consent commands are queued before
     any Google script exists and replayed once it does. */
  window.dataLayer = window.dataLayer || [];
  window.gtag =
    window.gtag ||
    function () {
      window.dataLayer.push(arguments);
    };

  function updateConsent(granted) {
    var state = {};
    SIGNALS.forEach(function (key) {
      state[key] = granted ? 'granted' : 'denied';
    });
    window.gtag('consent', 'update', state);
  }

  /* Consent defaults must be set before AdSense loads. */
  window.gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'denied',
    wait_for_update: 500
  });
  window.gtag('set', 'ads_data_redaction', true);

  var adsLoaded = false;

  function loadAds() {
    if (adsLoaded) return;
    adsLoaded = true;
    var script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = ADSENSE_SRC;
    document.head.appendChild(script);
  }

  /* ---------- the banner ---------- */
  var banner = null;
  var lastFocus = null;

  function buildBanner() {
    var wrap = document.createElement('div');
    wrap.className = 'ck-banner';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'false');
    wrap.setAttribute('aria-labelledby', 'ck-title');
    wrap.setAttribute('aria-describedby', 'ck-desc');
    wrap.innerHTML =
      '<h2 id="ck-title" class="ck-title">Cookies and advertising</h2>' +
      '<p id="ck-desc" class="ck-text">We use Google AdSense, which may set advertising cookies and read ' +
      'information from your browser to show and measure ads. Nothing advertising-related is loaded until you ' +
      'choose. You can change your mind at any time via <strong>Cookie settings</strong> in the footer. ' +
      'Read the <a href="privacy.html">privacy &amp; cookies policy</a>.</p>' +
      '<div class="ck-actions">' +
      '<button type="button" class="btn btn-primary rounded-pill px-4" data-consent="accept">Accept ads</button>' +
      '<button type="button" class="btn btn-outline-light rounded-pill px-4" data-consent="reject">Reject</button>' +
      '</div>' +
      '<p class="ck-small">Rejecting keeps the site fully usable — only ads are turned off.</p>';
    document.body.appendChild(wrap);
    return wrap;
  }

  function openBanner() {
    lastFocus = document.activeElement;
    if (!banner) banner = buildBanner();
    banner.classList.add('is-open');
    var accept = banner.querySelector('[data-consent="accept"]');
    if (accept) accept.focus();
  }

  function closeBanner() {
    if (banner) banner.classList.remove('is-open');
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  function apply(granted, remember) {
    if (remember) saveChoice(granted);
    updateConsent(granted);
    if (granted) {
      loadAds();
    } else {
      window.gtag('set', 'ads_data_redaction', true);
    }
    closeBanner();
  }

  /* ---------- wiring ---------- */
  document.addEventListener('click', function (event) {
    var button = event.target.closest ? event.target.closest('[data-consent]') : null;
    if (button) {
      var action = button.getAttribute('data-consent');
      if (action === 'accept') apply(true, true);
      if (action === 'reject') apply(false, true);
      if (action === 'settings') {
        event.preventDefault();
        openBanner();
      }
      return;
    }
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && banner && banner.classList.contains('is-open')) {
      /* Escape = no change; fall back to the stored choice, or keep everything denied. */
      var stored = readChoice();
      apply(stored ? stored.ads === 'granted' : false, false);
    }
  });

  window.gthConsent = {
    open: openBanner,
    accept: function () {
      apply(true, true);
    },
    reject: function () {
      apply(false, true);
    },
    get choice() {
      var stored = readChoice();
      return stored ? stored.ads : null;
    }
  };

  var stored = readChoice();
  if (stored) {
    apply(stored.ads === 'granted', false);
  } else {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', openBanner);
    } else {
      openBanner();
    }
  }
})();
