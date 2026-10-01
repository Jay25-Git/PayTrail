import { Document, Page, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formatISTDate } from "@/lib/date";
import { formatRs } from "@/lib/money";
import type { Summary } from "@/lib/reports/summary";
import { TRANSACTION_TYPES, TYPE_LABEL, type Transaction } from "@/lib/types";
import { PageFooter, Table, colors, safe, styles, type Column } from "@/lib/pdf/shared";

export type ExportReportData = {
  businessName: string;
  title: string;
  /** Date range or scope text, e.g. "1 Sep 2026 to 30 Sep 2026". */
  subtitle: string;
  rows: Transaction[];
  summary: Summary;
};

const COLUMNS: Column[] = [
  { label: "Date", width: 13 },
  { label: "Paid to", width: 22 },
  { label: "Site", width: 18 },
  { label: "Category", width: 15 },
  { label: "Type", width: 12 },
  { label: "Amount", width: 20, align: "right" },
];

function ExportDocument({ data }: { data: ExportReportData }) {
  const { summary } = data;
  return (
    <Document title={safe(data.title)} author="PayTrail">
      <Page size="A4" style={styles.page}>
        <Text style={styles.h1}>{safe(data.title)}</Text>
        <Text style={styles.muted}>
          {safe(data.businessName)} | {safe(data.subtitle)}
        </Text>

        <View style={{ marginTop: 14, padding: 10, backgroundColor: colors.band }}>
          <Text style={styles.muted}>TOTAL (paid and verified)</Text>
          <Text style={{ fontSize: 24, fontFamily: "Helvetica-Bold" }}>{formatRs(summary.total)}</Text>
          <Text style={styles.muted}>{summary.count} payments</Text>
          <View style={{ ...styles.row, marginTop: 6, gap: 18 }}>
            {TRANSACTION_TYPES.map((t) => (
              <Text key={t}>
                {TYPE_LABEL[t]}: {formatRs(summary.byType[t].total)}
              </Text>
            ))}
          </View>
        </View>

        <Text style={styles.h2}>Payments</Text>
        <Table
          columns={COLUMNS}
          rows={data.rows.map((tx) => [
            formatISTDate(tx.paid_at),
            tx.payee?.name ?? "Unknown",
            tx.site?.name ?? "-",
            tx.category?.name ?? "-",
            TYPE_LABEL[tx.type],
            formatRs(tx.amount),
          ])}
          footer={["", "", "", "", "Grand total", formatRs(summary.total)]}
        />
        <PageFooter left={`${data.businessName} | PayTrail`} />
      </Page>
    </Document>
  );
}

export async function renderExportPdf(data: ExportReportData): Promise<Buffer> {
  return renderToBuffer(<ExportDocument data={data} />);
}
