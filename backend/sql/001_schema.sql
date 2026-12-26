-- HostelHub Normalized PostgreSQL Schema (3NF)
-- Compatible with PostgreSQL 14+ and pgAdmin 4

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- CORE & AUTHENTICATION
-- ============================================================================

CREATE TABLE IF NOT EXISTS hostels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) UNIQUE NOT NULL,
    cluster VARCHAR(50) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS messes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) UNIQUE NOT NULL,
    monthly_capacity INTEGER NOT NULL CHECK (monthly_capacity > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role VARCHAR(30) NOT NULL CHECK (
        role IN ('STUDENT', 'WARDEN', 'SECURITY', 'MESS_STAFF', 'LAUNDRY_STAFF', 'MAINTENANCE', 'ADMIN')
    ),
    name VARCHAR(120) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    phone VARCHAR(20),
    photo_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    hostel_id UUID NOT NULL REFERENCES hostels(id),
    mess_id UUID REFERENCES messes(id),
    roll_no VARCHAR(40) UNIQUE NOT NULL,
    room_no VARCHAR(20) NOT NULL,
    parent_mobile VARCHAR(20) NOT NULL,
    muted_until TIMESTAMPTZ,
    sports_blocked_until TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS staff_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    hostel_id UUID REFERENCES hostels(id),
    mess_id UUID REFERENCES messes(id),
    maintenance_category VARCHAR(50),
    is_primary BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (user_id, hostel_id)
);

CREATE TABLE IF NOT EXISTS sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash CHAR(64) UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(200) NOT NULL,
    body TEXT NOT NULL,
    link TEXT,
    priority VARCHAR(15) NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('NORMAL', 'HIGH', 'URGENT')),
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, read_at);

CREATE TABLE IF NOT EXISTS status_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type VARCHAR(40) NOT NULL,
    entity_id UUID NOT NULL,
    from_status VARCHAR(40),
    to_status VARCHAR(40) NOT NULL,
    actor_id UUID REFERENCES users(id),
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_status_events_entity ON status_events(entity_type, entity_id);

CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID NOT NULL REFERENCES users(id),
    action VARCHAR(80) NOT NULL,
    entity_type VARCHAR(40) NOT NULL,
    entity_id UUID NOT NULL,
    reason TEXT,
    details JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);

-- ============================================================================
-- MODULE 1: OUTPASS MANAGEMENT
-- ============================================================================

CREATE TABLE IF NOT EXISTS outpasses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    hostel_id UUID NOT NULL REFERENCES hostels(id),
    approved_by_id UUID REFERENCES users(id),
    exit_scanned_by_id UUID REFERENCES users(id),
    return_scanned_by_id UUID REFERENCES users(id),
    out_at TIMESTAMPTZ NOT NULL,
    expected_in_at TIMESTAMPTZ NOT NULL,
    reason TEXT NOT NULL,
    destination VARCHAR(255) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'AWAITING_PARENT' CHECK (
        status IN ('AWAITING_PARENT', 'PENDING_WARDEN', 'APPROVED', 'REJECTED', 'EXITED', 'RETURNED', 'CANCELLED', 'EXPIRED')
    ),
    otp_hash CHAR(64),
    otp_expires_at TIMESTAMPTZ,
    otp_attempts SMALLINT NOT NULL DEFAULT 0,
    otp_locked BOOLEAN NOT NULL DEFAULT FALSE,
    qr_token_hash CHAR(64) UNIQUE,
    qr_token_enc TEXT,
    actual_out_at TIMESTAMPTZ,
    actual_in_at TIMESTAMPTZ,
    is_late BOOLEAN NOT NULL DEFAULT FALSE,
    late_notified_at TIMESTAMPTZ,
    arrived_at TIMESTAMPTZ,
    warden_note TEXT,
    meals_paused_for_trip BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (expected_in_at > out_at)
);
CREATE INDEX IF NOT EXISTS idx_outpasses_student_status ON outpasses(student_id, status);
CREATE INDEX IF NOT EXISTS idx_outpasses_hostel_status ON outpasses(hostel_id, status);

-- ============================================================================
-- MODULE 2: FOOD PREFERENCES & MESS
-- ============================================================================

CREATE TABLE IF NOT EXISTS menu_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mess_id UUID NOT NULL REFERENCES messes(id) ON DELETE CASCADE,
    meal_date DATE NOT NULL,
    meal_type VARCHAR(20) NOT NULL CHECK (meal_type IN ('BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER')),
    items TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (mess_id, meal_date, meal_type)
);

