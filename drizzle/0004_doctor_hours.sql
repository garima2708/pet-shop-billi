CREATE TABLE "doctor_hours" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "doctor_hours_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"doctor_id" integer NOT NULL,
	"weekday" smallint NOT NULL,
	"starts_at" time NOT NULL,
	"ends_at" time NOT NULL,
	"slot_minutes" smallint DEFAULT 30 NOT NULL,
	"visit_type_id" integer,
	CONSTRAINT "doctor_hours_doctor_weekday_starts_unique" UNIQUE("doctor_id","weekday","starts_at"),
	CONSTRAINT "doctor_hours_weekday_check" CHECK ("doctor_hours"."weekday" BETWEEN 0 AND 6),
	CONSTRAINT "doctor_hours_time_check" CHECK ("doctor_hours"."ends_at" > "doctor_hours"."starts_at"),
	CONSTRAINT "doctor_hours_slot_minutes_check" CHECK ("doctor_hours"."slot_minutes" > 0)
);
--> statement-breakpoint
ALTER TABLE "doctor_hours" ADD CONSTRAINT "doctor_hours_doctor_id_doctors_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."doctors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doctor_hours" ADD CONSTRAINT "doctor_hours_visit_type_id_visit_types_id_fk" FOREIGN KEY ("visit_type_id") REFERENCES "public"."visit_types"("id") ON DELETE no action ON UPDATE no action;