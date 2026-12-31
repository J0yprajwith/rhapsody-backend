import { handler } from "../middlewares/error.js";
import { Order } from "../models/order.js";
import { Product } from "../models/product.js";
import { User } from "../models/user.js";
import { growth, monthly } from "../services/stats.js";
import { cached } from "../utils/cache.js";

// A cancelled order was refunded, so it never counts as money earned.
const SOLD = { status: { $ne: "Cancelled" as const } };

const categoryShares = async () => {
  const rows = await Product.aggregate<{ _id: string; count: number }>([
    { $group: { _id: "$category", count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
  ]);
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return rows.map(({ _id, count }) => ({
    name: _id,
    count,
    percent: Math.round((count / total) * 100),
  }));
};

const orderTotals = async () => {
  const [row] = await Order.aggregate([
    { $match: SOLD },
    {
      $group: {
        _id: null,
        revenue: { $sum: "$total" },
        sales: { $sum: "$subtotal" },
        tax: { $sum: "$tax" },
        delivery: { $sum: "$shippingCharges" },
        discount: { $sum: "$discount" },
      },
    },
  ]);
  return (row ?? { revenue: 0, sales: 0, tax: 0, delivery: 0, discount: 0 }) as Record<
    "revenue" | "sales" | "tax" | "delivery" | "discount",
    number
  >;
};

const lastTwo = (series: number[]) => growth(series.at(-1) ?? 0, series.at(-2) ?? 0);

export const dashboard = handler(async (_req, res) => {
  const stats = await cached("admin:dashboard", async () => {
    const [
      orders,
      products,
      users,
      totals,
      orderCount,
      productCount,
      userCount,
      categories,
      genders,
      latest,
      lowStock,
    ] = await Promise.all([
      monthly(Order, 6, { sum: ["total"], match: SOLD }),
      monthly(Product, 2),
      monthly(User, 2),
      orderTotals(),
      Order.countDocuments(SOLD),
      Product.countDocuments(),
      User.countDocuments(),
      categoryShares(),
      User.aggregate<{ _id: string | null; count: number }>([
        { $group: { _id: "$gender", count: { $sum: 1 } } },
      ]),
      Order.find().sort({ createdAt: -1 }).limit(5).populate("user", "name").lean(),
      Product.find({ stock: { $lte: 5 } })
        .sort({ stock: 1, name: 1 })
        .limit(6)
        .select("name photo stock")
        .lean(),
    ]);

    const gender = (name: string) => genders.find((row) => row._id === name)?.count ?? 0;
    const [male, female, other] = ["male", "female", "other"].map(gender);

    return {
      count: {
        revenue: totals.revenue,
        order: orderCount,
        product: productCount,
        user: userCount,
      },
      changePercent: {
        revenue: lastTwo(orders("total")),
        order: lastTwo(orders("count")),
        product: lastTwo(products("count")),
        user: lastTwo(users("count")),
      },
      chart: { order: orders("count"), revenue: orders("total") },
      categories,
      userRatio: { male, female, other, unknown: userCount - male - female - other },
      latestOrders: latest.map((order) => ({
        _id: order._id,
        customer: (order.user as unknown as { name?: string } | null)?.name ?? "Deleted customer",
        quantity: order.orderItems.reduce((sum, item) => sum + item.quantity, 0),
        amount: order.total,
        status: order.status,
      })),
      lowStock,
    };
  });
  res.json({ success: true, stats });
});

export const pieCharts = handler(async (_req, res) => {
  const charts = await cached("admin:pie", async () => {
    const yearsAgo = (years: number) => {
      const date = new Date();
      date.setFullYear(date.getFullYear() - years);
      return date;
    };

    const [statuses, categories, productCount, soldOut, totals, under20, from20, over40, noAge, admins, customers] =
      await Promise.all([
        Order.aggregate<{ _id: string; count: number }>([
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ]),
        categoryShares(),
        Product.countDocuments(),
        Product.countDocuments({ stock: { $lte: 0 } }),
        orderTotals(),
        User.countDocuments({ dob: { $gt: yearsAgo(20) } }),
        User.countDocuments({ dob: { $lte: yearsAgo(20), $gt: yearsAgo(40) } }),
        User.countDocuments({ dob: { $lte: yearsAgo(40) } }),
        User.countDocuments({ dob: null }),
        User.countDocuments({ role: "admin" }),
        User.countDocuments({ role: "user" }),
      ]);
    const status = (name: string) => statuses.find((row) => row._id === name)?.count ?? 0;

    return {
      orderStatus: {
        processing: status("Processing"),
        shipped: status("Shipped"),
        delivered: status("Delivered"),
        cancelled: status("Cancelled"),
      },
      categories,
      stock: { inStock: productCount - soldOut, soldOut },
      // Adds up to revenue: what shoppers paid, split by what it was for.
      revenue: {
        products: totals.sales - totals.discount,
        tax: totals.tax,
        delivery: totals.delivery,
      },
      ages: { under20, from20to39: from20, over40, unknown: noAge },
      roles: { admin: admins, customer: customers },
    };
  });
  res.json({ success: true, charts });
});

export const barCharts = handler(async (_req, res) => {
  const charts = await cached("admin:bar", async () => {
    const [products, users, orders] = await Promise.all([
      monthly(Product, 6),
      monthly(User, 6),
      monthly(Order, 12, { match: SOLD }),
    ]);
    return { products: products("count"), users: users("count"), orders: orders("count") };
  });
  res.json({ success: true, charts });
});

export const lineCharts = handler(async (_req, res) => {
  const charts = await cached("admin:line", async () => {
    const [products, users, orders] = await Promise.all([
      monthly(Product, 12),
      monthly(User, 12),
      monthly(Order, 12, { sum: ["total", "discount"], match: SOLD }),
    ]);
    return {
      products: products("count"),
      users: users("count"),
      revenue: orders("total"),
      discount: orders("discount"),
    };
  });
  res.json({ success: true, charts });
});
