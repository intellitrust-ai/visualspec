import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { reloader } from './live';

/** A fake resource: `reload()` does nothing while a request is in flight, like `httpResource`. */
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

describe('rereading a resource after a notice (ADR-008 D4)', () => {
  it('without requests in flight it rereads it at once', () => {
    const resource = fakeResource();
    const r = TestBed.runInInjectionContext(() => reloader(resource));
    r.reload();
    TestBed.tick();
    expect(resource.reloads()).toBe(1);
    expect(r.stale()).toBe(false);
  });

  it('with a request in flight it rereads it when it answers, and it is stale until the new one answers', () => {
    const resource = fakeResource();
    const r = TestBed.runInInjectionContext(() => reloader(resource));
    resource.isLoading.set(true);
    r.reload();
    TestBed.tick();
    expect(resource.reloads()).toBe(0);
    expect(r.stale()).toBe(true);

    // The earlier answer arrives: it is reread, and the answer stays stale until the new one has left and arrived.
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
