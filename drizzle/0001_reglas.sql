CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_range_check" CHECK ("ends_at" > "starts_at");--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_range_check" CHECK ("ends_at" > "starts_at");--> statement-breakpoint
ALTER TABLE "working_hours" ADD CONSTRAINT "working_hours_range_check" CHECK ("end_time" > "start_time" AND "weekday" BETWEEN 0 AND 6);--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_single_row" CHECK ("id" = 1);--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_no_overlap" EXCLUDE USING gist (
  "professional_id" WITH =,
  tstzrange("starts_at", "ends_at") WITH &&
) WHERE ("status" <> 'cancelled');--> statement-breakpoint
INSERT INTO "settings" ("id") VALUES (1) ON CONFLICT DO NOTHING;
