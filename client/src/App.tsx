import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { setFailureNoticeText } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import {
BatteryFull, Beef, Candy, CheckCircle2, ChevronRight, Citrus, Coffee, Cookie,
Croissant, CupSoda, Droplet, Droplets, Egg, Flame, Home, Layers, MapPin, Milk,
Minus, Nut, Package, Plus, Receipt, Search, Shirt, ShoppingBasket, ShoppingCart,
ShowerHead, Smile, Soup, Sparkle, Sparkles, Store, Trash2, Truck, UtensilsCrossed,
Wallet, Wheat, Wine, Banknote, Smartphone, Landmark, X, ScanBarcode, Camera, Delete, History, Tag,
type LucideIcon,
} from "lucide-react";
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import heroImg from "./assets/hero.webp";

const FIELDS = actionFields<typeof Actions>();

type StoreData = ApiResponse<typeof api, "getStore">;
type Product = StoreData["products"][number];
type Order = StoreData["orders"][number];
type View = "toko" | "cekharga" | "keranjang" | "checkout" | "pesanan";

const ICONS: Record<string, LucideIcon> = {
  soup: Soup, utensils: UtensilsCrossed, croissant: Croissant, beef: Beef, egg: Egg,
  droplets: Droplets, coffee: Coffee, "cup-soda": CupSoda, milk: Milk, citrus: Citrus,
  cookie: Cookie, candy: Candy, nut: Nut, layers: Layers, wheat: Wheat, droplet: Droplet,
  sparkles: Sparkles, wine: Wine, flame: Flame, "shower-head": ShowerHead, sparkle: Sparkle,
  smile: Smile, shirt: Shirt, home: Home, "battery-full": BatteryFull,
};

const CATEGORIES = ["Semua", "Promo", "Makanan", "Minuman", "Snack", "Sembako", "Perawatan", "Rumah Tangga"];
const FREE_SHIPPING_MIN = 50000;
const SHIPPING_FEE = 5000;

const rupiah = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);

function totalsFor(lines: { price: number; qty: number }[], promoCode: string) {
  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  let discount = 0;
  let shipping = subtotal >= FREE_SHIPPING_MIN || subtotal === 0 ? 0 : SHIPPING_FEE;
  const code = promoCode.trim().toUpperCase();
  if (code === "HEMAT10" && subtotal >= 30000) discount = Math.min(Math.floor(subtotal * 0.1), 20000);
  else if (code === "GRATISONGKIR" && subtotal >= 25000) shipping = 0;
  return { subtotal, discount, shipping, total: subtotal - discount + shipping };
}

const PAYMENT_LABEL: Record<Order["payment"], string> = {
  cod: "Bayar di tempat (COD)",
  transfer: "Transfer bank",
  ewallet: "E-wallet",
};
const STATUS_LABEL: Record<Order["status"], string> = {
  diproses: "Sedang diproses",
  dikirim: "Dalam pengiriman",
  selesai: "Selesai",
};

