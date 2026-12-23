import { afterAll } from "vitest";

// Import before the modules that create formatters. These specs assert US English labels,
// but keep the native formatter, explicit locales and the time zone selected by each test.
const { DateTimeFormat, NumberFormat } = Intl;
const usDefault = {
  construct(target: typeof DateTimeFormat | typeof NumberFormat, [locale = "en-US", ...options]: unknown[]) {
    return Reflect.construct(target, [locale, ...options]);
  },
};
Intl.DateTimeFormat = new Proxy<typeof DateTimeFormat>(DateTimeFormat, usDefault);
Intl.NumberFormat = new Proxy<typeof NumberFormat>(NumberFormat, usDefault);

afterAll(() => {
  Intl.DateTimeFormat = DateTimeFormat;
  Intl.NumberFormat = NumberFormat;
});
