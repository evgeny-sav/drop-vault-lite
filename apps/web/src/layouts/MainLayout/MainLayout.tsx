import { AppBar, Box, Button, Container, Stack, Toolbar, Typography } from '@mui/material';
import LogoutIcon from '@mui/icons-material/Logout';
import { NavLink, Outlet, Link as RouterLink } from 'react-router-dom';
import logo from '../../assets/logo.svg';
import { authActions } from '../../features/auth/authSlice';
import { selectAuth } from '../../features/auth/authSelectors';
import { useAppDispatch, useAppSelector } from '../../hooks/storeHooks';

const navSx = { color: 'text.secondary', '&.active': { color: 'text.primary' } } as const;

export function MainLayout() {
  const dispatch = useAppDispatch();
  const { status, player } = useAppSelector(selectAuth);

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar position="sticky" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Toolbar sx={{ gap: 2 }}>
          <Stack
            component={RouterLink}
            to="/"
            direction="row"
            spacing={1}
            sx={{ alignItems: 'center', color: 'inherit', textDecoration: 'none', mr: 2 }}
          >
            <Box component="img" src={logo} alt="" sx={{ width: 28, height: 28 }} />
            <Typography variant="h6" sx={{ fontWeight: 800 }}>
              DropVault
            </Typography>
          </Stack>
          <Button component={NavLink} to="/" end sx={navSx}>
            Drops
          </Button>
          {status === 'authenticated' && (
            <Button component={NavLink} to="/purchases" sx={navSx}>
              My purchases
            </Button>
          )}
          <Box sx={{ flexGrow: 1 }} />
          {status === 'authenticated' && player && (
            <>
              <Typography variant="body2" color="text.secondary">
                {player.displayName}
              </Typography>
              <Button
                color="inherit"
                startIcon={<LogoutIcon />}
                onClick={() => dispatch(authActions.logoutRequested())}
              >
                Log out
              </Button>
            </>
          )}
          {status === 'anonymous' && (
            <Button variant="contained" component={RouterLink} to="/login">
              Log in
            </Button>
          )}
        </Toolbar>
      </AppBar>
      <Container component="main" maxWidth="lg" sx={{ py: 4 }}>
        <Outlet />
      </Container>
    </Box>
  );
}
