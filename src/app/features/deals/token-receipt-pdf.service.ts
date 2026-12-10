import { inject, Injectable } from '@angular/core';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { firstValueFrom } from 'rxjs';
import { type CompanyProfileData, RealEstateApiService } from '../../core/services/real-estate-api.service';
import { TOKEN_RECEIPT_PDF_LAYOUT } from './token-receipt-pdf.config';

export interface TokenReceiptDealPayload {
  dealNumber: string;
  title: string;
  buyerName: string;
  buyerMobile: string;
  buyerEmail?: string;
  buyerAddress?: string;
  agreedPrice: number;
  tokenAmount: number;
  tokenPaidAt?: string | null;
  tokenPaymentMode?: string;
  commissionPercent: number;
  commissionAmount: number;
  status: string;
  dealOwnerName?: string;
  property?: {
    propertyCode: string;
    title: string;
    projectName: string;
    propertyType: string;
    transactionType: string;
    locality: string;
    city: string;
    reraNumber: string;
    bhkConfig: string;
    carpetAreaSqft?: number | null;
  } | null;
  paymentMilestones?: {
    milestoneTitle: string;
    dueDate?: string | null;
    amountDue: number;
    amountPaid: number;
    status: string;
  }[];
}

@Injectable({ providedIn: 'root' })
export class TokenReceiptPdfService {
  private readonly api = inject(RealEstateApiService);

  async download(deal: TokenReceiptDealPayload): Promise<void> {
    let company: CompanyProfileData | null = null;
    try {
      company = await firstValueFrom(this.api.getCompanyProfile());
    } catch {
      company = null;
    }

    const doc = this.buildPdf(deal, company);
    doc.save(`Token-Receipt-${deal.dealNumber || 'Booking'}.pdf`);
  }

  private buildPdf(deal: TokenReceiptDealPayload, company: CompanyProfileData | null): jsPDF {
    const margin = TOKEN_RECEIPT_PDF_LAYOUT.marginMm;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const contentW = pageW - margin * 2;
    const halfW = contentW / 2;

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.4);
    doc.rect(margin, margin, contentW, pageH - margin * 2);

    // Header
    let y = margin + 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(company?.companyName || company?.brandName || 'PropEdge Realty Advisors Pvt. Ltd.', margin + 4, y);
    y += 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    if (company?.tagline) {
      doc.text(company.tagline, margin + 4, y);
      y += 4;
    }

    const regLine = [
      company?.reraRegNo ? `RERA: ${company.reraRegNo}` : '',
      company?.gstin ? `GSTIN: ${company.gstin}` : '',
    ].filter(Boolean).join(' | ');
    if (regLine) {
      doc.text(regLine, margin + 4, y);
      y += 4;
    }

    if (company?.logoBase64 && company?.logoContentType) {
      try {
        const fmt = company.logoContentType.toLowerCase().includes('png') ? 'PNG' : 'JPEG';
        doc.addImage(`data:${company.logoContentType};base64,${company.logoBase64}`, fmt, pageW - margin - 38, margin + 3, 34, 15);
      } catch {}
    }

    y = Math.max(y + 2, margin + 22);
    doc.setLineWidth(0.25);
    doc.line(margin, y, margin + contentW, y);
    doc.line(margin, y + 7, margin + contentW, y + 7);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text('TOKEN / BOOKING RECEIPT', pageW / 2, y + 4.8, { align: 'center' });
    y += 7;

