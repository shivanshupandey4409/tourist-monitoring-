// Design tokens shared by every screen. One brand colour (the same teal as the admin
// dashboard), neutral greys for text and surfaces, and one colour per status.
const colors = {
  primary: "#1F7A8C",
  primaryDark: "#17606E",
  primarySoft: "#E8F3F5",

  danger: "#D92D20",
  dangerDark: "#B42318",
  dangerSoft: "#FEF3F2",
  warning: "#B54708",
  warningSoft: "#FFFAEB",
  success: "#067647",
  successSoft: "#ECFDF3",

  text: "#101828",
  textSecondary: "#475467",
  textMuted: "#667085",
  placeholder: "#98A2B3",

  background: "#F5F6F8",
  surface: "#FFFFFF",
  border: "#EAECF0",
  borderStrong: "#D0D5DD",
  white: "#FFFFFF",

  // kept for components/GradientBackground.tsx
  backgroundGradient: { start: "#F5F6F8", end: "#F5F6F8" },
};

const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 };

const radius = { sm: 8, md: 12, lg: 16, xl: 20, full: 999 };

const font = { xs: 12, sm: 13, md: 15, lg: 17, xl: 20, xxl: 24, display: 30 };

const shadow = {
  card: {
    shadowColor: "#101828",
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  raised: {
    shadowColor: "#101828",
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
};

const theme = { colors, spacing, radius, font, shadow };

export type Theme = typeof theme;
export default theme;
