import fs from 'fs';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { env } from '../../config/env';
import { resolveSafeFilePath } from '../../common/utils/storage';

export interface CertificatePdfInput {
  certificateId: string;
  verificationUrl: string;
  studentName: string;
  workshopTitle: string;
  issueDate: Date;
  issuerName: string;
  heading: string;
  footerText: string;
  signatoryTitle: string;
}

export async function generateCertificatePdf(input: CertificatePdfInput): Promise<string> {
  const fileName = `${input.certificateId}.pdf`;
  const outputPath = resolveSafeFilePath(env.CERTIFICATE_DIR, fileName);
  const qrBuffer = await QRCode.toBuffer(input.verificationUrl, {
    type: 'png',
    width: 140,
    margin: 1,
  });

  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 48,
    });
    const stream = fs.createWriteStream(outputPath);

    doc.pipe(stream);

    // Border frame
    doc
      .rect(24, 24, doc.page.width - 48, doc.page.height - 48)
      .lineWidth(3)
      .strokeColor('#1e3a8a')
      .stroke();
    doc
      .rect(32, 32, doc.page.width - 64, doc.page.height - 64)
      .lineWidth(1)
      .strokeColor('#93c5fd')
      .stroke();

    // Header
    doc
      .fontSize(14)
      .fillColor('#1e3a8a')
      .text(input.issuerName.toUpperCase(), { align: 'center' })
      .moveDown(1.2);

    doc
      .fontSize(32)
      .fillColor('#0f172a')
      .text(input.heading, { align: 'center' })
      .moveDown(1);

    doc
      .fontSize(14)
      .fillColor('#475569')
      .text('This is proudly presented to', { align: 'center' })
      .moveDown(0.5);

    doc
      .fontSize(28)
      .fillColor('#1d4ed8')
      .text(input.studentName, { align: 'center' })
      .moveDown(0.8);

    doc
      .fontSize(14)
      .fillColor('#475569')
      .text('for successfully completing the workshop', { align: 'center' })
      .moveDown(0.4);

    doc
      .fontSize(20)
      .fillColor('#0f172a')
      .text(input.workshopTitle, { align: 'center' })
      .moveDown(1.2);

    doc
      .fontSize(12)
      .fillColor('#334155')
      .text(`Issue Date: ${input.issueDate.toISOString().slice(0, 10)}`, { align: 'center' })
      .text(`Certificate ID: ${input.certificateId}`, { align: 'center' });

    // Signatory on bottom-left
    doc
      .fontSize(12)
      .fillColor('#0f172a')
      .text('_______________________', 80, doc.page.height - 140);
    doc
      .fontSize(11)
      .fillColor('#475569')
      .text(input.signatoryTitle, 80, doc.page.height - 120);

    // QR Code on bottom-right
    doc.image(qrBuffer, doc.page.width - 190, doc.page.height - 190, {
      width: 110,
      height: 110,
    });
    doc
      .fontSize(8)
      .fillColor('#64748b')
      .text('Scan to verify', doc.page.width - 190, doc.page.height - 74, {
        width: 110,
        align: 'center',
      });

    // Footer
    doc
      .fontSize(9)
      .fillColor('#64748b')
      .text(input.footerText, 48, doc.page.height - 54, {
        width: doc.page.width - 96,
        align: 'center',
      });

    stream.on('finish', resolve);
    stream.on('error', reject);
    doc.on('error', reject);
    doc.end();
  });

  return fileName;
}
