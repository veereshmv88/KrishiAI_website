-- Migration: 0002_full_saas_features
CREATE TABLE IF NOT EXISTS "agent_callback_requests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "role" "Role" NOT NULL DEFAULT 'farmer',
  "district" TEXT NOT NULL,
  "taluk" TEXT,
  "preferred_language" TEXT NOT NULL DEFAULT 'kn',
  "preferred_slot" TEXT,
  "notes" TEXT,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "assigned_agent" TEXT,
  "admin_note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "agent_callback_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "token_hash" TEXT NOT NULL UNIQUE,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "device_auth_credentials" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "phone" TEXT NOT NULL,
  "credential_type" TEXT NOT NULL,
  "credential_hash" TEXT NOT NULL,
  "credential_id" TEXT,
  "device_label" TEXT,
  "last_used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "device_auth_credentials_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "buyer_demands" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "buyer_id" UUID NOT NULL,
  "crop_id" TEXT NOT NULL,
  "crop_name" TEXT NOT NULL,
  "quantity_qtl" DECIMAL(12,2) NOT NULL,
  "max_price_per_qtl" DECIMAL(12,2) NOT NULL,
  "quality" TEXT NOT NULL DEFAULT 'Grade A',
  "district" TEXT NOT NULL,
  "taluk" TEXT,
  "delivery_by" TEXT,
  "notes" TEXT,
  "status" TEXT NOT NULL DEFAULT 'open',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "buyer_demands_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "demand_quotes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "demand_id" UUID NOT NULL REFERENCES "buyer_demands"("id") ON DELETE CASCADE,
  "farmer_id" UUID NOT NULL,
  "offered_price_per_qtl" DECIMAL(12,2) NOT NULL,
  "quantity_qtl" DECIMAL(12,2) NOT NULL,
  "notes" TEXT,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "demand_quotes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "buyer_cart_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "buyer_id" UUID NOT NULL,
  "product_id" UUID NOT NULL,
  "quantity" DECIMAL(12,2) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "buyer_cart_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "buyer_cart_items_buyer_id_product_id_key" UNIQUE ("buyer_id", "product_id")
);

CREATE TABLE IF NOT EXISTS "ocr_scan_records" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "doc_kind" TEXT NOT NULL,
  "crop_name" TEXT,
  "supplier_name" TEXT,
  "active_ingredient" TEXT,
  "dosage_text" TEXT,
  "total_amount" DECIMAL(12,2),
  "detected_text" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ocr_scan_records_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "community_posts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "author_id" UUID NOT NULL,
  "category" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "district" TEXT NOT NULL,
  "upvotes" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_posts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "community_replies" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "post_id" UUID NOT NULL REFERENCES "community_posts"("id") ON DELETE CASCADE,
  "author_id" UUID NOT NULL,
  "body" TEXT NOT NULL,
  "is_expert" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_replies_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "transport_bookings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "order_id" TEXT,
  "crop_name" TEXT NOT NULL,
  "weight_qtl" DECIMAL(12,2) NOT NULL,
  "vehicle_type" TEXT NOT NULL,
  "pickup_district" TEXT NOT NULL,
  "pickup_taluk" TEXT NOT NULL,
  "drop_location" TEXT NOT NULL,
  "pickup_date" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'requested',
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "transport_bookings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "kyc_submissions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "doc_type" TEXT NOT NULL,
  "doc_last4" TEXT NOT NULL,
  "holder_name" TEXT NOT NULL,
  "district" TEXT NOT NULL,
  "document_url" TEXT,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "review_note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "kyc_submissions_pkey" PRIMARY KEY ("id")
);