export function App() {
  const queryClient = useQueryClient();
  const [view, setView] = useState<View>("toko");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Semua");
  const [sort, setSort] = useState("unggulan");
  const [promoInput, setPromoInput] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [promoMsg, setPromoMsg] = useState("");
  const [notice, setNotice] = useState("");
  const [lastOrder, setLastOrder] = useState<Order | null>(null);

  useEffect(() => {
    setFailureNoticeText(() => "Yah, ada yang gagal. Coba lagi sebentar ya.");
  }, []);

  const store = useQuery({ queryKey: ["store"], queryFn: () => api.getStore({}) });
  const data = store.data;
  const products = useMemo(() => data?.products ?? [], [data]);
  const cartQty = useMemo(
    () => new Map((data?.cart ?? []).map((l) => [l.productId, l.qty])),
    [data],
  );
  const cartLines = useMemo(
    () =>
      (data?.cart ?? [])
        .map((l) => ({ product: products.find((p) => p.id === l.productId), qty: l.qty }))
        .filter((l): l is { product: Product; qty: number } => Boolean(l.product)),
    [data, products],
  );
  const cartCount = cartLines.reduce((s, l) => s + l.qty, 0);
  const totals = totalsFor(cartLines.map((l) => ({ price: l.product.price, qty: l.qty })), promoCode);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["store"] });

  const setQty = useMutation({
    mutationFn: (args: { productId: string; qty: number }) => api.setCartQty(args),
    onMutate: async (args) => {
      await queryClient.cancelQueries({ queryKey: ["store"] });
      const prev = queryClient.getQueryData<StoreData>(["store"]);
      if (prev) {
        const cart = prev.cart.filter((l) => l.productId !== args.productId);
        if (args.qty > 0) cart.push({ productId: args.productId, qty: args.qty });
        queryClient.setQueryData<StoreData>(["store"], { ...prev, cart });
      }
      return { prev };
    },
    onError: (_e, _args, context) => {
      if (context?.prev) queryClient.setQueryData(["store"], context.prev);
      setNotice("Keranjang gagal diubah, coba lagi ya.");
    },
    onSettled: invalidate,
  });

  const clearCart = useMutation({
    mutationFn: () => api.clearCart({}),
    onSuccess: () => { setPromoCode(""); setPromoInput(""); setPromoMsg(""); },
    onError: () => setNotice("Keranjang gagal dikosongkan, coba lagi ya."),
    onSettled: invalidate,
  });

  const reorder = useMutation({
    mutationFn: (orderId: number) => api.reorder({ orderId }),
    onSuccess: () => { setView("keranjang"); setNotice("Item pesanan lama sudah masuk keranjang."); },
    onError: () => setNotice("Gagal memasukkan item ke keranjang, coba lagi ya."),
    onSettled: invalidate,
  });

  const setStatus = useMutation({
    mutationFn: (args: { orderId: number; status: Order["status"] }) => api.setOrderStatus(args),
    onError: () => setNotice("Status pesanan gagal diubah, coba lagi ya."),
    onSettled: invalidate,
  });

  const visible = useMemo(() => {
    let list = products.filter((p) => {
      const matchCat =
        category === "Semua" ? true : category === "Promo" ? p.oldPrice != null : p.category === category;
      const matchSearch = p.name.toLowerCase().includes(search.trim().toLowerCase());
      return matchCat && matchSearch;
    });
    if (sort === "murah") list = [...list].sort((a, b) => a.price - b.price);
    else if (sort === "mahal") list = [...list].sort((a, b) => b.price - a.price);
    else if (sort === "nama") list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [products, category, search, sort]);

  const applyPromo = () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) { setPromoMsg("Isi kode promonya dulu ya."); return; }
    if (code === "HEMAT10") {
      if (totals.subtotal < 30000) { setPromoMsg("HEMAT10 berlaku untuk belanja minimal Rp30.000."); return; }
      setPromoCode(code); setPromoMsg("Mantap! Diskon 10% kepakai.");
    } else if (code === "GRATISONGKIR") {
      if (totals.subtotal < 25000) { setPromoMsg("GRATISONGKIR berlaku untuk belanja minimal Rp25.000."); return; }
      setPromoCode(code); setPromoMsg("Mantap! Ongkirnya gratis.");
    } else {
      setPromoMsg("Kode promo tidak ditemukan.");
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* Header toko */}
      <header className="sticky top-0 z-30 bg-[var(--accent)] text-white shadow-md">
        <div className="mx-auto max-w-5xl px-4 pt-safe">
          <div className="flex items-center gap-2 py-3">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--dim)]" />
              <input
                aria-label="Cari produk"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setView("toko"); }}
                placeholder="Cari mie, kopi, sabun…"
                className="w-full rounded-full bg-white py-2.5 pl-10 pr-4 text-sm font-medium text-[#12283f] outline-none placeholder:text-[#7d93a8]"
              />
            </div>
            <button
              type="button"
              aria-label={`Keranjang, ${cartCount} item`}
              onClick={() => setView("keranjang")}
              className="relative shrink-0 rounded-full bg-white/15 p-2.5"
            >
              <ShoppingCart className="h-6 w-6" />
              {cartCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--promo)] px-1 text-[11px] font-extrabold">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
          <div className="flex items-center gap-1.5 pb-3 text-xs font-semibold text-white/90">
            <MapPin className="h-3.5 w-3.5" />
            <span>Diantar ke rumahmu</span>
            <span aria-hidden>•</span>
            <span>Buka 24 jam</span>
            <span aria-hidden>•</span>
            <span className="text-[var(--sun)]">Gratis ongkir ≥ Rp50rb</span>
          </div>
        </div>
        <div className="h-1.5 bg-[linear-gradient(90deg,var(--promo)_0_33%,var(--sun)_33%_66%,#fff_66%_100%)]" />
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-36">
        {notice && (
          <div role="status" className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[var(--surface)] px-4 py-3 text-sm font-semibold shadow-sm">
            <span>{notice}</span>
            <button type="button" aria-label="Tutup pemberitahuan" onClick={() => setNotice("")} className="shrink-0 p-1">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {store.isPending && <p className="py-16 text-center font-semibold text-[var(--dim)]">Lagi buka toko…</p>}
        {store.error && (
          <div className="py-16 text-center">
            <p className="font-semibold">Tokonya gagal dibuka.</p>
            <button type="button" onClick={() => store.refetch()} className="mt-3 rounded-full bg-[var(--accent)] px-5 py-2.5 font-bold text-white">
              Coba lagi
            </button>
          </div>
        )}

        {data && view === "toko" && (
          <>
            {/* Banner promo */}
            <section className="relative mt-4 overflow-hidden rounded-3xl shadow-md">
              <img src={heroImg} alt="Ilustrasi rak minimarket penuh produk" className="h-44 w-full object-cover sm:h-56" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#084a82]/85 via-[#084a82]/40 to-transparent" />
              <div className="absolute inset-0 flex flex-col justify-center px-5 text-white">
                <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--sun)]">Promo hari ini</p>
                <h2 className="mt-1 max-w-[16rem] text-2xl font-extrabold leading-tight sm:text-3xl">
                  Belanja hemat, diantar cepat
                </h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => { setPromoInput("HEMAT10"); setView("keranjang"); setNotice("Kode HEMAT10 siap dipakai di keranjang (min. belanja Rp30rb)."); }}
                    className="rounded-full bg-[var(--sun)] px-3 py-1.5 text-xs font-extrabold text-[#5c4300]"
                  >
                    HEMAT10 · diskon 10%
                  </button>
                  <button
                    type="button"
                    onClick={() => { setPromoInput("GRATISONGKIR"); setView("keranjang"); setNotice("Kode GRATISONGKIR siap dipakai di keranjang (min. belanja Rp25rb)."); }}
                    className="rounded-full bg-white px-3 py-1.5 text-xs font-extrabold text-[var(--accent-strong)]"
                  >
                    GRATISONGKIR
                  </button>
                </div>
              </div>
            </section>

            {/* Price checker mandiri */}
            <button
              type="button"
              onClick={() => setView("cekharga")}
              className="mt-4 flex w-full items-center gap-3 rounded-3xl bg-[var(--surface)] p-4 text-left shadow-sm"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)] text-white">
                <ScanBarcode className="h-7 w-7" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-extrabold">Price Checker Mandiri</span>
                <span className="block text-sm font-medium text-[var(--dim)]">
                  Scan barcode atau ketik kode, harga langsung muncul — kayak di toko.
                </span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-[var(--dim)]" />
            </button>

            {/* Kategori + urutkan */}
            <div className="mt-5 flex flex-wrap items-center gap-2">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={category === c}
                  onClick={() => setCategory(c)}
                  className={`rounded-full px-4 py-2 text-sm font-bold shadow-sm transition ${
                    category === c
                      ? "bg-[var(--accent)] text-white"
                      : "bg-[var(--surface)] text-[var(--dim)]"
                  }`}
                >
                  {c}
                </button>
              ))}
              <label className="ml-auto flex items-center gap-2 text-sm font-semibold text-[var(--dim)]">
                Urutkan
                <select
                  aria-label="Urutkan produk"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  className="rounded-full bg-[var(--surface)] px-3 py-2 font-bold text-[var(--text)] shadow-sm outline-none"
                >
                  <option value="unggulan">Unggulan</option>
                  <option value="murah">Harga termurah</option>
                  <option value="mahal">Harga termahal</option>
                  <option value="nama">Nama A–Z</option>
                </select>
              </label>
            </div>

            <h3 className="mt-6 text-lg font-extrabold">
              {category === "Semua" ? "Semua produk" : category}
              <span className="ml-2 text-sm font-semibold text-[var(--dim)]">{visible.length} produk</span>
            </h3>

            {visible.length === 0 ? (
              <div className="py-14 text-center">
                <ShoppingBasket className="mx-auto h-12 w-12 text-[var(--dim)]" />
                <p className="mt-3 font-bold">Produknya nggak ketemu</p>
                <p className="text-sm text-[var(--dim)]">Coba kata kunci atau kategori lain ya.</p>
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {visible.map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    qty={cartQty.get(p.id) ?? 0}
                    onSetQty={(qty) => setQty.mutate({ productId: p.id, qty })}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {data && view === "cekharga" && (
          <PriceChecker
            products={products}
            cartQty={cartQty}
            onSetQty={(productId, qty) => setQty.mutate({ productId, qty })}
            onGoCart={() => setView("keranjang")}
          />
        )}

        {data && view === "keranjang" && (
          <section className="mt-5">
            <h2 className="text-xl font-extrabold">Keranjang belanja</h2>
            {cartLines.length === 0 ? (
              <div className="py-14 text-center">
                <ShoppingCart className="mx-auto h-14 w-14 text-[var(--dim)]" />
                <p className="mt-3 font-bold">Keranjangmu masih kosong</p>
                <p className="text-sm text-[var(--dim)]">Yuk isi dengan jajanan dan kebutuhan rumah.</p>
                <button type="button" onClick={() => setView("toko")} className="mt-4 rounded-full bg-[var(--accent)] px-6 py-3 font-bold text-white">
                  Mulai belanja
                </button>
              </div>
            ) : (
              <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_340px]">
                <div className="space-y-3">
                  {cartLines.map(({ product: p, qty }) => {
                    const Icon = ICONS[p.icon] ?? Package;
                    return (
                      <div key={p.id} className="flex items-center gap-3 rounded-3xl bg-[var(--surface)] p-3 shadow-sm">
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl" style={{ backgroundColor: `${p.color}22` }}>
                          <Icon className="h-8 w-8" style={{ color: p.color }} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-bold">{p.name}</p>
                          <p className="text-xs font-medium text-[var(--dim)]">{p.unit} · {rupiah(p.price)}</p>
                          <p className="mt-0.5 font-extrabold text-[var(--accent-strong)]">{rupiah(p.price * qty)}</p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          <Stepper qty={qty} name={p.name} onSetQty={(q) => setQty.mutate({ productId: p.id, qty: q })} />
                          <button
                            type="button"
                            aria-label={`Hapus ${p.name} dari keranjang`}
                            onClick={() => setQty.mutate({ productId: p.id, qty: 0 })}
                            className="flex items-center gap-1 text-xs font-bold text-[var(--promo)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Hapus
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => clearCart.mutate()}
                    disabled={clearCart.isPending}
                    className="text-sm font-bold text-[var(--promo)] disabled:opacity-50"
                  >
                    Kosongkan keranjang
                  </button>
                </div>

                <div className="h-fit rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
                  <div className="flex gap-2">
                    <input
                      aria-label="Kode promo"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                      placeholder="Kode promo (HEMAT10)"
                      className="min-w-0 flex-1 rounded-full border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 text-sm font-bold uppercase outline-none"
                    />
                    <button type="button" onClick={applyPromo} className="shrink-0 rounded-full bg-[var(--sun)] px-4 py-2.5 text-sm font-extrabold text-[#5c4300]">
                      Pakai
                    </button>
                  </div>
                  {promoMsg && <p role="status" className="mt-2 text-sm font-semibold text-[var(--dim)]">{promoMsg}</p>}

                  <div className="mt-4">
                    <div className="flex justify-between text-xs font-bold">
                      <span>{totals.shipping === 0 ? "Yeay, ongkir gratis!" : `Belanja ${rupiah(FREE_SHIPPING_MIN - totals.subtotal)} lagi buat gratis ongkir`}</span>
                      <span>{Math.min(100, Math.round((totals.subtotal / FREE_SHIPPING_MIN) * 100))}%</span>
                    </div>
                    <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--surface-alt)]">
                      <div
                        className="h-full rounded-full bg-[var(--ok)] transition-all"
                        style={{ width: `${Math.min(100, (totals.subtotal / FREE_SHIPPING_MIN) * 100)}%` }}
                      />
                    </div>
                  </div>

                  <Summary totals={totals} promoCode={promoCode} />
                  <button
                    type="button"
                    onClick={() => setView("checkout")}
                    className="mt-4 flex w-full items-center justify-center gap-1 rounded-full bg-[var(--promo)] py-3.5 text-base font-extrabold text-white shadow-md"
                  >
                    Checkout sekarang <ChevronRight className="h-5 w-5" />
                  </button>
                  <button type="button" onClick={() => setView("toko")} className="mt-2 w-full py-2 text-sm font-bold text-[var(--accent-strong)]">
                    Lanjut belanja
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {data && view === "checkout" && (
          <Checkout
            totals={totals}
            promoCode={promoCode}
            cartCount={cartCount}
            onBack={() => setView("keranjang")}
            onDone={(order) => {
              setLastOrder(order);
              setPromoCode(""); setPromoInput(""); setPromoMsg("");
              setView("pesanan");
              invalidate();
            }}
          />
        )}

        {data && view === "pesanan" && (
          <section className="mt-5">
            {lastOrder && (
              <div className="mb-5 rounded-3xl bg-[var(--surface)] p-6 text-center shadow-sm">
                <CheckCircle2 className="mx-auto h-16 w-16 text-[var(--ok)]" />
                <h2 className="mt-2 text-2xl font-extrabold">Pesanan diterima!</h2>
                <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
                  Kode pesanan <span className="font-extrabold text-[var(--text)]">{lastOrder.code}</span> · Total{" "}
                  <span className="font-extrabold text-[var(--accent-strong)]">{rupiah(lastOrder.total)}</span>
                </p>
                <p className="mx-auto mt-2 max-w-md text-sm text-[var(--dim)]">
                  {lastOrder.payment === "cod"
                    ? "Siapkan uang pas ya, bayar ke kurir pas barang sampai."
                    : lastOrder.payment === "transfer"
                      ? "Transfer sesuai total, lalu pesananmu langsung kami proses."
                      : "Bayar pakai e-wallet favoritmu sesuai total di atas ya."}{" "}
                  Kurir kami antar ke {lastOrder.address}.
                </p>
                <button type="button" onClick={() => { setLastOrder(null); setView("toko"); }} className="mt-4 rounded-full bg-[var(--accent)] px-6 py-3 font-bold text-white">
                  Belanja lagi
                </button>
              </div>
            )}
            <h2 className="text-xl font-extrabold">Pesanan saya</h2>
            {data.orders.length === 0 ? (
              <div className="py-14 text-center">
                <Receipt className="mx-auto h-14 w-14 text-[var(--dim)]" />
                <p className="mt-3 font-bold">Belum ada pesanan</p>
                <p className="text-sm text-[var(--dim)]">Pesanan pertamamu bakal muncul di sini.</p>
                <button type="button" onClick={() => setView("toko")} className="mt-4 rounded-full bg-[var(--accent)] px-6 py-3 font-bold text-white">
                  Mulai belanja
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {data.orders.map((o) => (
                  <article key={o.id} className="rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold">{o.code}</span>
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                        o.status === "selesai"
                          ? "bg-green-100 text-green-800"
                          : o.status === "dikirim"
                            ? "bg-sky-100 text-sky-800"
                            : "bg-amber-100 text-amber-800"
                      }`}>
                        {STATUS_LABEL[o.status]}
                      </span>
                      <span className="ml-auto text-xs font-semibold text-[var(--dim)]">
                        {new Date(o.createdAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}
                      </span>
                    </div>
                    <ul className="mt-3 space-y-1 text-sm">
                      {o.items.map((i) => (
                        <li key={`${o.id}-${i.productId}`} className="flex justify-between gap-3">
                          <span>{i.name} <span className="font-semibold text-[var(--dim)]">×{i.qty}</span></span>
                          <span className="font-semibold">{rupiah(i.price * i.qty)}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 space-y-0.5 border-t border-dashed border-[var(--border)] pt-3 text-sm">
                      {o.discount > 0 && (
                        <p className="flex justify-between text-[var(--ok)]"><span>Diskon{o.promoCode ? ` (${o.promoCode})` : ""}</span><span>−{rupiah(o.discount)}</span></p>
                      )}
                      <p className="flex justify-between"><span className="text-[var(--dim)]">Ongkir</span><span>{o.shipping === 0 ? "Gratis" : rupiah(o.shipping)}</span></p>
                      <p className="flex justify-between text-base font-extrabold"><span>Total · {PAYMENT_LABEL[o.payment]}</span><span>{rupiah(o.total)}</span></p>
                      <p className="pt-1 text-xs font-medium text-[var(--dim)]">Ke: {o.name} · {o.phone} · {o.address}</p>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => reorder.mutate(o.id)}
                        disabled={reorder.isPending}
                        className="rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                      >
                        Beli lagi
                      </button>
                      {o.status === "diproses" && (
                        <button
                          type="button"
                          onClick={() => setStatus.mutate({ orderId: o.id, status: "dikirim" })}
                          className="flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 py-2.5 text-sm font-bold"
                        >
                          <Truck className="h-4 w-4" /> Tandai dikirim
                        </button>
                      )}
                      {o.status !== "selesai" && (
                        <button
                          type="button"
                          onClick={() => setStatus.mutate({ orderId: o.id, status: "selesai" })}
                          className="flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 py-2.5 text-sm font-bold"
                        >
                          <CheckCircle2 className="h-4 w-4" /> Pesanan diterima
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Bar keranjang melayang */}
      {data && (view === "toko" || view === "cekharga") && cartCount > 0 && (
        <button
          type="button"
          onClick={() => setView("keranjang")}
          className="fixed inset-x-4 bottom-safe-offset-20 z-30 mx-auto flex max-w-xl items-center justify-between rounded-full bg-[var(--promo)] px-5 py-3.5 font-extrabold text-white shadow-xl"
        >
          <span className="flex items-center gap-2"><ShoppingCart className="h-5 w-5" /> {cartCount} item</span>
          <span>{rupiah(totals.subtotal)} · Lihat keranjang</span>
        </button>
      )}

      {/* Navigasi bawah */}
      <nav aria-label="Navigasi toko" className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)] pb-safe shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
        <div className="mx-auto grid max-w-xl grid-cols-4">
          {([
            { key: "toko", label: "Toko", Icon: Store },
            { key: "cekharga", label: "Cek Harga", Icon: ScanBarcode },
            { key: "keranjang", label: "Keranjang", Icon: ShoppingCart },
            { key: "pesanan", label: "Pesanan", Icon: Receipt },
          ] as const).map(({ key, label, Icon }) => {
            const active = view === key || (key === "keranjang" && view === "checkout");
            return (
              <button
                key={key}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => setView(key)}
                className={`relative flex flex-col items-center gap-0.5 py-2.5 text-xs font-extrabold ${
                  active ? "text-[var(--accent-strong)]" : "text-[var(--dim)]"
                }`}
              >
                <span className="relative">
                  <Icon className="h-6 w-6" />
                  {key === "keranjang" && cartCount > 0 && (
                    <span className="absolute -right-3 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--promo)] px-1 text-[11px] font-extrabold text-white">
                      {cartCount}
                    </span>
                  )}
                </span>
                {label}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

function Stepper({ qty, name, onSetQty }: { qty: number; name: string; onSetQty: (qty: number) => void }) {
  return (
    <div className="flex items-center gap-1 rounded-full border-2 border-[var(--accent)] px-1 py-0.5">
      <button type="button" aria-label={`Kurangi ${name}`} onClick={() => onSetQty(qty - 1)} className="rounded-full p-1 text-[var(--accent-strong)]">
        <Minus className="h-4 w-4" />
      </button>
      <span aria-label={`Jumlah ${name}: ${qty}`} className="min-w-6 text-center text-sm font-extrabold">{qty}</span>
      <button type="button" aria-label={`Tambah ${name}`} onClick={() => onSetQty(Math.min(99, qty + 1))} className="rounded-full p-1 text-[var(--accent-strong)]">
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

function ProductCard({ product: p, qty, onSetQty }: { product: Product; qty: number; onSetQty: (qty: number) => void }) {
  const Icon = ICONS[p.icon] ?? Package;
  const discount = p.oldPrice ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
  return (
    <article className="flex flex-col overflow-hidden rounded-3xl bg-[var(--surface)] shadow-sm">
      <div className="relative flex h-28 items-center justify-center" style={{ backgroundColor: `${p.color}1f` }}>
        <div className="absolute h-20 w-20 rounded-full" style={{ backgroundColor: `${p.color}26` }} />
        <Icon className="relative h-14 w-14" style={{ color: p.color }} strokeWidth={1.6} />
        {p.badge && (
          <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white ${
            p.badge === "Promo" ? "bg-[var(--promo)]" : p.badge === "Baru" ? "bg-[var(--ok)]" : "bg-[#d97706]"
          }`}>
            {p.badge}
          </span>
        )}
        {discount > 0 && (
          <span className="absolute right-2 top-2 rounded-full bg-[var(--sun)] px-2 py-0.5 text-[10px] font-extrabold text-[#5c4300]">
            −{discount}%
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <h4 className="text-sm font-bold leading-snug">{p.name}</h4>
        <p className="mt-0.5 text-xs font-medium text-[var(--dim)]">{p.unit} · {p.category}</p>
        <p className="mt-0.5 font-mono text-[11px] tracking-wide text-[var(--dim)]">{p.barcode}</p>
        <div className="mt-auto pt-2">
          {p.oldPrice && <p className="text-xs font-semibold text-[var(--dim)] line-through">{rupiah(p.oldPrice)}</p>}
          <p className="text-base font-extrabold text-[var(--accent-strong)]">{rupiah(p.price)}</p>
          {qty === 0 ? (
            <button
              type="button"
              aria-label={`Tambah ${p.name} ke keranjang`}
              onClick={() => onSetQty(1)}
              className="mt-2 flex w-full items-center justify-center gap-1 rounded-full bg-[var(--accent)] py-2.5 text-sm font-extrabold text-white"
            >
              <Plus className="h-4 w-4" /> Keranjang
            </button>
          ) : (
            <div className="mt-2 flex justify-center">
              <Stepper qty={qty} name={p.name} onSetQty={onSetQty} />
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function Summary({ totals, promoCode }: { totals: ReturnType<typeof totalsFor>; promoCode: string }) {
  return (
    <div className="mt-4 space-y-1.5 border-t border-dashed border-[var(--border)] pt-4 text-sm">
      <p className="flex justify-between"><span className="text-[var(--dim)]">Subtotal</span><span className="font-bold">{rupiah(totals.subtotal)}</span></p>
      {totals.discount > 0 && (
        <p className="flex justify-between text-[var(--ok)]"><span>Diskon{promoCode ? ` (${promoCode})` : ""}</span><span className="font-bold">−{rupiah(totals.discount)}</span></p>
      )}
      <p className="flex justify-between">
        <span className="text-[var(--dim)]">Ongkir</span>
        <span className="font-bold">{totals.shipping === 0 ? "Gratis" : rupiah(totals.shipping)}</span>
      </p>
      <p className="flex justify-between border-t border-[var(--border)] pt-2 text-lg font-extrabold">
        <span>Total bayar</span><span className="text-[var(--accent-strong)]">{rupiah(totals.total)}</span>
      </p>
    </div>
  );
}

function beep(ok: boolean) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = ok ? 1250 : 220;
    gain.gain.value = 0.08;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (ok ? 0.12 : 0.25));
    osc.onended = () => void ctx.close();
  } catch {
    // bunyi scanner cuma bonus, abaikan kalau gagal
  }
}

function BarcodeBars({ code, className = "" }: { code: string; className?: string }) {
  return (
    <div aria-hidden className={`flex h-12 items-stretch gap-[2px] ${className}`}>
      {code.split("").flatMap((ch, i) => {
        const d = Number(ch);
        return [
          <span key={`${i}a`} className="bg-current" style={{ width: `${1 + (d % 3)}px` }} />,
          <span key={`${i}b`} style={{ width: `${1 + ((d + i) % 3)}px` }} />,
          <span key={`${i}c`} className="bg-current" style={{ width: `${1 + ((d * 7 + i) % 2)}px` }} />,
        ];
      })}
    </div>
  );
}

type BarcodeDetectorLike = {
  detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
};

function PriceChecker({
  products, cartQty, onSetQty, onGoCart,
}: {
  products: Product[];
  cartQty: Map<string, number>;
  onSetQty: (productId: string, qty: number) => void;
  onGoCart: () => void;
}) {
  const [code, setCode] = useState("");
  const [result, setResult] = useState<Product | null>(null);
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState<Product[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

  const stopScan = () => {
    if (timerRef.current != null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setScanning(false);
  };

  useEffect(() => stopScan, []);

  const check = useMutation({
    mutationFn: (value: string) => api.checkPrice({ code: value }),
    onSuccess: ({ product, code: checked }) => {
      if (product) {
        beep(true);
        setResult(product);
        setCode(product.barcode);
        setMessage("");
        setHistory((h) => [product, ...h.filter((p) => p.id !== product.id)].slice(0, 6));
      } else {
        beep(false);
        setResult(null);
        setMessage(`Kode “${checked}” nggak ketemu di toko ini. Cek lagi angkanya ya.`);
      }
    },
    onError: () => setMessage("Cek harga gagal, coba lagi sebentar ya."),
  });

  const submitCheck = (value: string) => {
    const v = value.trim();
    if (!v) { setMessage("Ketik kode barcode atau nama produknya dulu ya."); return; }
    check.mutate(v);
  };

  const startScan = async () => {
    setScanMsg("");
    const Detector = (window as unknown as {
      BarcodeDetector?: new (opts?: { formats: string[] }) => BarcodeDetectorLike;
    }).BarcodeDetector;
    if (!Detector || !navigator.mediaDevices?.getUserMedia) {
      setScanMsg("Scan kamera belum didukung di browser ini. Ketik kode barcode-nya aja ya, sama cepatnya.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      setScanning(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
      });
      const detector = new Detector({ formats: ["ean_13", "ean_8", "upc_a", "code_128"] });
      timerRef.current = window.setInterval(() => {
        const video = videoRef.current;
        if (!video || video.readyState < 2) return;
        detector
          .detect(video)
          .then((codes) => {
            const raw = codes[0]?.rawValue;
            if (raw) {
              stopScan();
              setCode(raw);
              submitCheck(raw);
            }
          })
          .catch(() => undefined);
      }, 400);
    } catch {
      stopScan();
      setScanMsg("Kameranya nggak bisa dibuka (izin ditolak?). Ketik kode barcode-nya aja ya.");
    }
  };

  const suggestions = useMemo(() => {
    const q = code.trim().toLowerCase();
    if (q.length < 2 || (result && result.barcode === code.trim())) return [];
    return products
      .filter((p) => p.name.toLowerCase().includes(q) || p.barcode.includes(q))
      .slice(0, 5);
  }, [code, products, result]);

  const examples = products.filter((p) => p.badge === "Promo").slice(0, 3);
  const resultQty = result ? (cartQty.get(result.id) ?? 0) : 0;
  const ResultIcon = result ? (ICONS[result.icon] ?? Package) : ScanBarcode;
  const discount = result?.oldPrice ? Math.round((1 - result.price / result.oldPrice) * 100) : 0;

  return (
    <section className="mt-5">
      <h2 className="flex items-center gap-2 text-xl font-extrabold">
        <ScanBarcode className="h-6 w-6 text-[var(--accent-strong)]" /> Price Checker Mandiri
      </h2>
      <p className="mt-1 text-sm font-medium text-[var(--dim)]">
        Kayak mesin cek harga di toko: scan barcode pakai kamera, ketik kodenya di keypad, atau cari nama produknya.
      </p>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {/* Layar mesin */}
        <div className="overflow-hidden rounded-[2rem] shadow-lg">
          <div className="h-2 bg-[linear-gradient(90deg,var(--promo)_0_33%,var(--sun)_33%_66%,#fff_66%_100%)]" />
          <div className="bg-gradient-to-b from-[#084a82] to-[#062f52] p-5 text-white">
            <p className="text-center text-xs font-extrabold uppercase tracking-[0.25em] text-white/70">
              Cek Harga · Web Market
            </p>

            {scanning ? (
              <div className="relative mt-4 overflow-hidden rounded-3xl bg-black">
                <video ref={videoRef} playsInline muted aria-label="Kamera pemindai barcode" className="aspect-[4/3] w-full object-cover" />
                <div aria-hidden className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-[var(--promo)] shadow-[0_0_12px_rgba(227,30,36,0.9)]" />
                <div aria-hidden className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-dashed border-white/70" />
                <p className="absolute inset-x-0 bottom-3 text-center text-sm font-bold text-white drop-shadow">
                  Arahkan kamera ke barcode…
                </p>
              </div>
            ) : result ? (
              <div className="mt-4 rounded-3xl bg-white p-5 text-[#12283f]" role="status" aria-label={`Harga ${result.name}: ${rupiah(result.price)}`}>
                <div className="flex items-start gap-3">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl" style={{ backgroundColor: `${result.color}22` }}>
                    <ResultIcon className="h-9 w-9" style={{ color: result.color }} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-lg font-extrabold leading-snug">{result.name}</p>
                    <p className="text-sm font-medium text-[#5b7186]">{result.unit} · {result.category}</p>
                    {result.badge && (
                      <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-extrabold text-white ${
                        result.badge === "Promo" ? "bg-[var(--promo)]" : result.badge === "Baru" ? "bg-[var(--ok)]" : "bg-[#d97706]"
                      }`}>
                        {result.badge}{discount > 0 ? ` · hemat ${discount}%` : ""}
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-end gap-x-3 gap-y-1">
                  <p className="text-5xl font-extrabold tracking-tight text-[#084a82]">{rupiah(result.price)}</p>
                  {result.oldPrice && (
                    <p className="pb-1.5 text-lg font-bold text-[#5b7186] line-through">{rupiah(result.oldPrice)}</p>
                  )}
                </div>
                <div className="mt-3 flex items-end justify-between gap-3 border-t border-dashed border-[#d5e3f0] pt-3">
                  <div className="text-[#12283f]">
                    <BarcodeBars code={result.barcode} />
                    <p className="mt-1 font-mono text-xs tracking-[0.2em]">{result.barcode}</p>
                  </div>
                  {resultQty === 0 ? (
                    <button
                      type="button"
                      aria-label={`Tambah ${result.name} ke keranjang`}
                      onClick={() => onSetQty(result.id, 1)}
                      className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--promo)] px-4 py-3 text-sm font-extrabold text-white shadow-md"
                    >
                      <Plus className="h-4 w-4" /> Keranjang
                    </button>
                  ) : (
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <Stepper qty={resultQty} name={result.name} onSetQty={(q) => onSetQty(result.id, q)} />
                      <button type="button" onClick={onGoCart} className="text-sm font-extrabold text-[#084a82]">
                        Lihat keranjang →
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-3xl bg-white/10 p-6 text-center">
                <ScanBarcode className="mx-auto h-16 w-16 text-white/80" strokeWidth={1.4} />
                <p className="mt-3 text-4xl font-extrabold text-[var(--sun)]">Rp —</p>
                <p className="mx-auto mt-2 max-w-xs text-sm font-medium text-white/80">
                  Scan atau ketik kode barcode, harganya langsung nongol di layar ini.
                </p>
              </div>
            )}

            {message && (
              <p role="alert" className="mt-3 rounded-2xl bg-[var(--promo)] px-4 py-3 text-center text-sm font-bold text-white">
                {message}
              </p>
            )}

            <form
              className="mt-4 flex gap-2"
              onSubmit={(e) => { e.preventDefault(); submitCheck(code); }}
            >
              <input
                aria-label="Kode barcode atau nama produk"
                {...FIELDS.checkPrice.code}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="8991000000000 / nama produk"
                autoComplete="off"
                className="min-w-0 flex-1 rounded-full bg-white px-4 py-3 font-mono text-base font-bold text-[#12283f] outline-none placeholder:font-sans placeholder:text-sm placeholder:text-[#7d93a8]"
              />
              <button
                type="submit"
                disabled={check.isPending}
                className="shrink-0 rounded-full bg-[var(--sun)] px-5 py-3 font-extrabold text-[#5c4300] shadow-md disabled:opacity-60"
              >
                {check.isPending ? "Mengecek…" : "Cek harga"}
              </button>
            </form>

            {suggestions.length > 0 && (
              <ul className="mt-2 overflow-hidden rounded-3xl bg-white text-[#12283f] shadow-md">
                {suggestions.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      aria-label={`Cek harga ${p.name}`}
                      onClick={() => submitCheck(p.barcode)}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left"
                    >
                      <Tag className="h-4 w-4 shrink-0 text-[#084a82]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold">{p.name}</span>
                        <span className="block font-mono text-[11px] text-[#5b7186]">{p.barcode} · {p.unit}</span>
                      </span>
                      <span className="shrink-0 font-extrabold text-[#084a82]">{rupiah(p.price)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {scanning ? (
              <button
                type="button"
                onClick={stopScan}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-white/15 py-3 font-extrabold text-white"
              >
                <X className="h-5 w-5" /> Berhenti scan
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startScan()}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-white py-3 font-extrabold text-[#084a82] shadow-md"
              >
                <Camera className="h-5 w-5" /> Scan barcode pakai kamera
              </button>
            )}
            {scanMsg && <p role="status" className="mt-2 text-center text-sm font-semibold text-white/90">{scanMsg}</p>}
          </div>
        </div>

        {/* Keypad + contoh + riwayat */}
        <div className="space-y-4">
          <div className="rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
            <h3 className="text-center text-sm font-extrabold uppercase tracking-widest text-[var(--dim)]">
              Keypad kode barcode
            </h3>
            <div className="mx-auto mt-3 grid max-w-xs grid-cols-3 gap-2">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-label={`Angka ${d}`}
                  onClick={() => setCode((c) => (c.replace(/\D/g, "") + d).slice(0, 13))}
                  className="rounded-2xl bg-[var(--surface-alt)] py-3.5 text-xl font-extrabold active:bg-[var(--accent)] active:text-white"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                aria-label="Hapus semua kode"
                onClick={() => { setCode(""); setResult(null); setMessage(""); }}
                className="rounded-2xl bg-[var(--surface-alt)] py-3.5 text-xl font-extrabold text-[var(--promo)]"
              >
                C
              </button>
              <button
                type="button"
                aria-label="Angka 0"
                onClick={() => setCode((c) => (c.replace(/\D/g, "") + "0").slice(0, 13))}
                className="rounded-2xl bg-[var(--surface-alt)] py-3.5 text-xl font-extrabold active:bg-[var(--accent)] active:text-white"
              >
                0
              </button>
              <button
                type="button"
                aria-label="Hapus satu angka"
                onClick={() => setCode((c) => c.slice(0, -1))}
                className="flex items-center justify-center rounded-2xl bg-[var(--surface-alt)] py-3.5 text-[var(--dim)]"
              >
                <Delete className="h-6 w-6" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => submitCheck(code)}
              disabled={check.isPending}
              className="mx-auto mt-3 block w-full max-w-xs rounded-full bg-[var(--promo)] py-3.5 font-extrabold text-white shadow-md disabled:opacity-60"
            >
              CEK HARGA
            </button>
          </div>

          <div className="rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
            <h3 className="font-extrabold">Belum punya barcode? Coba ini</h3>
            <div className="mt-3 space-y-2">
              {examples.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-label={`Coba cek harga ${p.name}`}
                  onClick={() => submitCheck(p.barcode)}
                  className="flex w-full items-center gap-3 rounded-2xl bg-[var(--bg)] px-4 py-3 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold">{p.name}</span>
                    <span className="block font-mono text-[11px] text-[var(--dim)]">{p.barcode}</span>
                  </span>
                  <BarcodeBars code={p.barcode} className="h-8 shrink-0 text-[var(--text)]" />
                </button>
              ))}
            </div>
            <p className="mt-3 text-sm font-medium text-[var(--dim)]">
              Kode barcode juga nempel di tiap kartu produk di menu Toko.
            </p>
          </div>

          {history.length > 0 && (
            <div className="rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
              <h3 className="flex items-center gap-2 font-extrabold">
                <History className="h-5 w-5 text-[var(--accent-strong)]" /> Baru dicek
              </h3>
              <ul className="mt-3 divide-y divide-[var(--border)]">
                {history.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      aria-label={`Cek lagi harga ${p.name}`}
                      onClick={() => submitCheck(p.barcode)}
                      className="flex w-full items-center gap-3 py-2.5 text-left"
                    >
                      <span className="min-w-0 flex-1 truncate text-sm font-bold">{p.name}</span>
                      {p.oldPrice && (
                        <span className="shrink-0 text-xs font-semibold text-[var(--dim)] line-through">{rupiah(p.oldPrice)}</span>
                      )}
                      <span className="shrink-0 font-extrabold text-[var(--accent-strong)]">{rupiah(p.price)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Checkout({
  totals, promoCode, cartCount, onBack, onDone,
}: {
  totals: ReturnType<typeof totalsFor>;
  promoCode: string;
  cartCount: number;
  onBack: () => void;
  onDone: (order: Order) => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [payment, setPayment] = useState<Order["payment"]>("cod");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [fail, setFail] = useState("");

  const checkout = useMutation({
    mutationFn: () => api.checkout({ name, phone, address, payment, note, promoCode }),
    onSuccess: ({ order }) => onDone(order),
    onError: () => setFail("Checkout gagal, cek lagi datanya lalu coba sekali lagi ya."),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (name.trim().length < 2) errs.name = "Nama minimal 2 huruf ya.";
    if (phone.trim().length < 9) errs.phone = "Nomor HP minimal 9 digit ya.";
    if (address.trim().length < 10) errs.address = "Alamat minimal 10 huruf ya, biar kurir nggak nyasar.";
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setFail("");
    checkout.mutate();
  };

  if (cartCount === 0) {
    return (
      <section className="mt-5 py-14 text-center">
        <ShoppingCart className="mx-auto h-14 w-14 text-[var(--dim)]" />
        <p className="mt-3 font-bold">Keranjangmu kosong</p>
        <p className="text-sm text-[var(--dim)]">Isi keranjang dulu sebelum checkout ya.</p>
        <button type="button" onClick={onBack} className="mt-4 rounded-full bg-[var(--accent)] px-6 py-3 font-bold text-white">
          Ke keranjang
        </button>
      </section>
    );
  }

  const inputCls = "w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 font-medium outline-none focus:border-[var(--accent)]";

  return (
    <section className="mt-5">
      <h2 className="text-xl font-extrabold">Checkout</h2>
      <form onSubmit={submit} className="mt-4 grid gap-4 lg:grid-cols-[1fr_340px]" noValidate>
        <div className="space-y-4 rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
          <h3 className="font-extrabold">Data penerima</h3>
          <div>
            <label htmlFor="co-name" className="text-sm font-bold">Nama penerima</label>
            <input id="co-name" {...FIELDS.checkout.name} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama kamu" className={`${inputCls} mt-1`} />
            {errors.name && <p className="mt-1 text-sm font-semibold text-[var(--promo)]">{errors.name}</p>}
          </div>
          <div>
            <label htmlFor="co-phone" className="text-sm font-bold">Nomor HP / WhatsApp</label>
            <input id="co-phone" {...FIELDS.checkout.phone} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08xxxxxxxxxx" className={`${inputCls} mt-1`} />
            {errors.phone && <p className="mt-1 text-sm font-semibold text-[var(--promo)]">{errors.phone}</p>}
          </div>
          <div>
            <label htmlFor="co-address" className="text-sm font-bold">Alamat pengiriman</label>
            <textarea id="co-address" {...FIELDS.checkout.address} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Jalan, nomor rumah, RT/RW, kelurahan, kecamatan, kota" rows={3} className={`${inputCls} mt-1`} />
            {errors.address && <p className="mt-1 text-sm font-semibold text-[var(--promo)]">{errors.address}</p>}
          </div>
          <div>
            <label htmlFor="co-note" className="text-sm font-bold">Catatan buat kurir <span className="font-medium text-[var(--dim)]">(boleh kosong)</span></label>
            <input id="co-note" {...FIELDS.checkout.note} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Titip di pos satpam, dll." className={`${inputCls} mt-1`} />
          </div>

          <h3 className="pt-2 font-extrabold">Metode pembayaran</h3>
          <div className="grid gap-2 sm:grid-cols-3">
            {([
              { key: "cod", label: "COD", desc: "Bayar di tempat", Icon: Banknote },
              { key: "transfer", label: "Transfer", desc: "Transfer bank", Icon: Landmark },
              { key: "ewallet", label: "E-wallet", desc: "OVO/DANA/dll", Icon: Smartphone },
            ] as const).map(({ key, label, desc, Icon }) => (
              <label
                key={key}
                className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-3 ${
                  payment === key ? "border-[var(--accent)] bg-[var(--surface-alt)]" : "border-[var(--border)]"
                }`}
              >
                <input
                  type="radio"
                  name="payment"
                  value={key}
                  checked={payment === key}
                  onChange={() => setPayment(key)}
                  aria-label={`Bayar pakai ${label}`}
                  className="h-5 w-5 shrink-0 accent-[#0b5fa5]"
                />
                <Icon className="h-6 w-6 shrink-0 text-[var(--accent-strong)]" />
                <span>
                  <span className="block text-sm font-extrabold">{label}</span>
                  <span className="block text-xs font-medium text-[var(--dim)]">{desc}</span>
                </span>
              </label>
            ))}
          </div>
          {fail && <p role="alert" className="font-semibold text-[var(--promo)]">{fail}</p>}
        </div>

        <div className="h-fit rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
          <h3 className="flex items-center gap-2 font-extrabold"><Wallet className="h-5 w-5" /> Ringkasan</h3>
          <p className="mt-1 text-sm font-medium text-[var(--dim)]">{cartCount} item di keranjang</p>
          <Summary totals={totals} promoCode={promoCode} />
          <button
            type="submit"
            disabled={checkout.isPending}
            className="mt-4 w-full rounded-full bg-[var(--promo)] py-3.5 text-base font-extrabold text-white shadow-md disabled:opacity-60"
          >
            {checkout.isPending ? "Memproses pesanan…" : `Buat pesanan · ${rupiah(totals.total)}`}
          </button>
          <button type="button" onClick={onBack} className="mt-2 w-full py-2 text-sm font-bold text-[var(--accent-strong)]">
            Kembali ke keranjang
          </button>
        </div>
      </form>
    </section>
  );
}
