import { flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App.vue';
import { createAppI18n } from './i18n.ts';
import { router } from './router.ts';
import { themeOptions } from './theme.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('envoie un visiteur non connecté sur la page de connexion', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ code: 'auth.unauthenticated' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          }),
      ),
    );

    await router.push('/');
    await router.isReady();
    const wrapper = mount(App, {
      global: { plugins: [createAppI18n(), router, [PrimeVue, { theme: themeOptions }]] },
    });
    await flushPromises();

    expect(router.currentRoute.value.path).toBe('/login');
    expect(router.currentRoute.value.query.redirect).toBe('/');
    expect(wrapper.get('main h1').text()).toBe('Sign in to roll');
    expect(document.title).toBe('Sign in · Discombobulate');
    expect(wrapper.get('.brand__name [aria-hidden="true"]').text()).toBe('DnDiscombobulate');
    expect(wrapper.get('.visually-hidden').text()).toBe('Do Not Discombobulate');
    expect(wrapper.get('footer').text()).toBe(
      'Unofficial project, not approved or sponsored by Wizards of the Coast.',
    );
  });
});
