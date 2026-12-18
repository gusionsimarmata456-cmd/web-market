import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const cartItems = sqliteTable("cart_items", {
  productId: text("product_id").primaryKey(),
  qty: integer("qty").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const orders = sqliteTable("orders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  code: text("code").notNull(),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  address: text("address").notNull(),
  payment: text("payment", { enum: ["cod", "transfer", "ewallet"] }).notNull(),
  note: text("note").notNull().default(""),
  subtotal: integer("subtotal").notNull(),
  discount: integer("discount").notNull().default(0),
  shipping: integer("shipping").notNull().default(0),
  total: integer("total").notNull(),
  promoCode: text("promo_code").notNull().default(""),
  status: text("status", { enum: ["diproses", "dikirim", "selesai"] })
    .notNull()
    .default("diproses"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const orderItems = sqliteTable("order_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  orderId: integer("order_id").notNull(),
  productId: text("product_id").notNull(),
  name: text("name").notNull(),
  price: integer("price").notNull(),
  qty: integer("qty").notNull(),
});
