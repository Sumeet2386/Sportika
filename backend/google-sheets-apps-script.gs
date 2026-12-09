/**
 * Paste this into Extensions -> Apps Script in your "Sportika - Users & Orders" Google Sheet,
 * then click Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone).
 * Copy the Web App URL and set it as GOOGLE_SHEETS_WEBHOOK_URL on your Cloudflare Worker:
 *   npx wrangler secret put GOOGLE_SHEETS_WEBHOOK_URL --name sportika
 */

function doPost(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var payload = JSON.parse(e.postData.contents);

  if (payload.type === 'user') {
    var sheet = ss.getSheetByName('Users');
    var data = sheet.getDataRange().getValues();
    var u = payload.data || {};
    var row = [
      u.id || '',
      u.name || '',
      u.email || '',
      u.phone || '',
      u.role || 'customer',
      u.email_verified ? 'Yes' : 'No',
      u.address || '',
      u.city || '',
      u.state || '',
      u.pincode || '',
      u.order_count || 0,
      u.total_spent || 0,
      u.created_at || new Date().toISOString()
    ];

    // Upsert by Email (column 3) or User ID (column 1)
    var updated = false;
    for (var i = 1; i < data.length; i++) {
      if ((u.id && data[i][0] === u.id) || (u.email && data[i][2] === u.email)) {
        sheet.getRange(i + 1, 1, 1, row.length).setValues([row]);
        updated = true;
        break;
      }
    }
    if (!updated) {
      sheet.appendRow(row);
    }
  } else if (payload.type === 'order') {
    var orderSheet = ss.getSheetByName('Orders');
    var o = payload.data || {};
    orderSheet.appendRow([
      o.order_number || '',
      o.user_id || '',
      o.customer_name || '',
      o.customer_email || '',
      o.items_summary || '',
      o.subtotal || 0,
      o.discount || 0,
      o.shipping || 0,
      o.tax || 0,
      o.total || 0,
      o.created_at || new Date().toISOString()
    ]);
  }

  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}

