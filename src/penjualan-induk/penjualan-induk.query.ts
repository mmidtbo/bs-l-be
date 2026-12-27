import { Prisma } from "../../prisma/generated/client";
import { prisma } from "../db";
import type {
  DetailPenjualanIndukRow,
  PenjualanIndukFilter,
  PenjualanIndukHeaderRow,
} from "./penjualan-induk.model";

export async function QueryListPenjualanInduk(
  take: number,
  offset: number,
  filter: PenjualanIndukFilter,
) {
  const condition: Prisma.Sql[] = [];

  if (filter.idBankSampah) {
    condition.push(Prisma.sql`p.id_bank_sampah = ${filter.idBankSampah}`);
  }
  if (filter.statusBayar) {
    condition.push(Prisma.sql`p.status_bayar = ${filter.statusBayar}`);
  }
  if (filter.dari) {
    condition.push(Prisma.sql`p.tanggal_serah >= ${filter.dari}`);
  }
  if (filter.sampai) {
    condition.push(Prisma.sql`p.tanggal_serah <= ${filter.sampai}`);
  }
  if (filter.search) {
    condition.push(Prisma.sql`
      (
        bs.nama like concat("%", ${filter.search}, "%")
        or pt.nama_lengkap like concat("%", ${filter.search}, "%")
        or exists (
          select 1 from detail_penjualan_induk as dpi
          join jenis_sampah as js on js.id = dpi.id_jenis_sampah
          where dpi.id_penjualan_ke_induk = p.id
            and js.nama_sampah like concat("%", ${filter.search}, "%")
        )
      )
    `);
  }

  const whereClause =
    condition.length > 0
      ? Prisma.sql`where ${Prisma.join(condition, " AND ")}`
      : Prisma.empty;

  const data = await prisma.$queryRaw<PenjualanIndukHeaderRow[]>`
    select
      p.id,
      p.tanggal_serah,
      p.total_berat,
      p.total_uang,
      p.status_bayar,
      p.tanggal_bayar,
      p.transaksiId as transaksi_id,
      bs.id as id_bank_sampah,
      bs.nama as nama_bank_sampah,
      pt.id as id_petugas,
      pt.nama_lengkap as nama_petugas
    from penjualan_ke_induk as p
    join bank_sampah as bs on bs.id = p.id_bank_sampah
    join petugas as pt on pt.id = p.id_petugas
    ${whereClause}
    order by p.tanggal_serah desc
    limit ${take}
    offset ${offset}`;

  const total = await prisma.$queryRaw<{ total: number }[]>`
    select count(*) as total
    from penjualan_ke_induk as p
    join bank_sampah as bs on bs.id = p.id_bank_sampah
    ${whereClause}`;

  return {
    data,
    total: Number(total[0]?.total ?? 0),
  };
}

export async function QueryDetailPenjualanInduk(ids: string[]) {
  if (ids.length === 0) return [];

  return prisma.$queryRaw<DetailPenjualanIndukRow[]>`
    select
      dpi.id_penjualan_ke_induk,
      dpi.id_jenis_sampah,
      js.nama_sampah,
      js.satuan,
      dpi.berat_kg,
      dpi.harga_satuan,
      dpi.subtotal
    from detail_penjualan_induk as dpi
    join jenis_sampah as js on js.id = dpi.id_jenis_sampah
    where dpi.id_penjualan_ke_induk in (${Prisma.join(ids)})
    order by dpi.id asc`;
}
