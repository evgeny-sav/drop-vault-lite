import { Global, Module } from '@nestjs/common';
import { HttpPspClient, PspClient } from './psp.client.js';

@Global()
@Module({
  providers: [{ provide: PspClient, useClass: HttpPspClient }],
  exports: [PspClient],
})
export class PspModule {}
