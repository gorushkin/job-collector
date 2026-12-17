import { BadGatewayException, Injectable } from '@nestjs/common';
import {
  HhConnectorClient,
  HhConnectorError,
  type ConnectorPage,
  type VacancyCard,
} from '../collection/hh-connector.client.js';
import { DatabaseService } from '../db/database.service.js';
import type { Vacancy } from '../db/schema.js';
import { upsertVacancyCards } from '../vacancies/vacancy-upsert.js';
import type { InteractiveSearchRequest } from './interactive-search.validation.js';

export type InteractiveSearchVacancy = Omit<Vacancy, 'sourceData'>;

export interface InteractiveSearchPage {
  items: InteractiveSearchVacancy[];
  page: number;
  hasNextPage: boolean | null;
}

function uniqueCards(cards: VacancyCard[]): VacancyCard[] {
  const seen = new Set<string>();
  const unique: VacancyCard[] = [];
  for (const card of cards) {
    if (seen.has(card.id)) {
      continue;
    }
    seen.add(card.id);
    unique.push(card);
  }
  return unique;
}

function toSearchVacancy(vacancy: Vacancy): InteractiveSearchVacancy {
  const { sourceData: _sourceData, ...rest } = vacancy;
  return rest;
}

@Injectable()
export class InteractiveSearchService {
  constructor(
    private readonly database: DatabaseService,
    private readonly connector: HhConnectorClient,
  ) {}

  async search(input: InteractiveSearchRequest): Promise<InteractiveSearchPage> {
    let connectorPage: ConnectorPage;
    try {
      connectorPage = await this.connector.fetchPage(input.filters, input.page - 1);
    } catch (error) {
      if (error instanceof HhConnectorError) {
        throw new BadGatewayException({
          errorCode: error.code,
          message: 'HH Connector search request failed',
          statusCode: 502,
          error: 'Bad Gateway',
        });
      }
      throw error;
    }

    const cards = uniqueCards(connectorPage.items);
    const items = await this.database.db.transaction(async (tx) => {
      const saved = await upsertVacancyCards(tx, cards, new Date());
      return saved.items.map(toSearchVacancy);
    });

    return {
      items,
      page: input.page,
      hasNextPage: connectorPage.hasNextPage,
    };
  }
}
