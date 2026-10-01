import { Document, Page, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formatISTDate, monthTitle } from "@/lib/date";
import { formatRs } from "@/lib/money";
import type { Bucket, DayRow, Summary } from "@/lib/reports/summary";
import { TRANSACTION_TYPES, TYPE_LABEL, type Transaction } from "@/lib/types";
import { PageFooter, Table, colors, safe, styles, type Column } from "@/lib/pdf/shared";

export type MonthlyReportData = {
  businessName: string;
  /** What the business calls a site, singular (e.g. "Project"). */
  projectLabel: string;
  /** yyyy-mm (IST) */
  month: string;
  generatedAt: Date;
  summary: Summary;
  previousTotal: number;
  /** null when last month had no spend to compare against */
  changePct: number | null;
  dailyAverage: number;
  days: DayRow[];
  /** Every counted payment of the month, oldest first. */
  rows: Transaction[];
};

function changeText(pct: number | null): string {
  if (pct === null) return "n/a";
  return `${pct > 0 ? "+" : ""}${pct}%`;
}

function Metric({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <View style={{ width: "48%", padding: 10, backgroundColor: colors.band, marginBottom: 8 }}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={{ fontSize: 16, fontFamily: "Helvetica-Bold", marginTop: 2 }}>{safe(value)}</Text>
      {note && <Text style={{ ...styles.muted, marginTop: 2 }}>{safe(note)}</Text>}
    </View>
  );
}

const BUCKET_COLUMNS = (name: string): Column[] => [
  { label: name, width: 52 },
  { label: "Payments", width: 14, align: "right" },
  { label: "Amount", width: 34, align: "right" },
];

function bucketRows(buckets: Bucket[]): string[][] {
  return buckets.map((b) => [b.name, String(b.count), formatRs(b.total)]);
}

const DAY_COLUMNS: Column[] = [
  { label: "Date", width: 30 },
  { label: "Payments", width: 14, align: "right" },
  { label: "Day total", width: 28, align: "right" },
  { label: "Running total", width: 28, align: "right" },
];

const TX_COLUMNS: Column[] = [
  { label: "Date", width: 12 },
  { label: "Paid to", width: 22 },
  { label: "Site", width: 17 },
  { label: "Category", width: 14 },
  { label: "Type", width: 12 },
  { label: "UTR", width: 9 },
  { label: "Amount", width: 14, align: "right" },
];

function MonthlyDocument({ data }: { data: MonthlyReportData }) {
  const { summary } = data;
  const title = monthTitle(data.month);
  const footer = `${data.businessName} | Monthly report ${title}`;

  return (
    <Document title={safe(`${data.businessName} - ${title}`)} author="PayTrail">
      {/* Page 1: the headline numbers */}
      <Page size="A4" style={styles.page}>
        <Text style={styles.h1}>Monthly report</Text>
        <Text style={styles.muted}>
          {safe(data.businessName)} | {title}
        </Text>

        <View style={{ marginTop: 28, marginBottom: 24 }}>
          <Text style={{ fontSize: 11, color: colors.muted, letterSpacing: 1.5 }}>TOTAL EXPENSES</Text>
          <Text style={{ fontSize: 40, fontFamily: "Helvetica-Bold", color: colors.accent, marginTop: 4 }}>
            {formatRs(summary.total)}
          </Text>
          <Text style={styles.muted}>Paid and verified payments, advances and reimbursements included</Text>
        </View>

        <View style={{ ...styles.row, flexWrap: "wrap", justifyContent: "space-between" }}>
          <Metric label="Payments" value={String(summary.count)} />
          <Metric
            label="Change vs last month"
            value={changeText(data.changePct)}
            note={`Last month: ${formatRs(data.previousTotal)}`}
          />
          <Metric label="Daily average" value={formatRs(data.dailyAverage)} />
          <Metric
            label="Unresolved payments"
            value={String(summary.unresolved)}
            note="Needs review or no proof"
          />
        </View>
        <PageFooter left={footer} />
      </Page>

      {/* Breakdowns, day by day, full list */}
      <Page size="A4" style={styles.page}>
        <Text style={styles.h2}>By category</Text>
        <Table columns={BUCKET_COLUMNS("Category")} rows={bucketRows(summary.byCategory)} />

        <Text style={styles.h2}>By {safe(data.projectLabel.toLowerCase())}</Text>
        <Table columns={BUCKET_COLUMNS(data.projectLabel)} rows={bucketRows(summary.bySite)} />

        <Text style={styles.h2}>Top 15 people</Text>
        <Table columns={BUCKET_COLUMNS("Paid to")} rows={bucketRows(summary.byPayee.slice(0, 15))} />

        <Text style={styles.h2}>By type</Text>
        <Table
          columns={BUCKET_COLUMNS("Type")}
          rows={TRANSACTION_TYPES.map((t) => [
            TYPE_LABEL[t],
            String(summary.byType[t].count),
            formatRs(summary.byType[t].total),
          ])}
        />

        <Text style={styles.h2}>Day by day</Text>
        <Table
          columns={DAY_COLUMNS}
          rows={data.days.map((d) => [formatISTDate(`${d.day}T12:00:00+05:30`), String(d.count), formatRs(d.total), formatRs(d.running)])}
          footer={["Month total", String(summary.count), formatRs(summary.total), ""]}
        />
        <PageFooter left={footer} />
      </Page>

      <Page size="A4" style={styles.page}>
        <Text style={{ ...styles.h2, marginTop: 0 }}>All payments</Text>
        <Table
          columns={TX_COLUMNS}
          rows={data.rows.map((tx) => [
            formatISTDate(tx.paid_at),
            tx.payee?.name ?? "Unknown",
            tx.site?.name ?? "-",
            tx.category?.name ?? "-",
            TYPE_LABEL[tx.type],
            tx.utr ? tx.utr.slice(-6) : "-",
            formatRs(tx.amount),
          ])}
          footer={["", "", "", "", "", "Grand total", formatRs(summary.total)]}
        />
        <PageFooter left={footer} />
      </Page>
    </Document>
  );
}

export async function renderMonthlyReportPdf(data: MonthlyReportData): Promise<Buffer> {
  return renderToBuffer(<MonthlyDocument data={data} />);
}
