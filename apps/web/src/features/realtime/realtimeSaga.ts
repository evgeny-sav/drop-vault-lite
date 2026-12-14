import type { Action } from '@reduxjs/toolkit';
import { type EventChannel, eventChannel } from 'redux-saga';
import { call, cancelled, fork, put, take, cancel } from 'redux-saga/effects';
import type { Task } from 'redux-saga';
import { io, type Socket } from 'socket.io-client';
import { appConfig } from '../../config/appConfig';
import { authActions } from '../auth/authSlice';
import { realtimeActions } from './realtimeSlice';

function socketChannel(socket: Socket): EventChannel<Action> {
  return eventChannel<Action>((emit) => {
    socket.on('connect', () => emit(realtimeActions.connected()));
    socket.on('disconnect', () => emit(realtimeActions.disconnected()));
    socket.on('offer.stock', (p) => emit(realtimeActions.offerStock(p)));
    socket.on('offer.opened', (p) => emit(realtimeActions.offerOpened(p)));
    socket.on('reservation.updated', (p) => emit(realtimeActions.reservationUpdated(p)));
    socket.on('order.updated', (p) => emit(realtimeActions.orderUpdated(p)));
    return () => socket.disconnect();
  });
}

function* runSocket() {
  // Same origin: the session cookie rides on the handshake and picks the private room on the server.
  const socket = io({ path: appConfig.socketPath, withCredentials: true });
  const channel: EventChannel<Action> = yield call(socketChannel, socket);
  try {
    while (true) {
      const action: Action = yield take(channel);
      yield put(action);
    }
  } finally {
    if ((yield cancelled()) as boolean) channel.close();
  }
}

/** One socket at a time; reconnect when the identity changes so the server re-reads the cookie. */
export function* realtimeSaga() {
  let task: Task = yield fork(runSocket);
  while (true) {
    yield take([authActions.loginSucceeded.type, authActions.loggedOut.type]);
    yield cancel(task);
    task = yield fork(runSocket);
  }
}
