import type { Model } from "mongoose";
import { config } from "../config.js";

const monthFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: config.timezone,
  year: "numeric",
  month: "2-digit",
});

/** "2026-12" for the month a date falls in, in the store's own time zone. */
export const monthKey = (date: Date) => monthFormat.format(date).slice(0, 7);

/** The last `length` months, oldest first, ending with the current one. */
export const lastMonths = (length: number, today = new Date()) => {
  const [year, month] = monthKey(today).split("-").map(Number);
  return Array.from({ length }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - (length - 1 - index), 1));
    return date.toISOString().slice(0, 7);
  });
};

/** Percentage change from one number to the next. Growth from zero is 100%. */
export const growth = (now: number, before: number) =>
  before === 0 ? (now === 0 ? 0 : 100) : Math.round(((now - before) / before) * 100);

type Row = { _id: string; count: number } & Record<string, number | string>;

/**
 * Counts documents per month, and adds up any number fields asked for. Months
 * with nothing in them come back as zero.
 */
export const monthly = async (
  model: Model<any>,
  length: number,
  { sum = [], match = {} }: { sum?: string[]; match?: Record<string, unknown> } = {}
) => {
  const months = lastMonths(length);
  const rows = await model.aggregate<Row>([
    { $match: match },
    {
      $group: {
        _id: {
          $dateToString: { date: "$createdAt", format: "%Y-%m", timezone: config.timezone },
        },
        count: { $sum: 1 },
        ...Object.fromEntries(sum.map((field) => [field, { $sum: `$${field}` }])),
      },
    },
    { $match: { _id: { $in: months } } },
  ]);

  const byMonth = new Map(rows.map((row) => [row._id, row]));
  return (field: string) => months.map((month) => Number(byMonth.get(month)?.[field] ?? 0));
};
