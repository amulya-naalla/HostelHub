-- HostelHub Initial Seed Data
-- Run after 001_schema.sql in pgAdmin or psql

INSERT INTO hostels (id, name, cluster) VALUES
    ('11111111-1111-1111-1111-111111111101', 'Aryabhatta', 'North'),
    ('11111111-1111-1111-1111-111111111102', 'Bhaskara', 'North'),
    ('11111111-1111-1111-1111-111111111103', 'Gargi', 'South')
ON CONFLICT (name) DO NOTHING;

INSERT INTO messes (id, name, monthly_capacity) VALUES
    ('22222222-2222-2222-2222-222222222201', 'LDH Mess', 600),
    ('22222222-2222-2222-2222-222222222202', 'UDH Mess', 500)
ON CONFLICT (name) DO NOTHING;

-- Campus-wide & Hostel Emergency Helplines
INSERT INTO emergency_contacts (hostel_id, title, phone, category) VALUES
    (NULL, 'Campus Main Gate Security', '+91-40-2301-6000', 'SECURITY'),
    (NULL, 'Campus Ambulance & Medical', '+91-40-2301-6111', 'MEDICAL'),
    (NULL, 'Fire & Rescue Helpline', '101', 'FIRE'),
    ('11111111-1111-1111-1111-111111111101', 'Aryabhatta Warden Desk', '+91-40-2301-6201', 'WARDEN'),
    ('11111111-1111-1111-1111-111111111102', 'Bhaskara Warden Desk', '+91-40-2301-6202', 'WARDEN')
ON CONFLICT DO NOTHING;

-- Shared Facilities
INSERT INTO facilities (id, name, category, booking_type, capacity_per_unit) VALUES
    ('33333333-3333-3333-3333-333333333301', 'Squash Courts', 'SPORT', 'EXCLUSIVE_UNIT', 2),
    ('33333333-3333-3333-3333-333333333302', 'Study Room', 'FACILITY', 'SHARED_CAPACITY', 25)
ON CONFLICT (name) DO NOTHING;

INSERT INTO facility_units (facility_id, name) VALUES
    ('33333333-3333-3333-3333-333333333301', 'Court 1'),
    ('33333333-3333-3333-3333-333333333301', 'Court 2'),
    ('33333333-3333-3333-3333-333333333302', 'Quiet Hall A')
ON CONFLICT (facility_id, name) DO NOTHING;
