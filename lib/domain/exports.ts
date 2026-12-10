export type ContactExport = {
  name: string;
  phone: string;
  organization?: string;
  note?: string;
};

const encoder = new TextEncoder();

function escapeVCardValue(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const chunks: string[] = [];
  let current = "";
  let bytes = 0;

  for (const char of line) {
    const charBytes = encoder.encode(char).length;
    if (bytes + charBytes > 73 && current.length > 0) {
      chunks.push(current);
      current = char;
      bytes = charBytes;
    } else {
      current += char;
      bytes += charBytes;
    }
  }
  if (current) chunks.push(current);

  return chunks.join("\r\n ");
}

export function buildVCard(contacts: ContactExport[]): string {
  const lines: string[] = [];
  for (const contact of contacts) {
    lines.push("BEGIN:VCARD");
    lines.push("VERSION:3.0");
    lines.push(`FN;CHARSET=UTF-8:${escapeVCardValue(contact.name)}`);
    lines.push(`N;CHARSET=UTF-8:${escapeVCardValue(contact.name)};;;;`);
    lines.push(`TEL;TYPE=CELL:${contact.phone.replace(/\s/g, "")}`);
    if (contact.organization) {
      lines.push(`ORG;CHARSET=UTF-8:${escapeVCardValue(contact.organization)}`);
    }
    if (contact.note) {
      lines.push(`NOTE;CHARSET=UTF-8:${escapeVCardValue(contact.note)}`);
    }
    lines.push("END:VCARD");
  }
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildCsv(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): string {
  const content = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
  return `\uFEFF${content}\r\n`;
}

export { encoder };
