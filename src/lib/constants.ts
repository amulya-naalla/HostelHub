export const ROLES = [
  "STUDENT",
  "WARDEN",
  "SECURITY",
  "MESS_STAFF",
  "LAUNDRY_STAFF",
  "MAINTENANCE",
  "ADMIN",
] as const;

export type Role = (typeof ROLES)[number];

export const STAFF_ROLES: Role[] = [
  "WARDEN",
  "SECURITY",
  "MESS_STAFF",
  "LAUNDRY_STAFF",
  "MAINTENANCE",
  "ADMIN",
];

export const ROLE_LABELS: Record<Role, string> = {
  STUDENT: "Student",
  WARDEN: "Warden",
  SECURITY: "Security",
  MESS_STAFF: "Mess Staff",
  LAUNDRY_STAFF: "Laundry Staff",
  MAINTENANCE: "Maintenance",
  ADMIN: "Admin (HCU)",
};

export const ROLE_HOME: Record<Role, string> = {
  STUDENT: "/dashboard",
  WARDEN: "/staff/warden",
  SECURITY: "/staff/security",
  MESS_STAFF: "/staff/mess",
  LAUNDRY_STAFF: "/staff/laundry",
  MAINTENANCE: "/staff/maintenance",
  ADMIN: "/staff/admin",
};

export const COMPLAINT_CATEGORIES = [
  "laundry",
  "food",
  "rooms",
  "civil",
  "electrical",
  "internet",
  "other",
] as const;

export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

export const COMPLAINT_CATEGORY_LABELS: Record<ComplaintCategory, string> = {
  laundry: "Laundry",
  food: "Food / Mess",
  rooms: "Rooms / Furniture",
  civil: "Civil",
  electrical: "Electrical",
  internet: "Internet / LAN / Wi-Fi",
  other: "Other",
};

export const COMPLAINT_CATEGORY_ROLE: Record<ComplaintCategory, Role> = {
  laundry: "LAUNDRY_STAFF",
  food: "MESS_STAFF",
  rooms: "MAINTENANCE",
  civil: "MAINTENANCE",
  electrical: "MAINTENANCE",
  internet: "MAINTENANCE",
  other: "WARDEN",
};

export const MEAL_TYPES = ["BREAKFAST", "LUNCH", "SNACKS", "DINNER"] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export const MEAL_LABELS: Record<MealType, string> = {
  BREAKFAST: "Breakfast",
  LUNCH: "Lunch",
  SNACKS: "Snacks",
  DINNER: "Dinner",
};

// Default IST meal start times (hour, minute) and slot windows
export const MEAL_START_HOURS_IST: Record<MealType, { hour: number; minute: number; label: string }> = {
  BREAKFAST: { hour: 7, minute: 30, label: "7:30 AM – 9:30 AM" },
  LUNCH: { hour: 12, minute: 0, label: "12:00 PM – 2:15 PM" },
  SNACKS: { hour: 17, minute: 0, label: "5:00 PM – 6:15 PM" },
  DINNER: { hour: 19, minute: 30, label: "7:30 PM – 9:30 PM" },
};

export const LAUNDRY_SERVICES = [
  "washing",
  "drying",
  "ironing",
  "steam_pressing",
  "folding",
  "dry_cleaning",
] as const;
export type LaundryService = (typeof LAUNDRY_SERVICES)[number];

export const LAUNDRY_SERVICE_LABELS: Record<LaundryService, string> = {
  washing: "Washing",
  drying: "Drying",
  ironing: "Ironing",
  steam_pressing: "Steam Pressing",
  folding: "Folding",
  dry_cleaning: "Dry Cleaning",
};

export const LAUNDRY_TREATMENTS = [
  "stain_removal",
  "whitening",
  "starching",
  "colour_protection",
  "wrinkle_free",
] as const;
export type LaundryTreatment = (typeof LAUNDRY_TREATMENTS)[number];

export const LAUNDRY_TREATMENT_LABELS: Record<LaundryTreatment, string> = {
  stain_removal: "Stain Removal",
  whitening: "Whitening",
  starching: "Starching",
  colour_protection: "Colour Protection",
  wrinkle_free: "Wrinkle-Free Finishing",
};

export const GARMENT_TYPES = [
  "Shirt",
  "T-Shirt",
  "Trousers",
  "Jeans",
  "Shorts",
  "Bedsheet",
  "Pillow Cover",
  "Towel",
  "Kurta",
  "Jacket / Hoodie",
  "Socks (pair)",
  "Other",
] as const;

export const FORUM_TOPICS = [
  "GENERAL",
  "HELP",
  "LOST_FOUND",
  "TRAVEL",
  "BUY_SELL",
  "SPORTS",
  "MESS",
  "EVENTS",
] as const;
export type ForumTopic = (typeof FORUM_TOPICS)[number];

export const FORUM_TOPIC_LABELS: Record<ForumTopic, string> = {
  GENERAL: "General",
  HELP: "Help",
  LOST_FOUND: "Lost & Found",
  TRAVEL: "Travel",
  BUY_SELL: "Buy & Sell",
  SPORTS: "Sports",
  MESS: "Mess",
  EVENTS: "Events",
};

export const SEED_HOSTELS: { name: string; cluster: string }[] = [
  { name: "Anandi Joshi", cluster: "Cluster A" },
  { name: "Aryabhatta", cluster: "Cluster A" },
  { name: "Bhabha", cluster: "Cluster A" },
  { name: "Bhaskara", cluster: "Cluster A" },
  { name: "Brahmagupta", cluster: "Cluster A" },
  { name: "Charaka", cluster: "Cluster A" },
  { name: "Gargi", cluster: "Cluster B" },
  { name: "Kalam", cluster: "Cluster A" },
  { name: "Kalpana Chawla", cluster: "Cluster B" },
  { name: "Kapila", cluster: "Cluster A" },
  { name: "Kautilya", cluster: "Cluster A" },
  { name: "Maitreyi", cluster: "Cluster B" },
  { name: "Raman", cluster: "Cluster A" },
  { name: "Ramanuja", cluster: "Cluster A" },
  { name: "Ramanujan", cluster: "Cluster A" },
  { name: "S N Bose", cluster: "Cluster B" },
  { name: "Sarabhai", cluster: "Cluster B" },
  { name: "Sarojini Naidu", cluster: "Cluster B" },
  { name: "Susruta", cluster: "Cluster B" },
  { name: "Varahamihira", cluster: "Cluster B" },
  { name: "Viswesvaraya", cluster: "Cluster B" },
  { name: "Vivekananda", cluster: "Cluster B" },
  { name: "Vyasa", cluster: "Cluster B" },
];

export const DEMO_MODE = process.env.DEMO_MODE === "true";
