import { BadGatewayException, Injectable } from '@nestjs/common';
import {
  HhConnectorClient,
  HhConnectorError,
  type ConnectorDiagnostics,
} from './hh-connector.client.js';

@Injectable()
export class HhConnectorDiagnosticsService {
  constructor(private readonly connector: HhConnectorClient) {}

  async getDiagnostics(): Promise<ConnectorDiagnostics> {
    try {
      return await this.connector.fetchDiagnostics();
    } catch (error) {
      if (error instanceof HhConnectorError) {
        throw new BadGatewayException({
          errorCode: error.code,
          message: 'HH Connector diagnostics request failed',
          statusCode: 502,
          error: 'Bad Gateway',
        });
      }
      throw error;
    }
  }
}
