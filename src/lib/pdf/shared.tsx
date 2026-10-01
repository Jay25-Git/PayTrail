import { StyleSheet, Text, View } from "@react-pdf/renderer";

/**
 * Shared building blocks for the PDF reports. The built-in PDF fonts only cover Latin
 * characters and have no rupee sign, so amounts are written as "Rs 1,23,456.00" and text
 * is passed through safe().
 */

export const colors = {
  ink: "#111827",
  muted: "#6b7280",
  line: "#e5e7eb",
  band: "#f3f4f6",
  accent: "#1d4ed8",
  warn: "#b45309",
};

export const styles = StyleSheet.create({
  page: { paddingTop: 36, paddingBottom: 48, paddingHorizontal: 36, fontSize: 9, color: colors.ink, fontFamily: "Helvetica" },
  h1: { fontSize: 20, fontFamily: "Helvetica-Bold" },
  h2: { fontSize: 12, fontFamily: "Helvetica-Bold", marginTop: 16, marginBottom: 6 },
  muted: { color: colors.muted },
  row: { flexDirection: "row" },
  footer: { position: "absolute", bottom: 20, left: 36, right: 36, flexDirection: "row", justifyContent: "space-between", fontSize: 8, color: colors.muted },
  tableHead: { flexDirection: "row", backgroundColor: colors.band, paddingVertical: 4, paddingHorizontal: 4, fontFamily: "Helvetica-Bold" },
  tableRow: { flexDirection: "row", paddingVertical: 3, paddingHorizontal: 4, borderBottomWidth: 0.5, borderBottomColor: colors.line },
  tableFoot: { flexDirection: "row", paddingVertical: 5, paddingHorizontal: 4, borderTopWidth: 1, borderTopColor: colors.ink, fontFamily: "Helvetica-Bold" },
});

/** Replaces characters the built-in fonts cannot draw (for example Devanagari or Tamil names). */
export function safe(value: string | null | undefined): string {
  return (value ?? "").replace(/[^\x20-\x7E -ÿ]/g, "?");
}

export type Column = { label: string; width: number; align?: "left" | "right" };

/** A simple table. The header row repeats on every page and rows never split across pages. */
export function Table({ columns, rows, footer }: { columns: Column[]; rows: string[][]; footer?: string[] }) {
  const cell = (col: Column, text: string, key: string, bold = false) => (
    <Text
      key={key}
      style={{ width: `${col.width}%`, textAlign: col.align ?? "left", paddingRight: 4, fontFamily: bold ? "Helvetica-Bold" : "Helvetica" }}
    >
      {safe(text)}
    </Text>
  );
  return (
    <View>
      <View style={styles.tableHead} fixed>
        {columns.map((c, i) => cell(c, c.label, `h${i}`, true))}
      </View>
      {rows.map((row, r) => (
        <View key={r} style={styles.tableRow} wrap={false}>
          {columns.map((c, i) => cell(c, row[i] ?? "", `${r}-${i}`))}
        </View>
      ))}
      {rows.length === 0 && (
        <View style={styles.tableRow}>
          <Text style={styles.muted}>Nothing to show</Text>
        </View>
      )}
      {footer && (
        <View style={styles.tableFoot} wrap={false}>
          {columns.map((c, i) => cell(c, footer[i] ?? "", `f${i}`, true))}
        </View>
      )}
    </View>
  );
}

export function PageFooter({ left }: { left: string }) {
  return (
    <View style={styles.footer} fixed>
      <Text>{safe(left)}</Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  );
}
