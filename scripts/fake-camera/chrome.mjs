// Fonctions pures pour trouver et lancer Chrome avec la caméra simulée (E7-07).
import path from 'node:path';

/**
 * Emplacements possibles de Chrome, du plus probable au moins probable. `CHROME_PATH`
 * passe en premier quand il est défini.
 * @param {NodeJS.Platform} platform
 * @param {Record<string, string | undefined>} env
 */
export function chromeCandidates(platform, env) {
  const candidates = [];
  if (env.CHROME_PATH) candidates.push(env.CHROME_PATH);
  switch (platform) {
    case 'win32': {
      const exe = path.win32.join('Google', 'Chrome', 'Application', 'chrome.exe');
      for (const base of [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA]) {
        if (base) candidates.push(path.win32.join(base, exe));
      }
      break;
    }
    case 'darwin':
      candidates.push(
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Chromium.app/Contents/MacOS/Chromium',
      );
      if (env.HOME) {
        candidates.push(
          path.posix.join(env.HOME, 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),
        );
      }
      break;
    default:
      for (const dir of ['/usr/bin', '/usr/local/bin', '/snap/bin']) {
        for (const name of [
          'google-chrome',
          'google-chrome-stable',
          'chromium',
          'chromium-browser',
        ]) {
          candidates.push(path.posix.join(dir, name));
        }
      }
  }
  return candidates;
}

/**
 * Premier Chrome présent. Un `CHROME_PATH` qui ne mène à rien est une erreur, pour ne pas
 * lancer en silence un autre navigateur que celui demandé.
 * @param {(path: string) => boolean} exists
 */
export function findChrome(platform, env, exists) {
  if (env.CHROME_PATH) {
    if (exists(env.CHROME_PATH)) return env.CHROME_PATH;
    throw new Error(`CHROME_PATH ne mène à aucun fichier : ${env.CHROME_PATH}`);
  }
  const chrome = chromeCandidates(platform, env).find(exists);
  if (!chrome) {
    throw new Error('Chrome introuvable : donner son chemin dans la variable CHROME_PATH.');
  }
  return chrome;
}

/** Arguments de Chrome : profil jetable, caméra simulée lue dans `videoPath`, accès accordé. */
export function chromeArgs({ profileDir, videoPath, url }) {
  return [
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-video-capture=${videoPath}`,
    '--use-fake-ui-for-media-stream',
    url,
  ];
}
