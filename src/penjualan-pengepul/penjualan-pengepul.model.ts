import z from "zod";
import { PaginationSchema } from "../lib/pagination";

// id_bank_sampah here is the receiving BSI, not the pengepul.
// penjualan_ke_induk_ids are the BSU -> BSI deposit lots being sold on;
// like penimbangan_ids in penjualan-induk, they are claimed atomically.
export const CatatPenjualanPengepulSchema = z.object({
  id_bank_sampah: z.uuid(),
  id_pengepul: z.uuid(),
  penjualan_ke_induk_ids: z.array(z.uuid()).min(1),
});

export type CatatPenjualanPengepulRequest = z.infer<
  typeof CatatPenjualanPengepulSchema
>;

export const PenjualanPengepulRiwayatSchema = PaginationSchema.extend({
  id_bank_sampah: z.uuid().optional(),
  id_pengepul: z.uuid().optional(),
  search: z.string().optional(),
  dari: z.coerce.date().optional(),
  sampai: z.coerce.date().optional(),
});

export type PenjualanPengepulRiwayatQuery = z.infer<
  typeof PenjualanPengepulRiwayatSchema
>;

export type PenjualanPengepulFilter = {
  idBankSampah?: string | undefined;
  idPengepul?: string | undefined;
  search?: string | undefined;
  dari?: Date | undefined;
  sampai?: Date | undefined;
};

export type PenjualanPengepulHeaderRow = {
  id: string;
  tanggal_jual: Date;
  total_berat: number | string;
  total_pendapatan: number | string;
  transaksi_id: string | null;
  id_bank_sampah: string;
  nama_bank_sampah: string;
  id_pengepul: string;
  nama_pengepul: string;
  id_petugas: string;
  nama_petugas: string;
};

export type DetailPenjualanPengepulRow = {
  id_penjualan_ke_pengepul: string;
  id_jenis_sampah: string;
  nama_sampah: string;
  satuan: string;
  berat_kg: number | string;
  harga_satuan: number | string;
  subtotal: number | string;
};

export type PenjualanPengepulDetailItem = {
  id_jenis_sampah: string;
  nama_sampah: string;
  satuan: string;
  berat_kg: number;
  harga_satuan: number;
  subtotal: number;
};

export type PenjualanPengepulDetailMap = Map<
  string,
  PenjualanPengepulDetailItem[]
>;

export function groupDetailsByPenjualanPengepul(
  rows: DetailPenjualanPengepulRow[],
): PenjualanPengepulDetailMap {
  const map: PenjualanPengepulDetailMap = new Map();
  for (const row of rows) {
    const details = map.get(row.id_penjualan_ke_pengepul) ?? [];
    details.push({
      id_jenis_sampah: row.id_jenis_sampah,
      nama_sampah: row.nama_sampah,
      satuan: row.satuan,
      berat_kg: Number(row.berat_kg),
      harga_satuan: Number(row.harga_satuan),
      subtotal: Number(row.subtotal),
    });
    map.set(row.id_penjualan_ke_pengepul, details);
  }
  return map;
}

export const StokBsiQuerySchema = z.object({
  id_bank_sampah: z.uuid(),
});

export type StokBsiQuery = z.infer<typeof StokBsiQuerySchema>;

export const AntreanIndukBsiQuerySchema = PaginationSchema.extend({
  id_bank_sampah: z.uuid(),
});

export type AntreanIndukBsiQuery = z.infer<typeof AntreanIndukBsiQuerySchema>;

export type AntreanIndukBsiRow = {
  id: string;
  tanggal_serah: Date;
  total_berat: number | string;
  total_uang: number | string;
  id_bank_sampah: string;
  nama_bank_sampah: string;
  id_petugas: string;
  nama_petugas: string;
};

export type AntreanIndukBsiDetailRow = {
  id_penjualan_ke_induk: string;
  id_jenis_sampah: string;
  nama_sampah: string;
  satuan: string;
  berat_kg: number | string;
  harga_satuan: number | string;
  subtotal: number | string;
};

export type AntreanIndukBsiItem = {
  id: string;
  tanggal_serah: Date;
  total_berat: number;
  total_uang: number;
  bank_sampah: { id: string; nama: string };
  petugas: { id: string; nama_lengkap: string };
  details: AntreanIndukBsiDetailRow[];
};

export type StokBsiRow = {
  id_jenis_sampah: string;
  nama_sampah: string;
  satuan: string;
  total_masuk: number | string;
  total_keluar: number | string;
  sisa_kg: number | string;
};
