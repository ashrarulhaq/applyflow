// Background Service Worker for Job Tracker Extension

// Ensure initial state in chrome.storage.local
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(['applications', 'timerState', 'webhookUrl', 'stats'], (result) => {
    if (!result.applications) {
      chrome.storage.local.set({ applications: [] });
    }
    if (!result.timerState) {
      chrome.storage.local.set({
        timerState: {
          isRunning: false,
          startTime: null,
          elapsedSeconds: 0
        }
      });
    }
    if (!result.stats) {
      chrome.storage.local.set({
        stats: {
          totalApplied: 0,
          todayApplied: 0,
          lastAppliedDate: new Date().toISOString().split('T')[0]
        }
      });
    }
  });

  updateBadge();
});

// Update Badge with current application count for today
async function updateBadge() {
  const data = await chrome.storage.local.get(['stats', 'applications']);
  const apps = data.applications || [];
  const today = new Date().toISOString().split('T')[0];
  
  const todayCount = apps.filter(app => {
    if (!app.dateApplied) return false;
    return app.dateApplied.startsWith(today);
  }).length;

  chrome.action.setBadgeText({ text: todayCount > 0 ? String(todayCount) : '' });
  chrome.action.setBadgeBackgroundColor({ color: '#2563EB' });
}

// Alarm listener to keep timer badge or sync updated periodically if needed
chrome.alarms.create('timerBadgeUpdate', { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'timerBadgeUpdate') {
    updateBadge();
  }
});

// Ultra-fast Non-blocking send to Google Sheets
async function sendToGoogleSheet(webhookUrl, applicationData) {
  if (!webhookUrl || !webhookUrl.trim()) {
    return { success: false, error: 'No Webhook URL configured' };
  }

  const cleanUrl = webhookUrl.trim();
  const encodedData = encodeURIComponent(JSON.stringify(applicationData));
  const syncUrl = cleanUrl.includes('?') 
    ? `${cleanUrl}&data=${encodedData}` 
    : `${cleanUrl}?data=${encodedData}`;

  // Fire GET ping immediately (fastest way to reach Google Apps Script)
  fetch(syncUrl, { method: 'GET', mode: 'no-cors' }).catch(err => {
    console.warn('GET ping attempt error:', err);
  });

  // Also fire POST in background for robust payload fallback
  fetch(cleanUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(applicationData),
    redirect: 'follow'
  }).catch(err => {
    console.warn('POST attempt error:', err);
  });

  return { success: true };
}

