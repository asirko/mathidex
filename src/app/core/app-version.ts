/**
 * Version de l'application, injectée au build par `--define` (voir la CI).
 * En local, « dev ».
 */
declare const APP_VERSION: string | undefined;

export const appVersion: string = typeof APP_VERSION === 'string' ? APP_VERSION : 'dev';
