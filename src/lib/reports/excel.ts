import ExcelJS from "exceljs";
import { formatIST } from "@/lib/date";
import type { Summary } from "@/lib/reports/summary";
import { TRANSACTION_TYPES, TYPE_LABEL, type Transaction } from "@/lib/types";

/** Excel number format with Indian digit grouping (1,86,300.00). */
const INR_FORMAT = "[>=10000000]##\\,##\\,##\\,##0.00;[>=100000]##\\,##\\,##0.00;##,##0.00";

export type WorkbookInput = {
  businessName: string;
  title: string;
  subtitle: string;
  projectLabel: string;
  rows: Transaction[];
  summary: Summary;
};

export async function buildWorkbook(input: WorkbookInput): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "PayTrail";
  wb.created = new Date();

  // ---- Payments sheet
  const sheet = wb.addWorksheet("Payments", { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = [
    { header: "Date (IST)", key: "date", width: 20 },
    { header: "Paid to", key: "payee", width: 26 },
    { header: input.projectLabel, key: "site", width: 22 },
    { header: "Category", key: "category", width: 16 },
    { header: "Type", key: "type", width: 14 },
    { header: "Status", key: "status", width: 10 },
    { header: "UTR", key: "utr", width: 20 },
    { header: "Note", key: "note", width: 30 },
    { header: "Proof", key: "proof", width: 8 },
    { header: "Amount (INR)", key: "amount", width: 16 },
  ];
  sheet.getRow(1).font = { bold: true };

  for (const tx of input.rows) {
    sheet.addRow({
      date: formatIST(tx.paid_at),
      payee: tx.payee?.name ?? "Unknown",
      site: tx.site?.name ?? "",
      category: tx.category?.name ?? "",
      type: TYPE_LABEL[tx.type],
      status: tx.status,
      utr: tx.utr ?? "",
      note: tx.note ?? "",
      proof: tx.has_proof ? "Yes" : "No",
      amount: tx.amount,
    });
  }
  const last = input.rows.length + 1;
  const totalRow = sheet.addRow({
    proof: "Total",
    amount: { formula: `SUM(J2:J${Math.max(last, 2)})`, result: input.summary.total },
  });
  totalRow.font = { bold: true };
  sheet.getColumn("amount").numFmt = INR_FORMAT;

  // ---- Summary sheet
  const sum = wb.addWorksheet("Summary");
  sum.columns = [
    { header: "", key: "name", width: 34 },
    { header: "Payments", key: "count", width: 12 },
    { header: "Amount (INR)", key: "total", width: 18 },
  ];
  sum.addRow([input.title]).font = { bold: true, size: 14 };
  sum.addRow([`${input.businessName} | ${input.subtitle}`]);
  sum.addRow([]);

  const section = (name: string, entries: Array<{ name: string; count: number; total: number }>) => {
    sum.addRow([name, "Payments", "Amount (INR)"]).font = { bold: true };
    for (const e of entries) sum.addRow([e.name, e.count, e.total]);
    sum.addRow([]);
  };
  section("Total", [{ name: "All payments (paid and verified)", count: input.summary.count, total: input.summary.total }]);
  section(
    "By type",
    TRANSACTION_TYPES.map((t) => ({ name: TYPE_LABEL[t], ...input.summary.byType[t] })),
  );
  section("By category", input.summary.byCategory);
  section(`By ${input.projectLabel.toLowerCase()}`, input.summary.bySite);
  section("By person", input.summary.byPayee);
  sum.getColumn("total").numFmt = INR_FORMAT;

  const buffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}
