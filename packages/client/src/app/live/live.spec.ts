import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { reloader } from './live';

/** Una risorsa finta: `reload()` non fa niente mentre una richiesta è in corso, come `httpResource`. */
function fakeResource() {
  const isLoading = signal(false);
  let reloads = 0;
  return {
    isLoading,
    reload: () => {
      if (isLoading()) return false;
      reloads++;
      return true;
    },
    reloads: () => reloads,
  };
}

describe('rileggere una risorsa dopo una notifica (ADR-008 D4)', () => {
  it('senza richieste in corso la rilegge subito', () => {
    const resource = fakeResource();
    const r = TestBed.runInInjectionContext(() => reloader(resource));
    r.reload();
    TestBed.tick();
    expect(resource.reloads()).toBe(1);
    expect(r.stale()).toBe(false);
  });

  it('con una richiesta in corso la rilegge quando risponde, ed è vecchia finché non risponde la nuova', () => {
    const resource = fakeResource();
    const r = TestBed.runInInjectionContext(() => reloader(resource));
    resource.isLoading.set(true);
    r.reload();
    TestBed.tick();
    expect(resource.reloads()).toBe(0);
    expect(r.stale()).toBe(true);

    // Arriva la risposta di prima: si rilegge, e la risposta resta vecchia finché la nuova non è partita e arrivata.
    resource.isLoading.set(false);
    TestBed.tick();
    expect(resource.reloads()).toBe(1);
    expect(r.stale()).toBe(true);
    resource.isLoading.set(true);
    TestBed.tick();
    expect(r.stale()).toBe(true);
    resource.isLoading.set(false);
    TestBed.tick();
    expect(r.stale()).toBe(false);
    expect(resource.reloads()).toBe(1);
  });
});
