import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  SEED_HOSTELS,
  MEAL_TYPES,
  MEAL_START_HOURS_IST,
  COMPLAINT_CATEGORY_ROLE,
} from "../src/lib/constants";
import {
  getIstDateString,
  getIstMonthString,
  addDaysToDateString,
  istToUtc,
} from "../src/lib/time";
import { DEFAULT_SETTINGS } from "../src/lib/settings";
import { generateShortCode } from "../src/lib/crypto";

const prisma = new PrismaClient();

const DEMO_PASSWORD = "Password@123";

const FIRST_NAMES = [
  "Aarav", "Ananya", "Arjun", "Diya", "Ishaan", "Kavya", "Krishna", "Meera",
  "Nikhil", "Priya", "Rohan", "Saanvi", "Siddharth", "Tanvi", "Varun", "Aditi",
  "Akash", "Bhavna", "Dev", "Esha", "Gaurav", "Harsh", "Jiya", "Karan",
  "Lakshmi", "Manav", "Neha", "Om", "Pooja", "Rahul",
];

const LAST_NAMES = [
  "Sharma", "Reddy", "Nair", "Patel", "Verma", "Rao", "Gupta", "Iyer",
  "Menon", "Desai", "Kulkarni", "Joshi", "Kumar", "Singh", "Choudhary",
];

const SAMPLE_MENUS: Record<string, Record<string, string>> = {
  BREAKFAST: {
    0: "Idli, Vada, Sambar, Coconut Chutney, Poha, Tea/Coffee, Milk, Banana",
    1: "Masala Dosa, Tomato Chutney, Boiled Eggs / Sprouts, Bread Butter Jam, Tea/Coffee",
    2: "Aloo Paratha, Curd, Pickle, Upma, Cornflakes, Tea/Coffee, Orange",
    3: "Puri Bhaji, Pongal, Sambar, Chutney, Bread Toast, Tea/Coffee",
    4: "Uttapam, Chutney, Vermicelli Upma, Boiled Eggs / Fruit Bowl, Tea/Coffee",
    5: "Chole Bhature, Semiya Upma, Bread Jam, Milk, Tea/Coffee",
    6: "Set Dosa, Sagu, Kesari Bath, Oats, Tea/Coffee, Apple",
  },
  LUNCH: {
    0: "Rice, Dal Tadka, Paneer Butter Masala, Jeera Aloo, Chapati, Curd, Salad, Papad",
    1: "Veg Pulao, Rajma Masala, Cabbage Poriyal, Chapati, Boondi Raita, Fryums",
    2: "Steamed Rice, Sambar, Chana Masala, Bhindi Fry, Chapati, Buttermilk, Rasam",
    3: "Curd Rice, Dal Makhani, Mixed Veg Curry, Chapati, Lemon Rice, Gulab Jamun",
    4: "Rice, Kadai Paneer, Dal Fry, Aloo Gobi, Chapati, Raita, Green Salad",
    5: "Hyderabadi Veg Biryani, Mirchi Ka Salan, Raita, Dal, Chapati, Ice Cream",
    6: "Rice, Palak Paneer, Toor Dal, Beetroot Fry, Chapati, Curd, Papad",
  },
  SNACKS: {
    0: "Samosa, Green Chutney, Ginger Tea, Cold Coffee",
    1: "Veg Puff, Tomato Ketchup, Masala Chai, Milk",
    2: "Pani Puri / Chaat, Lemon Tea, Biscuits",
    3: "Mirchi Bajji, Onion Slices, Filter Coffee, Tea",
    4: "Sandwich, Chutney, Masala Tea, Banana Shake",
    5: "Pakora, Tamarind Chutney, Ginger Tea, Coffee",
    6: "Noodles, Sauce, Lemon Iced Tea, Hot Milk",
  },
  DINNER: {
    0: "Chapati, Rice, Dal Fry, Mutter Paneer, Beans Fry, Rasam, Fruit Custard",
    1: "Chapati, Jeera Rice, Kadai Veg, Moong Dal, Curd, Pickle, Sevai Kheer",
    2: "Chapati, Rice, Soya Curry, Tadka Dal, Potato Roast, Buttermilk, Salad",
    3: "Chapati, Veg Fried Rice, Gobi Manchurian, Dal, Clear Soup, Salad",
    4: "Chapati, Rice, Aloo Matar, Masoor Dal, Baingan Bharta, Curd, Halwa",
    5: "Phulka, Rice, Paneer Do Pyaza, Dal Tadka, Corn Salad, Kheer",
    6: "Chapati, Khichdi, Kadhi Pakora, Aloo Jeera, Papad, Sweet Boondi",
  },
};

