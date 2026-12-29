import { Kafka } from 'kafkajs';
import { BALANCE_CREATED_TOPIC } from '@app/common';

export async function ensureKafkaTopics(brokers: string[]): Promise<void> {
  const kafka = new Kafka({ brokers, retry: { retries: 8 } });
  const admin = kafka.admin();

  try {
    await admin.connect();

    await admin.createTopics({
      topics: [
        {
          topic: BALANCE_CREATED_TOPIC,
          numPartitions: 1,
          replicationFactor: 1,
        },
      ],
      waitForLeaders: true,
    });
  } finally {
    await admin.disconnect();
  }
}
