import { prisma } from "./prisma";

export const DEFAULT_SETTINGS: Record<string, { value: string; description: string }> = {
  mess_cutoff_hour_ist: {
    value: "21",
    description: "Hour in IST (0–23) on previous day when meal skips/slot changes lock",
  },
  emergency_security_phone: {
    value: "+91-40-0000-0100",
    description: "Campus security control room (fictional placeholder)",
  },
  emergency_ambulance_phone: {
    value: "+91-40-0000-0108",
    description: "Campus medical / ambulance desk (fictional placeholder)",
  },
  emergency_hcu_phone: {
    value: "+91-40-0000-0111",
    description: "Hostel Coordinating Unit emergency line (fictional placeholder)",
  },
  emergency_services_phone: {
    value: "112",
    description: "National emergency number",
  },
  sports_booking_days_ahead: {
    value: "3",
    description: "Maximum days ahead students can book sports slots",
  },
  sports_max_upcoming: {
    value: "2",
    description: "Maximum upcoming sports bookings per student",
  },
  sports_noshow_block_days: {
    value: "7",
    description: "Days a student is blocked after 3 no-shows in 30 days",
  },
  complaint_daily_limit: {
    value: "5",
    description: "Maximum new complaints a student can submit per day",
  },
};

export async function getSetting(key: string): Promise<string> {
  const row = await prisma.setting.findUnique({ where: { key } });
  if (row) return row.value;
  return DEFAULT_SETTINGS[key]?.value ?? "";
}

export async function getNumberSetting(key: string, fallback: number): Promise<number> {
  const raw = await getSetting(key);
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export async function setSetting(key: string, value: string, description?: string) {
  await prisma.setting.upsert({
    where: { key },
    update: { value, ...(description ? { description } : {}) },
    create: {
      key,
      value,
      description: description ?? DEFAULT_SETTINGS[key]?.description ?? null,
    },
  });
}

export async function getEmergencyNumbers() {
  const [security, ambulance, hcu, national] = await Promise.all([
    getSetting("emergency_security_phone"),
    getSetting("emergency_ambulance_phone"),
    getSetting("emergency_hcu_phone"),
    getSetting("emergency_services_phone"),
  ]);
  return { security, ambulance, hcu, national };
}
