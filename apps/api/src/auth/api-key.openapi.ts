import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, type SchemaObject } from '@nestjs/swagger';

export const unauthorizedErrorOpenApiSchema: SchemaObject = {
  type: 'object',
  required: ['errorCode', 'message'],
  properties: {
    errorCode: { type: 'string', enum: ['UNAUTHORIZED'] },
    message: { type: 'string' },
  },
};

export function ApiKeyProtected(): MethodDecorator & ClassDecorator {
  return applyDecorators(
    ApiBearerAuth(),
    ApiResponse({
      status: 401,
      description: 'Ключ доступа не принят',
      schema: unauthorizedErrorOpenApiSchema,
    }),
  );
}
