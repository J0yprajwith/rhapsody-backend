import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Coupon } from "../src/models/coupon.js";
import { Order } from "../src/models/order.js";
import { Product } from "../src/models/product.js";
import { placeOrder } from "../src/services/orders.js";
import {
  app,
  confirm,
  makeProduct,
  makeUser,
  paymentIdOf,
  request,
  reset,
  shippingInfo,
  start,
  startCheckout,
  stop,
  stripe,
} from "./helpers.js";

beforeAll(start);
beforeEach(reset);
afterAll(stop);

const stockOf = async (id: unknown) => (await Product.findById(id))!.stock;

const buy = async (auth: string, productId: unknown, quantity = 1, extra = {}) => {
  const id = paymentIdOf(await startCheckout(auth, [{ productId, quantity }], extra));
  stripe.pay(id);
  return { id, response: await confirm(auth, id) };
};

const quote = async (items: { productId: unknown; quantity: number }[], coupon?: string) =>
  (
    await request(app)
      .post("/api/v1/payment/quote")
      .send({
        items: items.map((item) => ({ ...item, productId: String(item.productId) })),
        coupon,
      })
  ).body.quote;

describe("prices", () => {
  it("adds tax, and delivery up to ₹1,000", async () => {
    const honey = await makeProduct({ price: 500 });
    expect(await quote([{ productId: honey._id, quantity: 2 }])).toMatchObject({
      subtotal: 1000,
      tax: 180,
      shippingCharges: 200,
      total: 1380,
    });
    expect(await quote([{ productId: honey._id, quantity: 3 }])).toMatchObject({
      subtotal: 1500,
      tax: 270,
      shippingCharges: 0,
      total: 1770,
    });
  });

  it("flags lines that cannot be bought", async () => {
    const low = await makeProduct({ stock: 2 });
    const none = await makeProduct({ stock: 0 });
    const result = await quote([
      { productId: low._id, quantity: 3 },
      { productId: none._id, quantity: 1 },
      { productId: "64b000000000000000000000", quantity: 1 },
    ]);
    expect(result.lines.map((line: { problem?: string }) => line.problem)).toEqual([
      "Only 2 left",
      "Sold out",
    ]);
    expect(result.removed).toHaveLength(1);
  });

  it("charges the shop's price, whatever the browser sends", async () => {
    const asha = await makeUser("asha");
    const honey = await makeProduct({ price: 500 });
    const res = await startCheckout(asha, [{ productId: honey._id, quantity: 1 }], {
      total: 1,
      amount: 1,
      subtotal: 1,
    });
    expect(stripe.payments.get(paymentIdOf(res))?.amount).toBe(79000);
  });

  it("refuses to start a payment for too many, none, or a bad address", async () => {
    const asha = await makeUser("asha");
    const honey = await makeProduct({ stock: 2 });
    const over = await startCheckout(asha, [{ productId: honey._id, quantity: 3 }]);
    expect(over.status).toBe(409);
    expect(over.body.message).toBe("Forest Honey: Only 2 left");
    expect((await startCheckout(asha, [])).status).toBe(400);
    expect((await startCheckout(asha, [{ productId: honey._id, quantity: -1 }])).status).toBe(400);
    const badPin = await startCheckout(asha, [{ productId: honey._id, quantity: 1 }], {
      shippingInfo: { ...shippingInfo, pinCode: "12" },
    });
    expect(badPin.body.message).toBe("Please enter a 6-digit PIN code");
  });
});