// Message Listener
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'START_TIMER') {
    chrome.storage.local.get(['timerState'], (res) => {
      const state = res.timerState || { isRunning: false, startTime: null, elapsedSeconds: 0 };
      if (!state.isRunning) {
        state.isRunning = true;
        state.startTime = Date.now();
        chrome.storage.local.set({ timerState: state }, () => {
          sendResponse({ success: true, timerState: state });
        });
      } else {
        sendResponse({ success: true, timerState: state });
      }
    });
    return true; // Async response
  }

  if (message.type === 'PAUSE_TIMER') {
    chrome.storage.local.get(['timerState'], (res) => {
      const state = res.timerState || { isRunning: false, startTime: null, elapsedSeconds: 0 };
      if (state.isRunning) {
        const sessionDiff = Math.floor((Date.now() - state.startTime) / 1000);
        state.elapsedSeconds += sessionDiff;
        state.isRunning = false;
        state.startTime = null;
        chrome.storage.local.set({ timerState: state }, () => {
          sendResponse({ success: true, timerState: state });
        });
      } else {
        sendResponse({ success: true, timerState: state });
      }
    });
    return true;
  }

  if (message.type === 'RESET_TIMER') {
    const newState = {
      isRunning: false,
      startTime: null,
      elapsedSeconds: 0
    };
    chrome.storage.local.set({ timerState: newState }, () => {
      sendResponse({ success: true, timerState: newState });
    });
    return true;
  }

  if (message.type === 'ADD_APPLICATION') {
    const newApp = message.payload;
    newApp.id = newApp.id || 'app_' + Date.now();
    newApp.dateApplied = newApp.dateApplied || new Date().toISOString();
    newApp.status = newApp.status || 'Applied';
    newApp.syncedToSheet = false;

    chrome.storage.local.get(['applications', 'webhookUrl', 'stats'], async (res) => {
      const apps = res.applications || [];
      const webhookUrl = res.webhookUrl || '';

      if (webhookUrl) {
        newApp.syncedToSheet = true;
        // Background async fire - don't block UI!
        sendToGoogleSheet(webhookUrl, newApp);
      }

      apps.unshift(newApp);

      const today = new Date().toISOString().split('T')[0];
      const todayAppliedCount = apps.filter(app => app.dateApplied && app.dateApplied.startsWith(today)).length;

      const updatedStats = {
        totalApplied: apps.length,
        todayApplied: todayAppliedCount,
        lastAppliedDate: today
      };

      await chrome.storage.local.set({
        applications: apps,
        stats: updatedStats
      });

      updateBadge();
      // Responds INSTANTLY to UI!
      sendResponse({ success: true, application: newApp, stats: updatedStats });
    });
    return true;
  }

  if (message.type === 'SYNC_ALL_SHEETS') {
    chrome.storage.local.get(['applications', 'webhookUrl'], async (res) => {
      const webhookUrl = message.webhookUrl || res.webhookUrl;
      const apps = res.applications || [];
      if (!webhookUrl) {
        sendResponse({ success: false, error: 'No Webhook URL configured in Settings.' });
        return;
      }

      let syncCount = 0;
      for (let app of apps) {
        if (!app.syncedToSheet || message.force) {
          app.syncedToSheet = true;
          sendToGoogleSheet(webhookUrl, app);
          syncCount++;
        }
      }

      await chrome.storage.local.set({ applications: apps, webhookUrl: webhookUrl });
      sendResponse({ success: true, syncedCount: syncCount });
    });
    return true;
  }

  if (message.type === 'SYNC_SINGLE_APPLICATION') {
    const idToSync = message.id;
    chrome.storage.local.get(['applications', 'webhookUrl'], async (res) => {
      const webhookUrl = message.webhookUrl || res.webhookUrl;
      const apps = res.applications || [];
      if (!webhookUrl) {
        sendResponse({ success: false, error: 'No Webhook URL configured in Settings.' });
        return;
      }

      const targetApp = apps.find(a => a.id === idToSync);
      if (!targetApp) {
        sendResponse({ success: false, error: 'Application not found' });
        return;
      }

      targetApp.syncedToSheet = true;
      sendToGoogleSheet(webhookUrl, targetApp);
      await chrome.storage.local.set({ applications: apps });
      sendResponse({ success: true, application: targetApp });
    });
    return true;
  }

  if (message.type === 'TEST_SHEET_CONNECTION') {
    const webhookUrl = message.webhookUrl;
    const testPayload = {
      companyName: 'Test Company',
      jobRole: 'Test Role',
      dashboardLink: 'https://example.com/test',
      status: 'Test Connection',
      location: 'Remote',
      notes: 'Connection test entry',
      dateApplied: new Date().toISOString()
    };
    sendToGoogleSheet(webhookUrl, testPayload).then(res => {
      sendResponse(res);
    });
    return true;
  }

  if (message.type === 'DELETE_APPLICATION') {
    const idToDelete = message.id;
    chrome.storage.local.get(['applications'], async (res) => {
      const apps = res.applications || [];
      const filtered = apps.filter(a => a.id !== idToDelete);
      const today = new Date().toISOString().split('T')[0];
      const todayAppliedCount = filtered.filter(app => app.dateApplied && app.dateApplied.startsWith(today)).length;
      
      await chrome.storage.local.set({
        applications: filtered,
        stats: {
          totalApplied: filtered.length,
          todayApplied: todayAppliedCount,
          lastAppliedDate: today
        }
      });
      updateBadge();
      sendResponse({ success: true });
    });
    return true;
  }
});
