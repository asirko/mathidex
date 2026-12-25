import { TestBed } from '@angular/core/testing';
import { SwUpdate, type VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';

import { AppUpdateService } from './app-update.service';

describe('AppUpdateService', () => {
  let versionUpdates: Subject<VersionEvent>;
  let checkForUpdate: ReturnType<typeof vi.fn>;

  function creer(isEnabled = true): AppUpdateService {
    versionUpdates = new Subject<VersionEvent>();
    checkForUpdate = vi.fn().mockResolvedValue(false);
    TestBed.configureTestingModule({
      providers: [{ provide: SwUpdate, useValue: { isEnabled, versionUpdates, checkForUpdate } }],
    });
    return TestBed.inject(AppUpdateService);
  }

  beforeEach(() => TestBed.resetTestingModule());

  it('signale une nouvelle version prête sans recharger l’app', () => {
    const service = creer();
    service.start();
    expect(checkForUpdate).toHaveBeenCalled();
    expect(service.versionPrete()).toBe(false);

    versionUpdates.next({ type: 'VERSION_DETECTED', version: { hash: 'b' } });
    expect(service.versionPrete()).toBe(false);

    versionUpdates.next({
      type: 'VERSION_READY',
      currentVersion: { hash: 'a' },
      latestVersion: { hash: 'b' },
    });
    expect(service.versionPrete()).toBe(true);
  });

  it('ne fait rien sans service worker', () => {
    const service = creer(false);
    service.start();
    expect(checkForUpdate).not.toHaveBeenCalled();
  });
});
