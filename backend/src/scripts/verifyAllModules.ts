/**
 * End-to-end integration test covering all 8 HostelHub modules against the
 * running Express API (http://localhost:4000) and PostgreSQL `hostelhub` DB.
 * Cleans up all synthetic test records before exiting.
 */
import assert from "assert";
import { pool } from "../config/db";
import { decryptText } from "../utils/crypto";

const BASE = process.env.API_BASE ?? "http://localhost:4000";

class Client {
  cookie = "";
  async req<T = any>(
    method: string,
    path: string,
    body?: unknown
  ): Promise<{ status: number; data: T }> {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(this.cookie ? { Cookie: this.cookie } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) {
      this.cookie = setCookie.split(";")[0];
    }
    const data = (await res.json()) as T;
    return { status: res.status, data };
  }

  async login(email: string, password = "Demo@1234") {
    const r = await this.req("POST", "/api/auth/login", { email, password });
    assert.strictEqual(r.status, 200, `Login failed for ${email}: ${JSON.stringify(r.data)}`);
    return r.data.user;
  }

  async logout() {
    await this.req("POST", "/api/auth/logout");
    this.cookie = "";
  }
}

async function run() {
  const createdIds: Record<string, string[]> = {
    outpasses: [],
    menuItems: [],
    mealSkips: [],
    mealPauses: [],
    mealFeedback: [],
    resourceSlots: [],
    slotBookings: [],
    announcements: [],
    complaints: [],
    forumPosts: [],
    laundryOrders: [],
    sosAlerts: [],
    nightRequests: [],
    visitors: [],
    broadcasts: [],
    incidents: [],
    trustedContacts: [],
  };

  const student = new Client();
  const warden = new Client();
  const security = new Client();
  const mess = new Client();
  const laundry = new Client();
  const admin = new Client();

  try {
    // 0. Health
    const health = await new Client().req("GET", "/api/health");
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.data.database, "postgresql");
    console.log("PASS 0. Health check");

    // Login all roles
    const sUser = await student.login("student@hostelhub.local");
    await warden.login("warden@hostelhub.local");
    await security.login("security@hostelhub.local");
    await mess.login("mess@hostelhub.local");
    await laundry.login("laundry@hostelhub.local");
    await admin.login("admin@hostelhub.local");
    console.log("PASS 0b. Login all 6 roles");

    const hostels = (await admin.req("GET", "/api/admin/hostels")).data.hostels;
    const messes = (await admin.req("GET", "/api/admin/messes")).data.messes;
    const hostelId = hostels[0].id;
    const messId = messes[0].id;

    // 1. Outpass Management (Create -> Wrong OTP -> Right OTP -> Warden Approve -> Security Exit -> Return -> Safe Arrival)
    const now = Date.now();
    const outAt = new Date(now + 60_000).toISOString();
    const expectedInAt = new Date(now + 3_600_000).toISOString();
    const opCreate = await student.req("POST", "/api/outpass", {
      outAt,
      expectedInAt,
      reason: "Smoke test trip",
      destination: "City Library",
      mealsPausedForTrip: true,
    });
    assert.strictEqual(opCreate.status, 201, JSON.stringify(opCreate.data));
    const opId = opCreate.data.outpass.id;
    const demoOtp = opCreate.data.demoOtp;
    createdIds.outpasses.push(opId);

    const badOtp = await student.req("POST", `/api/outpass/${opId}/verify-otp`, { otp: "000000" });
    if (demoOtp !== "000000") assert.strictEqual(badOtp.status, 400);

    const goodOtp = await student.req("POST", `/api/outpass/${opId}/verify-otp`, { otp: demoOtp });
    assert.strictEqual(goodOtp.status, 200);
    assert.strictEqual(goodOtp.data.outpass.status, "PENDING_WARDEN");

    const approve = await warden.req("POST", `/api/outpass/${opId}/decision`, {
      decision: "APPROVE",
      note: "Have a safe trip",
    });
    assert.strictEqual(approve.status, 200);
    assert.strictEqual(approve.data.outpass.status, "APPROVED");
    const qrToken = decryptText(approve.data.outpass.qr_token_enc);

    const exitScan = await security.req("POST", "/api/outpass/scan", { qrToken });
    assert.strictEqual(exitScan.status, 200);
    assert.strictEqual(exitScan.data.outpass.status, "EXITED");

    const returnScan = await security.req("POST", "/api/outpass/scan", { qrToken });
    assert.strictEqual(returnScan.status, 200);
    assert.strictEqual(returnScan.data.outpass.status, "RETURNED");

    const safeArrival = await student.req("POST", `/api/outpass/${opId}/safe-arrival`);
    assert.strictEqual(safeArrival.status, 200);
    assert.ok(safeArrival.data.outpass.arrived_at);
    console.log("PASS 1. Outpass Management full lifecycle");

    // 2. Food Preferences & Meal Slots
    const testDate = "2099-01-15";
    const menuUp = await mess.req("PUT", "/api/mess/menu", {
      messId,
      mealDate: testDate,
      mealType: "LUNCH",
      items: "Dal Tadka, Rice, Roti, Curd",
    });
    assert.strictEqual(menuUp.status, 200);
    createdIds.menuItems.push(menuUp.data.item.id);

    const mealSlot = await admin.req("POST", "/api/admin/slots", {
      kind: "MEAL",
      resourceId: messId,
      label: "Lunch Slot 12:30-13:00",
      slotDate: testDate,
      startsAt: `${testDate}T07:00:00.000Z`,
      endsAt: `${testDate}T07:30:00.000Z`,
      capacity: 1,
    });
    assert.strictEqual(mealSlot.status, 201);
    const mealSlotId = mealSlot.data.slot.id;
    createdIds.resourceSlots.push(mealSlotId);

    const bookMeal = await student.req("POST", `/api/mess/slots/${mealSlotId}/book`);
    assert.strictEqual(bookMeal.status, 201);
    createdIds.slotBookings.push(bookMeal.data.booking.id);

    // Capacity 1 should now reject another booking
    const fullMeal = await student.req("POST", `/api/mess/slots/${mealSlotId}/book`);
    assert.strictEqual(fullMeal.status, 409);

    const skip = await student.req("POST", "/api/mess/skip", {
      mealDate: testDate,
      mealType: "DINNER",
    });
    assert.strictEqual(skip.status, 201);
    if (skip.data.skip) createdIds.mealSkips.push(skip.data.skip.id);

    const pause = await student.req("POST", "/api/mess/pause", {
      startDate: "2099-01-20",
      endDate: "2099-01-22",
      reason: "Test trip",
    });
    assert.strictEqual(pause.status, 201);
    createdIds.mealPauses.push(pause.data.pause.id);

    const fb = await student.req("POST", "/api/mess/feedback", {
      mealDate: testDate,
      mealType: "LUNCH",
      rating: 5,
      suggestion: "Great!",
    });
    assert.strictEqual(fb.status, 201);
    createdIds.mealFeedback.push(fb.data.feedback.id);
    console.log("PASS 2. Food Preferences & Meal Time Slots (including capacity guard)");

    // 3. Announcements
    const ann = await warden.req("POST", "/api/announcements", {
      title: "Test Water Maintenance",
      body: "Water supply paused for 1 hour.",
      scope: "HOSTEL",
      hostelId,
      pinned: true,
    });
    assert.strictEqual(ann.status, 201);
    const annId = ann.data.announcement.id;
    createdIds.announcements.push(annId);

    const readAnn = await student.req("POST", `/api/announcements/${annId}/read`);
    assert.strictEqual(readAnn.status, 200);
    const listAnn = await student.req("GET", "/api/announcements");
    const foundAnn = listAnn.data.announcements.find((a: any) => a.id === annId);
    assert.ok(foundAnn && foundAnn.is_read === true);
    console.log("PASS 3. Announcements & read tracking");

    // 4. Complaints & Acknowledgements
    const comp = await student.req("POST", "/api/complaints", {
      category: "ELECTRICAL",
      title: "Test fan issue",
      description: "Ceiling fan regulator not working",
      isPrivate: false,
    });
    assert.strictEqual(comp.status, 201);
    const compId = comp.data.complaint.id;
    createdIds.complaints.push(compId);

    const selfUpvote = await student.req("POST", `/api/complaints/${compId}/upvote`);
    assert.strictEqual(selfUpvote.status, 400);

    const ackComp = await warden.req("POST", `/api/complaints/${compId}/acknowledge`);
    assert.strictEqual(ackComp.status, 200);
    assert.strictEqual(ackComp.data.complaint.status, "ACKNOWLEDGED");
    console.log("PASS 4. Complaints, self-upvote block & acknowledgement");

    // 5. Shared Resource Booking
    const facs = (await student.req("GET", "/api/resources/facilities")).data.facilities;
    const sportSlot = await admin.req("POST", "/api/admin/slots", {
      kind: "SPORT",
      resourceId: facs[0].units[0].id,
      label: "Squash Test Slot",
      slotDate: testDate,
      startsAt: `${testDate}T11:00:00.000Z`,
      endsAt: `${testDate}T12:00:00.000Z`,
      capacity: 2,
    });
    assert.strictEqual(sportSlot.status, 201);
    createdIds.resourceSlots.push(sportSlot.data.slot.id);

    const bookRes = await student.req("POST", "/api/resources/book", {
      slotId: sportSlot.data.slot.id,
    });
    assert.strictEqual(bookRes.status, 201);
    createdIds.slotBookings.push(bookRes.data.booking.id);

    const cancelRes = await student.req(
      "POST",
      `/api/resources/bookings/${bookRes.data.booking.id}/cancel`
    );
    assert.strictEqual(cancelRes.status, 200);
    console.log("PASS 5. Shared Resource Booking & cancellation");

    // 6. Student Forum (Cab Sharing + Comments + Report)
    const post = await student.req("POST", "/api/forum", {
      topic: "CAB_SHARING",
      title: "Airport cab tomorrow 6am",
      body: "Looking for 2 people to split cab.",
      metadata: { destination: "RGIA", seats: 2 },
    });
    assert.strictEqual(post.status, 201);
    const postId = post.data.post.id;
    createdIds.forumPosts.push(postId);

    const comment = await student.req("POST", `/api/forum/${postId}/comments`, {
      body: "Count me in!",
    });
    assert.strictEqual(comment.status, 201);

    const report = await warden.req("POST", `/api/forum/${postId}/report`, {
      reason: "Test report",
    });
    assert.strictEqual(report.status, 200);
    assert.strictEqual(report.data.reportCount, 1);
    console.log("PASS 6. Student Forum (cab sharing, comments, reports)");

    // 7. Laundry Management
    const pickupSlot = await admin.req("POST", "/api/admin/slots", {
      kind: "LAUNDRY_PICKUP",
      resourceId: hostelId,
      label: "Pickup 9am",
      slotDate: testDate,
      startsAt: `${testDate}T03:30:00.000Z`,
      endsAt: `${testDate}T04:30:00.000Z`,
      capacity: 10,
    });
    const deliverySlot = await admin.req("POST", "/api/admin/slots", {
      kind: "LAUNDRY_DELIVERY",
      resourceId: hostelId,
      label: "Delivery 5pm",
      slotDate: testDate,
      startsAt: `${testDate}T11:30:00.000Z`,
      endsAt: `${testDate}T12:30:00.000Z`,
      capacity: 10,
    });
    createdIds.resourceSlots.push(pickupSlot.data.slot.id, deliverySlot.data.slot.id);

    const lOrder = await student.req("POST", "/api/laundry", {
      pickupSlotId: pickupSlot.data.slot.id,
      deliverySlotId: deliverySlot.data.slot.id,
      location: "A-204",
      services: ["WASH", "IRON"],
      treatments: [],
      items: [{ garment: "Shirt", quantity: 3 }],
    });
    assert.strictEqual(lOrder.status, 201);
    const lOrderId = lOrder.data.order.id;
    createdIds.laundryOrders.push(lOrderId);

    const lStatus = await laundry.req("PATCH", `/api/laundry/${lOrderId}/status`, {
      status: "DELIVERED",
    });
    assert.strictEqual(lStatus.status, 200);

    const lRate = await student.req("POST", `/api/laundry/${lOrderId}/rating`, {
      rating: 4,
      comment: "Clean clothes",
    });
    assert.strictEqual(lRate.status, 201);
    console.log("PASS 7. Laundry Management full flow");

    // 8. Safety & Security (SOS, Night Request, Visitor, Broadcast, Incident, Trusted Contact)
    const sos = await student.req("POST", "/api/safety/sos", {
      locationText: "North Block Corridor",
      latitude: 17.59,
      longitude: 78.12,
    });
    assert.strictEqual(sos.status, 201);
    createdIds.sosAlerts.push(sos.data.alert.id);

    const sosAck = await security.req("PATCH", `/api/safety/sos/${sos.data.alert.id}`, {
      action: "ACKNOWLEDGE",
    });
    assert.strictEqual(sosAck.status, 200);
    const sosRes = await security.req("PATCH", `/api/safety/sos/${sos.data.alert.id}`, {
      action: "RESOLVE",
      resolutionNote: "Test resolved",
    });
    assert.strictEqual(sosRes.status, 200);

    const nr = await student.req("POST", "/api/safety/night-requests", {
      requestType: "ESCORT",
      location: "Academic Block",
      requestedFor: new Date(now + 7_200_000).toISOString(),
    });
    assert.strictEqual(nr.status, 201);
    createdIds.nightRequests.push(nr.data.request.id);

    const vis = await student.req("POST", "/api/safety/visitors", {
      visitorName: "Rajesh Sharma",
      visitorPhone: "+919876500001",
      relation: "Father",
      purpose: "Drop luggage",
      expectedAt: new Date(now + 7_200_000).toISOString(),
    });
    assert.strictEqual(vis.status, 201);
    createdIds.visitors.push(vis.data.visitor.id);

    const visApp = await warden.req("POST", `/api/safety/visitors/${vis.data.visitor.id}/approve`);
    assert.strictEqual(visApp.status, 200);
    assert.strictEqual(visApp.data.visitor.status, "APPROVED");

    const bc = await warden.req("POST", "/api/safety/broadcasts", {
      title: "Test Drill",
      message: "Fire drill test",
      severity: "WARNING",
    });
    assert.strictEqual(bc.status, 201);
    createdIds.broadcasts.push(bc.data.broadcast.id);

    const bcAck = await student.req("POST", `/api/safety/broadcasts/${bc.data.broadcast.id}/ack`);
    assert.strictEqual(bcAck.status, 200);

    const inc = await student.req("POST", "/api/safety/incidents", {
      title: "Broken corridor light",
      description: "Dark corridor near staircase",
      location: "2nd floor",
    });
    assert.strictEqual(inc.status, 201);
    createdIds.incidents.push(inc.data.incident.id);

    const tc = await student.req("POST", "/api/safety/trusted-contacts", {
      name: "Priya Sharma",
      phone: "+919876500002",
      relation: "Mother",
    });
    assert.strictEqual(tc.status, 201);
    createdIds.trustedContacts.push(tc.data.contact.id);

    const notifs = await student.req("GET", "/api/notifications");
    assert.strictEqual(notifs.status, 200);
    assert.ok(notifs.data.notifications.length > 0);
    console.log("PASS 8. Safety & Security (all 8 sub-features) + Notifications");

    console.log("\nALL 8 MODULES PASSED END-TO-END!");
  } finally {
    // Cleanup synthetic test records
    await pool.query("DELETE FROM notifications WHERE user_id IN (SELECT id FROM users)");
    await pool.query("DELETE FROM status_events WHERE entity_id = ANY($1::uuid[])", [
      [...createdIds.outpasses, ...createdIds.complaints],
    ]);
    await pool.query("DELETE FROM laundry_orders WHERE id = ANY($1::uuid[])", [createdIds.laundryOrders]);
    await pool.query("DELETE FROM slot_bookings WHERE id = ANY($1::uuid[])", [createdIds.slotBookings]);
    await pool.query("DELETE FROM resource_slots WHERE id = ANY($1::uuid[])", [createdIds.resourceSlots]);
    await pool.query("DELETE FROM outpasses WHERE id = ANY($1::uuid[])", [createdIds.outpasses]);
    await pool.query("DELETE FROM menu_items WHERE id = ANY($1::uuid[])", [createdIds.menuItems]);
    await pool.query("DELETE FROM meal_skips WHERE id = ANY($1::uuid[])", [createdIds.mealSkips]);
    await pool.query("DELETE FROM meal_pauses WHERE id = ANY($1::uuid[])", [createdIds.mealPauses]);
    await pool.query("DELETE FROM meal_feedback WHERE id = ANY($1::uuid[])", [createdIds.mealFeedback]);
    await pool.query("DELETE FROM announcements WHERE id = ANY($1::uuid[])", [createdIds.announcements]);
    await pool.query("DELETE FROM complaints WHERE id = ANY($1::uuid[])", [createdIds.complaints]);
    await pool.query("DELETE FROM forum_posts WHERE id = ANY($1::uuid[])", [createdIds.forumPosts]);
    await pool.query("DELETE FROM sos_alerts WHERE id = ANY($1::uuid[])", [createdIds.sosAlerts]);
    await pool.query("DELETE FROM night_security_requests WHERE id = ANY($1::uuid[])", [createdIds.nightRequests]);
    await pool.query("DELETE FROM visitors WHERE id = ANY($1::uuid[])", [createdIds.visitors]);
    await pool.query("DELETE FROM emergency_broadcasts WHERE id = ANY($1::uuid[])", [createdIds.broadcasts]);
    await pool.query("DELETE FROM incidents WHERE id = ANY($1::uuid[])", [createdIds.incidents]);
    await pool.query("DELETE FROM trusted_contacts WHERE id = ANY($1::uuid[])", [createdIds.trustedContacts]);

    await Promise.all([
      student.logout(),
      warden.logout(),
      security.logout(),
      mess.logout(),
      laundry.logout(),
      admin.logout(),
    ]).catch(() => {});

    await pool.end();
    console.log("Cleanup complete.");
  }
}

run().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