    // Two-column Buyer + Booking Meta
    const infoTop = y;
    const col1X = margin + 4;
    const col2X = margin + halfW + 4;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('RECEIVED FROM (BUYER)', col1X, infoTop + 4.5);
    doc.text('BOOKING & PROPERTY DETAILS', col2X, infoTop + 4.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(deal.buyerName || '—', col1X, infoTop + 9.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`Mobile: ${deal.buyerMobile || '—'}`, col1X, infoTop + 14);
    if (deal.buyerEmail) doc.text(`Email: ${deal.buyerEmail}`, col1X, infoTop + 18);
    if (deal.buyerAddress) {
      const addrLines = doc.splitTextToSize(deal.buyerAddress, halfW - 8) as string[];
      doc.text(addrLines, col1X, infoTop + 22);
    }

    let ry = infoTop + 9.5;
    doc.text(`Booking No: ${deal.dealNumber}`, col2X, ry); ry += 4.2;
    doc.text(`Receipt Date: ${this.fmtDate(deal.tokenPaidAt || new Date().toISOString())}`, col2X, ry); ry += 4.2;
    doc.text(`Payment Mode: ${deal.tokenPaymentMode || 'Bank Transfer'}`, col2X, ry); ry += 4.2;
    doc.text(`Stage: ${deal.status}`, col2X, ry); ry += 4.2;
    if (deal.property) {
      doc.text(`Property: ${deal.property.propertyCode} · ${deal.property.title}`, col2X, ry); ry += 4.2;
      doc.text(`Location: ${deal.property.locality}, ${deal.property.city}`, col2X, ry); ry += 4.2;
      if (deal.property.reraNumber) {
        doc.text(`Project RERA: ${deal.property.reraNumber}`, col2X, ry); ry += 4.2;
      }
    }

    const infoBottom = Math.max(infoTop + 34, ry + 3);
    doc.line(margin + halfW, infoTop, margin + halfW, infoBottom);
    doc.line(margin, infoBottom, margin + contentW, infoBottom);

    // Payment Table
    const rows = (deal.paymentMilestones?.length
      ? deal.paymentMilestones.map((m, i) => [
          String(i + 1),
          m.milestoneTitle,
          m.dueDate ? this.fmtDate(m.dueDate) : '—',
          `Rs. ${this.fmtMoney(m.amountDue)}`,
          `Rs. ${this.fmtMoney(m.amountPaid)}`,
          m.status,
        ])
      : [[
          '1',
          'Booking Token Amount',
          this.fmtDate(deal.tokenPaidAt || new Date().toISOString()),
          `Rs. ${this.fmtMoney(deal.tokenAmount)}`,
          `Rs. ${this.fmtMoney(deal.tokenAmount)}`,
          'Paid',
        ]]);

    autoTable(doc, {
      startY: infoBottom,
      margin: { left: margin, right: margin },
      tableWidth: contentW,
      theme: 'grid',
      head: [['#', 'MILESTONE / PARTICULARS', 'DUE DATE', 'DUE (Rs.)', 'PAID (Rs.)', 'STATUS']],
      body: rows,
      styles: { fontSize: 8, cellPadding: 2.2, lineWidth: 0.25, lineColor: [0, 0, 0], textColor: [0, 0, 0] },
      headStyles: { fillColor: [241, 245, 249], textColor: [0, 0, 0], fontStyle: 'bold' },
    });

    const tableEndY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? infoBottom + 30;
    let sumY = tableEndY + 6;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(`Total Agreed Property Value: Rs. ${this.fmtMoney(deal.agreedPrice)}`, margin + 4, sumY);
    sumY += 5;
    doc.text(`Token Amount Received: Rs. ${this.fmtMoney(deal.tokenAmount)}`, margin + 4, sumY);
    sumY += 5;
    doc.text(`Balance Payable: Rs. ${this.fmtMoney(Math.max(0, deal.agreedPrice - deal.tokenAmount))}`, margin + 4, sumY);
    sumY += 8;

    if (company?.bankName) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text('AGENCY BANK DETAILS:', margin + 4, sumY);
      sumY += 4;
      doc.setFont('helvetica', 'normal');
      doc.text(`${company.bankName} (${company.branchName}) | A/C: ${company.accountNumber} | IFSC: ${company.ifscCode}`, margin + 4, sumY);
      sumY += 7;
    }

    if (company?.terms?.length) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text('TERMS & CONDITIONS:', margin + 4, sumY);
      sumY += 4;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      company.terms.forEach((t, i) => {
        const lines = doc.splitTextToSize(`${i + 1}. ${t.title}: ${t.body}`, contentW - 8) as string[];
        doc.text(lines, margin + 4, sumY);
        sumY += lines.length * 3.5;
      });
    }

    // Signatory
    const sigY = pageH - margin - 20;
    doc.line(margin, sigY - 4, margin + contentW, sigY - 4);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.text(company?.jurisdiction || 'Subject to local jurisdiction.', margin + 4, sigY + 2);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(`For ${company?.companyName || 'PropEdge Realty Advisors'}`, pageW - margin - 4, sigY + 2, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.text(`Authorized Signatory (${company?.signatoryName || deal.dealOwnerName || 'Advisor'})`, pageW - margin - 4, sigY + 12, { align: 'right' });

    // Footer
    doc.setFontSize(7);
    doc.text(
      `${company?.address || ''} | ${company?.contactNumber || ''} | ${company?.email || ''}`,
      pageW / 2,
      pageH - margin - 3,
      { align: 'center' },
    );

    return doc;
  }

  private fmtMoney(n: number): string {
    return Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  private fmtDate(iso: string): string {
    try {
      return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(iso));
    } catch {
      return iso;
    }
  }
}
