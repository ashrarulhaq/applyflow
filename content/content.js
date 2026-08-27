// Content Script to auto-extract Job details & auto-detect application submissions

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'EXTRACT_JOB_DETAILS') {
    const details = extractJobDetails();
    sendResponse({ success: true, details: details });
  }
  return true;
});

// Setup click and submit listeners for Auto-Application logging
let lastLoggedTime = 0;

document.addEventListener('click', (e) => {
  const target = e.target.closest('button, input[type="submit"], a, [role="button"]');
  if (!target) return;

  const text = (target.innerText || target.value || target.ariaLabel || '').toLowerCase().trim();

  const isSubmitBtn = text.includes('submit application') ||
                      text.includes('submit app') ||
                      text.includes('easy apply') ||
                      text.includes('complete application') ||
                      text.includes('send application') ||
                      (text === 'submit' && isJobPage()) ||
                      (text === 'apply' && isJobPage());

  if (isSubmitBtn) {
    handleAutoLog();
  }
}, true);

document.addEventListener('submit', (e) => {
  if (isJobPage()) {
    handleAutoLog();
  }
}, true);

function handleAutoLog() {
  const now = Date.now();
  if (now - lastLoggedTime < 10000) return; // Prevent duplicate logging within 10 seconds

  chrome.storage.local.get(['autoSubmitEnabled'], (res) => {
    // Default enabled unless explicitly set false
    if (res.autoSubmitEnabled === false) return;

    const details = extractJobDetails();
    if (!details.company || !details.role) return;

    lastLoggedTime = now;

    const payload = {
      companyName: details.company,
      jobRole: details.role,
      dashboardLink: details.dashboardLink,
      status: 'Applied',
      location: '',
      notes: 'Auto-detected on page submit',
      dateApplied: new Date().toISOString()
    };

    chrome.runtime.sendMessage({ type: 'ADD_APPLICATION', payload: payload }, (response) => {
      if (response && response.success) {
        showOnPageNotification(details.company, details.role);
      }
    });
  });
}

function isJobPage() {
  const host = window.location.hostname.toLowerCase();
  const path = window.location.pathname.toLowerCase();
  return host.includes('linkedin.com') ||
         host.includes('indeed.com') ||
         host.includes('greenhouse.io') ||
         host.includes('lever.co') ||
         host.includes('workday.com') ||
         host.includes('smartrecruiters.com') ||
         host.includes('ashbyhq.com') ||
         path.includes('job') ||
         path.includes('career') ||
         path.includes('apply');
}

function showOnPageNotification(company, role) {
  const existing = document.getElementById('job-tracker-toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.id = 'job-tracker-toast';
  toast.innerHTML = `
    <div style="display: flex; align-items: center; gap: 8px;">
      <span style="font-size: 16px;">🚀</span>
      <div>
        <div style="font-weight: 700; font-size: 13px;">Job Application Detected!</div>
        <div style="font-size: 11px; opacity: 0.9;">Saved <strong>${escapeHtml(role)}</strong> at <strong>${escapeHtml(company)}</strong></div>
      </div>
    </div>
  `;

  Object.assign(toast.style, {
    position: 'fixed',
    top: '20px',
    right: '20px',
    backgroundColor: '#2563EB',
    color: '#ffffff',
    padding: '10px 16px',
    borderRadius: '8px',
    boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.2), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
    zIndex: '999999',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    transition: 'all 0.3s ease',
    opacity: '0',
    transform: 'translateY(-10px)'
  });

  document.body.appendChild(toast);

  requestAnimationFrame(() => {
    toast.style.opacity = '1';
    toast.style.transform = 'translateY(0)';
  });

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-10px)';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

function escapeHtml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function extractJobDetails() {
  const url = window.location.href;
  const pageTitle = document.title || '';
  
  let role = '';
  let company = '';
  let dashboardLink = url;

  // 1. Try metadata / JSON-LD standard JobPosting schema
  try {
    const jsonLdScripts = document.querySelectorAll('script[type="application/ld+json"]');
    for (let script of jsonLdScripts) {
      const data = JSON.parse(script.textContent);
      if (data) {
        if (data['@type'] === 'JobPosting') {
          if (data.title) role = data.title;
          if (data.hiringOrganization && data.hiringOrganization.name) {
            company = data.hiringOrganization.name;
          }
        }
      }
    }
  } catch (e) {
    // Ignore JSON-LD parse errors
  }

  // 2. Domain-specific fallbacks
  const host = window.location.hostname.toLowerCase();

  if (host.includes('linkedin.com')) {
    role = role || getText('.job-details-jobs-unified-top-card__job-title') ||
           getText('.jobs-unified-top-card__job-title') ||
           getText('.top-card-layout__title') ||
           getText('h1');
    company = company || getText('.job-details-jobs-unified-top-card__company-name') ||
              getText('.jobs-unified-top-card__company-name') ||
              getText('.top-card-layout__first-sub-text') || '';
  } else if (host.includes('indeed.com')) {
    role = role || getText('h1.jobsearch-JobInfoHeader-title') || getText('h1');
    company = company || getText('[data-company-name="true"]') || getText('.jobsearch-InlineCompanyRating div');
  } else if (host.includes('greenhouse.io')) {
    role = role || getText('.app-title') || getText('h1');
    company = company || getText('.company-name') || getGreenhouseCompany();
  } else if (host.includes('lever.co')) {
    role = role || getText('.posting-header h2') || getText('h2');
    company = company || getLeverCompany();
  } else if (host.includes('workday.com')) {
    role = role || getText('[data-automation-id="jobPostingHeader"]') || getText('h1');
    company = company || getText('[data-automation-id="companyName"]') || getTitleCompanyFallback(pageTitle);
  }

  // Generic fallback if not detected
  if (!role) {
    const h1 = document.querySelector('h1');
    if (h1 && h1.innerText.trim()) {
      role = h1.innerText.trim();
    } else {
      role = pageTitle.split('-')[0].split('|')[0].trim();
    }
  }

  if (!company) {
    const metaSiteName = document.querySelector('meta[property="og:site_name"]');
    if (metaSiteName && metaSiteName.content) {
      company = metaSiteName.content;
    } else {
      company = getTitleCompanyFallback(pageTitle);
    }
  }

  return {
    role: role || '',
    company: company || '',
    dashboardLink: dashboardLink,
    pageTitle: pageTitle
  };
}

function getText(selector) {
  const el = document.querySelector(selector);
  return el ? el.innerText.trim() : '';
}

function getGreenhouseCompany() {
  const bodyText = document.body.innerText;
  const match = bodyText.match(/at\s+([A-Z][A-Za-z0-9\s]+)/);
  return match ? match[1].trim() : '';
}

function getLeverCompany() {
  const title = document.title;
  if (title.includes('-')) {
    const parts = title.split('-');
    return parts[parts.length - 1].trim();
  }
  return '';
}

function getTitleCompanyFallback(title) {
  if (!title) return '';
  if (title.includes(' at ')) {
    return title.split(' at ')[1].split(' ')[0].split('-')[0].trim();
  }
  if (title.includes('-')) {
    const parts = title.split('-');
    if (parts.length > 1) return parts[1].trim();
  }
  if (title.includes('|')) {
    const parts = title.split('|');
    if (parts.length > 1) return parts[1].trim();
  }
  return window.location.hostname.replace('www.', '').split('.')[0];
}
