import { ClientKafka } from '@nestjs/microservices';

export class OutboxKafkaClient extends ClientKafka {
  override async connect(): ReturnType<ClientKafka['connect']> {
    if (this.initialized) return super.connect();

    try {
      return await super.connect();
    } catch (error: unknown) {
      try {
        await this.close();
      } catch (closeError: unknown) {
        this.initialized = null;
        this.logger.warn({ closeError }, 'Failed to close Kafka producer');
      }
      throw error;
    }
  }
}
