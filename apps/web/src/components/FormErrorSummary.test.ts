import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { createAppI18n } from '../i18n.ts';
import FormErrorSummary from './FormErrorSummary.vue';

const global = { plugins: [createAppI18n()] };

describe('FormErrorSummary', () => {
  it("n'affiche rien sans erreur", () => {
    const wrapper = mount(FormErrorSummary, { props: { errors: [] }, global });
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });

  it('annonce le nombre de problèmes au singulier et au pluriel', () => {
    const one = mount(FormErrorSummary, {
      props: { errors: [{ fieldId: 'email', message: 'Enter your email.' }] },
      global,
    });
    expect(one.get('[role="alert"] h2').text()).toBe('1 problem to fix');

    const two = mount(FormErrorSummary, {
      props: {
        errors: [
          { fieldId: 'email', message: 'Enter your email.' },
          { fieldId: 'password', message: 'Enter your password.' },
        ],
      },
      global,
    });
    expect(two.get('h2').text()).toBe('2 problems to fix');
  });

  it('place le focus sur le champ quand on suit un lien', async () => {
    const field = document.createElement('input');
    field.id = 'email';
    document.body.append(field);
    const wrapper = mount(FormErrorSummary, {
      props: { errors: [{ fieldId: 'email', message: 'Enter your email.' }] },
      global,
      attachTo: document.body,
    });

    await wrapper.get('a[href="#email"]').trigger('click');

    expect(document.activeElement).toBe(field);
    wrapper.unmount();
    field.remove();
  });
});
