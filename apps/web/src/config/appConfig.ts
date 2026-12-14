/** Same-origin paths: nginx (and the Vite dev server) proxy them to the api, so cookies and the socket origin just work. */
export const appConfig = {
  apiBaseUrl: '/api/v1',
  socketPath: '/socket.io',
} as const;