describe("placing an order", () => {
  it("needs a payment that really went through, for the right amount", async () => {
    const asha = await makeUser("asha");
    const honey = await makeProduct();
    const id = paymentIdOf(await startCheckout(asha, [{ productId: honey._id, quantity: 1 }]));

    expect((await confirm(asha, id)).status).toBe(402);
    stripe.pay(id, 100);
    expect((await confirm(asha, id)).status).toBe(402);
    expect((await confirm(asha, "pi_madeup")).status).toBe(404);
    expect(await Order.countDocuments()).toBe(0);
    expect(await stockOf(honey._id)).toBe(10);
  });

  it("makes one order when the browser and the webhook arrive together", async () => {
    const asha = await makeUser("asha");
    const honey = await makeProduct();
    const id = paymentIdOf(await startCheckout(asha, [{ productId: honey._id, quantity: 2 }]));
    stripe.pay(id);

    const results = await Promise.all([1, 2, 3, 4].map(() => placeOrder(id)));
    expect(results.filter((result) => result.created)).toHaveLength(1);
    expect((await confirm(asha, id)).status).toBe(200);
    expect(await Order.countDocuments()).toBe(1);
    expect(await stockOf(honey._id)).toBe(8);
  });

  it("never sells the last one twice, and refunds whoever was too late", async () => {
    const shoppers = await Promise.all(["a", "b", "c"].map((name) => makeUser(name)));
    const honey = await makeProduct({ stock: 1 });
    const soap = await makeProduct({ name: "Soap", stock: 5 });

    const ids: string[] = [];
    for (const auth of shoppers) {
      const id = paymentIdOf(
        await startCheckout(auth, [
          { productId: soap._id, quantity: 1 },
          { productId: honey._id, quantity: 1 },
        ])
      );
      stripe.pay(id);
      ids.push(id);
    }

    const results = await Promise.all(ids.map((id, index) => confirm(shoppers[index], id)));
    expect(results.map((res) => res.status).sort()).toEqual([201, 409, 409]);
    expect(results.find((res) => res.status === 409)?.body.message).toMatch(
      /Forest Honey sold out while you were paying\. Your ₹\d+ has been refunded/
    );
    expect(stripe.refunds).toHaveLength(2);
    expect(await stockOf(honey._id)).toBe(0);
    // The soap in the two failed orders went back on the shelf.
    expect(await stockOf(soap._id)).toBe(4);

    // Asking again must not refund again or make an order.
    const late = results.findIndex((res) => res.status === 409);
    expect((await confirm(shoppers[late], ids[late])).status).toBe(409);
    expect(stripe.refunds).toHaveLength(2);
  });
});

describe("coupons", () => {
  it("applies once, in any letter case, and only above the minimum", async () => {
    const asha = await makeUser("asha");
    const honey = await makeProduct({ price: 500 });
    await Coupon.create({ code: "DIWALI100", amount: 100, minOrder: 800 });

    expect((await quote([{ productId: honey._id, quantity: 1 }], "DIWALI100")).couponProblem).toBe(
      "Add items worth ₹300 more to use this coupon"
    );
    expect(await quote([{ productId: honey._id, quantity: 2 }], "diwali100")).toMatchObject({
      discount: 100,
      total: 1280,
      coupon: "DIWALI100",
    });

    const { response } = await buy(asha, honey._id, 2, { coupon: "diwali100" });
    expect(response.status).toBe(201);
    expect((await quote([{ productId: honey._id, quantity: 2 }], "DIWALI100")).couponProblem).toBe(
      "This coupon is not valid"
    );
  });

  it("cannot be guessed with a database operator or make an order free", async () => {
    const honey = await makeProduct({ price: 500 });
    await Coupon.create({ code: "BIG", amount: 500 });
    const res = await request(app)
      .post("/api/v1/payment/quote")
      .send({ items: [{ productId: String(honey._id), quantity: 1 }], coupon: { $ne: "x" } });
    expect(res.status).toBe(400);
    expect(await quote([{ productId: honey._id, quantity: 1 }], "BIG")).toMatchObject({
      discount: 0,
      couponProblem: "This coupon needs a cart above ₹500",
    });
  });

  it("still accepts coupons saved by the first version", async () => {
    const honey = await makeProduct({ price: 500 });
    await Coupon.collection.insertOne({ code: "oldCode", amount: 50 });
    expect((await quote([{ productId: honey._id, quantity: 1 }], "OLDCODE")).discount).toBe(50);

    const asha = await makeUser("asha");
    const first = await buy(asha, honey._id, 1, { coupon: "oldcode" });
    expect(first.response.status).toBe(201);
    expect((await quote([{ productId: honey._id, quantity: 1 }], "oldCode")).discount).toBe(0);
  });

  it("is managed by admins, with no two the same", async () => {
    const admin = await makeUser("boss", "admin");
    const create = () =>
      request(app)
        .post("/api/v1/payment/coupon/new")
        .set("Authorization", admin)
        .send({ code: "new50", amount: 50 });
    expect((await create()).status).toBe(201);
    expect((await create()).status).toBe(409);
    expect((await Coupon.findOne())?.code).toBe("NEW50");
  });
});

