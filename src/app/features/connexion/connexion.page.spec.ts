import { Component, Type, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { AuthService } from '../../core/auth.service';
import { CONNEXION_TEST } from '../../core/connexion-test';
import { ConnexionPage } from './connexion.page';
import { messageCompteNonAutorise, messageErreurConnexion } from './message-erreur';

describe('messageErreurConnexion', () => {
  it('distingue popup bloquée, réseau et autre erreur', () => {
    expect(messageErreurConnexion({ code: 'auth/popup-blocked' }).titre).toContain(
      "n'a pas pu s'ouvrir",
    );
    expect(messageErreurConnexion({ code: 'auth/network-request-failed' }).titre).toBe(
      "Pas d'Internet",
    );
    expect(messageErreurConnexion({ code: 'auth/internal-error' }).titre).toBe(
      "La connexion n'a pas marché",
    );
    expect(messageErreurConnexion(new Error('boum')).titre).toBe("La connexion n'a pas marché");
    expect(messageErreurConnexion(null).titre).toBe("La connexion n'a pas marché");
  });

  it("donne le message réseau quand le contrôle d'accès ne joint pas Firestore", () => {
    expect(messageErreurConnexion({ code: 'unavailable' }).titre).toBe("Pas d'Internet");
    expect(messageErreurConnexion({ code: 'deadline-exceeded' }).titre).toBe("Pas d'Internet");
  });
});

describe('messageCompteNonAutorise', () => {
  it('nomme le compte utilisé et renvoie vers un parent', () => {
    const message = messageCompteNonAutorise('mathis@example.com');
    expect(message.titre).toBe('Ce compte ne peut pas encore entrer dans Mathidex');
    expect(message.detail).toContain('mathis@example.com');
    expect(message.detail).toContain('Demande à un parent');
  });

  it('reste lisible sans e-mail', () => {
    expect(messageCompteNonAutorise(null).detail).toMatch(/^Ce compte n'est pas sur la liste/);
  });
});

describe('ConnexionPage', () => {
  let connecte: ReturnType<typeof signal<boolean>>;
  let refus: ReturnType<typeof signal<{ email: string | null } | null>>;
  let seConnecter: ReturnType<typeof vi.fn>;
  let navigateByUrl: ReturnType<typeof vi.fn>;

  function creer(
    retour?: string,
    connexionTest: Type<unknown> | null = null,
  ): { fixture: ComponentFixture<ConnexionPage>; el: HTMLElement } {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { connecte, refus, seConnecter } },
        { provide: Router, useValue: { navigateByUrl } },
        { provide: CONNEXION_TEST, useValue: connexionTest },
      ],
    });
    const fixture = TestBed.createComponent(ConnexionPage);
    if (retour) fixture.componentRef.setInput('retour', retour);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const bouton = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button.google')!;

  beforeEach(() => {
    TestBed.resetTestingModule();
    connecte = signal(false);
    refus = signal(null);
    seConnecter = vi.fn(async () => true);
    navigateByUrl = vi.fn(async () => true);
  });

  it('n’affiche aucune connexion de test en production', () => {
    const { el } = creer();
    expect(el.textContent).not.toContain('test');
  });

  it('affiche le bloc de connexion de test sur les émulateurs', () => {
    @Component({ selector: 'app-bloc-test', template: '<p>bloc de test</p>' })
    class BlocTest {}
    const { el } = creer(undefined, BlocTest);
    expect(el.textContent).toContain('bloc de test');
  });

  it('propose de se connecter avec Google, sans erreur affichée', () => {
    const { el } = creer();
    expect(bouton(el).textContent?.trim()).toBe('Se connecter avec Google');
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });

  it('montre la connexion en cours et bloque un second appui', async () => {
    let terminer!: (v: boolean) => void;
    seConnecter.mockReturnValue(new Promise<boolean>((r) => (terminer = r)));
    const { fixture, el } = creer();

    bouton(el).click();
    fixture.detectChanges();
    expect(bouton(el).textContent?.trim()).toBe('Connexion en cours…');
    expect(bouton(el).disabled).toBe(true);
    expect(bouton(el).getAttribute('aria-busy')).toBe('true');

    bouton(el).click(); // ignoré : déjà en cours
    terminer(true);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(bouton(el).disabled).toBe(false);
    });
    expect(seConnecter).toHaveBeenCalledTimes(1);
  });

  it("n'affiche rien si la popup est fermée", async () => {
    seConnecter.mockResolvedValue(false);
    const { fixture, el } = creer();
    bouton(el).click();
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it("affiche un message lisible si la connexion échoue, puis l'efface au nouvel essai", async () => {
    seConnecter.mockRejectedValueOnce({ code: 'auth/network-request-failed' });
    const { fixture, el } = creer();
    bouton(el).click();
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain("Pas d'Internet");

    seConnecter.mockReturnValueOnce(new Promise(() => undefined));
    bouton(el).click();
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });

  it('affiche le refus du compte, avec son e-mail, sans quitter la page', async () => {
    seConnecter.mockImplementation(async () => {
      refus.set({ email: 'intrus@example.com' });
      return false;
    });
    const { fixture, el } = creer();
    bouton(el).click();
    await fixture.whenStable();
    const alerte = el.querySelector('[role="alert"]')?.textContent ?? '';
    expect(alerte).toContain('ne peut pas encore entrer');
    expect(alerte).toContain('intrus@example.com');
    expect(navigateByUrl).not.toHaveBeenCalled();
    expect(bouton(el).disabled).toBe(false);
  });

  it('affiche le refus constaté à la restauration de la session', () => {
    refus.set({ email: 'intrus@example.com' });
    const { el } = creer();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('intrus@example.com');
  });

  it("affiche le message réseau si le contrôle d'accès échoue hors ligne", async () => {
    seConnecter.mockRejectedValueOnce({ code: 'unavailable' });
    const { fixture, el } = creer();
    bouton(el).click();
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain("Pas d'Internet");
  });

  it("revient à l'URL demandée une fois connecté", async () => {
    const { fixture } = creer('/series');
    connecte.set(true);
    await fixture.whenStable();
    expect(navigateByUrl).toHaveBeenCalledWith('/series');
  });

  it("va à la collection sans URL de retour (ou si elle n'est pas interne)", async () => {
    const { fixture } = creer('https://exemple.com');
    connecte.set(true);
    await fixture.whenStable();
    expect(navigateByUrl).toHaveBeenCalledWith('/collection');
  });
});
