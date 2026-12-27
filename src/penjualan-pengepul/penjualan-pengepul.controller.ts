import { Context, Hono } from "hono";
import { AuthGuard } from "../auth/auth.middleware";
import { HttpStatus } from "../lib/http-status";
import {
  AntreanIndukBsiQuerySchema,
  PenjualanPengepulRiwayatSchema,
  StokBsiQuerySchema,
  type CatatPenjualanPengepulRequest,
} from "./penjualan-pengepul.model";
import { PenjualanPengepulService } from "./penjualan-pengepul.service";

const PenjualanPengepulController = new Hono();

PenjualanPengepulController.use(AuthGuard);

PenjualanPengepulController.get("/stok", async (c: Context) => {
  const query = StokBsiQuerySchema.parse(c.req.query());
  const data = await PenjualanPengepulService.stok(query, c);
  return c.json(data, HttpStatus.OK);
});

PenjualanPengepulController.get("/antrean", async (c: Context) => {
  const query = AntreanIndukBsiQuerySchema.parse(c.req.query());
  const data = await PenjualanPengepulService.antrean(query, c);
  return c.json(data, HttpStatus.OK);
});

PenjualanPengepulController.post("/", async (c: Context) => {
  const body: CatatPenjualanPengepulRequest = await c.req.json();
  const data = await PenjualanPengepulService.catat(body, c);
  return c.json({ data }, HttpStatus.CREATED);
});

PenjualanPengepulController.get("/", async (c: Context) => {
  const query = PenjualanPengepulRiwayatSchema.parse(c.req.query());
  const data = await PenjualanPengepulService.riwayat(query, c);
  return c.json(data, HttpStatus.OK);
});

export default PenjualanPengepulController;
