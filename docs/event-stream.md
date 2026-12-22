# Поток событий вакансий

Collector публикует изменения каталога вакансий в NATS JetStream при сборе и интерактивном поиске. Поток нужен независимым сервисам-потребителям: они сами читают его, хранят свою позицию и применяют к событиям собственные функции. Collector не знает о потребителях, не фильтрует поток и не отправляет уведомления.

## Где читать

- Транспорт: NATS JetStream.
- Stream: `VACANCIES`.
- Subjects: `vacancy.discovered` и `vacancy.updated`; подписка на оба через wildcard — `vacancy.>`.
- Локальная разработка: `nats://localhost:4222` (порт NATS в `compose.dev.yaml`).
- Production: `nats://nats:4222` из сети приложений (`APP_NETWORK`, для проекта — `timeweeb`).
- Аутентификация NATS на этом этапе не включена: доступ ограничен Docker-сетями, наружу порт не публикуется.

Stream создаёт Collector при первом успешном подключении к NATS, когда появляется первое событие. Если потребитель запускается до появления потока, создание consumer может временно завершаться ошибкой «stream not found» — повторите подключение.

## Событие v1

```json
{
  "eventId": "2c0e2a0e-6f8a-4ed3-9d6e-6a4c7f1d0b2a",
  "type": "vacancy.discovered",
  "schemaVersion": 1,
  "occurredAt": "2026-12-21T18:00:00.000Z",
  "vacancy": {
    "id": "0f6a1e4a-8c5f-4ef1-9f0e-0d1e7a2b3c4d",
    "source": "hh",
    "externalId": "123456789",
    "title": "Backend developer",
    "externalUrl": "https://hh.ru/vacancy/123456789",
    "employerName": "Example",
    "salaryText": "от 200 000 ₽",
    "location": "Москва",
    "workFormats": ["REMOTE"],
    "publishedAt": "2026-12-20T10:00:00.000Z",
    "sourceCreatedAt": "2026-12-20T10:00:00.000Z",
    "lastChangedAt": "2026-12-20T10:00:00.000Z",
    "responsesCount": 3,
    "totalResponsesCount": 10,
    "firstSeenAt": "2026-12-21T18:00:00.000Z",
    "lastSeenAt": "2026-12-21T18:00:00.000Z",
    "createdAt": "2026-12-21T18:00:00.000Z",
    "updatedAt": "2026-12-21T18:00:00.000Z"
  }
}
```

Поля события:

| Поле | Значение |
| --- | --- |
| `eventId` | Уникальный UUID события. Его же использует `Nats-Msg-Id` при публикации. |
| `type` | `vacancy.discovered` — вакансия впервые появилась в каталоге; `vacancy.updated` — у существующей вакансии изменилась хотя бы одна из дат `publishedAt`, `sourceCreatedAt`, `lastChangedAt`. |
| `schemaVersion` | Версия контракта; сейчас `1`. |
| `occurredAt` | Момент сохранения изменения в Collector, ISO 8601. |
| `vacancy` | Публичный снимок карточки на момент события. |

В `vacancy` входят все публичные поля каталога, кроме производных `status` и `novelty` и исходного `sourceData`. Отсутствующие значения равны `null`. Идентификатор `vacancy.id` стабилен, а пару `source` + `externalId` удобно использовать как внешний ключ вакансии. Связь с поиском и запуском сбора в событие не входит.

Для вакансии с `VacancyChangeKind = unchanged`, то есть с совпавшими тремя датами, событие не создаётся, даже если её счётчики или другие поля изменились и сохранены в каталоге. Обновление только `lastSeenAt` и изменение только `sourceData` события тоже не создают. События `vacancy.closed` сейчас нет: Collector не моделирует закрытие вакансии.

## Гарантии

- Доставка at-least-once: одно событие может прийти повторно, например после падения потребителя или перезапуска публикатора.
- Событие одной вакансии публикуется в порядке `vacancy.discovered` → `vacancy.updated`. Глобальный порядок событий разных вакансий не гарантируется.
- Stream использует политику `Limits`: без ограничения по возрасту и с лимитом размера 1 ГиБ. При достижении лимита вытесняются самые старые сообщения.
- Потребитель сам отвечает за идемпотентность по `eventId`. Например, можно хранить обработанные `eventId` или использовать уникальный ключ в своей таблице.

