-- HostelHub Security Lockdown (RLS) & Covering Foreign Key Indexes
-- Safe for both Supabase PostgreSQL and local PostgreSQL 14+ / pgAdmin 4.

-- 1. Enable RLS on all public tables and revoke direct Data API access (when Supabase roles exist)
DO $$
DECLARE
    tbl record;
BEGIN
    FOR tbl IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl.tablename);
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
            EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', tbl.tablename);
        END IF;
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
            EXECUTE format('REVOKE ALL ON TABLE public.%I FROM authenticated;', tbl.tablename);
        END IF;
    END LOOP;
END $$;

-- 2. Covering B-tree indexes for all remaining foreign key columns
CREATE INDEX IF NOT EXISTS idx_announcement_reads_user_id ON public.announcement_reads (user_id);
CREATE INDEX IF NOT EXISTS idx_announcements_author_id ON public.announcements (author_id);
CREATE INDEX IF NOT EXISTS idx_announcements_hostel_id ON public.announcements (hostel_id);
CREATE INDEX IF NOT EXISTS idx_announcements_mess_id ON public.announcements (mess_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON public.audit_logs (actor_id);
CREATE INDEX IF NOT EXISTS idx_broadcast_acknowledgements_user_id ON public.broadcast_acknowledgements (user_id);
CREATE INDEX IF NOT EXISTS idx_complaint_upvotes_user_id ON public.complaint_upvotes (user_id);
CREATE INDEX IF NOT EXISTS idx_complaints_acknowledged_by_id ON public.complaints (acknowledged_by_id);
CREATE INDEX IF NOT EXISTS idx_complaints_author_id ON public.complaints (author_id);
CREATE INDEX IF NOT EXISTS idx_complaints_duplicate_of_id ON public.complaints (duplicate_of_id);
CREATE INDEX IF NOT EXISTS idx_emergency_broadcasts_author_id ON public.emergency_broadcasts (author_id);
CREATE INDEX IF NOT EXISTS idx_emergency_contacts_hostel_id ON public.emergency_contacts (hostel_id);
CREATE INDEX IF NOT EXISTS idx_forum_comments_author_id ON public.forum_comments (author_id);
CREATE INDEX IF NOT EXISTS idx_forum_posts_author_id ON public.forum_posts (author_id);
CREATE INDEX IF NOT EXISTS idx_forum_posts_hidden_by_id ON public.forum_posts (hidden_by_id);
CREATE INDEX IF NOT EXISTS idx_forum_reports_reporter_id ON public.forum_reports (reporter_id);
CREATE INDEX IF NOT EXISTS idx_incidents_hostel_id ON public.incidents (hostel_id);
CREATE INDEX IF NOT EXISTS idx_incidents_reporter_id ON public.incidents (reporter_id);
CREATE INDEX IF NOT EXISTS idx_laundry_items_order_id ON public.laundry_items (order_id);
CREATE INDEX IF NOT EXISTS idx_laundry_orders_delivery_slot_id ON public.laundry_orders (delivery_slot_id);
CREATE INDEX IF NOT EXISTS idx_laundry_orders_hostel_id ON public.laundry_orders (hostel_id);
CREATE INDEX IF NOT EXISTS idx_laundry_orders_pickup_slot_id ON public.laundry_orders (pickup_slot_id);
CREATE INDEX IF NOT EXISTS idx_laundry_ratings_student_id ON public.laundry_ratings (student_id);
CREATE INDEX IF NOT EXISTS idx_meal_feedback_mess_id ON public.meal_feedback (mess_id);
CREATE INDEX IF NOT EXISTS idx_night_security_requests_accepted_by_id ON public.night_security_requests (accepted_by_id);
CREATE INDEX IF NOT EXISTS idx_night_security_requests_completed_by_id ON public.night_security_requests (completed_by_id);
CREATE INDEX IF NOT EXISTS idx_night_security_requests_hostel_id ON public.night_security_requests (hostel_id);
CREATE INDEX IF NOT EXISTS idx_night_security_requests_student_id ON public.night_security_requests (student_id);
CREATE INDEX IF NOT EXISTS idx_no_shows_slot_id ON public.no_shows (slot_id);
CREATE INDEX IF NOT EXISTS idx_no_shows_waived_by_id ON public.no_shows (waived_by_id);
CREATE INDEX IF NOT EXISTS idx_outpasses_approved_by_id ON public.outpasses (approved_by_id);
CREATE INDEX IF NOT EXISTS idx_outpasses_exit_scanned_by_id ON public.outpasses (exit_scanned_by_id);
CREATE INDEX IF NOT EXISTS idx_outpasses_return_scanned_by_id ON public.outpasses (return_scanned_by_id);
CREATE INDEX IF NOT EXISTS idx_slot_bookings_slot_id ON public.slot_bookings (slot_id);
CREATE INDEX IF NOT EXISTS idx_sos_alerts_acknowledged_by_id ON public.sos_alerts (acknowledged_by_id);
CREATE INDEX IF NOT EXISTS idx_sos_alerts_hostel_id ON public.sos_alerts (hostel_id);
CREATE INDEX IF NOT EXISTS idx_sos_alerts_resolved_by_id ON public.sos_alerts (resolved_by_id);
CREATE INDEX IF NOT EXISTS idx_sos_alerts_student_id ON public.sos_alerts (student_id);
CREATE INDEX IF NOT EXISTS idx_staff_assignments_hostel_id ON public.staff_assignments (hostel_id);
CREATE INDEX IF NOT EXISTS idx_staff_assignments_mess_id ON public.staff_assignments (mess_id);
CREATE INDEX IF NOT EXISTS idx_status_events_actor_id ON public.status_events (actor_id);
CREATE INDEX IF NOT EXISTS idx_student_profiles_hostel_id ON public.student_profiles (hostel_id);
CREATE INDEX IF NOT EXISTS idx_student_profiles_mess_id ON public.student_profiles (mess_id);
CREATE INDEX IF NOT EXISTS idx_visitors_approved_by_id ON public.visitors (approved_by_id);
CREATE INDEX IF NOT EXISTS idx_visitors_hostel_id ON public.visitors (hostel_id);
