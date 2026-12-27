import { Prisma } from "../../prisma/generated/client";
import { prisma } from "../db";
import type {
  AntreanIndukBsiDetailRow,
  AntreanIndukBsiRow,
  DetailPenjualanPengepulRow,
  PenjualanPengepulFilter,
  PenjualanPengepulHeaderRow,
  StokBsiRow,
} from "./penjualan-pengepul.model";

export async function QueryListPenjualanPengepul(
  take: number,
  offset: number,
  filter: PenjualanPengepulFilter,
) {
  const condition: Prisma.Sql[] = [];

  if (filter.idBankSampah) {
    condition.push(Prisma.sql`p.id_bank_sampah = ${filter.idBankSampah}`);
  }
  if (filter.idPengepul) {
    condition.push(Prisma.sql`p.id_pengepul = ${filter.idPengepul}`);
  }
  if (filter.dari) {
    condition.push(Prisma.sql`p.tanggal_jual >= ${filter.dari}`);
  }
  if (filter.sampai) {
    condition.push(Prisma.sql`p.tanggal_jual <= ${filter.sampai}`);
  }
  if (filter.search) {
    condition.push(Prisma.sql`
      (
        bs.nama like concat("%", ${filter.search}, "%")
        or pg.nama like concat("%", ${filter.search}, "%")
        or pt.nama_lengkap like concat("%", ${filter.search}, "%")
        or exists (
          select 1 from detail_penjualan_pengepul as dpp
          join jenis_sampah as js on js.id = dpp.id_jenis_sampah
          where dpp.id_penjualan_ke_pengepul = p.id
            and js.nama_sampah like concat("%", ${filter.search}, "%")
        )
      )
    `);
  }

  const whereClause =
    condition.length > 0
      ? Prisma.sql`where ${Prisma.join(condition, " AND ")}`
      : Prisma.empty;

  const data = await prisma.$queryRaw<PenjualanPengepulHeaderRow[]>`
    select
      p.id,
      p.tanggal_jual,
      p.total_berat,
      p.total_pendapatan,
      p.transaksiId as transaksi_id,
      bs.id as id_bank_sampah,
      bs.nama as nama_bank_sampah,
      pg.id as id_pengepul,
      pg.nama as nama_pengepul,
      pt.id as id_petugas,
      pt.nama_lengkap as nama_petugas
    from penjualan_ke_pengepul as p
    join bank_sampah as bs on bs.id = p.id_bank_sampah
    join pengepul as pg on pg.id = p.id_pengepul
    join petugas as pt on pt.id = p.id_petugas
    ${whereClause}
    order by p.tanggal_jual desc
    limit ${take}
    offset ${offset}`;

  const total = await prisma.$queryRaw<{ total: number }[]>`
    select count(*) as total
    from penjualan_ke_pengepul as p
    join bank_sampah as bs on bs.id = p.id_bank_sampah
    join pengepul as pg on pg.id = p.id_pengepul
    join petugas as pt on pt.id = p.id_petugas
    ${whereClause}`;

  return {
    data,
    total: Number(total[0]?.total ?? 0),
  };
}

export async function QueryDetailPenjualanPengepul(ids: string[]) {
  if (ids.length === 0) return [];

  return prisma.$queryRaw<DetailPenjualanPengepulRow[]>`
    select
      dpp.id_penjualan_ke_pengepul,
      dpp.id_jenis_sampah,
      js.nama_sampah,
      js.satuan,
      dpp.berat_kg,
      dpp.harga_satuan,
      dpp.subtotal
    from detail_penjualan_pengepul as dpp
    join jenis_sampah as js on js.id = dpp.id_jenis_sampah
    where dpp.id_penjualan_ke_pengepul in (${Prisma.join(ids)})
    order by dpp.id asc`;
}

// Setoran BSU -> BSI yang belum dijual ke pengepul (id_penjualan_ke_pengepul null).
export async function QueryAntreanIndukBsi(
  idBankSampahBsi: string,
  take: number,
  offset: number,
) {
  const data = await prisma.$queryRaw<AntreanIndukBsiRow[]>`
    select
      p.id,
      p.tanggal_serah,
      p.total_berat,
      p.total_uang,
      bs.id as id_bank_sampah,
      bs.nama as nama_bank_sampah,
      pt.id as id_petugas,
      pt.nama_lengkap as nama_petugas
    from penjualan_ke_induk as p
    join bank_sampah as bs on bs.id = p.id_bank_sampah
    join petugas as pt on pt.id = p.id_petugas
    where p.id_bank_sampah_bsi = ${idBankSampahBsi}
      and p.id_penjualan_ke_pengepul is null
    order by p.tanggal_serah asc
    limit ${take}
    offset ${offset}`;

  const total = await prisma.$queryRaw<{ total: number }[]>`
    select count(*) as total
    from penjualan_ke_induk
    where id_bank_sampah_bsi = ${idBankSampahBsi}
      and id_penjualan_ke_pengepul is null`;

  return {
    data,
    total: Number(total[0]?.total ?? 0),
  };
}

export async function QueryAntreanIndukBsiDetails(ids: string[]) {
  if (ids.length === 0) return [];

  return prisma.$queryRaw<AntreanIndukBsiDetailRow[]>`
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

// Sisa stok per jenis untuk satu BSI: sampah diterima dari BSU dikurangi
// sampah sudah dijual ke pengepul. Dipertahankan untuk endpoint /stok.
export async function QueryStokBsi(
  idBankSampah: string,
  client: Prisma.TransactionClient | typeof prisma = prisma,
) {
  return client.$queryRaw<StokBsiRow[]>`
    select
      js.id as id_jenis_sampah,
      js.nama_sampah,
      js.satuan,
      sum(stok.berat_masuk) as total_masuk,
      sum(stok.berat_keluar) as total_keluar,
      sum(stok.berat_masuk) - sum(stok.berat_keluar) as sisa_kg
    from (
      select dpi.id_jenis_sampah, dpi.berat_kg as berat_masuk, 0 as berat_keluar
      from detail_penjualan_induk as dpi
      join penjualan_ke_induk as p on p.id = dpi.id_penjualan_ke_induk
      where p.id_bank_sampah_bsi = ${idBankSampah}
      union all
      select dpp.id_jenis_sampah, 0 as berat_masuk, dpp.berat_kg as berat_keluar
      from detail_penjualan_pengepul as dpp
      join penjualan_ke_pengepul as p on p.id = dpp.id_penjualan_ke_pengepul
      where p.id_bank_sampah = ${idBankSampah}
    ) as stok
    join jenis_sampah as js on js.id = stok.id_jenis_sampah
    group by js.id, js.nama_sampah, js.satuan`;
}
