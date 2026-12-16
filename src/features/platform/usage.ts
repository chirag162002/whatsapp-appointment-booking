// Meta charges the clinic per message. These are estimates from third-party
// pages (docs/TECH_STACK.md), with 18% GST, not Meta's rate card.
const RUPEES_PER_MESSAGE: Record<string, number> = { utility: 0.115, service: 0.115, marketing: 0.86 };

export const estimatedPaise = (category: string, messages: number) =>
  Math.round(messages * (RUPEES_PER_MESSAGE[category] ?? RUPEES_PER_MESSAGE.utility!) * 1.18 * 100);
