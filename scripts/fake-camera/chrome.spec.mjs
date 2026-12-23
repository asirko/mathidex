import { describe, expect, it } from 'vitest';

import { chromeArgs, chromeCandidates, findChrome } from './chrome.mjs';

describe('chromeCandidates', () => {
  it('essaie CHROME_PATH en premier', () => {
    expect(chromeCandidates('linux', { CHROME_PATH: '/opt/chrome' })[0]).toBe('/opt/chrome');
  });

  it('cherche dans Program Files et LocalAppData sous Windows', () => {
    expect(
      chromeCandidates('win32', {
        PROGRAMFILES: 'C:\\Program Files',
        'PROGRAMFILES(X86)': 'C:\\Program Files (x86)',
        LOCALAPPDATA: 'C:\\Users\\a\\AppData\\Local',
      }),
    ).toEqual([
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Users\\a\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe',
    ]);
  });

  it('cherche dans /Applications sous macOS', () => {
    expect(chromeCandidates('darwin', {})[0]).toBe(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    );
  });

  it('cherche Chrome puis Chromium sous Linux', () => {
    const candidates = chromeCandidates('linux', {});
    expect(candidates[0]).toBe('/usr/bin/google-chrome');
    expect(candidates).toContain('/usr/bin/chromium');
    expect(candidates).toContain('/snap/bin/chromium');
  });
});

describe('findChrome', () => {
  it('prend le premier emplacement présent', () => {
    const exists = (p) => p === '/usr/bin/chromium';
    expect(findChrome('linux', {}, exists)).toBe('/usr/bin/chromium');
  });

  it('prend CHROME_PATH quand il existe', () => {
    expect(findChrome('linux', { CHROME_PATH: '/opt/c' }, () => true)).toBe('/opt/c');
  });

  it('refuse un CHROME_PATH absent au lieu de chercher ailleurs', () => {
    expect(() => findChrome('linux', { CHROME_PATH: '/opt/c' }, (p) => p !== '/opt/c')).toThrow(
      'CHROME_PATH',
    );
  });

  it('signale un Chrome introuvable', () => {
    expect(() => findChrome('linux', {}, () => false)).toThrow('Chrome introuvable');
  });
});

describe('chromeArgs', () => {
  it('lance un profil jetable avec la caméra simulée, accès accordé', () => {
    const args = chromeArgs({
      profileDir: '/tmp/p',
      videoPath: '/v.y4m',
      url: 'http://localhost:4200/ocr-test',
    });
    expect(args).toContain('--user-data-dir=/tmp/p');
    expect(args).toContain('--use-fake-device-for-media-stream');
    expect(args).toContain('--use-file-for-fake-video-capture=/v.y4m');
    expect(args).toContain('--use-fake-ui-for-media-stream');
    expect(args.at(-1)).toBe('http://localhost:4200/ocr-test');
  });
});
