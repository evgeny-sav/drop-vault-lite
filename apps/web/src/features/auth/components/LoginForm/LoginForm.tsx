import { useState, type FormEvent } from 'react';
import { Button, Stack, TextField, Typography } from '@mui/material';
import { ErrorAlert } from '../../../../components/common/ErrorAlert';
import { useAppDispatch, useAppSelector } from '../../../../hooks/storeHooks';
import { selectAuth } from '../../authSelectors';
import { authActions } from '../../authSlice';

export function LoginForm() {
  const dispatch = useAppDispatch();
  const { loginPending, loginError } = useAppSelector(selectAuth);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    dispatch(authActions.loginRequested({ username: username.trim(), password }));
  };

  return (
    <Stack component="form" onSubmit={submit} spacing={2} noValidate>
      <ErrorAlert message={loginError} />
      <TextField
        label="Username"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        autoComplete="username"
        autoFocus
        required
      />
      <TextField
        label="Password"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoComplete="current-password"
        required
      />
      <Button
        type="submit"
        variant="contained"
        size="large"
        disabled={loginPending || !username.trim() || !password}
      >
        {loginPending ? 'Logging in…' : 'Log in'}
      </Button>
      <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>
        Demo players: alice / alice123 · bob / bob123
      </Typography>
    </Stack>
  );
}
