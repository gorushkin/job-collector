import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { registerAdminStatic } from './admin-static/admin-static.js';
import { AppModule } from './app.module.js';
import { configureSwagger } from './swagger.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  configureSwagger(app);
  registerAdminStatic(app);
  await app.listen(process.env.PORT ?? 3000);
}

await bootstrap();
