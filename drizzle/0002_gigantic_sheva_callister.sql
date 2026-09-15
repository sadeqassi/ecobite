CREATE TABLE "vendor_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"vendor_profile_id" text NOT NULL,
	"kind" text NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"file_size_bytes" integer NOT NULL,
	"data" "bytea" NOT NULL,
	"uploaded_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "vendor_profiles" ADD COLUMN "verification_status" text DEFAULT 'UNSUBMITTED' NOT NULL;--> statement-breakpoint
ALTER TABLE "vendor_profiles" ADD COLUMN "verification_note" text;--> statement-breakpoint
ALTER TABLE "vendor_profiles" ADD COLUMN "verification_reviewed_at" timestamp;--> statement-breakpoint
ALTER TABLE "vendor_documents" ADD CONSTRAINT "vendor_documents_vendor_profile_id_vendor_profiles_id_fk" FOREIGN KEY ("vendor_profile_id") REFERENCES "public"."vendor_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "vendor_documents_vendor_profile_id_idx" ON "vendor_documents" USING btree ("vendor_profile_id");