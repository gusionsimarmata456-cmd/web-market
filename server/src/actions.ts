import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

// Katalog toko Web Market: inventaris minimarket generik dengan harga toko ini sendiri.
type Product = {
  id: string;
  name: string;
  category: string;
  price: number;
  oldPrice: number | null;
  unit: string;
  icon: string;
  color: string;
  badge: string | null;
  barcode: string;
};

// Barcode toko 13 digit (awalan 899) dibuat tetap per produk buat price checker mandiri.
const CATALOG: Product[] = ([

  // Makanan
  { id: "mie-goreng", name: "Mie Instan Goreng", category: "Makanan", price: 3500, oldPrice: 4200, unit: "85 g", icon: "soup", color: "#F59E0B", badge: "Promo" },
  { id: "mie-kuah", name: "Mie Instan Kuah Ayam", category: "Makanan", price: 3400, oldPrice: null, unit: "75 g", icon: "soup", color: "#EF4444", badge: null },
  { id: "nasi-box", name: "Nasi Ayam Geprek", category: "Makanan", price: 15000, oldPrice: 18000, unit: "1 porsi", icon: "utensils", color: "#F97316", badge: "Terlaris" },
  { id: "roti-tawar", name: "Roti Tawar Kupas", category: "Makanan", price: 16500, oldPrice: null, unit: "400 g", icon: "croissant", color: "#D97706", badge: null },
  { id: "sosis", name: "Sosis Ayam Isi 3", category: "Makanan", price: 9500, oldPrice: 11000, unit: "75 g", icon: "beef", color: "#DC2626", badge: "Promo" },
  { id: "telur", name: "Telur Ayam Negeri", category: "Makanan", price: 27000, oldPrice: null, unit: "1 kg", icon: "egg", color: "#EAB308", badge: null },
  // Minuman
  { id: "air-mineral", name: "Air Mineral", category: "Minuman", price: 4000, oldPrice: null, unit: "600 ml", icon: "droplets", color: "#0EA5E9", badge: null },
  { id: "kopi-sachet", name: "Kopi Susu Sachet", category: "Minuman", price: 2500, oldPrice: 3000, unit: "25 g", icon: "coffee", color: "#92400E", badge: "Promo" },
  { id: "teh-botol", name: "Teh Melati Botol", category: "Minuman", price: 5500, oldPrice: null, unit: "450 ml", icon: "cup-soda", color: "#16A34A", badge: null },
  { id: "susu-uht", name: "Susu UHT Cokelat", category: "Minuman", price: 7500, oldPrice: 8500, unit: "250 ml", icon: "milk", color: "#7C3AED", badge: "Promo" },
  { id: "jus-jeruk", name: "Jus Jeruk Kotak", category: "Minuman", price: 6800, oldPrice: null, unit: "200 ml", icon: "citrus", color: "#F97316", badge: null },
  { id: "soda", name: "Soda Cola Kaleng", category: "Minuman", price: 7000, oldPrice: null, unit: "330 ml", icon: "cup-soda", color: "#1F2937", badge: null },
  // Snack
  { id: "keripik", name: "Keripik Kentang BBQ", category: "Snack", price: 11500, oldPrice: 13500, unit: "68 g", icon: "cookie", color: "#B45309", badge: "Promo" },
  { id: "cokelat", name: "Cokelat Batang Susu", category: "Snack", price: 12000, oldPrice: null, unit: "60 g", icon: "candy", color: "#78350F", badge: null },
  { id: "biskuit", name: "Biskuit Cokelat Krim", category: "Snack", price: 9800, oldPrice: null, unit: "137 g", icon: "cookie", color: "#2563EB", badge: "Terlaris" },
  { id: "kacang", name: "Kacang Panggang", category: "Snack", price: 8500, oldPrice: 10000, unit: "80 g", icon: "nut", color: "#A16207", badge: "Promo" },
  { id: "permen", name: "Permen Mint", category: "Snack", price: 6000, oldPrice: null, unit: "50 g", icon: "candy", color: "#06B6D4", badge: null },
  { id: "wafer", name: "Wafer Keju", category: "Snack", price: 5500, oldPrice: null, unit: "120 g", icon: "layers", color: "#EAB308", badge: null },
  // Sembako
  { id: "beras", name: "Beras Premium", category: "Sembako", price: 74500, oldPrice: 79000, unit: "5 kg", icon: "wheat", color: "#65A30D", badge: "Promo" },
  { id: "minyak", name: "Minyak Goreng", category: "Sembako", price: 21500, oldPrice: null, unit: "1 L", icon: "droplet", color: "#F59E0B", badge: null },
  { id: "gula", name: "Gula Pasir", category: "Sembako", price: 17500, oldPrice: null, unit: "1 kg", icon: "sparkles", color: "#EC4899", badge: null },
  { id: "kecap", name: "Kecap Manis", category: "Sembako", price: 13800, oldPrice: 15500, unit: "275 ml", icon: "wine", color: "#451A03", badge: "Promo" },
  { id: "saus-sambal", name: "Saus Sambal Botol", category: "Sembako", price: 9200, oldPrice: null, unit: "135 ml", icon: "flame", color: "#DC2626", badge: null },
  { id: "tepung", name: "Tepung Terigu", category: "Sembako", price: 12500, oldPrice: null, unit: "1 kg", icon: "wheat", color: "#78716C", badge: null },
  // Perawatan
  { id: "sabun-mandi", name: "Sabun Mandi Cair", category: "Perawatan", price: 18900, oldPrice: 22500, unit: "225 ml", icon: "shower-head", color: "#0891B2", badge: "Promo" },
  { id: "sampo", name: "Sampo Anti Ketombe", category: "Perawatan", price: 24900, oldPrice: null, unit: "170 ml", icon: "sparkle", color: "#0F766E", badge: null },
  { id: "pasta-gigi", name: "Pasta Gigi Herbal", category: "Perawatan", price: 11400, oldPrice: null, unit: "120 g", icon: "smile", color: "#16A34A", badge: null },
  { id: "tisu", name: "Tisu Wajah 2 Ply", category: "Perawatan", price: 8900, oldPrice: 10500, unit: "250 lembar", icon: "layers", color: "#38BDF8", badge: "Promo" },
  // Rumah Tangga
  { id: "deterjen", name: "Deterjen Bubuk", category: "Rumah Tangga", price: 19800, oldPrice: 23500, unit: "800 g", icon: "shirt", color: "#2563EB", badge: "Promo" },
  { id: "sabun-cuci", name: "Sabun Cuci Piring", category: "Rumah Tangga", price: 13200, oldPrice: null, unit: "650 ml", icon: "utensils", color: "#84CC16", badge: null },
  { id: "pembersih-lantai", name: "Pembersih Lantai", category: "Rumah Tangga", price: 15600, oldPrice: null, unit: "780 ml", icon: "home", color: "#9333EA", badge: null },
  { id: "baterai", name: "Baterai AA Isi 4", category: "Rumah Tangga", price: 22000, oldPrice: null, unit: "4 pcs", icon: "battery-full", color: "#334155", badge: "Baru" },
] as Omit<Product, "barcode">[]).map((p, i) => ({
  ...p,
  barcode: `899${String(1000000000 + i * 7919)}`,
}));

