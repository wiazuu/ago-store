export function signEvent(
  type: string,
  object: unknown,
  secret: string,
  id?: string,
): { payload: string; signature: string };
export function startFakeStripe(options: {
  port: number;
  webhookSecret: string;
  webhookUrl?: string;
}): Promise<{ close: () => Promise<void> | void } & Record<string, unknown>>;
