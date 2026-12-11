import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getArBrowserHelp, getOpenInChromeUrl } from './browserSupport.ts';

const UA = {
  safariIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  chromeIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.153 Mobile/15E148 Safari/604.1',
  firefoxIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/127.0 Mobile/15E148 Safari/605.1.15',
  instagramIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.20.113',
  webviewIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  samsungAndroid: 'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36',
  firefoxAndroid: 'Mozilla/5.0 (Android 14; Mobile; rv:128.0) Gecko/128.0 Firefox/128.0',
  whatsappAndroid: 'Mozilla/5.0 (Linux; Android 13; Pixel 6 Build/TQ3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36',
  googleAppAndroid: 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36 GSA/15.25.33.29.arm64',
  desktopChrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
};

test('Safari on iPhone is fine', () => {
  const h = getArBrowserHelp(UA.safariIphone);
  assert.equal(h.needsDifferentBrowser, false);
  assert.equal(h.browser, 'Safari');
});

test('iPhone Chrome, Firefox, Instagram and bare web views must switch to Safari', () => {
  for (const ua of [UA.chromeIphone, UA.firefoxIphone, UA.instagramIphone, UA.webviewIphone]) {
    const h = getArBrowserHelp(ua);
    assert.equal(h.platform, 'ios', ua);
    assert.equal(h.needsDifferentBrowser, true, ua);
    assert.equal(h.recommended, 'Safari', ua);
    assert.match(h.message, /Safari/);
  }
  assert.equal(getArBrowserHelp(UA.chromeIphone).browser, 'Chrome');
});

test('Chrome, Samsung Internet and the Google app on Android are fine', () => {
  for (const ua of [UA.chromeAndroid, UA.samsungAndroid, UA.googleAppAndroid]) {
    const h = getArBrowserHelp(ua);
    assert.equal(h.platform, 'android');
    assert.equal(h.needsDifferentBrowser, false, ua);
  }
});

test('Android Firefox and in-app web views must switch to Chrome', () => {
  for (const ua of [UA.firefoxAndroid, UA.whatsappAndroid]) {
    const h = getArBrowserHelp(ua);
    assert.equal(h.needsDifferentBrowser, true, ua);
    assert.equal(h.recommended, 'Chrome');
  }
});

test('desktop is told to use a phone', () => {
  const h = getArBrowserHelp(UA.desktopChrome);
  assert.equal(h.platform, 'desktop');
  assert.equal(h.isMobile, false);
  assert.match(h.message, /phone/);
});

test('open-in-Chrome link keeps the path, query and scheme', () => {
  const u = getOpenInChromeUrl('http://site.example.com/subashs/chair?variant=c2&mode=ar');
  assert.ok(u && u.startsWith('intent://site.example.com/subashs/chair?variant=c2&mode=ar#Intent;scheme=http;package=com.android.chrome;'));
  assert.equal(getOpenInChromeUrl('not a url'), null);
});
