import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
};

export const productStatusEnum = pgEnum("product_status", [
  "draft",
  "active",
  "archived",
]);

export const orderStatusEnum = pgEnum("order_status", [
  "paid",
  "fulfilled",
  "cancelled",
  "refunded",
]);

export const messageRoleEnum = pgEnum("message_role", [
  "user",
  "assistant",
  "system",
]);

export const proposalStatusEnum = pgEnum("proposal_status", [
  "pending",
  "applied",
  "rejected",
  "expired",
  "stale",
  "failed",
]);

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("account_user_id_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const stores = pgTable(
  "stores",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id").references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    currency: text("currency").notNull(),
    timezone: text("timezone").notNull(),
    lowStockLimit: integer("low_stock_limit").notNull().default(5),
    isDemo: boolean("is_demo").notNull().default(false),
    demoTokenHash: text("demo_token_hash"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    check("stores_low_stock_limit_non_negative", sql`${table.lowStockLimit} >= 0`),
    uniqueIndex("stores_owner_id_uidx").on(table.ownerId),
    uniqueIndex("stores_demo_token_hash_uidx").on(table.demoTokenHash),
    index("stores_expires_at_idx").on(table.expiresAt),
  ],
);

export const demoLimits = pgTable(
  "demo_limits",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ipHash: text("ip_hash").notNull(),
    day: text("day").notNull(),
    count: integer("count").notNull().default(0),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("demo_limits_ip_hash_day_uidx").on(table.ipHash, table.day),
    check("demo_limits_count_non_negative", sql`${table.count} >= 0`),
  ],
);

export const products = pgTable(
  "products",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    category: text("category").notNull(),
    status: productStatusEnum("status").notNull().default("draft"),
    imageUrl: text("image_url"),
    imageSource: text("image_source"),
    version: integer("version").notNull().default(1),
    ...timestamps,
  },
  (table) => [
    check("products_version_positive", sql`${table.version} >= 1`),
    index("products_store_id_idx").on(table.storeId),
    index("products_store_category_idx").on(table.storeId, table.category),
    index("products_store_status_idx").on(table.storeId, table.status),
    index("products_store_name_idx").on(table.storeId, table.name),
  ],
);

export const variants = pgTable(
  "variants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sku: text("sku").notNull(),
    title: text("title").notNull(),
    priceMinor: integer("price_minor").notNull(),
    stock: integer("stock").notNull(),
    version: integer("version").notNull().default(1),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("variants_store_sku_uidx").on(table.storeId, table.sku),
    check("variants_price_non_negative", sql`${table.priceMinor} >= 0`),
    check("variants_stock_non_negative", sql`${table.stock} >= 0`),
    check("variants_version_positive", sql`${table.version} >= 1`),
    index("variants_store_id_idx").on(table.storeId),
    index("variants_product_id_idx").on(table.productId),
    index("variants_store_stock_idx").on(table.storeId, table.stock),
  ],
);

export const discounts = pgTable(
  "discounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    percent: integer("percent").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    proposalId: uuid("proposal_id"),
    ...timestamps,
  },
  (table) => [
    check("discounts_percent_range", sql`${table.percent} >= 1 AND ${table.percent} <= 90`),
    check("discounts_ends_after_starts", sql`${table.endsAt} > ${table.startsAt}`),
    index("discounts_store_id_idx").on(table.storeId),
    index("discounts_product_id_idx").on(table.productId),
    index("discounts_store_dates_idx").on(table.storeId, table.startsAt, table.endsAt),
  ],
);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    number: text("number").notNull(),
    customerName: text("customer_name").notNull(),
    status: orderStatusEnum("status").notNull(),
    totalMinor: integer("total_minor").notNull(),
    placedAt: timestamp("placed_at", { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("orders_store_number_uidx").on(table.storeId, table.number),
    check("orders_total_non_negative", sql`${table.totalMinor} >= 0`),
    index("orders_store_id_idx").on(table.storeId),
    index("orders_store_placed_at_idx").on(table.storeId, table.placedAt),
    index("orders_store_status_idx").on(table.storeId, table.status),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => variants.id, { onDelete: "restrict" }),
    productName: text("product_name").notNull(),
    quantity: integer("quantity").notNull(),
    unitPriceMinor: integer("unit_price_minor").notNull(),
    ...timestamps,
  },
  (table) => [
    check("order_items_quantity_positive", sql`${table.quantity} > 0`),
    check("order_items_unit_price_non_negative", sql`${table.unitPriceMinor} >= 0`),
    index("order_items_store_id_idx").on(table.storeId),
    index("order_items_order_id_idx").on(table.orderId),
    index("order_items_variant_id_idx").on(table.variantId),
  ],
);

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    ...timestamps,
  },
  (table) => [index("conversations_store_id_idx").on(table.storeId)],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    role: messageRoleEnum("role").notNull(),
    parts: jsonb("parts").notNull(),
    ...timestamps,
  },
  (table) => [
    index("messages_store_id_idx").on(table.storeId),
    index("messages_conversation_id_idx").on(table.conversationId),
  ],
);

export const proposals = pgTable(
  "proposals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id").references(() => conversations.id, {
      onDelete: "set null",
    }),
    type: text("type").notNull(),
    input: jsonb("input").notNull(),
    preview: jsonb("preview").notNull(),
    status: proposalStatusEnum("status").notNull().default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    error: text("error"),
    reversesProposalId: uuid("reverses_proposal_id"),
    ...timestamps,
  },
  (table) => [
    index("proposals_store_id_idx").on(table.storeId),
    index("proposals_store_status_idx").on(table.storeId, table.status),
    index("proposals_expires_at_idx").on(table.expiresAt),
  ],
);

export const activity = pgTable(
  "activity",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    proposalId: uuid("proposal_id").references(() => proposals.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    summary: text("summary").notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
    ...timestamps,
  },
  (table) => [
    index("activity_store_id_idx").on(table.storeId),
    index("activity_proposal_id_idx").on(table.proposalId),
  ],
);

export const aiKeys = pgTable(
  "ai_keys",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    encryptedKey: text("encrypted_key").notNull(),
    iv: text("iv").notNull(),
    authTag: text("auth_tag").notNull(),
    lastFour: text("last_four").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("ai_keys_store_id_uidx").on(table.storeId),
    check("ai_keys_last_four_length", sql`char_length(${table.lastFour}) = 4`),
  ],
);

export const aiUsage = pgTable(
  "ai_usage",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    scope: text("scope").notNull(),
    day: text("day").notNull(),
    requests: integer("requests").notNull().default(0),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("ai_usage_scope_day_uidx").on(table.scope, table.day),
    check("ai_usage_requests_non_negative", sql`${table.requests} >= 0`),
    check("ai_usage_input_tokens_non_negative", sql`${table.inputTokens} >= 0`),
    check("ai_usage_output_tokens_non_negative", sql`${table.outputTokens} >= 0`),
  ],
);
