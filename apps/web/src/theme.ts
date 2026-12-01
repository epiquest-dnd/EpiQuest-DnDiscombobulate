import Aura from '@primeuix/themes/aura';
import { definePreset } from '@primeuix/themes';

export const brand = {
  navy: '#14213D',
  gold: '#F2A900',
  ember: '#B3361C',
  stone: '#5C5C5C',
  parchment: '#F6EFDF',
} as const;

export const EpiQuestPreset = definePreset(Aura, {
  primitive: {
    borderRadius: { xl: '12px' },
    red: {
      50: '#FBEDEA',
      100: '#F4CFC7',
      200: '#E8A496',
      300: '#D97764',
      400: '#C7533C',
      500: brand.ember,
      600: '#962C17',
      700: '#782312',
      800: '#5B1A0D',
      900: '#3E1209',
      950: '#2A0C06',
    },
  },
  semantic: {
    typography: {
      fontFamily: "'Inter Variable', system-ui, sans-serif",
      fontSize: '1rem',
    },
    primary: {
      50: '#FEF8E6',
      100: '#FDEDBF',
      200: '#FBDF8C',
      300: '#F8CD52',
      400: '#F5BC24',
      500: brand.gold,
      600: '#CC8E00',
      700: '#A37200',
      800: '#7A5500',
      900: '#573D00',
      950: '#3A2800',
      color: '{primary.500}',
      contrastColor: brand.navy,
      hoverColor: '{primary.400}',
      activeColor: '{primary.300}',
    },
    surface: {
      0: '#FFFDF8',
      50: brand.parchment,
      100: '#ECE3CE',
      200: '#DDD2BA',
      300: '#C4B9A2',
      400: '#9C937F',
      500: brand.stone,
      600: '#4A4D55',
      700: '#353C4C',
      800: '#232D45',
      900: brand.navy,
      950: '#0C152A',
    },
    text: {
      color: 'light-dark({surface.900}, {surface.50})',
      hoverColor: 'light-dark({surface.900}, {surface.0})',
      mutedColor: 'light-dark({surface.500}, {surface.300})',
      hoverMutedColor: 'light-dark({surface.700}, {surface.200})',
    },
    focusRing: {
      width: '3px',
      style: 'solid',
      color: 'light-dark({surface.900}, {primary.500})',
      offset: '2px',
      shadow: 'none',
    },
    content: {
      background: 'light-dark({surface.50}, {surface.950})',
      borderRadius: '{border.radius.xl}',
    },
    formField: {
      borderRadius: '{border.radius.xl}',
      background: 'light-dark({surface.0}, {surface.950})',
      borderColor: 'light-dark({surface.500}, {surface.400})',
      hoverBorderColor: 'light-dark({surface.900}, {surface.200})',
      focusBorderColor: 'light-dark({surface.900}, {primary.500})',
      invalidBorderColor: 'light-dark({red.500}, {red.200})',
      color: 'light-dark({surface.900}, {surface.50})',
      placeholderColor: 'light-dark({surface.500}, {surface.300})',
      invalidPlaceholderColor: 'light-dark({red.600}, {red.200})',
      focusRing: {
        width: '3px',
        style: 'solid',
        color: 'light-dark({surface.900}, {primary.500})',
        offset: '2px',
        shadow: 'none',
      },
    },
  },
  components: {
    button: {
      root: {
        primary: {
          focusRing: { color: 'light-dark({surface.900}, {primary.500})' },
        },
      },
    },
    message: {
      error: {
        background: 'light-dark({red.50}, {surface.950})',
        borderColor: 'light-dark({red.500}, {red.200})',
        color: 'light-dark({red.600}, {red.200})',
        outlined: {
          color: 'light-dark({red.600}, {red.200})',
          borderColor: 'light-dark({red.600}, {red.200})',
        },
        simple: {
          color: 'light-dark({red.600}, {red.200})',
        },
      },
    },
  },
});

export const DARK_CLASS = 'epiquest-dark';

export const themeOptions = {
  preset: EpiQuestPreset,
  options: {
    darkModeSelector: `.${DARK_CLASS}`,
  },
};
