import { createApp } from 'vue';
import App from './App.vue';
import { createAppI18n } from './i18n.ts';
import { router } from './router.ts';
import PrimeVue from 'primevue/config';
import { accessiblePassThrough, DARK_CLASS, themeOptions } from './theme.ts';
import '@fontsource-variable/inter';
import '@fontsource-variable/lora';
import './tokens.css';

const i18n = createAppI18n();
// La langue lue par les lecteurs d'écran suit la langue active (ADR-0004).
document.documentElement.lang = i18n.global.locale.value;
document.documentElement.classList.add(DARK_CLASS);

createApp(App)
  .use(i18n)
  .use(router)
  .use(PrimeVue, { theme: themeOptions, pt: accessiblePassThrough })
  .mount('#app');
