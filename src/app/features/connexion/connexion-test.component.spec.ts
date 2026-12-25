import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';

import { AuthService } from '../../core/auth.service';
import { COMPTES_TEST, jetonTest } from './comptes-test';
import { ConnexionTestComponent } from './connexion-test.component';

describe('jetonTest', () => {
  it('donne le jeton Google non signé du compte du seed', () => {
    expect(JSON.parse(jetonTest(COMPTES_TEST[0]))).toEqual({
      sub: 'google-test-proprietaire',
      email: 'proprietaire@example.com',
      email_verified: true,
      name: 'Propriétaire Test',
    });
  });
});

describe('ConnexionTestComponent', () => {
  let seConnecterAvecJeton: ReturnType<typeof vi.fn>;

  function creer(compteTest?: string): HTMLElement {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { seConnecterAvecJeton } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap(compteTest ? { compteTest } : {}) },
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(ConnexionTestComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    seConnecterAvecJeton = vi.fn(async () => true);
  });

  it('propose un bouton par compte fictif, sans se connecter tout seul', () => {
    const el = creer();
    expect([...el.querySelectorAll('button')].map((b) => b.textContent?.trim())).toEqual([
      'Propriétaire Test',
      'Lecteur Test',
      'Intrus Test',
    ]);
    expect(seConnecterAvecJeton).not.toHaveBeenCalled();
  });

  it('connecte le compte choisi par son jeton', () => {
    const el = creer();
    el.querySelectorAll('button')[1].click();
    expect(seConnecterAvecJeton).toHaveBeenCalledWith(jetonTest(COMPTES_TEST[1]));
  });

  it('connecte sans clic le compte de ?compteTest=, et ignore un compte inconnu', () => {
    creer('proprietaire');
    expect(seConnecterAvecJeton).toHaveBeenCalledWith(jetonTest(COMPTES_TEST[0]));
    seConnecterAvecJeton.mockClear();
    creer('inconnu');
    expect(seConnecterAvecJeton).not.toHaveBeenCalled();
  });

  it('affiche l’erreur d’une connexion de test ratée', async () => {
    seConnecterAvecJeton.mockRejectedValue(new Error('émulateur arrêté'));
    const el = creer('lecteur');
    await vi.waitFor(() => {
      TestBed.tick();
      expect(el.querySelector('[role="alert"]')?.textContent).toContain('émulateur arrêté');
    });
  });
});
