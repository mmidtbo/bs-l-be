import z from "zod";
import { status_bayar } from "../../prisma/generated/enums";
import { PaginationSchema } from "../lib/pagination";

export const CatatPenjualanIndukSchema = z.object({
  id_bank_sampah: z.uuid(),
  id_bank_sampah_bsi: z.uuid().optional(),
  penimbangan_ids: z.array(z.string().uuid()).min(1),
  items: z
    .array(
      z.object({
        id_jenis_sampah: z.uuid(),
        kg: z.coerce.number().positive(),
      }),
    )
    .min(1),
});

export type CatatPenjualanIndukRequest = z.infer<
  typeof CatatPenjualanIndukSchema
>;

export const ParamIdSchema = z.object({
  id: z.uuid(),
});

export type ParamIdRequest = z.infer<typeof ParamIdSchema>;

export const PenjualanIndukRiwayatSchema = PaginationSchema.extend({
  id_bank_sampah: z.uuid().optional(),
  status_bayar: z.enum(status_bayar).optional(),
  search: z.string().optional(),
  dari: z.coerce.date().optional(),
  sampai: z.coerce.date().optional(),
});

export type PenjualanIndukRiwayatQuery = z.infer<
  typeof PenjualanIndukRiwayatSchema
>;

export type PenjualanIndukFilter = {
  idBankSampah?: string | undefined;
  statusBayar?: (typeof status_bayar)[keyof typeof status_bayar] | undefined;
  search?: string | undefined;
  dari?: Date | undefined;
  sampai?: Date | undefined;
};

export type PenjualanIndukHeaderRow = {
  id: string;
  tanggal_serah: Date;
  total_berat: number | string;
  total_uang: number | string;
  status_bayar: (typeof status_bayar)[keyof typeof status_bayar];
  tanggal_bayar: Date | null;
  transaksi_id: string | null;
  id_bank_sampah: string;
  nama_bank_sampah: string;
  id_petugas: string;
  nama_petugas: string;
};

export type DetailPenjualanIndukRow = {
  id_penjualan_ke_induk: string;
  id_jenis_sampah: string;
  nama_sampah: string;
  satuan: string;
  berat_kg: number | string;
  harga_satuan: number | string;
  subtotal: number | string;
};

export type PenjualanIndukDetailItem = {
  id_jenis_sampah: string;
  nama_sampah: string;
  satuan: string;
  berat_kg: number;
  harga_satuan: number;
  subtotal: number;
};

export type PenjualanIndukDetailMap = Map<string, PenjualanIndukDetailItem[]>;

export function groupDetailsByPenjualanInduk(
  rows: DetailPenjualanIndukRow[],
): PenjualanIndukDetailMap {
  const map: PenjualanIndukDetailMap = new Map();
  for (const row of rows) {
    const details = map.get(row.id_penjualan_ke_induk) ?? [];
    details.push({
      id_jenis_sampah: row.id_jenis_sampah,
      nama_sampah: row.nama_sampah,
      satuan: row.satuan,
      berat_kg: Number(row.berat_kg),
      harga_satuan: Number(row.harga_satuan),
      subtotal: Number(row.subtotal),
    });
    map.set(row.id_penjualan_ke_induk, details);
  }
  return map;
}
