import { createPspApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const { app } = createPspApp(config);
app.listen(config.port, () => {
  console.log(
    `mock PSP on :${config.port} (public ${config.publicUrl}), webhooks to ${config.webhookUrl}` +
      (config.failRefunds ? ', refunds FAIL' : ''),
  );
});
