import { describe, it, expect } from 'vitest';
import { isInAppBrowser } from './pwa';

const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const CHROME_ANDROID = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';

describe('isInAppBrowser', () => {
  it('ne signale pas Safari ni Chrome', () => {
    expect(isInAppBrowser(SAFARI)).toBe(false);
    expect(isInAppBrowser(CHROME_ANDROID)).toBe(false);
  });
  it('detecte TikTok, Instagram et Snapchat', () => {
    expect(isInAppBrowser(SAFARI.replace('Safari/604.1', 'musical_ly_32.0 BytedanceWebview'))).toBe(true);
    expect(isInAppBrowser(CHROME_ANDROID + ' Instagram 300.0')).toBe(true);
    expect(isInAppBrowser(SAFARI + ' Snapchat/12.0')).toBe(true);
  });
  it('detecte une WebView iOS generique sans jeton Safari', () => {
    expect(isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148')).toBe(true);
  });
});
