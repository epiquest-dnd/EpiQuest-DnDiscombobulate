import { mount } from '@vue/test-utils';
import { h } from 'vue';
import { describe, expect, it } from 'vitest';
import FormField from './FormField.vue';

function mountField(props: { hint?: string; error?: string }) {
  return mount(FormField, {
    props: { id: 'email', label: 'Email', ...props },
    slots: {
      default: (slot: { id: string; describedBy: string | undefined; invalid: boolean }) =>
        h('input', {
          id: slot.id,
          'aria-describedby': slot.describedBy,
          'aria-invalid': slot.invalid ? 'true' : undefined,
        }),
    },
  });
}

describe('FormField', () => {
  it('relie le label au champ', () => {
    const wrapper = mountField({});
    expect(wrapper.get('label').attributes('for')).toBe('email');
    expect(wrapper.get('input').attributes('id')).toBe('email');
    expect(wrapper.get('input').attributes('aria-describedby')).toBeUndefined();
  });

  it("relie l'aide et l'erreur au champ et le marque invalide", () => {
    const wrapper = mountField({ hint: 'At least 8 characters.', error: 'Too short.' });
    const input = wrapper.get('input');
    expect(input.attributes('aria-describedby')).toBe('email-hint email-error');
    expect(input.attributes('aria-invalid')).toBe('true');
    expect(wrapper.get('#email-hint').text()).toBe('At least 8 characters.');
    expect(wrapper.get('#email-error').text()).toBe('Too short.');
  });
});
