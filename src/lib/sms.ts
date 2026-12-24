import { prisma } from "./prisma";

export interface SmsProvider {
  send(toNumber: string, body: string, context?: string): Promise<void>;
}

class DemoSmsProvider implements SmsProvider {
  async send(toNumber: string, body: string, context = "GENERAL"): Promise<void> {
    await prisma.smsOutbox.create({
      data: {
        toNumber,
        body,
        context,
      },
    });
  }
}

export function getSmsProvider(): SmsProvider {
  // Demo mode writes all SMS messages to SmsOutbox so /demo/sms displays them.
  // Swap this factory when integrating a real SMS gateway.
  return new DemoSmsProvider();
}
