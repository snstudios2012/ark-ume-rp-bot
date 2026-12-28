export interface DeliveryContext {
  guildId: string;
  shopId: string;
  orderId: string;
  buyerId: string;
}

export interface DeliveryStrategy {
  readonly type: string;
  describeDeliveryMode(ctx: DeliveryContext): string;
}

export const ticketChannelDeliveryStrategy: DeliveryStrategy = {
  type: 'ticket_channel',
  describeDeliveryMode: () =>
    'Private ticket channel for coordination, pickup, and transcript archiving.',
};

const strategies = new Map<string, DeliveryStrategy>([
  [ticketChannelDeliveryStrategy.type, ticketChannelDeliveryStrategy],
]);

export function getDeliveryStrategy(type: string): DeliveryStrategy {
  return strategies.get(type) ?? ticketChannelDeliveryStrategy;
}