const byId = new Map(CATALOG.map((p) => [p.id, p]));

const FREE_SHIPPING_MIN = 50000;
const SHIPPING_FEE = 5000;

function computeTotals(items: { price: number; qty: number }[], promoCode: string) {
  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  let discount = 0;
  let shipping = subtotal >= FREE_SHIPPING_MIN || subtotal === 0 ? 0 : SHIPPING_FEE;
  const code = promoCode.trim().toUpperCase();
  if (code === "HEMAT10" && subtotal >= 30000) {
    discount = Math.min(Math.floor(subtotal * 0.1), 20000);
  } else if (code === "GRATISONGKIR" && subtotal >= 25000) {
    shipping = 0;
  }
  return { subtotal, discount, shipping, total: subtotal - discount + shipping };
}

const productSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  price: z.number(),
  oldPrice: z.number().nullable(),
  unit: z.string(),
  icon: z.string(),
  color: z.string(),
  badge: z.string().nullable(),
  barcode: z.string(),
});

const cartLineSchema = z.object({ productId: z.string(), qty: z.number() });

const orderSchema = z.object({
  id: z.number(),
  code: z.string(),
  name: z.string(),
  phone: z.string(),
  address: z.string(),
  payment: z.enum(["cod", "transfer", "ewallet"]),
  note: z.string(),
  subtotal: z.number(),
  discount: z.number(),
  shipping: z.number(),
  total: z.number(),
  promoCode: z.string(),
  status: z.enum(["diproses", "dikirim", "selesai"]),
  createdAt: z.string(),
  items: z.array(
    z.object({
      productId: z.string(),
      name: z.string(),
      price: z.number(),
      qty: z.number(),
    }),
  ),
});

