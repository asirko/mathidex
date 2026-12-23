import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ADMIN_FIRESTORE, AdminService } from './admin.service';
import { AuthService } from './auth.service';

describe('AdminService', () => {
  let connecte: ReturnType<typeof signal<boolean>>;
  let utilisateur: ReturnType<typeof signal<{ uid: string } | null>>;
  let existe: ReturnType<typeof vi.fn>;

  function creer(): AdminService {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { connecte, utilisateur } },
        { provide: ADMIN_FIRESTORE, useValue: { existe } },
      ],
    });
    return TestBed.inject(AdminService);
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    connecte = signal(true);
    utilisateur = signal<{ uid: string } | null>({ uid: 'uid-papa' });
    existe = vi.fn(async (uid: string) => uid === 'uid-papa');
  });

  it('lit admins/{uid} et le garde en cache', async () => {
    const admin = creer();
    expect(admin.estAdmin()).toBe(false);
    await expect(admin.verifier()).resolves.toBe(true);
    expect(admin.estAdmin()).toBe(true);
    await admin.verifier();
    expect(existe).toHaveBeenCalledOnce();
    expect(existe).toHaveBeenCalledWith('uid-papa');
  });

  it('partage une lecture en cours', async () => {
    const admin = creer();
    await Promise.all([admin.verifier(), admin.verifier()]);
    expect(existe).toHaveBeenCalledOnce();
  });

  it("n'est pas admin sans document", async () => {
    utilisateur.set({ uid: 'uid-zoe' });
    const admin = creer();
    await expect(admin.verifier()).resolves.toBe(false);
    expect(admin.estAdmin()).toBe(false);
  });

  it("n'interroge pas Firestore sans utilisateur autorisé", async () => {
    connecte.set(false);
    const admin = creer();
    await expect(admin.verifier()).resolves.toBe(false);
    expect(existe).not.toHaveBeenCalled();
  });

  it('une erreur vaut « non » et la lecture est retentée ensuite', async () => {
    existe.mockRejectedValueOnce({ code: 'unavailable' });
    const admin = creer();
    await expect(admin.verifier()).resolves.toBe(false);
    await expect(admin.verifier()).resolves.toBe(true);
    expect(existe).toHaveBeenCalledTimes(2);
  });

  it("suit l'utilisateur connecté : un autre compte est vérifié à nouveau", async () => {
    const admin = creer();
    await admin.verifier();
    utilisateur.set({ uid: 'uid-zoe' });
    expect(admin.estAdmin()).toBe(false);
    await expect(admin.verifier()).resolves.toBe(false);
    expect(existe).toHaveBeenLastCalledWith('uid-zoe');

    connecte.set(false);
    utilisateur.set({ uid: 'uid-papa' });
    expect(admin.estAdmin()).toBe(false);
  });
});
