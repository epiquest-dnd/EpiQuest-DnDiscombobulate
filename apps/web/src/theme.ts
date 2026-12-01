import Aura from '@primeuix/themes/aura';
import { definePreset } from '@primeuix/themes';

export const brand = {
  navy: '#14213D',
  gold: '#F2A900',
  ember: '#B3361C',
  stone: '#5C5C5C',
  parchment: '#F6EFDF',
} as const;

export const DARK_CLASS = 'epiquest-dark';

const surface = {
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
};

const primary = {
  color: '{primary.500}',
  contrastColor: brand.navy,
  hoverColor: '{primary.400}',
  activeColor: '{primary.300}',
};

const focusRing = {
  width: '3px',
  style: 'solid',
  color: '{surface.900}',
  offset: '2px',
  shadow: 'none',
};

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
    },
    focusRing,
    content: { borderRadius: '{border.radius.xl}' },
    formField: {
      borderRadius: '{border.radius.xl}',
      focusRing,
    },
    colorScheme: {
      light: {
        surface,
        primary,
        text: {
          color: '{surface.900}',
          hoverColor: '{surface.900}',
          mutedColor: '{surface.500}',
          hoverMutedColor: '{surface.700}',
        },
        content: { background: '{surface.50}' },
        formField: {
          background: '{surface.0}',
          borderColor: '{surface.500}',
          hoverBorderColor: '{surface.900}',
          focusBorderColor: '{surface.900}',
          invalidBorderColor: '{red.500}',
          color: '{surface.900}',
          placeholderColor: '{surface.500}',
          invalidPlaceholderColor: '{red.600}',
        },
      },
      dark: {
        surface,
        primary,
        text: {
          color: '{surface.50}',
          hoverColor: '{surface.0}',
          mutedColor: '{surface.300}',
          hoverMutedColor: '{surface.200}',
        },
        focusRing: { color: '{primary.500}' },
        content: { background: '{surface.950}' },
        formField: {
          background: '{surface.950}',
          borderColor: '{surface.400}',
          hoverBorderColor: '{surface.200}',
          focusBorderColor: '{primary.500}',
          invalidBorderColor: '{red.200}',
          color: '{surface.50}',
          placeholderColor: '{surface.300}',
          invalidPlaceholderColor: '{red.200}',
          focusRing: { color: '{primary.500}' },
        },
      },
    },
  },
  components: {
    button: {
      colorScheme: {
        light: { root: { primary: { focusRing: { color: '{surface.900}' } } } },
        dark: {
          root: {
            primary: { focusRing: { color: '{primary.500}' } },
            danger: {
              background: '{red.200}',
              hoverBackground: '{red.100}',
              activeBackground: '{red.300}',
              borderColor: '{red.200}',
              hoverBorderColor: '{red.100}',
              activeBorderColor: '{red.300}',
              color: '{surface.900}',
              hoverColor: '{surface.900}',
              activeColor: '{surface.900}',
              focusRing: { color: '{red.200}', shadow: 'none' },
            },
          },
        },
      },
    },
    message: {
      colorScheme: {
        light: {
          error: {
            background: '{red.50}',
            borderColor: '{red.500}',
            color: '{red.600}',
            outlined: { color: '{red.600}', borderColor: '{red.600}' },
            simple: { color: '{red.600}' },
          },
        },
        dark: {
          error: {
            background: '{surface.950}',
            borderColor: '{red.200}',
            color: '{red.200}',
            outlined: { color: '{red.200}', borderColor: '{red.200}' },
            simple: { color: '{red.200}' },
          },
        },
      },
    },
  },
});

export const accessiblePassThrough = {
  listbox: {
    list: { tabindex: 0 },
    hiddenFirstFocusableEl: { tabindex: -1 },
    hiddenLastFocusableEl: { tabindex: -1 },
  },
};

export const themeOptions = {
  preset: EpiQuestPreset,
  options: {
    darkModeSelector: `.${DARK_CLASS}`,
  },
};
