import { afterEach, expect, it, vi } from "vitest";

const retrieve = vi.fn();
vi.mock("stripe", () => ({
  default: class {
    paymentIntents = { retrieve };
  },
}));
const { getPayment } = await import("../src/services/stripe.js");

afterEach(() => retrieve.mockReset());

const intent = (status: string, amount_refunded = 0) => ({
  id: "pi_1",
  status,
  amount_received: 5000,
  latest_charge: { amount_refunded },
});

it.each([
  ["a completed payment", intent("succeeded"), true],
  ["one that is still going", intent("processing"), false],
  ["one that was refunded", intent("succeeded", 5000), false],
])("reads %s", async (_name, answer, succeeded) => {
  retrieve.mockResolvedValue(answer);
  expect(await getPayment("pi_1")).toEqual({ id: "pi_1", succeeded, amountReceived: 5000 });
});