async function loadCart(ctx: Ctx) {
  const rows = await ctx.db<typeof schema>().select().from(schema.cartItems);
  return rows
    .filter((r) => byId.has(r.productId) && r.qty > 0)
    .map((r) => ({ productId: r.productId, qty: r.qty }));
}

async function loadOrders(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.orders).orderBy(desc(schema.orders.id)).limit(30);
  const items = await db.select().from(schema.orderItems).orderBy(asc(schema.orderItems.id));
  return rows.map((o) => ({
    id: o.id,
    code: o.code,
    name: o.name,
    phone: o.phone,
    address: o.address,
    payment: o.payment,
    note: o.note,
    subtotal: o.subtotal,
    discount: o.discount,
    shipping: o.shipping,
    total: o.total,
    promoCode: o.promoCode,
    status: o.status,
    createdAt: o.createdAt.toISOString(),
    items: items
      .filter((i) => i.orderId === o.id)
      .map((i) => ({ productId: i.productId, name: i.name, price: i.price, qty: i.qty })),
  }));
}

export const Actions = {
  getStore: defineAction({
    description: "Mengambil katalog produk, isi keranjang, dan riwayat pesanan Web Market.",
    request: z.object({}),
    response: z.object({
      products: z.array(productSchema),
      cart: z.array(cartLineSchema),
      orders: z.array(orderSchema),
    }),
    async handler(ctx) {
      return {
        products: CATALOG,
        cart: await loadCart(ctx),
        orders: await loadOrders(ctx),
      };
    },
  }),

  setCartQty: defineAction({
    description: "Mengatur jumlah satu produk di keranjang (0 untuk menghapus).",
    request: z.object({
      productId: z.string().min(1),
      qty: z.number().int().min(0).max(99),
    }),
    response: z.object({ cart: z.array(cartLineSchema) }),
    async handler(ctx, args) {
      if (!byId.has(args.productId)) throw new Error("Produk tidak ditemukan.");
      const db = ctx.db<typeof schema>();
      if (args.qty === 0) {
        await db.delete(schema.cartItems).where(eq(schema.cartItems.productId, args.productId));
      } else {
        await db
          .insert(schema.cartItems)
          .values({ productId: args.productId, qty: args.qty, updatedAt: new Date() })
          .onConflictDoUpdate({
            target: schema.cartItems.productId,
            set: { qty: args.qty, updatedAt: new Date() },
          });
      }
      ctx.invalidateQueries();
      return { cart: await loadCart(ctx) };
    },
  }),

  clearCart: defineAction({
    description: "Mengosongkan seluruh isi keranjang.",
    request: z.object({}),
    response: z.object({ cart: z.array(cartLineSchema) }),
    async handler(ctx) {
      await ctx.db<typeof schema>().delete(schema.cartItems);
      ctx.invalidateQueries();
      return { cart: [] };
    },
  }),

  checkout: defineAction({
    description: "Membuat pesanan dari isi keranjang dengan data penerima dan metode pembayaran.",
    request: z.object({
      name: z.string().trim().min(2, "Nama minimal 2 huruf ya.").max(60),
      phone: z.string().trim().min(9, "Nomor HP minimal 9 digit ya.").max(15),
      address: z.string().trim().min(10, "Alamat minimal 10 huruf ya, biar kurir nggak nyasar.").max(300),
      payment: z.enum(["cod", "transfer", "ewallet"]),
      note: z.string().trim().max(200).default(""),
      promoCode: z.string().trim().max(30).default(""),
    }),
    response: z.object({ order: orderSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const cart = await loadCart(ctx);
      if (cart.length === 0) throw new Error("Keranjang masih kosong, yuk belanja dulu.");
      const lines = cart.map((line) => {
        const product = byId.get(line.productId);
        if (!product) throw new Error("Ada produk yang sudah tidak tersedia.");
        return { productId: product.id, name: product.name, price: product.price, qty: line.qty };
      });
      const totals = computeTotals(lines, args.promoCode);
      const code = `WM-${Date.now().toString(36).toUpperCase()}`;
      const [inserted] = await db
        .insert(schema.orders)
        .values({
          code,
          name: args.name,
          phone: args.phone,
          address: args.address,
          payment: args.payment,
          note: args.note,
          subtotal: totals.subtotal,
          discount: totals.discount,
          shipping: totals.shipping,
          total: totals.total,
          promoCode: args.promoCode.trim().toUpperCase(),
          status: "diproses",
        })
        .returning();
      if (!inserted) throw new Error("Pesanan gagal dibuat, coba lagi ya.");
      await db.insert(schema.orderItems).values(
        lines.map((l) => ({ orderId: inserted.id, ...l })),
      );
      await db.delete(schema.cartItems);
      ctx.invalidateQueries();
      const orders = await loadOrders(ctx);
      const order = orders.find((o) => o.id === inserted.id);
      if (!order) throw new Error("Pesanan gagal dibaca, coba lagi ya.");
      return { order };
    },
  }),

  reorder: defineAction({
    description: "Memasukkan lagi semua item dari pesanan lama ke keranjang.",
    request: z.object({ orderId: z.number().int().positive() }),
    response: z.object({ cart: z.array(cartLineSchema) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const items = await db
        .select()
        .from(schema.orderItems)
        .where(eq(schema.orderItems.orderId, args.orderId));
      const current = new Map((await loadCart(ctx)).map((l) => [l.productId, l.qty]));
      for (const item of items) {
        if (!byId.has(item.productId)) continue;
        const qty = Math.min(99, (current.get(item.productId) ?? 0) + item.qty);
        await db
          .insert(schema.cartItems)
          .values({ productId: item.productId, qty, updatedAt: new Date() })
          .onConflictDoUpdate({
            target: schema.cartItems.productId,
            set: { qty, updatedAt: new Date() },
          });
      }
      ctx.invalidateQueries();
      return { cart: await loadCart(ctx) };
    },
  }),

  setOrderStatus: defineAction({
    description: "Mengubah status pesanan (diproses, dikirim, atau selesai).",
    request: z.object({
      orderId: z.number().int().positive(),
      status: z.enum(["diproses", "dikirim", "selesai"]),
    }),
    response: z.object({ orders: z.array(orderSchema) }),
    async handler(ctx, args) {
      await ctx
        .db<typeof schema>()
        .update(schema.orders)
        .set({ status: args.status })
        .where(eq(schema.orders.id, args.orderId));
      ctx.invalidateQueries();
      return { orders: await loadOrders(ctx) };
    },
  }),

  checkPrice: defineAction({
    description: "Price checker mandiri: mencari harga produk dari kode barcode atau nama produk.",
    request: z.object({
      code: z.string().trim().min(1, "Kodenya diisi dulu ya.").max(60),
    }),
    response: z.object({ product: productSchema.nullable(), code: z.string() }),
    async handler(_ctx, args) {
      const code = args.code.trim();
      const digits = code.replace(/\D/g, "");
      const product =
        CATALOG.find((p) => p.barcode === digits) ??
        CATALOG.find((p) => p.id === code.toLowerCase()) ??
        CATALOG.find((p) => p.name.toLowerCase() === code.toLowerCase()) ??
        CATALOG.find((p) => p.name.toLowerCase().includes(code.toLowerCase())) ??
        null;
      return { product, code };
    },
  }),
} satisfies ActionsModule;
