document.addEventListener('DOMContentLoaded', () => {
  // DOM Elements - Timer
  const timerDisplay = document.getElementById('timerDisplay');
  const toggleTimerBtn = document.getElementById('toggleTimerBtn');
  const resetTimerBtn = document.getElementById('resetTimerBtn');
  const timerIcon = document.getElementById('timerIcon');

  // DOM Elements - Metrics
  const todayCountEl = document.getElementById('todayCount');
  const totalCountEl = document.getElementById('totalCount');
  const sheetStatusBadge = document.getElementById('sheetStatusBadge');
  const historyBadge = document.getElementById('historyBadge');

  // DOM Elements - Tabs
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabContents = document.querySelectorAll('.tab-content');

  // DOM Elements - Form
  const jobForm = document.getElementById('jobForm');
  const companyNameInput = document.getElementById('companyName');
  const jobRoleInput = document.getElementById('jobRole');
  const dashboardLinkInput = document.getElementById('dashboardLink');
  const jobStatusInput = document.getElementById('jobStatus');
  const jobLocationInput = document.getElementById('jobLocation');
  const jobNotesInput = document.getElementById('jobNotes');
  const autoFillBtn = document.getElementById('autoFillBtn');

  // DOM Elements - History & Settings
  const historyList = document.getElementById('historyList');
  const searchHistory = document.getElementById('searchHistory');
  const exportCsvBtn = document.getElementById('exportCsvBtn');
  const webhookUrlInput = document.getElementById('webhookUrl');
  const autoSubmitToggle = document.getElementById('autoSubmitToggle');
  const saveSettingsBtn = document.getElementById('saveSettingsBtn');
  const testConnectionBtn = document.getElementById('testConnectionBtn');
  const syncAllBtn = document.getElementById('syncAllBtn');
  const copyAppsScriptBtn = document.getElementById('copyAppsScriptBtn');
  const toast = document.getElementById('toast');

  let timerInterval = null;
  let currentApplications = [];

  // Init Extension State
  init();

  function init() {
    setupTabSwitching();
    startTimerInterval();
    loadDashboardData();
    autoFillFromActiveTab();
    setupEventListeners();
  }

  // --- TAB SWITCHING ---
  function setupTabSwitching() {
    tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        tabBtns.forEach(b => b.classList.remove('active'));
        tabContents.forEach(c => c.classList.remove('active'));
        
        btn.classList.add('active');
        const targetTab = btn.getAttribute('data-tab');
        document.getElementById(targetTab).classList.add('active');
      });
    });
  }

  // --- TIMER LOGIC ---
  function startTimerInterval() {
    updateTimerUI();
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(updateTimerUI, 1000);
  }

  function updateTimerUI() {
    chrome.storage.local.get(['timerState'], (res) => {
      const state = res.timerState || { isRunning: false, startTime: null, elapsedSeconds: 0 };
      let totalSeconds = state.elapsedSeconds || 0;

      if (state.isRunning && state.startTime) {
        totalSeconds += Math.floor((Date.now() - state.startTime) / 1000);
        toggleTimerBtn.classList.remove('btn-start');
        toggleTimerBtn.classList.add('btn-pause');
        timerIcon.innerHTML = '<rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect>';
      } else {
        toggleTimerBtn.classList.remove('btn-pause');
        toggleTimerBtn.classList.add('btn-start');
        timerIcon.innerHTML = '<polygon points="5 3 19 12 5 21 5 3"></polygon>';
      }

      timerDisplay.textContent = formatSeconds(totalSeconds);
    });
  }

  function formatSeconds(secs) {
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const s = secs % 60;

    const pad = (num) => String(num).padStart(2, '0');
    if (hrs > 0) {
      return `${pad(hrs)}:${pad(mins)}:${pad(s)}`;
    }
    return `${pad(mins)}:${pad(s)}`;
  }

  toggleTimerBtn.addEventListener('click', () => {
    chrome.storage.local.get(['timerState'], (res) => {
      const state = res.timerState || { isRunning: false };
      const action = state.isRunning ? 'PAUSE_TIMER' : 'START_TIMER';
      chrome.runtime.sendMessage({ type: action }, () => {
        updateTimerUI();
      });
    });
  });

  resetTimerBtn.addEventListener('click', () => {
    if (confirm('Reset session timer?')) {
      chrome.runtime.sendMessage({ type: 'RESET_TIMER' }, () => {
        updateTimerUI();
        showToast('Timer reset');
      });
    }
  });

  // --- DATA LOADING & METRICS ---
  function loadDashboardData() {
    chrome.storage.local.get(['applications', 'stats', 'webhookUrl', 'autoSubmitEnabled'], (res) => {
      currentApplications = res.applications || [];
      const stats = res.stats || { totalApplied: 0, todayApplied: 0 };
      const webhookUrl = res.webhookUrl || '';
      
      if (res.autoSubmitEnabled !== undefined) {
        autoSubmitToggle.checked = res.autoSubmitEnabled;
      } else {
        autoSubmitToggle.checked = true;
      }

      const todayStr = new Date().toISOString().split('T')[0];
      const todayCount = currentApplications.filter(a => a.dateApplied && a.dateApplied.startsWith(todayStr)).length;

      todayCountEl.textContent = todayCount;
      totalCountEl.textContent = currentApplications.length;
      historyBadge.textContent = currentApplications.length;

      if (webhookUrl) {
        sheetStatusBadge.textContent = 'Connected';
        sheetStatusBadge.style.color = '#10b981';
        webhookUrlInput.value = webhookUrl;
      } else {
        sheetStatusBadge.textContent = 'Disconnected';
        sheetStatusBadge.style.color = '#ef4444';
      }

      renderHistoryList(currentApplications);
    });
  }

  // --- AUTO FILL TAB ---
  function autoFillFromActiveTab() {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs || !tabs[0]) return;
      const tab = tabs[0];
      
      if (tab.url && !dashboardLinkInput.value) {
        dashboardLinkInput.value = tab.url;
      }

      chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_JOB_DETAILS' }, (response) => {
        if (chrome.runtime.lastError || !response || !response.details) {
          if (tab.title) {
            if (!companyNameInput.value) companyNameInput.value = parseCompanyFromTitle(tab.title);
            if (!jobRoleInput.value) jobRoleInput.value = parseRoleFromTitle(tab.title);
          }
          return;
        }

        const details = response.details;
        if (details.company && !companyNameInput.value) companyNameInput.value = details.company;
        if (details.role && !jobRoleInput.value) jobRoleInput.value = details.role;
        if (details.dashboardLink) dashboardLinkInput.value = details.dashboardLink;
      });
    });
  }

  function parseCompanyFromTitle(title) {
    if (title.includes(' at ')) return title.split(' at ')[1].split(' ')[0].trim();
    if (title.includes('-')) return title.split('-')[1].trim();
    return '';
  }

  function parseRoleFromTitle(title) {
    if (title.includes(' at ')) return title.split(' at ')[0].trim();
    if (title.includes('-')) return title.split('-')[0].trim();
    return title;
  }

  autoFillBtn.addEventListener('click', () => {
    companyNameInput.value = '';
    jobRoleInput.value = '';
    dashboardLinkInput.value = '';
    autoFillFromActiveTab();
    showToast('Auto-detected tab info');
  });

  // --- JOB FORM SUBMISSION ---
  jobForm.addEventListener('submit', (e) => {
    e.preventDefault();

    const company = companyNameInput.value.trim();
    const role = jobRoleInput.value.trim();
    const link = dashboardLinkInput.value.trim();
    const status = jobStatusInput.value;
    const location = jobLocationInput.value.trim();
    const notes = jobNotesInput.value.trim();

    if (!company || !role || !link) {
      showToast('Please fill required fields (*)');
      return;
    }

    const payload = {
      companyName: company,
      jobRole: role,
      dashboardLink: link,
      status: status,
      location: location,
      notes: notes,
      dateApplied: new Date().toISOString()
    };

    chrome.runtime.sendMessage({ type: 'ADD_APPLICATION', payload: payload }, (response) => {
      if (response && response.success) {
        showToast('Application logged & synced!');
        companyNameInput.value = '';
        jobRoleInput.value = '';
        dashboardLinkInput.value = '';
        jobNotesInput.value = '';
        jobLocationInput.value = '';

        loadDashboardData();
      } else {
        showToast('Error saving job application');
      }
    });
  });

  // --- HISTORY LIST & RENDER ---
  function renderHistoryList(apps) {
    const filterText = searchHistory.value.toLowerCase().trim();
    const filtered = apps.filter(app => {
      const text = `${app.companyName} ${app.jobRole} ${app.status}`.toLowerCase();
      return text.includes(filterText);
    });

    if (filtered.length === 0) {
      historyList.innerHTML = '<div class="empty-state">No matching job applications found.</div>';
      return;
    }

    historyList.innerHTML = filtered.map(app => {
      const dateStr = new Date(app.dateApplied).toLocaleDateString(undefined, {
        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
      });

      const syncBadge = app.syncedToSheet
        ? '<span class="badge badge-synced">Synced</span>'
        : `<button class="btn btn-sm btn-outline btn-sync-single" data-id="${app.id}">Sync to Sheet</button>`;

      return `
        <div class="job-item" data-id="${app.id}">
          <div class="job-item-header">
            <div>
              <div class="job-role">${escapeHtml(app.jobRole)}</div>
              <div class="job-company">${escapeHtml(app.companyName)}</div>
            </div>
            <button class="btn-delete" title="Delete record" data-id="${app.id}">
              <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
              </svg>
            </button>
          </div>
          <div style="margin-top: 4px;">
            <a href="${escapeHtml(app.dashboardLink)}" target="_blank" class="job-link-btn">🔗 Dashboard Link</a>
          </div>
          <div class="job-meta">
            <span>📅 ${dateStr} • <strong>${escapeHtml(app.status)}</strong></span>
            ${syncBadge}
          </div>
        </div>
      `;
    }).join('');

    // Attach delete handlers
    document.querySelectorAll('.btn-delete').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.getAttribute('data-id');
        if (confirm('Delete this application record?')) {
          chrome.runtime.sendMessage({ type: 'DELETE_APPLICATION', id: id }, () => {
            showToast('Application deleted');
            loadDashboardData();
          });
        }
      });
    });

    // Attach single item sync handlers
    document.querySelectorAll('.btn-sync-single').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.getAttribute('data-id');
        const webhookUrl = webhookUrlInput.value.trim();
        e.currentTarget.disabled = true;
        e.currentTarget.textContent = 'Syncing...';

        chrome.runtime.sendMessage({ type: 'SYNC_SINGLE_APPLICATION', id: id, webhookUrl: webhookUrl }, (res) => {
          if (res && res.success) {
            showToast('Synced job to Google Sheet!');
            loadDashboardData();
          } else {
            showToast(res ? res.error : 'Sync failed');
            e.currentTarget.disabled = false;
            e.currentTarget.textContent = 'Sync to Sheet';
          }
        });
      });
    });
  }

  searchHistory.addEventListener('input', () => {
    renderHistoryList(currentApplications);
  });

  // --- CSV EXPORT ---
  exportCsvBtn.addEventListener('click', () => {
    if (currentApplications.length === 0) {
      showToast('No data to export');
      return;
    }

    const headers = ['Date Applied', 'Company Name', 'Job Role', 'Dashboard Link', 'Status', 'Location', 'Notes'];
    const csvRows = [headers.join(',')];

    currentApplications.forEach(app => {
      const row = [
        `"${app.dateApplied || ''}"`,
        `"${(app.companyName || '').replace(/"/g, '""')}"`,
        `"${(app.jobRole || '').replace(/"/g, '""')}"`,
        `"${(app.dashboardLink || '').replace(/"/g, '""')}"`,
        `"${(app.status || '').replace(/"/g, '""')}"`,
        `"${(app.location || '').replace(/"/g, '""')}"`,
        `"${(app.notes || '').replace(/"/g, '""')}"`
      ];
      csvRows.push(row.join(','));
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + csvRows.join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `job_applications_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast('Exported CSV!');
  });

  // --- SETTINGS LOGIC ---
  saveSettingsBtn.addEventListener('click', () => {
    const url = webhookUrlInput.value.trim();
    const autoSubmit = autoSubmitToggle.checked;
    chrome.storage.local.set({ webhookUrl: url, autoSubmitEnabled: autoSubmit }, () => {
      showToast('Settings saved!');
      loadDashboardData();
    });
  });

  testConnectionBtn.addEventListener('click', () => {
    const url = webhookUrlInput.value.trim();
    if (!url) {
      showToast('Please enter a Webhook URL first');
      return;
    }
    testConnectionBtn.disabled = true;
    testConnectionBtn.textContent = 'Testing...';

    chrome.runtime.sendMessage({ type: 'TEST_SHEET_CONNECTION', webhookUrl: url }, (res) => {
      testConnectionBtn.disabled = false;
      testConnectionBtn.textContent = 'Test Connection';
      if (res && res.success) {
        showToast('Success! Test row sent to Google Sheet!');
      } else {
        showToast(res ? res.error : 'Connection test failed');
      }
    });
  });

  syncAllBtn.addEventListener('click', () => {
    const url = webhookUrlInput.value.trim();
    syncAllBtn.disabled = true;
    syncAllBtn.textContent = 'Syncing...';
    chrome.runtime.sendMessage({ type: 'SYNC_ALL_SHEETS', webhookUrl: url, force: true }, (res) => {
      syncAllBtn.disabled = false;
      syncAllBtn.textContent = 'Sync Unsent Jobs';
      if (res && res.success) {
        showToast(`Synced ${res.syncedCount} application(s)!`);
        loadDashboardData();
      } else {
        showToast(res ? res.error : 'Sync failed');
      }
    });
  });

  copyAppsScriptBtn.addEventListener('click', () => {
    const scriptCode = getAppsScriptSnippet();
    navigator.clipboard.writeText(scriptCode).then(() => {
      showToast('Google Apps Script copied to clipboard!');
    }).catch(() => {
      showToast('Failed to copy. See template file in folder.');
    });
  });

  // Helper Toast
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.remove('hidden');
    setTimeout(() => {
      toast.classList.add('hidden');
    }, 2500);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }

  function setupEventListeners() {
    // Additional listeners if needed
  }
});

function getAppsScriptSnippet() {
  return `function doPost(e) {
  return handleJobLog(e);
}

function doGet(e) {
  if (e && e.parameter && (e.parameter.data || e.parameter.companyName)) {
    return handleJobLog(e);
  }
  return ContentService.createTextOutput("Job Application Tracker Webhook is live and active!");
}

function handleJobLog(e) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(["Date Applied", "Company Name", "Job Role", "Dashboard Link", "Status", "Location", "Notes"]);
      sheet.getRange(1, 1, 1, 7).setFontWeight("bold").setBackground("#2563eb").setFontColor("#ffffff");
      sheet.setFrozenRows(1);
    }
    var data = {};
    if (e && e.postData && e.postData.contents) {
      try { data = JSON.parse(e.postData.contents); } catch(err) {}
    }
    if (!data.companyName && e && e.parameter) {
      if (e.parameter.data) {
        try { data = JSON.parse(decodeURIComponent(e.parameter.data)); } catch(err) {}
      } else if (e.parameter.companyName) {
        data = e.parameter;
      }
    }
    var dateStr = data.dateApplied ? new Date(data.dateApplied).toLocaleString() : new Date().toLocaleString();
    sheet.appendRow([dateStr, data.companyName || '', data.jobRole || '', data.dashboardLink || '', data.status || 'Applied', data.location || '', data.notes || '']);
    return ContentService.createTextOutput(JSON.stringify({ status: "success" })).setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({ status: "error", message: error.toString() })).setMimeType(ContentService.MimeType.JSON);
  }
}`;
}
