/**
 * Tiny PDFs that start with `%PDF-` but can't be extracted, built in code so no binary fixture is needed:
 * one encrypted with an unknown password, one that is only the magic bytes followed by junk.
 */
export function encryptedPdf(): Buffer {
    const objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>",
        `<< /Filter /Standard /V 1 /R 2 /O <${"a".repeat(64)}> /U <${"b".repeat(64)}> /P -4 >>`,
    ];
    let out = "%PDF-1.4\n";
    const offsets: number[] = [];
    objects.forEach((body, i) => {
        offsets.push(out.length);
        out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xref = out.length;
    const id = "0123456789abcdef0123456789abcdef";
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    out += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
    out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Encrypt 4 0 R /ID [<${id}> <${id}>] >>\n`;
    out += `startxref\n${xref}\n%%EOF\n`;
    return Buffer.from(out, "latin1");
}

export function corruptPdf(): Buffer {
    return Buffer.from("%PDF-1.7\nthis is not a pdf at all\n", "latin1");
}