export async function runSeed(client: PrismaClient = prisma) {
  console.log("Seeding HostelHub database...");
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // 1. Settings
  for (const [key, cfg] of Object.entries(DEFAULT_SETTINGS)) {
    await client.setting.upsert({
      where: { key },
      update: {},
      create: { key, value: cfg.value, description: cfg.description },
    });
  }

  // 2. Hostels (all 23 IIT-H hostels from PRD section 14)
  const hostels = [];
  for (const h of SEED_HOSTELS) {
    const row = await client.hostel.upsert({
      where: { name: h.name },
      update: { cluster: h.cluster },
      create: { name: h.name, cluster: h.cluster },
    });
    hostels.push(row);
  }
  const hostelByName = new Map(hostels.map((h) => [h.name, h]));
  const kalam = hostelByName.get("Kalam") ?? hostels[0];
  const gargi = hostelByName.get("Gargi") ?? hostels[1];
  const raman = hostelByName.get("Raman") ?? hostels[2];

  // 3. Messes A & B
  const messA = await client.mess.upsert({
    where: { name: "Mess A" },
    update: {},
    create: { name: "Mess A", monthlyCapacity: 25 },
  });
  const messB = await client.mess.upsert({
    where: { name: "Mess B" },
    update: {},
    create: { name: "Mess B", monthlyCapacity: 25 },
  });

  // 4. Demo accounts (one per role)
  await client.user.upsert({
    where: { email: "admin@iith.local" },
    update: {},
    create: {
      role: "ADMIN",
      name: "Dr. Meenakshi Rao (HCU)",
      email: "admin@iith.local",
      passwordHash,
      phone: "+91-90000-00001",
    },
  });

  const wardenKalam = await client.user.upsert({
    where: { email: "warden@iith.local" },
    update: {},
    create: {
      role: "WARDEN",
      name: "Prof. Rajesh Kulkarni",
      email: "warden@iith.local",
      passwordHash,
      hostelId: kalam.id,
      phone: "+91-90000-00002",
    },
  });

  await client.user.upsert({
    where: { email: "warden.gargi@iith.local" },
    update: {},
    create: {
      role: "WARDEN",
      name: "Prof. Sunita Menon",
      email: "warden.gargi@iith.local",
      passwordHash,
      hostelId: gargi.id,
      phone: "+91-90000-00003",
    },
  });

  // Ensure every hostel has at least one active warden account
  for (let i = 0; i < hostels.length; i++) {
    const h = hostels[i];
    if (h.id === kalam.id || h.id === gargi.id) continue;
    const existingWarden = await client.user.findFirst({
      where: { role: "WARDEN", hostelId: h.id, isActive: true },
      select: { id: true },
    });
    if (existingWarden) continue;
    const slug = h.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    await client.user.upsert({
      where: { email: `warden.${slug}@iith.local` },
      update: { hostelId: h.id, role: "WARDEN", isActive: true },
      create: {
        role: "WARDEN",
        name: `Warden (${h.name})`,
        email: `warden.${slug}@iith.local`,
        passwordHash,
        hostelId: h.id,
        phone: `+91-90000-${String(10100 + i).slice(-5)}`,
      },
    });
  }

  await client.user.upsert({
    where: { email: "security@iith.local" },
    update: {},
    create: {
      role: "SECURITY",
      name: "Suresh Naik (Main Gate)",
      email: "security@iith.local",
      passwordHash,
      phone: "+91-90000-00004",
    },
  });

  await client.user.upsert({
    where: { email: "mess@iith.local" },
    update: {},
    create: {
      role: "MESS_STAFF",
      name: "Venkat Prasad (Mess Manager)",
      email: "mess@iith.local",
      passwordHash,
      messId: messA.id,
      phone: "+91-90000-00005",
    },
  });

  await client.user.upsert({
    where: { email: "laundry@iith.local" },
    update: {},
    create: {
      role: "LAUNDRY_STAFF",
      name: "Ramesh Kumar (Laundry Desk)",
      email: "laundry@iith.local",
      passwordHash,
      phone: "+91-90000-00006",
    },
  });

  await client.user.upsert({
    where: { email: "maintenance@iith.local" },
    update: {},
    create: {
      role: "MAINTENANCE",
      name: "Anil Verma (Estate / Maint.)",
      email: "maintenance@iith.local",
      passwordHash,
      maintenanceCategory: "ALL",
      phone: "+91-90000-00007",
    },
  });

  // 5. 30 fictional students (student@iith.local is student 1)
  const students = [];
  for (let i = 0; i < 30; i++) {
    const email = i === 0 ? "student@iith.local" : `student${i + 1}@iith.local`;
    const name = `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[i % LAST_NAMES.length]}`;
    const hostel = i < 12 ? kalam : i < 21 ? gargi : raman;
    const mess = i % 2 === 0 ? messA : messB;
    const rollNo = `CS24BTECH${String(11001 + i)}`;
    const roomNo = `${Math.floor(i / 4) + 1}0${(i % 4) + 1}`;
    const student = await client.user.upsert({
      where: { email },
      update: {},
      create: {
        role: "STUDENT",
        name,
        email,
        passwordHash,
        hostelId: hostel.id,
        roomNo,
        rollNo,
        messId: mess.id,
        parentMobile: `+91-98000-${String(10000 + i).slice(-5)}`,
        phone: `+91-97000-${String(20000 + i).slice(-5)}`,
      },
    });
    students.push(student);
  }

  const demoStudent = students[0];
  const student2 = students[1];

  // Trusted contacts for demo student
  const existingContacts = await client.trustedContact.count({
    where: { studentId: demoStudent.id },
  });
  if (existingContacts === 0) {
    await client.trustedContact.createMany({
      data: [
        {
          studentId: demoStudent.id,
          name: "Raghav Sharma (Father)",
          phone: "+91-98000-10000",
          relation: "Parent",
        },
        {
          studentId: demoStudent.id,
          name: "Kavita Sharma (Mother)",
          phone: "+91-98000-10001",
          relation: "Parent",
        },
      ],
    });
  }

  // 6. Week of menus & meal slots (today -1 to +6)
  const today = getIstDateString();
  const currentMonth = getIstMonthString();

  for (let offset = -1; offset <= 6; offset++) {
    const dateStr = addDaysToDateString(today, offset);
    const dayIdx = (offset + 7) % 7;
    for (const mess of [messA, messB]) {
      for (const meal of MEAL_TYPES) {
        await client.menuItem.upsert({
          where: { messId_date_meal: { messId: mess.id, date: dateStr, meal } },
          update: {},
          create: {
            messId: mess.id,
            date: dateStr,
            meal,
            items:
              mess.id === messA.id
                ? SAMPLE_MENUS[meal][dayIdx]
                : SAMPLE_MENUS[meal][(dayIdx + 2) % 7],
          },
        });
      }
    }

    // Create 3 meal slots per meal per mess if not existing
    for (const mess of [messA, messB]) {
      for (const meal of MEAL_TYPES) {
        const resourceId = `${mess.id}:${meal}`;
        const existingCount = await client.slot.count({
          where: { kind: "MEAL", resourceId, date: dateStr },
        });
        if (existingCount === 0) {
          const base = MEAL_START_HOURS_IST[meal];
          for (let s = 0; s < 3; s++) {
            const startMin = base.minute + s * 30;
            const startsAt = istToUtc(dateStr, base.hour + Math.floor(startMin / 60), startMin % 60);
            const endsAt = new Date(startsAt.getTime() + 30 * 60 * 1000);
            await client.slot.create({
              data: {
                kind: "MEAL",
                resourceId,
                label: `Batch ${s + 1} (${String(base.hour + Math.floor(startMin / 60)).padStart(2, "0")}:${String(startMin % 60).padStart(2, "0")})`,
                date: dateStr,
                startsAt,
                endsAt,
                capacity: 20,
                bookedCount: 0,
              },
            });
          }
        }
      }
    }
  }

  // Monthly mess choice slots for current and next month
  const nextMonthDate = addDaysToDateString(today, 32).slice(0, 7);
  for (const month of [currentMonth, nextMonthDate]) {
    for (const mess of [messA, messB]) {
      const existing = await client.slot.findFirst({
        where: { kind: "MESS_MONTHLY", resourceId: mess.id, date: month },
      });
      if (!existing) {
        const startsAt = istToUtc(`${month}-01`, 0, 0);
        const endsAt = new Date(startsAt.getTime() + 28 * 24 * 60 * 60 * 1000);
        await client.slot.create({
          data: {
            kind: "MESS_MONTHLY",
            resourceId: mess.id,
            label: `${mess.name} — ${month}`,
            date: month,
            startsAt,
            endsAt,
            capacity: mess.monthlyCapacity,
            bookedCount: 0,
          },
        });
      }
    }
  }

  // 7. Sports facilities & units (PRD section 9)
  const facilitiesSpec = [
    { name: "Squash Courts", sport: "Squash", type: "EXCLUSIVE_UNIT", capacity: 1, units: ["Court 1", "Court 2", "Court 3", "Court 4"] },
    { name: "Table Tennis", sport: "Table Tennis", type: "EXCLUSIVE_UNIT", capacity: 1, units: ["Table 1", "Table 2", "Table 3", "Table 4"] },
    { name: "Cricket Ground", sport: "Cricket", type: "EXCLUSIVE_UNIT", capacity: 1, units: ["Main Ground"] },
    { name: "Football Ground", sport: "Football", type: "EXCLUSIVE_UNIT", capacity: 1, units: ["Main Field"] },
    { name: "Volleyball Court", sport: "Volleyball", type: "EXCLUSIVE_UNIT", capacity: 1, units: ["Court 1"] },
    { name: "Swimming Pool", sport: "Swimming", type: "SHARED_CAPACITY", capacity: 30, units: ["Pool"] },
    { name: "Gym", sport: "Gym", type: "SHARED_CAPACITY", capacity: 40, units: ["Main Gym"] },
  ];

  for (const spec of facilitiesSpec) {
    const facility = await client.facility.upsert({
      where: { name: spec.name },
      update: {},
      create: {
        name: spec.name,
        sport: spec.sport,
        type: spec.type,
        capacityPerUnit: spec.capacity,
      },
    });
    for (const unitName of spec.units) {
      const unit = await client.facilityUnit.upsert({
        where: { facilityId_name: { facilityId: facility.id, name: unitName } },
        update: {},
        create: { facilityId: facility.id, name: unitName },
      });

      // One persistent check-in code per court/unit across all time slots
      const existingCodeRow = await client.slot.findFirst({
        where: { kind: "SPORT", resourceId: unit.id, checkInCode: { not: null } },
        select: { checkInCode: true },
        orderBy: { startsAt: "asc" },
      });
      const unitCode = existingCodeRow?.checkInCode ?? generateShortCode(6);

      // Seed 1-hour slots for today + next 3 days (6 AM - 10 AM & 4 PM - 9 PM IST)
      const hours = [6, 7, 8, 9, 16, 17, 18, 19, 20];
      for (let d = 0; d <= 3; d++) {
        const dateStr = addDaysToDateString(today, d);
        const existingSlots = await client.slot.count({
          where: { kind: "SPORT", resourceId: unit.id, date: dateStr },
        });
        if (existingSlots === 0) {
          for (const h of hours) {
            const startsAt = istToUtc(dateStr, h, 0);
            const endsAt = istToUtc(dateStr, h + 1, 0);
            await client.slot.create({
              data: {
                kind: "SPORT",
                resourceId: unit.id,
                label: `${spec.sport} · ${unitName}`,
                date: dateStr,
                startsAt,
                endsAt,
                capacity: spec.capacity,
                bookedCount: 0,
                checkInCode: unitCode,
              },
            });
          }
        }
      }
    }
  }

  // 8. Laundry pickup & delivery slots (today to +5 days)
  for (let d = 0; d <= 5; d++) {
    const dateStr = addDaysToDateString(today, d);
    const windows = [
      { h: 8, label: "8:00 AM – 10:00 AM" },
      { h: 11, label: "11:00 AM – 1:00 PM" },
      { h: 16, label: "4:00 PM – 6:00 PM" },
    ];
    for (const kind of ["LAUNDRY_PICKUP", "LAUNDRY_DELIVERY"] as const) {
      const existing = await client.slot.count({ where: { kind, date: dateStr } });
      if (existing === 0) {
        for (const w of windows) {
          await client.slot.create({
            data: {
              kind,
              resourceId: "LAUNDRY_DESK",
              label: `${kind === "LAUNDRY_PICKUP" ? "Pickup" : "Delivery"} · ${w.label}`,
              date: dateStr,
              startsAt: istToUtc(dateStr, w.h, 0),
              endsAt: istToUtc(dateStr, w.h + 2, 0),
              capacity: 15,
              bookedCount: 0,
            },
          });
        }
      }
    }
  }

  // 9. Sample complaints
  const complaintCount = await client.complaint.count();
  if (complaintCount === 0) {
    const samples = [
      {
        authorId: demoStudent.id,
        hostelId: kalam.id,
        category: "electrical",
        title: "Corridor tube light flickering on 1st floor",
        description: "The tube light near rooms 101–104 has been flickering since yesterday evening.",
        status: "REPORTED",
      },
      {
        authorId: student2.id,
        hostelId: kalam.id,
        category: "internet",
        title: "LAN port not detecting link in Kalam 102",
        description: "Wall Ethernet socket shows no link after campus router restart.",
        status: "PENDING",
      },
      {
        authorId: students[2].id,
        hostelId: kalam.id,
        category: "civil",
        title: "Bathroom tap leaking continuously",
        description: "Left tap in the 2nd floor washroom drips nonstop.",
        status: "ONGOING",
      },
      {
        authorId: students[3].id,
        hostelId: kalam.id,
        category: "food",
        title: "Tea temperature too low at breakfast",
        description: "Tea dispenser in Mess A was lukewarm at 8:45 AM today.",
        status: "RESOLVED",
      },
    ];
    for (const s of samples) {
      const c = await client.complaint.create({
        data: {
          ...s,
          assigneeRole: COMPLAINT_CATEGORY_ROLE[s.category as keyof typeof COMPLAINT_CATEGORY_ROLE],
          acknowledgedAt: s.status !== "REPORTED" ? new Date() : null,
          resolvedAt: s.status === "RESOLVED" ? new Date() : null,
        },
      });
      await client.statusEvent.create({
        data: {
          entityType: "complaint",
          entityId: c.id,
          fromStatus: null,
          toStatus: s.status,
          actorId: s.authorId,
          note: "Seeded sample complaint",
        },
      });
      if (s.authorId !== demoStudent.id && s.status === "PENDING") {
        await client.complaintUpvote.create({
          data: { complaintId: c.id, userId: demoStudent.id },
        });
      }
    }
  }

  // 10. Sample announcements
  const annCount = await client.announcement.count();
  if (annCount === 0) {
    await client.announcement.createMany({
      data: [
        {
          authorId: wardenKalam.id,
          title: "Welcome to HostelHub — Single Portal for Hostel & Mess",
          body: "Please raise civil, electrical, internet, mess, and laundry requests directly in HostelHub so every issue has an owner and live status.",
          scope: "ALL",
          pinned: true,
        },
        {
          authorId: wardenKalam.id,
          title: "Water tank maintenance in Kalam Hostel",
          body: "Overhead water tank cleaning is scheduled this Saturday from 10:00 AM to 1:00 PM IST. Please store water beforehand.",
          scope: "HOSTEL",
          hostelId: kalam.id,
          pinned: false,
        },
        {
          authorId: wardenKalam.id,
          title: "Special Dinner Menu on Sunday",
          body: "Mess A & B will serve Hyderabadi Biryani and dessert during Sunday dinner. Remember to lock your slot or skip before 9 PM IST Saturday.",
          scope: "MESS",
          messId: messA.id,
          pinned: false,
        },
      ],
    });
  }

  // 11. Sample forum messages
  const forumCount = await client.forumMessage.count();
  if (forumCount === 0) {
    await client.forumMessage.createMany({
      data: [
        {
          hostelId: kalam.id,
          authorId: student2.id,
          topic: "GENERAL",
          body: "Anyone heading to the squash courts at 6 PM today? Need a hitting partner!",
        },
        {
          hostelId: kalam.id,
          authorId: students[2].id,
          topic: "LOST_FOUND",
          body: "Found a blue water bottle near Kalam ground floor lobby. Left it with the security desk.",
        },
      ],
    });
  }

  console.log("Seed complete! Demo password for all accounts:", DEMO_PASSWORD);
}

if (require.main === module) {
  runSeed()
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
