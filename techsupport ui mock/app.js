/**
 * ES PRINT Field Service Mobile App - Client Logic & Interactions
 */

document.addEventListener('DOMContentLoaded', () => {
  // Elements - Common & Login
  const statusTime = document.getElementById('statusTime');
  const loginView = document.getElementById('loginView');
  const fieldServiceHomeView = document.getElementById('fieldServiceHomeView');
  const mobileTabBar = document.getElementById('mobileTabBar');

  const loginForm = document.getElementById('loginForm');
  const emailInput = document.getElementById('emailInput');
  const clearEmailBtn = document.getElementById('clearEmailBtn');
  const emailGroup = document.getElementById('emailGroup');
  const emailError = document.getElementById('emailError');

  const passwordInput = document.getElementById('passwordInput');
  const togglePasswordBtn = document.getElementById('togglePasswordBtn');
  const iconEyeOpen = document.getElementById('iconEyeOpen');
  const iconEyeClosed = document.getElementById('iconEyeClosed');
  const passwordGroup = document.getElementById('passwordGroup');
  const passwordError = document.getElementById('passwordError');

  const alertBox = document.getElementById('alertBox');
  const alertMessage = document.getElementById('alertMessage');
  const signInSubmitBtn = document.getElementById('signInSubmitBtn');
  const btnText = signInSubmitBtn.querySelector('.btn-text');
  const btnSpinner = signInSubmitBtn.querySelector('.btn-spinner');

  const googleLoginBtn = document.getElementById('googleLoginBtn');
  const appleLoginBtn = document.getElementById('appleLoginBtn');
  const goToSignUpBtn = document.getElementById('goToSignUpBtn');
  const navBackBtn = document.getElementById('navBackBtn');

  // Elements - Field Service Dashboard
  const techAvatarLetter = document.getElementById('techAvatarLetter');
  const techNameSpan = document.getElementById('techNameSpan');
  const dutyDot = document.getElementById('dutyDot');
  const dutyStatusBtn = document.getElementById('dutyStatusBtn');
  const dutyStatusLabel = document.getElementById('dutyStatusLabel');
  const jobsCompletedCount = document.getElementById('jobsCompletedCount');
  const scheduleCountBadge = document.getElementById('scheduleCountBadge');

  // Schedule Filter Chips & Job List
  const filterChips = document.querySelectorAll('.filter-chip');
  const jobItems = document.querySelectorAll('.job-item-card');

  // Tool Grid Buttons
  const toolScanPartsBtn = document.getElementById('toolScanPartsBtn');
  const toolSafetyBtn = document.getElementById('toolSafetyBtn');
  const toolPhotosBtn = document.getElementById('toolPhotosBtn');
  const toolDispatchBtn = document.getElementById('toolDispatchBtn');

  // Job Detail Modal
  const jobDetailModal = document.getElementById('jobDetailModal');
  const closeJobModalBtn = document.getElementById('closeJobModalBtn');
  const modalJobTitle = document.getElementById('modalJobTitle');
  const modalJobId = document.getElementById('modalJobId');
  const modalJobClient = document.getElementById('modalJobClient');
  const modalJobAddress = document.getElementById('modalJobAddress');
  const modalCompleteBtn = document.getElementById('modalCompleteBtn');

  // Profile Drawer
  const profileModal = document.getElementById('profileModal');
  const tabProfileBtn = document.getElementById('tabProfileBtn');
  const closeProfileModalBtn = document.getElementById('closeProfileModalBtn');
  const drawerAvatarLetter = document.getElementById('drawerAvatarLetter');
  const drawerTechName = document.getElementById('drawerTechName');
  const drawerTechEmail = document.getElementById('drawerTechEmail');
  const signOutBtn = document.getElementById('signOutBtn');

  // Forgot Password Modal
  const forgotPasswordLink = document.getElementById('forgotPasswordLink');
  const forgotModal = document.getElementById('forgotModal');
  const closeForgotModalBtn = document.getElementById('closeForgotModalBtn');
  const forgotForm = document.getElementById('forgotForm');
  const forgotEmailInput = document.getElementById('forgotEmailInput');
  const resetSuccessMsg = document.getElementById('resetSuccessMsg');

  // Tab Bar Buttons
  const tabItems = document.querySelectorAll('.tab-item');

  // Elements - Requisitions & Activity Tracking
  const openPartsReqBtn = document.getElementById('openPartsReqBtn');
  const openPartsReqCard = document.getElementById('openPartsReqCard');
  const partsRequisitionModal = document.getElementById('partsRequisitionModal');
  const closePartsReqBtn = document.getElementById('closePartsReqBtn');
  const partsReqForm = document.getElementById('partsReqForm');
  const partNameInput = document.getElementById('partNameInput');
  const qtyMinusBtn = document.getElementById('qtyMinusBtn');
  const qtyPlusBtn = document.getElementById('qtyPlusBtn');
  const qtyDisplay = document.getElementById('qtyDisplay');
  const partsReqSuccessCard = document.getElementById('partsReqSuccessCard');
  const generatedPartsReqId = document.getElementById('generatedPartsReqId');

  const openBudgetReqBtn = document.getElementById('openBudgetReqBtn');
  const openBudgetReqCard = document.getElementById('openBudgetReqCard');
  const budgetRequisitionModal = document.getElementById('budgetRequisitionModal');
  const closeBudgetReqBtn = document.getElementById('closeBudgetReqBtn');
  const budgetReqForm = document.getElementById('budgetReqForm');
  const budgetAmountInput = document.getElementById('budgetAmountInput');
  const budgetReqSuccessCard = document.getElementById('budgetReqSuccessCard');
  const generatedBudgetReqId = document.getElementById('generatedBudgetReqId');

  // Activity Tracking Elements
  const liveLogTimestamp = document.getElementById('liveLogTimestamp');
  const logNoteInput = document.getElementById('logNoteInput');
  const photoFileInput = document.getElementById('photoFileInput');
  const presetPhotoGaugeBtn = document.getElementById('presetPhotoGaugeBtn');
  const photoPreviewBar = document.getElementById('photoPreviewBar');
  const tempPhotoPreviewImg = document.getElementById('tempPhotoPreviewImg');
  const previewPhotoName = document.getElementById('previewPhotoName');
  const removePhotoPreviewBtn = document.getElementById('removePhotoPreviewBtn');
  const submitLogBtn = document.getElementById('submitLogBtn');
  const activityTimelineList = document.getElementById('activityTimelineList');
  const logCountBadge = document.getElementById('logCountBadge');

  // Lightbox Elements
  const photoLightboxModal = document.getElementById('photoLightboxModal');
  const closeLightboxBtn = document.getElementById('closeLightboxBtn');
  const lightboxTitle = document.getElementById('lightboxTitle');
  const lightboxMeta = document.getElementById('lightboxMeta');
  const lightboxBody = document.getElementById('lightboxBody');

  // State
  let currentDutyIndex = 0; // 0: On Duty, 1: On Break, 2: Off Duty
  const dutyStates = [
    { label: 'On Duty', class: 'on-duty', dotClass: '' },
    { label: 'On Break', class: 'on-break', dotClass: 'break' },
    { label: 'Off Duty', class: 'off-duty', dotClass: 'off' }
  ];
  let completedCount = 1;
  const totalJobs = 4;
  let activeJobIdForModal = 'WO-8042';
  let currentPartsQty = 1;
  let selectedPhotoData = null; // Stored DataURL or SVG
  let activityLogTotal = 2;

  // 1. Live Clock
  function getFormattedTime() {
    const now = new Date();
    let hours = now.getHours();
    let minutes = now.getMinutes();
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    minutes = minutes < 10 ? '0' + minutes : minutes;
    return `${hours}:${minutes} ${ampm}`;
  }

  function updateClock() {
    const timeStr = getFormattedTime();
    if (statusTime) statusTime.textContent = timeStr.replace(/ [AP]M/, '');
    if (liveLogTimestamp) liveLogTimestamp.textContent = timeStr;
  }
  updateClock();
  setInterval(updateClock, 30000);

  // 2. Clear Email Input
  emailInput.addEventListener('input', () => {
    clearEmailBtn.style.display = emailInput.value.trim().length > 0 ? 'flex' : 'none';
    clearFieldError(emailGroup, emailError);
    hideAlert();
  });

  clearEmailBtn.addEventListener('click', () => {
    emailInput.value = '';
    clearEmailBtn.style.display = 'none';
    emailInput.focus();
    clearFieldError(emailGroup, emailError);
  });

  // 3. Password Visibility Toggle
  togglePasswordBtn.addEventListener('click', () => {
    const isPassword = passwordInput.type === 'password';
    passwordInput.type = isPassword ? 'text' : 'password';
    iconEyeOpen.style.display = isPassword ? 'none' : 'block';
    iconEyeClosed.style.display = isPassword ? 'block' : 'none';
  });

  passwordInput.addEventListener('input', () => {
    clearFieldError(passwordGroup, passwordError);
    hideAlert();
  });

  function setFieldError(groupEl, errorEl, message) {
    groupEl.classList.add('has-error');
    errorEl.textContent = message;
    groupEl.classList.remove('shake-element');
    void groupEl.offsetWidth;
    groupEl.classList.add('shake-element');
  }

  function clearFieldError(groupEl, errorEl) {
    groupEl.classList.remove('has-error');
    groupEl.classList.remove('shake-element');
    errorEl.textContent = '';
  }

  function showAlert(msg) {
    alertMessage.textContent = msg;
    alertBox.style.display = 'flex';
  }

  function hideAlert() {
    alertBox.style.display = 'none';
  }

  // 4. Log In Flow -> Field Service Dashboard
  function launchFieldService(emailVal) {
    const username = emailVal.split('@')[0];
    const cleanName = username.replace('.', ' ').replace(/\b\w/g, c => c.toUpperCase());
    const initial = cleanName.charAt(0);

    techNameSpan.textContent = cleanName.split(' ')[0] || 'Alex';
    drawerTechName.textContent = cleanName || 'Alex Morgan';
    drawerTechEmail.textContent = emailVal.includes('@') ? emailVal : `${emailVal}@service.com`;
    techAvatarLetter.textContent = initial;
    drawerAvatarLetter.textContent = initial;

    loginView.style.display = 'none';
    fieldServiceHomeView.style.display = 'flex';
    mobileTabBar.style.display = 'flex';
  }

  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    hideAlert();

    const emailValue = emailInput.value.trim();
    const passwordValue = passwordInput.value;
    let isValid = true;

    if (!emailValue) {
      setFieldError(emailGroup, emailError, 'Technician email or ID is required');
      isValid = false;
    }

    if (!passwordValue) {
      setFieldError(passwordGroup, passwordError, 'Password is required');
      isValid = false;
    }

    if (!isValid) return;

    signInSubmitBtn.disabled = true;
    btnText.style.display = 'none';
    btnSpinner.style.display = 'inline-flex';

    setTimeout(() => {
      signInSubmitBtn.disabled = false;
      btnText.style.display = 'block';
      btnSpinner.style.display = 'none';
      launchFieldService(emailValue);
    }, 500);
  });

  function handleSocialLogin(name, email) {
    emailInput.value = email;
    passwordInput.value = 'servicePass123';
    clearFieldError(emailGroup, emailError);
    clearFieldError(passwordGroup, passwordError);
    launchFieldService(email);
  }

  googleLoginBtn.addEventListener('click', () => handleSocialLogin('Google User', 'alex.morgan@service.com'));
  appleLoginBtn.addEventListener('click', () => handleSocialLogin('Apple User', 'alex.tech@icloud.com'));

  goToSignUpBtn.addEventListener('click', () => {
    showAlert('Contact ES PRINT Dispatch Admin at 1-800-555-0199 for account provisioning.');
  });

  navBackBtn.addEventListener('click', () => {
    showAlert('ES PRINT Mobile Service Portal v4.1 • Status: Online');
  });

  // 5. Duty Status Switcher
  dutyStatusBtn.addEventListener('click', () => {
    currentDutyIndex = (currentDutyIndex + 1) % dutyStates.length;
    const current = dutyStates[currentDutyIndex];

    dutyStatusBtn.className = `duty-status-pill ${current.class}`;
    dutyStatusLabel.textContent = current.label;

    dutyDot.className = 'duty-indicator-dot';
    if (current.dotClass) {
      dutyDot.classList.add(current.dotClass);
    }
  });

  // 6. Schedule Filter Chips & Acceptance
  filterChips.forEach(chip => {
    chip.addEventListener('click', () => {
      filterChips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');

      const filterValue = chip.getAttribute('data-filter');
      let visibleCount = 0;

      jobItems.forEach(item => {
        const itemStatus = item.getAttribute('data-status');
        if (filterValue === 'all' || itemStatus === filterValue) {
          item.style.display = 'flex';
          visibleCount++;
        } else {
          item.style.display = 'none';
        }
      });

      scheduleCountBadge.textContent = `${visibleCount} Orders`;
    });
  });

  function updateChipCounts() {
    let completedNum = 0;
    let inProgressNum = 0;
    let scheduledNum = 0;

    jobItems.forEach(item => {
      const s = item.getAttribute('data-status');
      if (s === 'completed') completedNum++;
      if (s === 'in-progress') inProgressNum++;
      if (s === 'scheduled') scheduledNum++;
    });

    filterChips.forEach(chip => {
      const f = chip.getAttribute('data-filter');
      if (f === 'all') chip.textContent = `All (${jobItems.length})`;
      if (f === 'in-progress') chip.textContent = `Active (${inProgressNum})`;
      if (f === 'scheduled') chip.textContent = `Upcoming (${scheduledNum})`;
      if (f === 'completed') chip.textContent = `Done (${completedNum})`;
    });
  }

  // 7. ACTIVE ACCEPT BUTTON FUNCTIONALITY
  document.querySelectorAll('.btn-accept-ticket').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation(); // Don't trigger the job card modal immediately
      const jobId = btn.getAttribute('data-id');
      const jobCard = document.querySelector(`.job-item-card[data-id="${jobId}"]`);

      // Update button state
      btn.classList.add('accepted');
      btn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
        <span>✓ Accepted • Active</span>
      `;
      btn.disabled = true;

      // Update job card status to active/in-progress
      if (jobCard) {
        jobCard.setAttribute('data-status', 'in-progress');
        jobCard.className = 'job-item-card status-in-progress';
        
        const badge = jobCard.querySelector('.status-badge');
        if (badge) {
          badge.className = 'status-badge in-progress';
          badge.textContent = 'Active';
        }

        const timeTag = jobCard.querySelector('.time-tag');
        if (timeTag) {
          timeTag.className = 'time-tag in-progress';
          timeTag.textContent = 'Accepted';
        }
      }

      updateChipCounts();

      // Automatically add an Activity Tracking event
      const acceptTime = getFormattedTime();
      addTimelineEntry({
        time: acceptTime,
        badgeType: 'checkin',
        badgeText: 'Ticket Accepted',
        author: 'Alex Morgan',
        text: `Technician accepted Ticket #${jobId}. Dispatch notified. Route navigation enabled.`,
        photoSvg: null,
        photoUrl: null
      });

      alert(`⚡ Ticket #${jobId} Accepted at ${acceptTime}!\nStatus is now Active. Activity Log updated.`);
    });
  });

  // 8. Work Order Database & Details Modal
  const jobDatabase = {
    'WO-8039': {
      title: 'Medical Oxygen Compressor Inspection',
      priority: 'Routine PM',
      priorityClass: 'scheduled',
      client: 'Metro Health Systems • Bldg A',
      address: '800 Hospital Blvd, Dallas TX',
      status: 'completed'
    },
    'WO-8042': {
      title: 'Industrial HVAC Chiller Overhaul',
      priority: 'High Priority',
      priorityClass: 'high',
      client: 'Apex Cloud Center • Sub-Level B4',
      address: '4200 North Loop Rd, Dallas TX',
      status: 'in-progress'
    },
    'WO-8045': {
      title: 'Emergency Generator Sensor Calibration',
      priority: 'Scheduled',
      priorityClass: 'scheduled',
      client: 'OmniCorp Financial Tower • Penthouse',
      address: '1200 Commerce St, Dallas TX',
      status: 'scheduled'
    },
    'WO-8048': {
      title: 'Conveyor VFD Drive Diagnostics',
      priority: 'Scheduled',
      priorityClass: 'scheduled',
      client: 'Westside Logistics Hub • Dock 12',
      address: '9400 Gateway Blvd, Irving TX',
      status: 'scheduled'
    }
  };

  function openJobDetailsModal(id) {
    activeJobIdForModal = id;
    const job = jobDatabase[id] || {
      title: 'Field Service Task',
      priority: 'Standard',
      client: 'Field Site',
      address: 'Dallas Metro Area'
    };

    modalJobId.textContent = `#${id}`;
    modalJobTitle.textContent = job.title;
    modalJobClient.textContent = job.client;
    modalJobAddress.textContent = job.address;
    
    const priorityEl = document.getElementById('modalJobPriority');
    priorityEl.textContent = job.priority.toUpperCase();
    if (job.priority.toLowerCase().includes('high')) {
      priorityEl.className = 'priority-badge high';
    } else {
      priorityEl.className = 'priority-badge';
      priorityEl.style.background = 'rgba(255, 255, 255, 0.1)';
      priorityEl.style.color = '#94A3B8';
      priorityEl.style.border = '1px solid rgba(255, 255, 255, 0.15)';
    }

    jobDetailModal.style.display = 'flex';
  }

  jobItems.forEach(item => {
    item.addEventListener('click', (e) => {
      // If user clicked the accept button inside, don't open details modal
      if (e.target.closest('.btn-accept-ticket')) return;
      const id = item.getAttribute('data-id');
      openJobDetailsModal(id);
    });
  });

  function closeJobModal() {
    jobDetailModal.style.display = 'none';
  }

  closeJobModalBtn.addEventListener('click', closeJobModal);
  jobDetailModal.addEventListener('click', (e) => {
    if (e.target === jobDetailModal) closeJobModal();
  });

  modalCompleteBtn.addEventListener('click', () => {
    const targetItem = document.querySelector(`.job-item-card[data-id="${activeJobIdForModal}"]`);
    if (targetItem) {
      targetItem.setAttribute('data-status', 'completed');
      targetItem.className = 'job-item-card status-completed';
      const b = targetItem.querySelector('.status-badge');
      if (b) { b.className = 'status-badge completed'; b.textContent = 'Done'; }
      const t = targetItem.querySelector('.time-tag');
      if (t) { t.className = 'time-tag'; t.textContent = 'Completed'; }
      
      const actionRow = targetItem.querySelector('.job-card-actions');
      if (actionRow) {
        actionRow.innerHTML = `<button type="button" class="btn-job-action completed-btn" disabled>✓ Completed</button>`;
      }

      completedCount++;
      jobsCompletedCount.textContent = `${completedCount} / ${totalJobs}`;
      updateChipCounts();
    }

    // Add completion entry to timeline
    addTimelineEntry({
      time: getFormattedTime(),
      badgeType: 'checkin',
      badgeText: 'Completed',
      author: 'Alex Morgan',
      text: `Work order #${activeJobIdForModal} closed. Customer verified work completion.`,
      photoSvg: null,
      photoUrl: null
    });

    closeJobModal();
    alert(`✅ Work order #${activeJobIdForModal} marked COMPLETED. Sign-off recorded!`);
  });

  // 9. REQUISITION OF PARTS LOGIC
  function openPartsModal() {
    partsReqSuccessCard.style.display = 'none';
    partsReqForm.style.display = 'block';
    partsRequisitionModal.style.display = 'flex';
  }

  function closePartsModal() {
    partsRequisitionModal.style.display = 'none';
  }

  if (openPartsReqBtn) openPartsReqBtn.addEventListener('click', openPartsModal);
  if (openPartsReqCard) openPartsReqCard.addEventListener('click', (e) => {
    if (!e.target.closest('#openPartsReqBtn')) openPartsModal();
  });
  if (closePartsReqBtn) closePartsReqBtn.addEventListener('click', closePartsModal);
  if (partsRequisitionModal) {
    partsRequisitionModal.addEventListener('click', (e) => {
      if (e.target === partsRequisitionModal) closePartsModal();
    });
  }

  // Quick Part Selection Pills
  document.querySelectorAll('.mini-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      const partName = pill.getAttribute('data-part');
      partNameInput.value = partName;
      partNameInput.focus();
    });
  });

  // Quantity controls
  if (qtyMinusBtn && qtyPlusBtn) {
    qtyMinusBtn.addEventListener('click', () => {
      if (currentPartsQty > 1) {
        currentPartsQty--;
        qtyDisplay.textContent = currentPartsQty;
      }
    });
    qtyPlusBtn.addEventListener('click', () => {
      currentPartsQty++;
      qtyDisplay.textContent = currentPartsQty;
    });
  }

  // Delivery radio toggle
  document.querySelectorAll('.radio-pill-item').forEach(item => {
    item.addEventListener('click', () => {
      const parent = item.parentElement;
      parent.querySelectorAll('.radio-pill-item').forEach(i => i.classList.remove('active'));
      item.classList.add('active');
      const radio = item.querySelector('input[type="radio"]');
      if (radio) radio.checked = true;
    });
  });

  // Submit Parts Requisition Form
  if (partsReqForm) {
    partsReqForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const partName = partNameInput.value.trim();
      const urgency = document.getElementById('urgencySelect').value;
      const refId = `#REQ-PRT-${Math.floor(1000 + Math.random() * 9000)}`;

      generatedPartsReqId.textContent = refId;
      partsReqForm.style.display = 'none';
      partsReqSuccessCard.style.display = 'flex';

      // Record in activity tracking!
      addTimelineEntry({
        time: getFormattedTime(),
        badgeType: 'update',
        badgeText: 'Parts Requisition',
        author: 'Alex Morgan',
        text: `Requisition ${refId} submitted for ${currentPartsQty}x "${partName}" (${urgency}). Delivery to Apex Cloud Center.`,
        photoSvg: null,
        photoUrl: null
      });

      setTimeout(() => {
        closePartsModal();
      }, 2500);
    });
  }

  // 10. REQUISITION OF BUDGET LOGIC
  function openBudgetModal() {
    budgetReqSuccessCard.style.display = 'none';
    budgetReqForm.style.display = 'block';
    budgetRequisitionModal.style.display = 'flex';
  }

  function closeBudgetModal() {
    budgetRequisitionModal.style.display = 'none';
  }

  if (openBudgetReqBtn) openBudgetReqBtn.addEventListener('click', openBudgetModal);
  if (openBudgetReqCard) openBudgetReqCard.addEventListener('click', (e) => {
    if (!e.target.closest('#openBudgetReqBtn')) openBudgetModal();
  });
  if (closeBudgetReqBtn) closeBudgetReqBtn.addEventListener('click', closeBudgetModal);
  if (budgetRequisitionModal) {
    budgetRequisitionModal.addEventListener('click', (e) => {
      if (e.target === budgetRequisitionModal) closeBudgetModal();
    });
  }

  if (budgetReqForm) {
    budgetReqForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const amount = parseFloat(budgetAmountInput.value || 0).toFixed(2);
      const category = document.getElementById('budgetCategorySelect').value;
      const refId = `#REQ-BDG-${Math.floor(1000 + Math.random() * 9000)}`;

      generatedBudgetReqId.textContent = refId;
      budgetReqForm.style.display = 'none';
      budgetReqSuccessCard.style.display = 'flex';

      // Record in activity tracking!
      addTimelineEntry({
        time: getFormattedTime(),
        badgeType: 'update',
        badgeText: 'Budget Request',
        author: 'Alex Morgan',
        text: `Budget Requisition ${refId} for $${amount} submitted (${category}). Fast-track approved under field limit.`,
        photoSvg: null,
        photoUrl: null
      });

      setTimeout(() => {
        closeBudgetModal();
      }, 2500);
    });
  }

  // 11. ACTIVITY TRACKING & TIMESTAMPED LOGS WITH PICTURES
  // Handle user uploaded photo from device
  if (photoFileInput) {
    photoFileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        selectedPhotoData = {
          type: 'image',
          dataUrl: event.target.result,
          name: file.name
        };
        tempPhotoPreviewImg.src = event.target.result;
        previewPhotoName.textContent = file.name;
        photoPreviewBar.style.display = 'flex';
      };
      reader.readAsDataURL(file);
    });
  }

  // Preset sample photo generator
  if (presetPhotoGaugeBtn) {
    presetPhotoGaugeBtn.addEventListener('click', () => {
      selectedPhotoData = {
        type: 'preset',
        name: 'Pressure_Gauge_Reading.jpg'
      };
      // High-resolution data preview
      tempPhotoPreviewImg.src = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23152033'/><circle cx='50' cy='50' r='35' fill='none' stroke='%2338BDF8' stroke-width='4'/><line x1='50' y1='50' x2='70' y2='30' stroke='%23EF4444' stroke-width='3'/><text x='50' y='70' fill='%2338BDF8' font-size='10' font-family='sans-serif' text-anchor='middle'>148 PSI</text></svg>";
      previewPhotoName.textContent = 'Pressure_Gauge_Reading.jpg';
      photoPreviewBar.style.display = 'flex';
    });
  }

  if (removePhotoPreviewBtn) {
    removePhotoPreviewBtn.addEventListener('click', () => {
      selectedPhotoData = null;
      photoPreviewBar.style.display = 'none';
      if (photoFileInput) photoFileInput.value = '';
    });
  }

  // Submit Activity Log
  if (submitLogBtn) {
    submitLogBtn.addEventListener('click', () => {
      const noteText = logNoteInput.value.trim() || 'Service update recorded on-site.';
      const nowTime = getFormattedTime();

      addTimelineEntry({
        time: nowTime,
        badgeType: selectedPhotoData ? 'diagnostic' : 'update',
        badgeText: selectedPhotoData ? 'Photo Log' : 'Field Note',
        author: 'Alex Morgan',
        text: noteText,
        photoData: selectedPhotoData
      });

      // Reset form
      logNoteInput.value = '';
      selectedPhotoData = null;
      photoPreviewBar.style.display = 'none';
      if (photoFileInput) photoFileInput.value = '';

      alert(`📝 Activity Log posted at ${nowTime} with timestamp & attached documentation!`);
    });
  }

  function addTimelineEntry({ time, badgeType, badgeText, author, text, photoData }) {
    activityLogTotal++;
    if (logCountBadge) logCountBadge.textContent = `${activityLogTotal} Updates`;

    const card = document.createElement('div');
    card.className = 'timeline-card';
    card.style.animation = 'fadeIn 0.3s ease-out';

    let photoHtml = '';
    if (photoData) {
      if (photoData.type === 'image') {
        photoHtml = `
          <div class="timeline-photo-card" data-full-title="${photoData.name}" data-timestamp="${time}">
            <div class="timeline-photo-img-wrap">
              <img src="${photoData.dataUrl}" alt="${photoData.name}">
              <div class="photo-timestamp-tag">📷 ${time} • Verified</div>
            </div>
          </div>
        `;
      } else {
        photoHtml = `
          <div class="timeline-photo-card" data-full-title="Diagnostic Gauge Reading" data-timestamp="${time}">
            <div class="timeline-photo-img-wrap">
              <svg class="timeline-photo-svg" viewBox="0 0 280 140">
                <rect width="280" height="140" fill="#0A0F1D"/>
                <circle cx="140" cy="70" r="46" fill="#152033" stroke="#38BDF8" stroke-width="3"/>
                <circle cx="140" cy="70" r="36" fill="none" stroke="rgba(255,255,255,0.15)" stroke-dasharray="4 3"/>
                <line x1="140" y1="70" x2="166" y2="46" stroke="#EF4444" stroke-width="3" stroke-linecap="round"/>
                <circle cx="140" cy="70" r="5" fill="#F8FAFC"/>
                <text x="140" y="94" fill="#38BDF8" font-size="10" font-family="sans-serif" font-weight="bold" text-anchor="middle">NEW GAUGE TEST • OK</text>
                <rect x="10" y="10" width="86" height="18" rx="4" fill="rgba(0,0,0,0.6)"/>
                <text x="53" y="23" fill="#F8FAFC" font-size="9" font-family="sans-serif" text-anchor="middle">📷 Attached Photo</text>
              </svg>
              <div class="photo-timestamp-tag">📷 ${time} • Inspection Doc</div>
            </div>
          </div>
        `;
      }
    }

    card.innerHTML = `
      <div class="timeline-indicator">
        <div class="timeline-dot ${badgeType === 'checkin' ? 'green' : (badgeType === 'diagnostic' ? 'blue' : 'red')}"></div>
        <div class="timeline-line"></div>
      </div>
      <div class="timeline-content">
        <div class="timeline-top">
          <span class="timeline-time">${time}</span>
          <span class="timeline-badge ${badgeType}">${badgeText}</span>
        </div>
        <p class="timeline-text">
          <strong>${author}:</strong> ${text}
        </p>
        ${photoHtml}
      </div>
    `;

    if (activityTimelineList) {
      activityTimelineList.prepend(card);
    }
  }

  // 12. Photo Lightbox Modal
  document.addEventListener('click', (e) => {
    const photoCard = e.target.closest('.timeline-photo-card');
    if (!photoCard) return;

    const title = photoCard.getAttribute('data-full-title') || 'Inspection Document';
    const timestamp = photoCard.getAttribute('data-timestamp') || '';
    const imgWrap = photoCard.querySelector('.timeline-photo-img-wrap');

    if (lightboxTitle) lightboxTitle.textContent = title;
    if (lightboxMeta) lightboxMeta.textContent = `${timestamp} • ES PRINT Field Verification`;
    if (lightboxBody && imgWrap) {
      lightboxBody.innerHTML = imgWrap.innerHTML;
    }
    if (photoLightboxModal) {
      photoLightboxModal.style.display = 'flex';
    }
  });

  function closeLightbox() {
    if (photoLightboxModal) photoLightboxModal.style.display = 'none';
  }
  if (closeLightboxBtn) closeLightboxBtn.addEventListener('click', closeLightbox);
  if (photoLightboxModal) {
    photoLightboxModal.addEventListener('click', (e) => {
      if (e.target === photoLightboxModal) closeLightbox();
    });
  }

  // 13. Field Quick Tools
  toolScanPartsBtn.addEventListener('click', () => {
    openPartsModal();
  });

  toolSafetyBtn.addEventListener('click', () => {
    alert('🛡️ Job Hazard Analysis (JHA)\n\n• High Voltage Lock-Out Tag-Out: VERIFIED\n• Eye & Ear PPE Protection: CONFIRMED\n• Working Environment Safety Rating: PASS');
  });

  toolPhotosBtn.addEventListener('click', () => {
    // Scroll down to the add photo section
    const logBox = document.getElementById('addLogBox');
    if (logBox) {
      logBox.scrollIntoView({ behavior: 'smooth' });
      photoFileInput.click();
    }
  });

  toolDispatchBtn.addEventListener('click', () => {
    alert('📞 Connecting to Regional Dispatch...\n\nDispatcher: Sarah Jenkins (Channel 4)\nTransmitting current GPS & active ticket status.');
  });

  // 14. Mobile Bottom Tab Navigation
  tabItems.forEach(tab => {
    tab.addEventListener('click', () => {
      const tabName = tab.getAttribute('data-tab');
      if (tabName === 'profile') {
        profileModal.style.display = 'flex';
        return;
      }
      if (tabName === 'inventory') {
        openPartsModal();
        return;
      }

      tabItems.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      if (tabName === 'schedule') {
        const scheduleSection = document.getElementById('jobsListContainer');
        if (scheduleSection) scheduleSection.scrollIntoView({ behavior: 'smooth' });
      } else if (tabName === 'home') {
        const screenContent = document.getElementById('screenContent');
        if (screenContent) screenContent.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (tabName === 'map') {
        alert('🗺️ Field Map View:\nDisplaying optimal route order for 4 assignments across Dallas Zone B.\nEstimated travel time: 48 mins.');
      }
    });
  });

  // 15. Profile Drawer & Sign Out
  closeProfileModalBtn.addEventListener('click', () => {
    profileModal.style.display = 'none';
  });

  profileModal.addEventListener('click', (e) => {
    if (e.target === profileModal) profileModal.style.display = 'none';
  });

  signOutBtn.addEventListener('click', () => {
    profileModal.style.display = 'none';
    fieldServiceHomeView.style.display = 'none';
    mobileTabBar.style.display = 'none';
    loginView.style.display = 'flex';

    passwordInput.value = '';
    passwordInput.type = 'password';
    iconEyeOpen.style.display = 'block';
    iconEyeClosed.style.display = 'none';
    hideAlert();
  });

  // 16. Forgot Password Modal
  forgotPasswordLink.addEventListener('click', () => {
    if (emailInput.value.includes('@')) {
      forgotEmailInput.value = emailInput.value.trim();
    }
    resetSuccessMsg.style.display = 'none';
    forgotForm.style.display = 'block';
    forgotModal.style.display = 'flex';
    forgotEmailInput.focus();
  });

  closeForgotModalBtn.addEventListener('click', () => {
    forgotModal.style.display = 'none';
  });

  forgotModal.addEventListener('click', (e) => {
    if (e.target === forgotModal) forgotModal.style.display = 'none';
  });

  forgotForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!forgotEmailInput.value.trim()) return;

    forgotForm.style.display = 'none';
    resetSuccessMsg.style.display = 'flex';

    setTimeout(() => {
      forgotModal.style.display = 'none';
    }, 1800);
  });
});
