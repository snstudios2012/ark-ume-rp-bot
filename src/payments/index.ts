export interface PaymentContext {
  guildId: string;
  shopId: string;
  orderId: string;
  buyerId: string;
}

export interface PaymentStrategy {
  readonly type: string;
  describeOrderRequirement(ctx: PaymentContext): string;
}

export const inGameFeePaymentStrategy: PaymentStrategy = {
  type: 'in_game_fee',
  describeOrderRequirement: () =>
    'Drop the listed crafting materials & fees in-game, then tap **Materials Submitted**.',
};

const strategies = new Map<string, PaymentStrategy>([
  [inGameFeePaymentStrategy.type, inGameFeePaymentStrategy],
]);

export function getPaymentStrategy(type: string): PaymentStrategy {
  return strategies.get(type) ?? inGameFeePaymentStrategy;
}
