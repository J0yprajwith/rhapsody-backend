import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Order } from "../src/models/order.js";
import { Product } from "../src/models/product.js";
import { User } from "../src/models/user.js";
import {
  app,
  confirm,
  makeProduct,
  makeUser,
  paymentIdOf,
  request,
  reset,
  start,
  startCheckout,
  stop,
  stripe,
  tokenFor,
} from "./helpers.js";

beforeAll(start);
beforeEach(reset);
afterAll(stop);

describe("signing in", () => {
  it("creates the account from the token, not from what the browser claims", async () => {
    const res = await request(app)
      .post("/api/v1/user/new")
      .set("Authorization", `Bearer ${await tokenFor("asha")}`)
      .send({ _id: "someone-else", role: "admin", email: "fake@example.com" });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      _id: "asha",
      role: "user",
      email: "asha@example.com",
    });
  });

  it("does not ask for gender or date of birth, and is safe to repeat", async () => {
    const auth = `Bearer ${await tokenFor("asha")}`;
    const send = () => request(app).post("/api/v1/user/new").set("Authorization", auth).send({});
    const [a, b] = await Promise.all([send(), send()]);
    expect([a.status, b.status].every((status) => status < 300)).toBe(true);
    expect(await User.countDocuments()).toBe(1);
  });

  it.each([
    ["no token", async () => ""],
    ["a made-up token", async () => "Bearer abc.def.ghi"],
    ["a token for another app", async () => `Bearer ${await tokenFor("asha", "other-app")}`],
    ["an expired token", async () => `Bearer ${await tokenFor("asha", undefined, "-1h")}`],
  ])("refuses %s", async (_name, auth) => {
    await makeUser("asha");
    const res = await request(app)
      .get("/api/v1/order/my")
      .set("Authorization", await auth());
    expect(res.status).toBe(401);
  });
});

describe("admin pages", () => {
  const ADMIN_ONLY: ["get" | "post" | "put" | "delete", string][] = [
    ["get", "/user/all"],
    ["delete", "/user/x"],
    ["get", "/product/admin-products"],
    ["post", "/product/new"],
    ["put", "/product/64b000000000000000000000"],
    ["delete", "/product/64b000000000000000000000"],
    ["get", "/order/all"],
    ["put", "/order/64b000000000000000000000"],
    ["delete", "/order/64b000000000000000000000"],
    ["get", "/payment/coupon/all"],
    ["post", "/payment/coupon/new"],
    ["get", "/payment/coupon/64b000000000000000000000"],
    ["put", "/payment/coupon/64b000000000000000000000"],
    ["delete", "/payment/coupon/64b000000000000000000000"],
    ["get", "/dashboard/stats"],
    ["get", "/dashboard/pie"],
    ["get", "/dashboard/bar"],
    ["get", "/dashboard/line"],
  ];

  it.each(ADMIN_ONLY)("%s %s is closed to guests and shoppers", async (method, path) => {
    await makeUser("boss", "admin");
    const shopper = await makeUser("asha");
    const url = `/api/v1${path}`;

    expect((await request(app)[method](url)).status).toBe(401);
    // The two ways in that the first version left open.
    expect((await request(app)[method](`${url}?id=boss`)).status).toBe(401);
    expect((await request(app)[method](`${url}?id[$ne]=x`)).status).toBe(401);
    expect((await request(app)[method](url).set("Authorization", shopper)).status).toBe(403);
  });

  it("lets an admin in, but not delete themselves", async () => {
    const admin = await makeUser("boss", "admin");
    await makeUser("asha");
    const list = await request(app).get("/api/v1/user/all").set("Authorization", admin);
    expect(list.body.users).toHaveLength(2);

    const self = await request(app).delete("/api/v1/user/boss").set("Authorization", admin);
    expect(self.status).toBe(409);
  });
});

