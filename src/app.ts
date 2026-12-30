import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import AuthController from "./auth/auth.controller";
import GlobalError from "./lib/error-handling";
import { winstonlogger } from "./lib/winston-logger";
import PenimbanganController from "./penimbangan/penimbangan.controller";
import PenjualanIndukController from "./penjualan-induk/penjualan-induk.controller";
import PenjualanPengepulController from "./penjualan-pengepul/penjualan-pengepul.controller";
import { MasterController } from "./master/master.controller";
import TokenController from "./token/token.controller";
import { Bootstrap } from "./bootstrap/bootstrap.service";

const app = new Hono();

app.use(
  "/*",
  cors({
    origin:
      Bun.env.NODE_ENV === "production"
        ? Bun.env.CORS_ORIGIN_PROD
        : Bun.env.CORS_ORIGIN_DEV,
    credentials: true,
    exposeHeaders: [
      "Retry-After",
      "RateLimit-Limit",
      "RateLimit-Remaining",
      "RateLimit-Reset",
    ],
  }),
);

app.use("/*", logger());
app
  .basePath("/api")
  .route("/auth", AuthController)
  .route("/token", TokenController)
  .route("/penimbangan", PenimbanganController)
  .route("/penjualan-induk", PenjualanIndukController)
  .route("/penjualan-pengepul", PenjualanPengepulController)
  .route("/master", MasterController);
app.onError(GlobalError);

for (let i = 0; i < app.routes.length; i++) {
  const route = app.routes[i];
  winstonlogger.info(
    `[CE_VIOLET] | [METHOD] ${route?.method.padEnd(6)} | [ROUTE] ${route?.path}`,
  );
}

await Bootstrap();

export default app;
