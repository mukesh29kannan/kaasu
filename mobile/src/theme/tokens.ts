export type ResolvedTheme = 'dark' | 'light';

export interface KaasuColors {
  bg: string;
  bgSecondary: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  borderStrong: string;
  divider: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  primary: string;
  primaryInk: string;
  plinth: string;
  plinthSubtle: string;
  income: string;
  expense: string;
  warning: string;
  danger: string;
}

export const DARK_COLORS: KaasuColors = {
  bg: '#0A0A0A',
  bgSecondary: '#111111',
  surface: '#121212',
  surfaceElevated: '#1C1C1C',
  border: '#282828',
  borderStrong: '#4A4A4A',
  divider: '#222222',
  ink: '#FFFFFF',
  inkSecondary: '#BDBDBD',
  inkMuted: '#999999',
  primary: '#FFFFFF',
  primaryInk: '#0A0A0A',
  plinth: '#6E6E6E',
  plinthSubtle: '#2B2B2B',
  income: '#66BF94',
  expense: '#E86E78',
  warning: '#E3AF54',
  danger: '#E86E78',
};

export const LIGHT_COLORS: KaasuColors = {
  bg: '#F5F5F5',
  bgSecondary: '#EAEAEA',
  surface: '#FFFFFF',
  surfaceElevated: '#F4F4F4',
  border: '#D9D9D9',
  borderStrong: '#242424',
  divider: '#E2E2E2',
  ink: '#0A0A0A',
  inkSecondary: '#4A4A4A',
  inkMuted: '#636363',
  primary: '#0A0A0A',
  primaryInk: '#FFFFFF',
  plinth: '#666666',
  plinthSubtle: '#CCCCCC',
  income: '#256947',
  expense: '#B02834',
  warning: '#915C13',
  danger: '#B02834',
};

export const FONTS = {
  serifBold: 'PlayfairDisplay_700Bold',
  sansRegular: 'PlusJakartaSans_400Regular',
  sansMedium: 'PlusJakartaSans_500Medium',
  sansSemiBold: 'PlusJakartaSans_600SemiBold',
  sansBold: 'PlusJakartaSans_700Bold',
  monoMedium: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_700Bold',
} as const;
