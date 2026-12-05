import type { CreditInstallment, CreditPlan } from '../types/credit';

export interface PrintCreditTicketParams {
  plan: CreditPlan;
  installment: CreditInstallment;
  paidAmount: number;
  paidAt: string;
  collectionMethod: string;
  transactionRef?: string | null;
  collectorName?: string | null;
  remainingBalance: number;
  remainingInstallmentsCount: number;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoneyARS(amount: number): string {
  return `$${amount.toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatCollectionMethodLabel(method: string): string {
  const normalized = (method || '').toUpperCase();
  if (normalized === 'EFECTIVO') return 'Efectivo';
  if (normalized === 'TRANSFERENCIA') return 'Transferencia Bancaria';
  if (normalized === 'MP') return 'Mercado Pago';
  return method || 'Otro';
}

export function printCreditReceiptTicket(params: PrintCreditTicketParams): void {
  const {
    plan,
    installment,
    paidAmount,
    paidAt,
    collectionMethod,
    transactionRef,
    collectorName,
    remainingBalance,
    remainingInstallmentsCount,
  } = params;

  const paidDateObj = new Date(paidAt);
  const formattedPaidDate = Number.isNaN(paidDateObj.getTime())
    ? new Date().toLocaleString('es-AR')
    : paidDateObj.toLocaleString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

  const dueDateObj = new Date(installment.due_date);
  const formattedDueDate = Number.isNaN(dueDateObj.getTime())
    ? installment.due_date
    : dueDateObj.toLocaleDateString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });

  const customerName = escapeHtml(plan.customer?.name || 'Cliente');
  const customerDni = plan.customer?.dni ? escapeHtml(plan.customer.dni) : null;
  const orderNumber = escapeHtml(plan.order_number || plan.order_id.slice(0, 8).toUpperCase());
  const methodLabel = escapeHtml(formatCollectionMethodLabel(collectionMethod));
  const refLabel = transactionRef ? escapeHtml(transactionRef) : null;
  const collectorLabel = collectorName ? escapeHtml(collectorName) : null;

  const itemsSummaryHtml = (plan.items || [])
    .slice(0, 4)
    .map(
      (it) =>
        `<div class="item-line">${it.quantity}x ${escapeHtml(it.name)}</div>`
    )
    .join('');

  const ticketHtml = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Ticket Cuota #${installment.installment_number} - #ORD-${orderNumber}</title>
  <style>
    @page {
      size: 57mm auto;
      margin: 0;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    html, body {
      width: 57mm;
      background: #ffffff;
      color: #000000;
      font-family: "Courier New", Courier, "Lucida Console", monospace;
      font-size: 10px;
      line-height: 1.28;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .ticket {
      width: 48mm;
      margin: 0 auto;
      padding: 3mm 0 6mm 0;
    }

    .center {
      text-align: center;
    }

    .right {
      text-align: right;
    }

    .bold {
      font-weight: 700;
    }

    .brand {
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.5px;
      text-transform: uppercase;
    }

    .subtitle {
      font-size: 9px;
      margin-top: 1px;
      text-transform: uppercase;
    }

    .sep-solid {
      border-top: 1px solid #000000;
      margin: 4px 0;
    }

    .sep-dashed {
      border-top: 1px dashed #000000;
      margin: 4px 0;
    }

    .row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 4px;
      margin: 2px 0;
    }

    .row span:first-child {
      flex-shrink: 0;
    }

    .row span:last-child {
      text-align: right;
      word-break: break-word;
    }

    .block {
      margin: 3px 0;
      word-break: break-word;
    }

    .label {
      font-size: 8.5px;
      text-transform: uppercase;
      font-weight: 700;
    }

    .amount-box {
      border: 1px solid #000000;
      padding: 4px 5px;
      margin: 5px 0;
      text-align: center;
    }

    .amount-box .title {
      font-size: 9px;
      font-weight: 700;
      text-transform: uppercase;
    }

    .amount-box .value {
      font-size: 14px;
      font-weight: 700;
      margin-top: 2px;
    }

    .item-line {
      font-size: 8.5px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .sign-area {
      margin-top: 14px;
      text-align: center;
    }

    .sign-line {
      border-top: 1px dashed #000000;
      width: 85%;
      margin: 0 auto 2px auto;
    }

    .footer {
      margin-top: 6px;
      text-align: center;
      font-size: 8.5px;
    }
  </style>
</head>
<body>
  <div class="ticket">
    <div class="center">
      <div class="brand">LEGADO HOGAR</div>
      <div class="subtitle">Recibo de Cuota - Crédito Casa</div>
    </div>

    <div class="sep-solid"></div>

    <div class="row">
      <span class="bold">Fecha:</span>
      <span>${escapeHtml(formattedPaidDate)}</span>
    </div>
    <div class="row">
      <span class="bold">Operación:</span>
      <span>#ORD-${orderNumber}</span>
    </div>

    <div class="sep-dashed"></div>

    <div class="block">
      <div class="label">Cliente</div>
      <div class="bold">${customerName}</div>
      ${customerDni ? `<div>DNI: ${customerDni}</div>` : ''}
    </div>

    ${
      itemsSummaryHtml
        ? `<div class="block">
            <div class="label">Detalle</div>
            ${itemsSummaryHtml}
          </div>`
        : ''
    }

    <div class="sep-dashed"></div>

    <div class="row">
      <span class="bold">Cuota Abonada:</span>
      <span class="bold">${installment.installment_number} de ${plan.installments_count}</span>
    </div>
    <div class="row">
      <span>Vencimiento:</span>
      <span>${escapeHtml(formattedDueDate)}</span>
    </div>
    <div class="row">
      <span>Medio Pago:</span>
      <span>${methodLabel}</span>
    </div>
    ${
      refLabel
        ? `<div class="row">
            <span>Comprobante:</span>
            <span>${refLabel}</span>
          </div>`
        : ''
    }
    ${
      collectorLabel
        ? `<div class="row">
            <span>Cobrador:</span>
            <span>${collectorLabel}</span>
          </div>`
        : ''
    }

    <div class="amount-box">
      <div class="title">Importe Abonado</div>
      <div class="value">${escapeHtml(formatMoneyARS(paidAmount))}</div>
    </div>

    <div class="sep-dashed"></div>

    <div class="row">
      <span>Cuotas restantes:</span>
      <span class="bold">${remainingInstallmentsCount}</span>
    </div>
    <div class="row">
      <span>Saldo pendiente:</span>
      <span class="bold">${escapeHtml(formatMoneyARS(Math.max(0, remainingBalance)))}</span>
    </div>

    <div class="sign-area">
      <div class="sign-line"></div>
      <div style="font-size: 8px;">Firma / Aclaración</div>
    </div>

    <div class="sep-solid"></div>

    <div class="footer">
      Comprobante interno de cobranza.<br />
      Conserve este ticket como constancia.<br />
      ¡Gracias por su pago!
    </div>
  </div>
</body>
</html>`;

  const existingIframe = document.getElementById('thermal-ticket-print-frame');
  if (existingIframe) {
    existingIframe.remove();
  }

  const iframe = document.createElement('iframe');
  iframe.id = 'thermal-ticket-print-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';

  document.body.appendChild(iframe);

  const frameDoc = iframe.contentWindow?.document;
  if (!frameDoc || !iframe.contentWindow) {
    iframe.remove();
    return;
  }

  frameDoc.open();
  frameDoc.write(ticketHtml);
  frameDoc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        iframe.remove();
      }, 1500);
    }
  }, 150);
}