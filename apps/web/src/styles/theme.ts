import { createTheme } from '@mui/material/styles';

/** Dark "game store" theme: one violet accent, a gold highlight for drops and prices. */
export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: '#7c4dff' },
    secondary: { main: '#ffc94d' },
    background: { default: '#0d0e14', paper: '#161823' },
    success: { main: '#3ddc84' },
    error: { main: '#ff5c7a' },
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    h1: { fontWeight: 800 },
    h4: { fontWeight: 700 },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
    MuiAppBar: {
      styleOverrides: {
        root: { backgroundColor: 'rgba(13, 14, 20, 0.85)', backdropFilter: 'blur(8px)' },
      },
    },
  },
});