`Nats-Msg-Id` помогает JetStream отбросить повторную публикацию в пределах окна дедупликации, но не заменяет идемпотентность потребителя: между обработкой и подтверждением сообщение может быть доставлено повторно.

## Как читать поток

Потребитель создаёт **durable pull consumer**. Имя consumer должно быть стабильным между перезапусками сервиса: позиция, подтверждения и redelivery хранятся на стороне JetStream. Новое имя означает нового потребителя с собственной позицией.

Для TypeScript/Node.js нужны пакеты `@nats-io/transport-node` и `@nats-io/jetstream`:

```bash
pnpm add @nats-io/transport-node @nats-io/jetstream
```

Пример непрерывного чтения:

```ts
import { connect } from '@nats-io/transport-node';
import {
  AckPolicy,
  DeliverPolicy,
  jetstream,
  jetstreamManager,
} from '@nats-io/jetstream';

const STREAM = 'VACANCIES';
const CONSUMER = 'job-hunter-vacancies';

type VacancyEvent = {
  eventId: string;
  type: 'vacancy.discovered' | 'vacancy.updated';
  schemaVersion: 1;
  occurredAt: string;
  vacancy: {
    id: string;
    source: string;
    externalId: string;
    title: string | null;
    externalUrl: string;
    employerName: string | null;
    salaryText: string | null;
    location: string | null;
    workFormats: string[] | null;
    publishedAt: string | null;
    sourceCreatedAt: string | null;
    lastChangedAt: string | null;
    responsesCount: number | null;
    totalResponsesCount: number | null;
    firstSeenAt: string;
    lastSeenAt: string;
    createdAt: string;
    updatedAt: string;
  };
};

async function applyEvent(event: VacancyEvent): Promise<void> {
  // Здесь ваши функции: сохранить вакансию, применить фильтр, записать уведомление.
  // Операция должна быть идемпотентной по event.eventId.
}

const nc = await connect({
  servers: process.env.NATS_URL ?? 'nats://localhost:4222',
  name: 'job-hunter-vacancy-consumer',
});

const jsm = await jetstreamManager(nc);
await jsm.consumers.addOrUpdate(STREAM, {
  durable_name: CONSUMER,
  ack_policy: AckPolicy.Explicit,
  // All — читать сохранённую историю; New — только события после создания consumer.
  deliver_policy: DeliverPolicy.All,
  filter_subject: 'vacancy.>',
});

const js = jetstream(nc);
const consumer = await js.consumers.get(STREAM, CONSUMER);
const messages = await consumer.consume();

for await (const message of messages) {
  const event = message.json<VacancyEvent>();
  try {
    await applyEvent(event);
    message.ack();
  } catch (error) {
    // Не подтверждаем: сообщение будет доставлено повторно.
    console.error('Failed to process vacancy event', event.eventId, error);
  }
}
```

Что важно в примере:

- `DeliverPolicy.All` даёт чтение с начала сохранённой истории. Если нужна только лента с момента запуска, выберите `New`.
- `message.ack()` вызывайте только после успешной обработки. При падении до подтверждения JetStream доставит сообщение снова.
- Не создавайте новый `durable_name` на каждом запуске: это приведёт к повторному чтению всей истории.
- Если обработка стабильно падает, не подтверждайте сообщение бесконечно: предусмотрите ограничение числа попыток (`max_deliver`) или отдельную обработку «ядовитых» сообщений.
- Позицию consumer в NATS хранит JetStream; приложение хранит только свою идемпотентность по `eventId`.

## Ограничения

- Collector не фильтрует поток: все события попадают в него, а выбор нужных вакансий — функция потребителя.
- Collector не хранит подписки, фильтры и адреса доставки потребителей.
- Если потребителю нужна история старше retention, её надо хранить у себя или отдельно читать каталог Collector.
- Telegram-бот не является потребителем этого потока: его уведомления — следующий этап на стороне job-hunter.
