export function formatMoney(cents: number, currency: 'USD' | 'INR' = 'USD'): string {
  const value = cents / 100;
  if (currency === 'INR') {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(value * 84);
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatDate(input: string | Date): string {
  return new Date(input).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export const ORDER_STATUS_LABEL: Record<string, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  processing: 'Processing',
  shipped: 'Shipped',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  returned: 'Returned',
  refunded: 'Refunded',
};

export const ORDER_FLOW_STEPS = [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'out_for_delivery',
  'delivered',
];

export function printInvoice(order: {
  orderNumber: string;
  createdAt: string;
  customerName: string;
  customerEmail: string;
  paymentMethod: string;
  paymentStatus: string;
  status: string;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  shippingAddressJson: {
    fullName: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  items?: Array<{
    productName: string;
    variantLabel: string;
    quantity: number;
    unitPriceCents: number;
    totalCents: number;
  }>;
}) {
  const esc = (s: string) =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rows = (order.items || [])
    .map(
      (item) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #e4e4e7;">${esc(item.productName)} <span style="color:#71717a;">(${esc(item.variantLabel)})</span></td>
        <td style="padding:10px 0;border-bottom:1px solid #e4e4e7;text-align:right;">${item.quantity}</td>
        <td style="padding:10px 0;border-bottom:1px solid #e4e4e7;text-align:right;">${formatMoney(item.unitPriceCents)}</td>
        <td style="padding:10px 0;border-bottom:1px solid #e4e4e7;text-align:right;">${formatMoney(item.totalCents)}</td>
      </tr>`,
    )
    .join('');

  const html = `<!doctype html>
  <html><head><meta charset="utf-8"><title>Invoice ${esc(order.orderNumber)}</title></head>
  <body style="font-family:system-ui,-apple-system,sans-serif;max-width:720px;margin:40px auto;color:#111;padding:0 24px;">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #111;padding-bottom:20px;">
      <div>
        <h1 style="margin:0;letter-spacing:0.08em;font-size:24px;">KOVA</h1>
        <p style="margin:6px 0 0;color:#52525b;font-size:13px;">Precision Audio · Footwear · Timepieces · Carry · Lighting</p>
      </div>
      <div style="text-align:right;font-size:13px;">
        <div style="font-weight:600;font-size:16px;">Invoice ${esc(order.orderNumber)}</div>
        <div style="color:#52525b;margin-top:4px;">Issued ${formatDate(order.createdAt)}</div>
        <div style="color:#52525b;">Payment: ${esc(order.paymentMethod.toUpperCase())} (${esc(order.paymentStatus)})</div>
      </div>
    </div>
    <div style="margin:24px 0;font-size:13px;line-height:1.6;">
      <div style="font-weight:600;margin-bottom:4px;">Billed & Shipped To</div>
      <div>${esc(order.shippingAddressJson.fullName)}</div>
      <div>${esc(order.shippingAddressJson.line1)}${order.shippingAddressJson.line2 ? ', ' + esc(order.shippingAddressJson.line2) : ''}</div>
      <div>${esc(order.shippingAddressJson.city)}, ${esc(order.shippingAddressJson.state)} ${esc(order.shippingAddressJson.postalCode)}, ${esc(order.shippingAddressJson.country)}</div>
      <div>${esc(order.customerEmail)}</div>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:20px;">
      <thead>
        <tr style="text-align:left;border-bottom:1px solid #111;">
          <th style="padding:8px 0;">Item</th>
          <th style="padding:8px 0;text-align:right;">Qty</th>
          <th style="padding:8px 0;text-align:right;">Price</th>
          <th style="padding:8px 0;text-align:right;">Total</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <div style="margin-top:24px;margin-left:auto;max-width:280px;font-size:13px;">
      <div style="display:flex;justify-content:space-between;padding:4px 0;"><span>Subtotal</span><span>${formatMoney(order.subtotalCents)}</span></div>
      ${order.discountCents > 0 ? `<div style="display:flex;justify-content:space-between;padding:4px 0;color:#15803d;"><span>Discount</span><span>-${formatMoney(order.discountCents)}</span></div>` : ''}
      <div style="display:flex;justify-content:space-between;padding:4px 0;"><span>Shipping</span><span>${order.shippingCents === 0 ? 'Free' : formatMoney(order.shippingCents)}</span></div>
      <div style="display:flex;justify-content:space-between;padding:4px 0;"><span>Tax (8%)</span><span>${formatMoney(order.taxCents)}</span></div>
      <div style="display:flex;justify-content:space-between;padding:10px 0;margin-top:6px;border-top:2px solid #111;font-weight:700;font-size:16px;"><span>Total</span><span>${formatMoney(order.totalCents)}</span></div>
    </div>
  </body></html>`;

  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.src = url;
  iframe.onload = () => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      document.body.removeChild(iframe);
      URL.revokeObjectURL(url);
    }, 1000);
  };
  document.body.appendChild(iframe);
}
