/**
 * Google Apps Script for Job Application Tracker Chrome Extension
 * Supports both POST and GET requests for bulletproof Google Sheet row insertion!
 */

function doPost(e) {
  return handleJobLog(e);
}

function doGet(e) {
  if (e && e.parameter && (e.parameter.data || e.parameter.companyName)) {
    return handleJobLog(e);
  }
  return ContentService.createTextOutput("Job Application Tracker Webhook is live and active!")
    .setMimeType(ContentService.MimeType.TEXT);
}

function handleJobLog(e) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    
    // Set up Header Row if sheet is blank
    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        "Date Applied",
        "Company Name",
        "Job Role",
        "Dashboard Link",
        "Status",
        "Location",
        "Notes"
      ]);
      
      // Style Header Row
      var headerRange = sheet.getRange(1, 1, 1, 7);
      headerRange.setFontWeight("bold");
      headerRange.setBackground("#2563eb");
      headerRange.setFontColor("#ffffff");
      sheet.setFrozenRows(1);
    }

    var data = {};
    
    // Try parsing POST JSON payload
    if (e && e.postData && e.postData.contents) {
      try {
        data = JSON.parse(e.postData.contents);
      } catch (err) {
        // Fallback
      }
    }
    
    // Try parsing GET query parameter fallback
    if (!data.companyName && e && e.parameter) {
      if (e.parameter.data) {
        try {
          data = JSON.parse(decodeURIComponent(e.parameter.data));
        } catch (err) {}
      } else if (e.parameter.companyName) {
        data = e.parameter;
      }
    }
    
    var dateStr = data.dateApplied ? new Date(data.dateApplied).toLocaleString() : new Date().toLocaleString();
    
    sheet.appendRow([
      dateStr,
      data.companyName || 'N/A',
      data.jobRole || 'N/A',
      data.dashboardLink || '',
      data.status || 'Applied',
      data.location || '',
      data.notes || ''
    ]);
    
    return ContentService.createTextOutput(JSON.stringify({
      status: "success",
      message: "Job logged successfully to sheet"
    })).setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: error.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}