describe("after the order", () => {
  it("moves through shipped to delivered, then stops", async () => {
    const asha = await makeUser("asha");
    const admin = await makeUser("boss", "admin");
    const honey = await makeProduct();
    const { response } = await buy(asha, honey._id);
    const url = `/api/v1/order/${response.body.orderId}`;
    const next = () => request(app).put(url).set("Authorization", admin);

    expect((await request(app).delete(url).set("Authorization", admin)).status).toBe(409);
    expect((await next()).body.message).toBe("Order marked as shipped");
    expect((await request(app).post(`${url}/cancel`).set("Authorization", asha)).status).toBe(409);
    expect((await next()).body.message).toBe("Order marked as delivered");
    expect((await next()).status).toBe(409);

    const { order } = (await request(app).get(url).set("Authorization", asha)).body;
    expect(order.shippedAt && order.deliveredAt).toBeTruthy();
    expect((await request(app).delete(url).set("Authorization", admin)).status).toBe(200);
  });

  it("refunds and restocks a cancelled order exactly once", async () => {
    const asha = await makeUser("asha");
    const honey = await makeProduct();
    const { id, response } = await buy(asha, honey._id, 3);
    expect(await stockOf(honey._id)).toBe(7);

    const cancel = () =>
      request(app)
        .post(`/api/v1/order/${response.body.orderId}/cancel`)
        .set("Authorization", asha);
    const results = await Promise.all([cancel(), cancel()]);
    expect(results.filter((res) => res.status === 200)).toHaveLength(1);
    expect(stripe.refunds).toEqual([id]);
    expect(await stockOf(honey._id)).toBe(10);
  });
});

describe("the dashboard", () => {
  it("adds up revenue without cancelled orders", async () => {
    const asha = await makeUser("asha");
    const admin = await makeUser("boss", "admin");
    const honey = await makeProduct({ price: 500 });
    await buy(asha, honey._id, 1);
    const dropped = await buy(asha, honey._id, 1);
    await request(app)
      .post(`/api/v1/order/${dropped.response.body.orderId}/cancel`)
      .set("Authorization", asha);

    const get = async (path: string) =>
      (await request(app).get(`/api/v1/dashboard/${path}`).set("Authorization", admin)).body;

    const { stats } = await get("stats");
    expect(stats.count).toMatchObject({ revenue: 790, order: 1, product: 1, user: 2 });
    expect(stats.chart.revenue).toEqual([0, 0, 0, 0, 0, 790]);
    expect(stats.latestOrders).toHaveLength(2);

    const { charts } = await get("pie");
    expect(charts.revenue).toEqual({ products: 500, tax: 90, delivery: 200 });
    expect(charts.orderStatus).toMatchObject({ processing: 1, cancelled: 1 });

    // The figures must move when a new order arrives, not ten minutes later.
    await buy(asha, honey._id, 1);
    expect((await get("stats")).stats.count.order).toBe(2);
    expect((await get("line")).charts.revenue.at(-1)).toBe(1580);
    expect((await get("bar")).charts.orders.at(-1)).toBe(2);
  });
});