describe("orders belong to the person who placed them", () => {
  it("hides one shopper's order from another", async () => {
    const asha = await makeUser("asha");
    const ravi = await makeUser("ravi");
    const admin = await makeUser("boss", "admin");
    const honey = await makeProduct();
    const id = paymentIdOf(await startCheckout(asha, [{ productId: honey._id, quantity: 1 }]));
    stripe.pay(id);

    // Ravi cannot claim Asha's payment either.
    expect((await confirm(ravi, id)).status).toBe(404);
    const { orderId } = (await confirm(asha, id)).body;

    const open = (auth: string) =>
      request(app).get(`/api/v1/order/${orderId}`).set("Authorization", auth);
    expect((await open(asha)).status).toBe(200);
    expect((await open(admin)).status).toBe(200);
    expect((await open(ravi)).status).toBe(404);
    expect((await request(app).get(`/api/v1/order/${orderId}`)).status).toBe(401);

    const cancel = await request(app)
      .post(`/api/v1/order/${orderId}/cancel`)
      .set("Authorization", ravi);
    expect(cancel.status).toBe(404);
    expect((await Order.findById(orderId))?.status).toBe("Processing");
  });
});

describe("the public catalogue", () => {
  it("treats special characters in a search as plain text", async () => {
    await makeProduct({ name: "Honey (500 g)" });
    const search = (query: string) => request(app).get(`/api/v1/product/all?${query}`);
    expect((await search("search=(500")).body.total).toBe(1);
    expect((await search("search=.*")).body.total).toBe(0);
    expect((await search("search[$ne]=x")).status).toBe(200);
  });

  it("filters, sorts and pages", async () => {
    for (let i = 1; i <= 14; i++)
      await makeProduct({ name: `Item ${i}`, price: i * 100, stock: i % 2 });
    await makeProduct({ name: "Soap", category: "home", price: 50 });
    const get = async (query: string) =>
      (await request(app).get(`/api/v1/product/all?${query}`)).body;

    const first = await get("category=pantry&sort=asc");
    expect(first).toMatchObject({ total: 14, totalPage: 2 });
    expect(first.products[0].price).toBe(100);
    expect((await get("category=pantry&sort=asc&page=2")).products).toHaveLength(2);
    expect((await get("price=200")).total).toBe(3);
    expect((await get("category=pantry&inStock=true")).total).toBe(7);
    expect((await get("page=-4&price=abc&sort=junk")).products).toHaveLength(12);
  });

  it("answers 404 for a missing or malformed product", async () => {
    expect((await request(app).get("/api/v1/product/abc")).status).toBe(404);
    expect((await request(app).get("/api/v1/product/64b000000000000000000000")).status).toBe(404);
  });
});

describe("managing products", () => {
  it("creates, updates and deletes with the photo", async () => {
    const admin = await makeUser("boss", "admin");
    const created = await request(app)
      .post("/api/v1/product/new")
      .set("Authorization", admin)
      .field({ name: "Tea", category: "Drinks", price: "250", stock: "4", mrp: "300", unit: "500 g" })
      .attach("photo", Buffer.from("x"), { filename: "tea.png", contentType: "image/png" });
    expect(created.status).toBe(201);

    const id = created.body.product._id;
    const get = async () => (await request(app).get(`/api/v1/product/${id}`)).body.product;
    expect(await get()).toMatchObject({ category: "drinks", price: 250, mrp: 300, unit: "500 g" });

    await request(app)
      .put(`/api/v1/product/${id}`)
      .set("Authorization", admin)
      .field({ stock: "0", mrp: "" });
    expect(await get()).toMatchObject({ name: "Tea", stock: 0, mrp: 0 });

    await request(app).delete(`/api/v1/product/${id}`).set("Authorization", admin);
    expect(await Product.countDocuments()).toBe(0);
  });

  it("explains what is wrong with a bad product", async () => {
    const admin = await makeUser("boss", "admin");
    const send = (fields: Record<string, string>, type = "image/png") =>
      request(app)
        .post("/api/v1/product/new")
        .set("Authorization", admin)
        .field(fields)
        .attach("photo", Buffer.from("x"), { filename: "f", contentType: type });

    const good = { name: "Tea", category: "drinks", price: "250", stock: "4" };
    expect((await send({ name: "Tea", price: "250", stock: "4" })).body.message).toMatch(/category/i);
    expect((await send({ ...good, price: "-5" })).status).toBe(400);
    expect((await send(good, "application/pdf")).status).toBe(400);
    expect(await Product.countDocuments()).toBe(0);
  });
});