CREATE TABLE IF NOT EXISTS meal_skips (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    meal_date DATE NOT NULL,
    meal_type VARCHAR(20) NOT NULL CHECK (meal_type IN ('BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (student_id, meal_date, meal_type)
);

CREATE TABLE IF NOT EXISTS meal_pauses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS idx_meal_pauses_student_dates ON meal_pauses(student_id, start_date, end_date);

CREATE TABLE IF NOT EXISTS meal_feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mess_id UUID NOT NULL REFERENCES messes(id),
    meal_date DATE NOT NULL,
    meal_type VARCHAR(20) NOT NULL CHECK (meal_type IN ('BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER')),
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    suggestion TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (student_id, meal_date, meal_type)
);

-- ============================================================================
-- MODULE 3: ANNOUNCEMENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS announcements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id UUID NOT NULL REFERENCES users(id),
    title VARCHAR(200) NOT NULL,
    body TEXT NOT NULL,
    scope VARCHAR(20) NOT NULL CHECK (scope IN ('ALL', 'HOSTEL', 'MESS')),
    hostel_id UUID REFERENCES hostels(id),
    mess_id UUID REFERENCES messes(id),
    pinned BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_announcements_scope ON announcements(scope, hostel_id, mess_id);

CREATE TABLE IF NOT EXISTS announcement_reads (
    announcement_id UUID NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (announcement_id, user_id)
);

-- ============================================================================
-- MODULE 4: COMPLAINTS & ACKNOWLEDGEMENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS complaints (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    hostel_id UUID NOT NULL REFERENCES hostels(id),
    category VARCHAR(50) NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    image_url TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'REPORTED' CHECK (
        status IN ('REPORTED', 'ACKNOWLEDGED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED', 'DUPLICATE')
    ),
    assignee_role VARCHAR(30) NOT NULL,
    acknowledged_by_id UUID REFERENCES users(id),
    acknowledged_at TIMESTAMPTZ,
    is_private BOOLEAN NOT NULL DEFAULT FALSE,
    duplicate_of_id UUID REFERENCES complaints(id),
    reject_reason TEXT,
    reopen_reason TEXT,
    resolved_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_complaints_hostel_status ON complaints(hostel_id, status);
CREATE INDEX IF NOT EXISTS idx_complaints_role_status ON complaints(assignee_role, status);

CREATE TABLE IF NOT EXISTS complaint_upvotes (
    complaint_id UUID NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (complaint_id, user_id)
);

-- ============================================================================
-- MODULE 5: SHARED RESOURCE BOOKING (Sports, Meal Slots, Laundry Slots)
-- ============================================================================

CREATE TABLE IF NOT EXISTS facilities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) UNIQUE NOT NULL,
    category VARCHAR(40) NOT NULL,
    booking_type VARCHAR(30) NOT NULL CHECK (booking_type IN ('EXCLUSIVE_UNIT', 'SHARED_CAPACITY')),
    capacity_per_unit INTEGER NOT NULL DEFAULT 1 CHECK (capacity_per_unit > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS facility_units (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    name VARCHAR(80) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (facility_id, name)
);

CREATE TABLE IF NOT EXISTS resource_slots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kind VARCHAR(30) NOT NULL CHECK (
        kind IN ('SPORT', 'MEAL', 'LAUNDRY_PICKUP', 'LAUNDRY_DELIVERY', 'MESS_MONTHLY', 'FACILITY')
    ),
    resource_id UUID NOT NULL,
    label VARCHAR(100),
    slot_date DATE,
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity > 0),
    booked_count INTEGER NOT NULL DEFAULT 0 CHECK (booked_count >= 0 AND booked_count <= capacity),
    blocked BOOLEAN NOT NULL DEFAULT FALSE,
    block_reason TEXT,
    check_in_code VARCHAR(20),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS idx_resource_slots_kind_date ON resource_slots(kind, slot_date);

CREATE TABLE IF NOT EXISTS slot_bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slot_id UUID NOT NULL REFERENCES resource_slots(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(30) NOT NULL DEFAULT 'BOOKED' CHECK (
        status IN ('BOOKED', 'CHECKED_IN', 'CANCELLED', 'NO_SHOW', 'BLOCKED_CANCELLED')
    ),
    exclusive_key VARCHAR(120) UNIQUE,
    checked_in_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_slot_bookings_student ON slot_bookings(student_id, status);

CREATE TABLE IF NOT EXISTS no_shows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    booking_id UUID UNIQUE NOT NULL REFERENCES slot_bookings(id) ON DELETE CASCADE,
    slot_id UUID NOT NULL REFERENCES resource_slots(id) ON DELETE CASCADE,
    waived_by_id UUID REFERENCES users(id),
    waived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_no_shows_student ON no_shows(student_id);

-- ============================================================================
-- MODULE 6: STUDENT FORUM (Cab Sharing, Discussions, Lost & Found)
-- ============================================================================

CREATE TABLE IF NOT EXISTS forum_posts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hostel_id UUID NOT NULL REFERENCES hostels(id),
    author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    topic VARCHAR(30) NOT NULL CHECK (topic IN ('GENERAL', 'CAB_SHARING', 'DISCUSSION', 'LOST_FOUND', 'HELP')),
    title VARCHAR(160),
    body TEXT NOT NULL,
    metadata JSONB,
    hidden_at TIMESTAMPTZ,
    hidden_by_id UUID REFERENCES users(id),
    hidden_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_forum_posts_hostel_topic ON forum_posts(hostel_id, topic, created_at DESC);

CREATE TABLE IF NOT EXISTS forum_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
    author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_forum_comments_post ON forum_comments(post_id, created_at);

CREATE TABLE IF NOT EXISTS forum_reports (
    post_id UUID NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
    reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (post_id, reporter_id)
);

-- ============================================================================
-- MODULE 7: LAUNDRY MANAGEMENT
-- ============================================================================

CREATE TABLE IF NOT EXISTS laundry_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_code VARCHAR(30) UNIQUE NOT NULL,
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    hostel_id UUID NOT NULL REFERENCES hostels(id),
    pickup_slot_id UUID NOT NULL REFERENCES resource_slots(id),
    delivery_slot_id UUID NOT NULL REFERENCES resource_slots(id),
    status VARCHAR(30) NOT NULL DEFAULT 'PLACED' CHECK (
        status IN ('PLACED', 'PICKED_UP', 'WASHING', 'DRYING', 'IRONING', 'READY', 'DELIVERED', 'CANCELLED')
    ),
    location VARCHAR(120) NOT NULL,
    instructions TEXT,
    services JSONB NOT NULL,
    treatments JSONB NOT NULL,
    delayed BOOLEAN NOT NULL DEFAULT FALSE,
    delay_reason TEXT,
    count_mismatch BOOLEAN NOT NULL DEFAULT FALSE,
    mismatch_confirmed_at TIMESTAMPTZ,
    delivered_confirmed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_laundry_orders_student ON laundry_orders(student_id, status);

CREATE TABLE IF NOT EXISTS laundry_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES laundry_orders(id) ON DELETE CASCADE,
    garment VARCHAR(80) NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    confirmed_quantity INTEGER
);

CREATE TABLE IF NOT EXISTS laundry_ratings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID UNIQUE NOT NULL REFERENCES laundry_orders(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- MODULE 8: SAFETY AND SECURITY
-- ============================================================================

CREATE TABLE IF NOT EXISTS sos_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    hostel_id UUID NOT NULL REFERENCES hostels(id),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ACKNOWLEDGED', 'RESOLVED')),
    location_text TEXT,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    acknowledged_by_id UUID REFERENCES users(id),
    acknowledged_at TIMESTAMPTZ,
    resolved_by_id UUID REFERENCES users(id),
    resolved_at TIMESTAMPTZ,
    resolution_note TEXT,
    escalated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sos_alerts_status_hostel ON sos_alerts(status, hostel_id);

CREATE TABLE IF NOT EXISTS night_security_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    hostel_id UUID NOT NULL REFERENCES hostels(id),
    request_type VARCHAR(50) NOT NULL,
    location VARCHAR(200) NOT NULL,
    requested_for TIMESTAMPTZ NOT NULL,
    note TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED', 'ACCEPTED', 'COMPLETED', 'CANCELLED')),
    accepted_by_id UUID REFERENCES users(id),
    completed_by_id UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_night_requests_status_hostel ON night_security_requests(status, hostel_id);

CREATE TABLE IF NOT EXISTS visitors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    hostel_id UUID NOT NULL REFERENCES hostels(id),
    approved_by_id UUID REFERENCES users(id),
    visitor_name VARCHAR(120) NOT NULL,
    visitor_phone VARCHAR(20) NOT NULL,
    relation VARCHAR(60) NOT NULL,
    purpose TEXT NOT NULL,
    expected_at TIMESTAMPTZ NOT NULL,
    expected_out_at TIMESTAMPTZ,
    initiated_by VARCHAR(20) NOT NULL DEFAULT 'STUDENT' CHECK (initiated_by IN ('STUDENT', 'SECURITY')),
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING_WARDEN' CHECK (
        status IN ('PENDING_WARDEN', 'PENDING_STUDENT', 'APPROVED', 'REJECTED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED')
    ),
    qr_token_hash CHAR(64) UNIQUE,
    qr_token_enc TEXT,
    actual_in_at TIMESTAMPTZ,
    actual_out_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_visitors_student_status ON visitors(student_id, status);

CREATE TABLE IF NOT EXISTS emergency_broadcasts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id UUID NOT NULL REFERENCES users(id),
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    severity VARCHAR(20) NOT NULL DEFAULT 'EMERGENCY' CHECK (severity IN ('INFO', 'WARNING', 'EMERGENCY')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS broadcast_acknowledgements (
    broadcast_id UUID NOT NULL REFERENCES emergency_broadcasts(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    acked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (broadcast_id, user_id)
);

CREATE TABLE IF NOT EXISTS incidents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    hostel_id UUID REFERENCES hostels(id),
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    location VARCHAR(200) NOT NULL,
    image_url TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'REPORTED' CHECK (status IN ('REPORTED', 'UNDER_REVIEW', 'RESOLVED')),
    resolution_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trusted_contacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    relation VARCHAR(60) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_trusted_contacts_student ON trusted_contacts(student_id);

CREATE TABLE IF NOT EXISTS emergency_contacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hostel_id UUID REFERENCES hostels(id),
    title VARCHAR(120) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    category VARCHAR(40) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);
