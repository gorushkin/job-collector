import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { registerAdminStatic } from './admin-static/admin-static.js';
import { AppModule } from './app.module.js';
import { createCollectorLogger } from './logging/console-logger.js';
import { createHttpRequestLoggingMiddleware } from './logging/http-request-logging.middleware.js';
import { configureSwagger } from './swagger.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    logger: createCollectorLogger(),
  });
  app.enableShutdownHooks();
  app.use(createHttpRequestLoggingMiddleware());
  configureSwagger(app);
  registerAdminStatic(app);
  await app.listen(process.env.PORT ?? 3000);
}

await bootstrap();
