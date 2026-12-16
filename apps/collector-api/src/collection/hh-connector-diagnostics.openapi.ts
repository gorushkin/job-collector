import { z } from 'zod';
import type { SchemaObject } from '@nestjs/swagger';
import { connectorDiagnosticsSchema } from './hh-connector.client.js';

export const hhConnectorDiagnosticsResponseOpenApiSchema = z.toJSONSchema(
  connectorDiagnosticsSchema,
  { target: 'openapi-3.0' },
) as unknown as SchemaObject;

export const hhConnectorDiagnosticsErrorOpenApiSchema: SchemaObject = {
  type: 'object',
  required: ['errorCode', 'message', 'statusCode', 'error'],
  properties: {
    errorCode: {
      type: 'string',
      description:
        'HH_CONNECTOR_UNAVAILABLE, HH_CONNECTOR_TIMEOUT, HH_CONNECTOR_INVALID_RESPONSE '
        + 'или HH_CONNECTOR_HTTP_<status>',
    },
    message: { type: 'string' },
    statusCode: { type: 'integer', enum: [502] },
    error: { type: 'string' },
  },
};
