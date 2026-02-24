const STORAGE_KEYS = {
  tickets: "helpdeskTickets",
  currentUser: "helpdeskCurrentUser",
  users: "helpdeskUsers"
};

const NOTIFICATIONS_KEY = "notifications";

const DEMO_USERS = [
  { name: "Admin", email: "admin@demo.local", password: "admin123", role: "admin", department: "IT" },
  { name: "Demo User", email: "user@demo.local", password: "user123", role: "employee", department: "IT" }
];

const ISSUE_OPTIONS_BY_CATEGORY = {
  account: [
    "Cannot Login to Email",
    "Password Reset Request",
    "Account Locked",
    "Cannot Access Shared Drive",
    "Cannot Connect to Company VPN"
  ],
  network: [
    "Slow Internet Connection",
    "WiFi Not Connecting",
    "Network Drive Not Accessible",
    "VPN Connection Issue"
  ],
  hardware: [
    "Printer Not Working",
    "Computer Not Turning On",
    "Keyboard / Mouse Not Working",
    "Monitor Display Issue",
    "Laptop Overheating"
  ],
  software: [
    "Application Crashing",
    "Microsoft Office Not Working",
    "System Error Message",
    "Software Installation Request"
  ],
  service: [
    "New Employee Setup",
    "Request for New Laptop",
    "Email Account Creation",
    "Access to System Request"
  ]
};

const OTHER_ISSUE_VALUE = "__other__";

const CATEGORY_LABELS = {
  account: "Account & Access",
  network: "Network Issues",
  hardware: "Hardware Issues",
  software: "Software Issues",
  service: "Service & Requests"
};

const SUGGESTED_PRIORITY_BY_ISSUE = {
  "Cannot Login to Email": "High",
  "Password Reset Request": "High",
  "Account Locked": "High",
  "Cannot Access Shared Drive": "Medium",
  "VPN Connection Issue": "High",
  "Printer Not Working": "Medium",
  "Computer Not Turning On": "High",
  "Keyboard / Mouse Not Working": "Low",
  "Monitor Display Issue": "Medium",
  "Laptop Overheating": "Medium",
  "Slow Internet Connection": "Medium",
  "WiFi Not Connecting": "Medium",
  "Network Drive Not Accessible": "Medium",
  "Cannot Connect to Company VPN": "High",
  "Software Installation Request": "Low",
  "Application Crashing": "High",
  "Microsoft Office Not Working": "Medium",
  "System Error Message": "Medium",
  "New Employee Setup": "Low",
  "Request for New Laptop": "Low",
  "Email Account Creation": "Low",
  "Access to System Request": "Medium"
};

const SLA_RULES = {
  Critical: { resolutionHours: 1 },
  High: { resolutionHours: 4 },
  Medium: { resolutionHours: 8 },
  Low: { resolutionHours: 24 }
};

let tickets = [];
let currentUser = null;
let users = [];
let statusChart = null;
let priorityChart = null;
let currentTicketId = null;
let confirmCallback = null;
let openCustomSelectWrapper = null;
let slaTimerIntervalId = null;
let myAssignedSlaIntervalId = null;

function getNotificationsFromStorage() {
  const raw = localStorage.getItem(NOTIFICATIONS_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function saveNotificationsToStorage(notifications) {
  localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(notifications || []));
}

function getCurrentUserEmailLower() {
  if (!currentUser || !currentUser.email) {
    return null;
  }
  return currentUser.email.toLowerCase();
}

function createNotification(userEmail, message) {
  if (!userEmail || !message) {
    return;
  }
  const emailLower = userEmail.toLowerCase();
  const notifications = getNotificationsFromStorage();
  notifications.push({
    id: Date.now(),
    userEmail: emailLower,
    message,
    read: false,
    date: new Date().toLocaleString()
  });
  saveNotificationsToStorage(notifications);
  if (getCurrentUserEmailLower() === emailLower) {
    loadNotifications();
  }
}

function loadNotifications() {
  const notifList = document.getElementById("notifList");
  const notifCount = document.getElementById("notifCount");
  const navNotifications = document.getElementById("navNotifications");
  if (!notifList || !notifCount || !navNotifications) {
    return;
  }
  const emailLower = getCurrentUserEmailLower();
  if (!emailLower) {
    notifList.innerHTML = '<p class="no-notif">No notifications</p>';
    notifCount.style.display = "none";
    navNotifications.classList.add("hidden");
    return;
  }
  navNotifications.classList.remove("hidden");
  const all = getNotificationsFromStorage();
  const userNotifs = all.filter(n => typeof n.userEmail === "string" && n.userEmail.toLowerCase() === emailLower);
  notifList.innerHTML = "";
  if (userNotifs.length === 0) {
    notifList.innerHTML = '<p class="no-notif">No notifications</p>';
    notifCount.style.display = "none";
    return;
  }
  const unread = userNotifs.filter(n => !n.read).length;
  if (unread > 0) {
    notifCount.textContent = String(unread);
    notifCount.style.display = "block";
  } else {
    notifCount.style.display = "none";
  }
  userNotifs
    .slice()
    .sort((a, b) => (a.id || 0) - (b.id || 0))
    .reverse()
    .forEach(n => {
      const item = document.createElement("div");
      item.className = "notif-item";
      const messageSpan = document.createElement("div");
      messageSpan.textContent = n.message;
      const dateSmall = document.createElement("small");
      dateSmall.textContent = n.date || "";
      item.appendChild(messageSpan);
      item.appendChild(dateSmall);
      notifList.appendChild(item);
    });
}

function markCurrentUserNotificationsRead() {
  const emailLower = getCurrentUserEmailLower();
  if (!emailLower) {
    return;
  }
  const all = getNotificationsFromStorage();
  let changed = false;
  all.forEach(n => {
    if (typeof n.userEmail === "string" && n.userEmail.toLowerCase() === emailLower && !n.read) {
      n.read = true;
      changed = true;
    }
  });
  if (changed) {
    saveNotificationsToStorage(all);
  }
  loadNotifications();
}

function renderAssignedTo(ticket) {
  if (!ticket || !ticket.assignedTo) {
    return '<span class="badge unassigned-badge">Unassigned</span>';
  }
  let label = ticket.assignedTo;
  const allUsers = (Array.isArray(users) ? users : []).concat(DEMO_USERS || []);
  const matchedUser = allUsers.find(u => u.name === ticket.assignedTo);
  if (matchedUser && matchedUser.department === "IT") {
    const roleLabel = matchedUser.itRole || "IT Support";
    label = `${matchedUser.name} - ${roleLabel}`;
  }
  const safeLabel = escapeHtml(label);
  return `<span class="badge assigned-badge">Assigned to: ${safeLabel}</span>`;
}

function closeOpenCustomSelect(exceptWrapper) {
  if (openCustomSelectWrapper && openCustomSelectWrapper !== exceptWrapper) {
    openCustomSelectWrapper.classList.remove("open");
  }
}

function refreshCustomSelect(select) {
  if (!select || !select._customSelect) {
    return;
  }
  const { wrapper, trigger, optionsContainer } = select._customSelect;
  const isDisabled = select.disabled;
  if (isDisabled) {
    trigger.classList.add("disabled");
  } else {
    trigger.classList.remove("disabled");
  }
  optionsContainer.innerHTML = "";
  const fragment = document.createDocumentFragment();
  let selectedOption = select.options[select.selectedIndex] || select.options[0];
  Array.from(select.options).forEach(option => {
    const opt = document.createElement("div");
    opt.className = "custom-option";
    opt.textContent = option.textContent;
    opt.dataset.value = option.value;
    if (option.disabled) {
      opt.classList.add("disabled");
    }
    if (option === selectedOption) {
      opt.classList.add("selected");
    }
    if (!option.disabled) {
      opt.addEventListener("click", () => {
        if (select.value !== option.value) {
          select.value = option.value;
          const event = new Event("change", { bubbles: true });
          select.dispatchEvent(event);
        }
        wrapper.classList.remove("open");
      });
    }
    fragment.appendChild(opt);
  });
  optionsContainer.appendChild(fragment);
  trigger.firstChild.textContent = selectedOption ? selectedOption.textContent : "";
}

function enhanceSelect(select) {
  if (!select || select._customSelect) {
    return;
  }
  const wrapper = document.createElement("div");
  wrapper.className = "custom-select-wrapper";
  const parent = select.parentNode;
  parent.insertBefore(wrapper, select);
  wrapper.appendChild(select);
  select.classList.add("native-select-hidden");

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "custom-select-trigger";
  const labelSpan = document.createElement("span");
  const arrowSpan = document.createElement("span");
  arrowSpan.className = "custom-select-arrow";
  arrowSpan.textContent = "▼";
  trigger.appendChild(labelSpan);
  trigger.appendChild(arrowSpan);

  const optionsContainer = document.createElement("div");
  optionsContainer.className = "custom-options";

  wrapper.appendChild(trigger);
  wrapper.appendChild(optionsContainer);

  select._customSelect = { wrapper, trigger, optionsContainer };

  refreshCustomSelect(select);

  trigger.addEventListener("click", event => {
    event.stopPropagation();
    if (select.disabled) {
      return;
    }
    const isOpen = wrapper.classList.contains("open");
    closeOpenCustomSelect(isOpen ? wrapper : null);
    if (isOpen) {
      wrapper.classList.remove("open");
      openCustomSelectWrapper = null;
    } else {
      wrapper.classList.add("open");
      openCustomSelectWrapper = wrapper;
    }
  });

  trigger.addEventListener("keydown", event => {
    const key = event.key;
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      trigger.click();
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      let index = select.selectedIndex;
      if (key === "ArrowDown") {
        index = Math.min(select.options.length - 1, index + 1);
      } else if (key === "ArrowUp") {
        index = Math.max(0, index - 1);
      }
      const option = select.options[index];
      if (option && !option.disabled) {
        select.value = option.value;
        const eventChange = new Event("change", { bubbles: true });
        select.dispatchEvent(eventChange);
      }
    } else if (key === "Escape") {
      wrapper.classList.remove("open");
      openCustomSelectWrapper = null;
    }
  });

  select.addEventListener("change", () => {
    refreshCustomSelect(select);
  });

  document.addEventListener("click", event => {
    if (!wrapper.classList.contains("open")) {
      return;
    }
    const target = event.target;
    if (target instanceof Node && wrapper.contains(target)) {
      return;
    }
    wrapper.classList.remove("open");
    if (openCustomSelectWrapper === wrapper) {
      openCustomSelectWrapper = null;
    }
  });
}

function loadState() {
  const storedTickets = localStorage.getItem(STORAGE_KEYS.tickets);
  if (storedTickets) {
    tickets = JSON.parse(storedTickets);
  } else {
    tickets = createSeedTickets();
    saveTickets();
  }
  const storedUser = localStorage.getItem(STORAGE_KEYS.currentUser);
  if (storedUser) {
    currentUser = JSON.parse(storedUser);
  }
  const storedUsers = localStorage.getItem(STORAGE_KEYS.users);
  if (storedUsers) {
    users = JSON.parse(storedUsers);
  }
}

function saveTickets() {
  localStorage.setItem(STORAGE_KEYS.tickets, JSON.stringify(tickets));
}

function saveCurrentUser() {
  if (currentUser) {
    localStorage.setItem(STORAGE_KEYS.currentUser, JSON.stringify(currentUser));
  } else {
    localStorage.removeItem(STORAGE_KEYS.currentUser);
  }
}

function saveUsers() {
  localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(users));
}

function createSeedTickets() {
  const baseDate = new Date("2026-01-10T09:00:00Z");
  const items = [
    {
      id: "TCK-2026-0001",
      subject: "Cannot Access Email",
      priority: "High",
      status: "Open",
      description: "User reports that Outlook is not accepting credentials and cannot sync email.",
      attachmentName: "",
      createdAt: new Date(baseDate.getTime() + 1 * 60000).toISOString(),
      createdBy: "user@demo.local",
      createdByName: "Demo User",
      createdByEmail: "user@demo.local",
      department: "IT",
      archived: false,
      notes: []
    },
    {
      id: "TCK-2026-0002",
      subject: "Internet is Slow",
      priority: "Medium",
      status: "In Progress",
      description: "Office-wide complaint that internet browsing and VPN connections are slow.",
      attachmentName: "",
      createdAt: new Date(baseDate.getTime() + 2 * 60000).toISOString(),
      createdBy: "user@demo.local",
      createdByName: "Demo User",
      createdByEmail: "user@demo.local",
      department: "IT",
      archived: false,
      notes: []
    },
    {
      id: "TCK-2026-0003",
      subject: "Printer Not Working",
      priority: "Medium",
      status: "Resolved",
      description: "Main floor printer is not responding when users send print jobs.",
      attachmentName: "",
      createdAt: new Date(baseDate.getTime() + 3 * 60000).toISOString(),
      createdBy: "user@demo.local",
      createdByName: "Demo User",
      createdByEmail: "user@demo.local",
      department: "IT",
      archived: false,
      notes: []
    },
    {
      id: "TCK-2026-0004",
      subject: "New Employee Setup",
      priority: "Low",
      status: "Resolved",
      description: "Prepare laptop, accounts, and access for new marketing employee.",
      attachmentName: "",
      createdAt: new Date(baseDate.getTime() + 4 * 60000).toISOString(),
      createdBy: "user@demo.local",
      createdByName: "Demo User",
      createdByEmail: "user@demo.local",
      department: "IT",
      archived: false,
      notes: []
    },
    {
      id: "TCK-2026-0005",
      subject: "VPN Connection Issue",
      priority: "High",
      status: "Open",
      description: "User cannot connect to VPN from home network, error 809 displayed.",
      attachmentName: "",
      createdAt: new Date(baseDate.getTime() + 5 * 60000).toISOString(),
      createdBy: "user@demo.local",
      createdByName: "Demo User",
      createdByEmail: "user@demo.local",
      department: "IT",
      archived: false,
      notes: []
    }
  ];
  return items;
}

function getNextTicketId() {
  const year = new Date().getFullYear();
  let maxSeq = 0;
  for (const t of tickets) {
    const parts = t.id.split("-");
    if (parts.length === 3 && parts[1] === String(year)) {
      const seq = parseInt(parts[2], 10);
      if (!Number.isNaN(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }
  const nextSeq = maxSeq + 1;
  const padded = String(nextSeq).padStart(4, "0");
  return `TCK-${year}-${padded}`;
}

function getScopedTickets() {
  return tickets.slice();
}

function isItDepartmentUser(user) {
  return !!(user && user.department === "IT");
}

function canCurrentUserChatWithTicket(ticket) {
  if (!currentUser || !ticket) {
    return false;
  }
  const role = typeof currentUser.role === "string" ? currentUser.role.toLowerCase() : "";
  const isAdmin = role === "admin";
  const isIt = isItDepartmentUser(currentUser);
  const currentEmail = currentUser.email || "";
  const creatorEmail = ticket.createdByEmail || ticket.createdBy || "";
  const isCreator = currentEmail && creatorEmail && currentEmail.toLowerCase() === creatorEmail.toLowerCase();
  return isAdmin || isIt || isCreator;
}

function navigate(pageId) {
  const isIt = isItDepartmentUser(currentUser);
  if (!currentUser && pageId !== "dashboard") {
    pageId = "dashboard";
  } else if (currentUser && !isIt && pageId === "archived") {
    pageId = "dashboard";
  } else if (currentUser && isIt && pageId === "request") {
    pageId = "dashboard";
  } else if (currentUser && !isIt && pageId === "users") {
    pageId = "dashboard";
  }
  const sections = document.querySelectorAll(".page-section");
  sections.forEach(section => {
    section.classList.toggle("active", section.id === `${pageId}Section`);
  });
  const navLinks = document.querySelectorAll(".nav-link");
  navLinks.forEach(link => {
    link.classList.toggle("active", link.dataset.page === pageId);
  });
  if (pageId === "dashboard") {
    renderDashboard();
  } else if (pageId === "tickets") {
    renderTicketsTable();
  } else if (pageId === "archived") {
    renderArchivedTickets();
  } else if (pageId === "users") {
    renderUserManagement();
  }
}

function updateNavUser() {
  const loginButton = document.getElementById("loginNavButton");
  const accountDropdown = document.getElementById("accountDropdown");
  const accountEmailLabel = document.getElementById("accountEmailLabel");
  const navNotifications = document.getElementById("navNotifications");
  if (currentUser) {
    if (accountEmailLabel) {
      accountEmailLabel.textContent = currentUser.email;
    }
    if (loginButton) {
      loginButton.classList.add("hidden");
    }
    if (accountDropdown) {
      accountDropdown.classList.remove("hidden");
      accountDropdown.classList.remove("open");
    }
    if (navNotifications) {
      navNotifications.classList.remove("hidden");
    }
  } else {
    if (accountEmailLabel) {
      accountEmailLabel.textContent = "";
    }
    if (loginButton) {
      loginButton.classList.remove("hidden");
    }
    if (accountDropdown) {
      accountDropdown.classList.add("hidden");
      accountDropdown.classList.remove("open");
    }
    if (navNotifications) {
      navNotifications.classList.add("hidden");
    }
  }
  updateNavbarByRole();
}

function updateNavbarByRole() {
  const dashboardNav = document.getElementById("navDashboard");
  const requestNav = document.getElementById("navRequest");
  const viewNav = document.getElementById("navView");
  const archivedNav = document.getElementById("navArchived");
  const usersNav = document.getElementById("navUsers");
  const department = currentUser && currentUser.department ? currentUser.department : null;
  const isIt = department === "IT";

  const show = el => {
    if (el) {
      el.style.display = "inline-flex";
    }
  };
  const hide = el => {
    if (el) {
      el.style.display = "none";
    }
  };

  show(dashboardNav);
  show(viewNav);
  if (isIt) {
    hide(requestNav);
    show(archivedNav);
    show(usersNav);
  } else {
    show(requestNav);
    hide(archivedNav);
    hide(usersNav);
  }
}

function updateGreeting() {
  const greetingElement = document.getElementById("dashboardGreeting");
  const departmentElement = document.getElementById("dashboardDepartment");
  if (!greetingElement) {
    return;
  }
  if (!currentUser) {
    greetingElement.textContent = "";
    if (departmentElement) {
      departmentElement.textContent = "";
    }
    return;
  }
  const name = currentUser.name || currentUser.email || "";
  const firstName = name.split(" ")[0];
  greetingElement.textContent = firstName ? `Welcome back, ${firstName} 👋` : "";
  if (departmentElement) {
    const dept = currentUser.department || "";
    departmentElement.textContent = dept ? `${dept} Department` : "";
  }
}

function updateTicketDepartmentDisplay() {
  const display = document.getElementById("ticketDepartmentDisplay");
  if (!display) {
    return;
  }
  if (currentUser && currentUser.department) {
    display.textContent = currentUser.department;
  } else {
    display.textContent = "-";
  }
}

function handleLoginSubmit(event) {
  event.preventDefault();
  const emailInput = document.getElementById("loginEmail");
  const passwordInput = document.getElementById("loginPassword");
  const errorEl = document.getElementById("loginError");
  if (!emailInput || !passwordInput || !errorEl) {
    return;
  }
  const email = emailInput.value.trim();
  const password = passwordInput.value;
  errorEl.textContent = "";
  let matchedUser = null;
  const demoMatch = DEMO_USERS.find(u => u.email === email && u.password === password);
  if (demoMatch) {
    matchedUser = {
      name: demoMatch.name,
      email: demoMatch.email,
      role: demoMatch.role,
      department: demoMatch.department || "",
      itRole: demoMatch.itRole || (demoMatch.department === "IT" ? "IT Support" : "")
    };
  } else {
    const registeredMatch = users.find(u => u.email === email && u.password === password);
    if (registeredMatch) {
      matchedUser = {
        name: registeredMatch.name,
        email: registeredMatch.email,
        role: registeredMatch.role,
        department: registeredMatch.department,
        itRole: registeredMatch.itRole || (registeredMatch.department === "IT" ? "IT Support" : "")
      };
    }
  }
  if (!matchedUser) {
    errorEl.textContent = "Invalid credentials. Use the demo accounts shown.";
    return;
  }
  currentUser = matchedUser;
  saveCurrentUser();
  localStorage.setItem("loggedInUser", matchedUser.email);
  window.location.href = "dashboard.html";
}

function renderUserManagement() {
  const section = document.getElementById("usersSection");
  const itTbody = document.querySelector("#itUsersTable tbody");
  const otherTbody = document.querySelector("#otherUsersTable tbody");
  const itCountEl = document.getElementById("itUsersCount");
  const otherCountEl = document.getElementById("otherUsersCount");
  if (!section || !itTbody || !otherTbody) {
    return;
  }
  if (!isItDepartmentUser(currentUser)) {
    navigate("dashboard");
    return;
  }
  section.classList.add("active");
  itTbody.innerHTML = "";
  otherTbody.innerHTML = "";
  const allUsers = Array.isArray(users) ? users.slice() : [];
  const itUsers = allUsers.filter(user => user.department === "IT");
  const otherUsers = allUsers.filter(user => user.department !== "IT");
  if (itCountEl) {
    itCountEl.textContent = String(itUsers.length);
  }
  if (otherCountEl) {
    otherCountEl.textContent = String(otherUsers.length);
  }
  const itRoleOptions = [
    "IT Support",
    "Network Specialist",
    "System Administrator",
    "Security Analyst",
    "Database Administrator"
  ];
  itUsers.forEach(user => {
    const tr = document.createElement("tr");
    const selectedRole = user.itRole || "IT Support";
    const optionsHtml = itRoleOptions
      .map(role => {
        const selectedAttr = role === selectedRole ? " selected" : "";
        return `<option value="${role}"${selectedAttr}>${role}</option>`;
      })
      .join("");
    const itRoleCellHtml = `<select class="it-role-select" data-user-email="${escapeHtml(
      user.email
    )}">${optionsHtml}</select>`;
    const actionsCellHtml = `<button type="button" class="link-button user-save-role" data-user-email="${escapeHtml(
      user.email
    )}">Save</button>`;
    tr.innerHTML = `
      <td>${escapeHtml(user.name || "")}</td>
      <td>${escapeHtml(user.email)}</td>
      <td>${itRoleCellHtml}</td>
      <td>${actionsCellHtml}</td>
    `;
    itTbody.appendChild(tr);
  });
  otherUsers.forEach(user => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(user.name || "")}</td>
      <td>${escapeHtml(user.email)}</td>
      <td>${escapeHtml(user.department || "")}</td>
    `;
    otherTbody.appendChild(tr);
  });
  itTbody.querySelectorAll(".user-save-role").forEach(button => {
    button.addEventListener("click", () => {
      const email = button.getAttribute("data-user-email");
      if (!email) {
        return;
      }
      const row = button.closest("tr");
      if (!row) {
        return;
      }
      const select = row.querySelector(".it-role-select");
      if (!select) {
        return;
      }
      const newRole = select.value;
      const user = users.find(u => u.email === email);
      if (!user) {
        return;
      }
      user.itRole = newRole;
      saveUsers();
      showToast("IT role updated");
      renderUserManagement();
    });
  });
}

function setupAuth() {
  const loginForm = document.getElementById("loginForm");
  if (loginForm) {
    loginForm.addEventListener("submit", handleLoginSubmit);
  }

  const registerForm = document.getElementById("registerForm");
  if (registerForm) {
    const registerName = document.getElementById("registerName");
    const registerEmail = document.getElementById("registerEmail");
    const registerPassword = document.getElementById("registerPassword");
    const registerConfirmPassword = document.getElementById("registerConfirmPassword");
    const registerCompany = document.getElementById("registerCompany");
    const registerDepartment = document.getElementById("registerDepartment");
    const nameError = document.getElementById("registerNameError");
    const emailError = document.getElementById("registerEmailError");
    const passwordError = document.getElementById("registerPasswordError");
    const confirmPasswordError = document.getElementById("registerConfirmPasswordError");
    const companyError = document.getElementById("registerCompanyError");
    const departmentError = document.getElementById("registerDepartmentError");
    const registerError = document.getElementById("registerError");
    const passwordStrengthEl = document.getElementById("registerPasswordStrength");

    const evaluatePasswordStrength = value => {
      if (!passwordStrengthEl) {
        return false;
      }
      passwordStrengthEl.textContent = "";
      const lengthOk = value.length >= 8;
      const hasUpper = /[A-Z]/.test(value);
      const hasLower = /[a-z]/.test(value);
      const hasNumber = /\d/.test(value);
      const hasSpecial = /[^A-Za-z0-9]/.test(value);
      const allGood = lengthOk && hasUpper && hasLower && hasNumber && hasSpecial;
      if (!value) {
        return false;
      }
      if (!allGood) {
        passwordStrengthEl.classList.remove("success-text");
        passwordStrengthEl.classList.add("error-text");
        passwordStrengthEl.textContent =
          "Password is weak. Use at least 8 characters with upper, lower, number, and special character.";
        return false;
      }
      passwordStrengthEl.classList.remove("error-text");
      passwordStrengthEl.classList.add("success-text");
      passwordStrengthEl.textContent = "Strong password.";
      return true;
    };

    if (registerPassword) {
      registerPassword.addEventListener("input", () => {
        const value = registerPassword.value || "";
        evaluatePasswordStrength(value);
        if (registerConfirmPassword && confirmPasswordError) {
          confirmPasswordError.textContent = "";
          if (registerConfirmPassword.value && registerConfirmPassword.value !== value) {
            confirmPasswordError.textContent = "Passwords do not match.";
          }
        }
      });
    }

    if (registerConfirmPassword && registerPassword && confirmPasswordError) {
      registerConfirmPassword.addEventListener("input", () => {
        confirmPasswordError.textContent = "";
        if (registerConfirmPassword.value && registerConfirmPassword.value !== registerPassword.value) {
          confirmPasswordError.textContent = "Passwords do not match.";
        }
      });
    }

    registerForm.addEventListener("submit", event => {
      event.preventDefault();
      if (nameError) nameError.textContent = "";
      if (emailError) emailError.textContent = "";
      if (passwordError) passwordError.textContent = "";
      if (confirmPasswordError) confirmPasswordError.textContent = "";
      if (companyError) companyError.textContent = "";
      if (departmentError) departmentError.textContent = "";
      if (registerError) registerError.textContent = "";
      const name = registerName ? registerName.value.trim() : "";
      const email = registerEmail ? registerEmail.value.trim() : "";
      const password = registerPassword ? registerPassword.value : "";
      const confirmPassword = registerConfirmPassword ? registerConfirmPassword.value : "";
      const company = registerCompany ? registerCompany.value : "";
      const department = registerDepartment ? registerDepartment.value : "";
      let hasError = false;
      if (!name && nameError) {
        nameError.textContent = "Name is required.";
        hasError = true;
      }
      if (!email && emailError) {
        emailError.textContent = "Email is required.";
        hasError = true;
      }
      if (!password && passwordError) {
        passwordError.textContent = "Password is required.";
        hasError = true;
      }
      const strongPassword = evaluatePasswordStrength(password || "");
      if (password && !strongPassword && passwordError) {
        passwordError.textContent = "Please use a stronger password.";
        hasError = true;
      }
      if ((!confirmPassword || confirmPassword !== password) && confirmPasswordError) {
        confirmPasswordError.textContent = "Passwords do not match.";
        hasError = true;
      }
      if (!company && companyError) {
        companyError.textContent = "Company is required.";
        hasError = true;
      }
      if (!department && departmentError) {
        departmentError.textContent = "Department is required.";
        hasError = true;
      }
      if (hasError) {
        return;
      }
      const existingDemo = DEMO_USERS.find(u => u.email === email);
      const existingRegistered = users.find(u => u.email === email);
      if ((existingDemo || existingRegistered) && registerError) {
        registerError.textContent = "Email is already registered.";
        return;
      }
      const newUser = {
        name,
        email,
        password,
        role: "employee",
        company,
        department,
        itRole: department === "IT" ? "IT Support" : ""
      };
      users.push(newUser);
      saveUsers();
      currentUser = {
        email,
        role: "employee",
        department,
        name
      };
      saveCurrentUser();
      localStorage.setItem("loggedInUser", email);
      window.location.href = "dashboard.html";
    });
  }

  const toLoginLink = document.getElementById("authToLogin");
  if (toLoginLink) {
    toLoginLink.addEventListener("click", () => {
      window.location.href = "login.html";
    });
  }

  const toRegisterLink = document.getElementById("authToRegister");
  if (toRegisterLink) {
    toRegisterLink.addEventListener("click", () => {
      window.location.href = "register.html";
    });
  }

  const accountDropdown = document.getElementById("accountDropdown");
  const accountButton = document.getElementById("accountButton");
  const accountMenu = document.getElementById("accountMenu");

  if (accountButton && accountDropdown && accountMenu) {
    accountButton.addEventListener("click", event => {
      event.stopPropagation();
      accountDropdown.classList.toggle("open");
    });

    accountMenu.addEventListener("click", event => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) {
        return;
      }
      const action = target.getAttribute("data-account-action");
      if (!action) {
        return;
      }
      if (action === "logout") {
        currentUser = null;
        saveCurrentUser();
        localStorage.removeItem("loggedInUser");
        updateNavUser();
        window.location.href = "login.html";
      }
      accountDropdown.classList.remove("open");
    });

    document.addEventListener("click", event => {
      if (!accountDropdown.classList.contains("open")) {
        return;
      }
      const target = event.target;
      if (target instanceof Node && accountDropdown.contains(target)) {
        return;
      }
      accountDropdown.classList.remove("open");
    });
  }
}

function setupNavigation() {
  const navLinks = document.querySelectorAll(".nav-link");
  navLinks.forEach(link => {
    link.addEventListener("click", () => {
      const page = link.dataset.page;
      navigate(page);
    });
  });
}

function setupTicketForm() {
  const form = document.getElementById("ticketForm");
  const issueCategorySelect = document.getElementById("issueCategory");
  const issueTypeSelect = document.getElementById("issueType");
  const issueTypeOtherContainer = document.getElementById("issueTypeOtherContainer");
  const issueTypeOtherInput = document.getElementById("issueTypeOther");
  const issueTypeOtherError = document.getElementById("issueTypeOtherError");
  const impactSelect = document.getElementById("ticketImpact");
  const urgencySelect = document.getElementById("ticketUrgency");
  const descriptionInput = document.getElementById("ticketDescription");
  const attachmentInput = document.getElementById("ticketAttachment");
  const attachmentName = document.getElementById("ticketAttachmentName");
  const issueCategoryError = document.getElementById("issueCategoryError");
  const issueTypeError = document.getElementById("issueTypeError");
  const impactError = document.getElementById("impactError");
  const urgencyError = document.getElementById("urgencyError");
  const descriptionError = document.getElementById("ticketDescriptionError");
  const ticketDepartmentDisplay = document.getElementById("ticketDepartmentDisplay");
  const submitButton = document.getElementById("ticketSubmitButton");

  if (ticketDepartmentDisplay) {
    updateTicketDepartmentDisplay();
  }

  const updateSubmitState = () => {
    if (!submitButton) {
      return;
    }
    const hasCategory = issueCategorySelect && issueCategorySelect.value;
    const selectedIssueTypeValue = issueTypeSelect && issueTypeSelect.value;
    let hasIssueType = !!selectedIssueTypeValue;
    if (issueTypeSelect && selectedIssueTypeValue === OTHER_ISSUE_VALUE) {
      const otherValue = issueTypeOtherInput ? issueTypeOtherInput.value.trim() : "";
      hasIssueType = !!otherValue;
    }
    const hasImpact = impactSelect && impactSelect.value;
    const hasUrgency = urgencySelect && urgencySelect.value;
    const hasDescription = descriptionInput && descriptionInput.value.trim().length > 0;
    const isValid = !!(hasCategory && hasIssueType && hasImpact && hasUrgency && hasDescription);
    submitButton.disabled = !isValid;
  };

  if (issueCategorySelect && issueTypeSelect) {
    issueCategorySelect.addEventListener("change", () => {
      const category = issueCategorySelect.value;
      issueCategoryError.textContent = "";
      issueTypeError.textContent = "";
      if (issueTypeOtherError) {
        issueTypeOtherError.textContent = "";
      }
      if (issueTypeOtherContainer) {
        issueTypeOtherContainer.classList.remove("visible");
      }
      if (issueTypeOtherInput) {
        issueTypeOtherInput.value = "";
      }
      issueTypeSelect.innerHTML = "";
      if (!category) {
        issueTypeSelect.disabled = true;
        const option = document.createElement("option");
        option.value = "";
        option.textContent = "Select category first";
        issueTypeSelect.appendChild(option);
        refreshCustomSelect(issueTypeSelect);
        return;
      }
      issueTypeSelect.disabled = false;
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "Select issue";
      issueTypeSelect.appendChild(placeholder);
      const issues = ISSUE_OPTIONS_BY_CATEGORY[category] || [];
      issues.forEach(text => {
        const option = document.createElement("option");
        option.value = text;
        option.textContent = text;
        issueTypeSelect.appendChild(option);
      });
      const otherOption = document.createElement("option");
      otherOption.value = OTHER_ISSUE_VALUE;
      otherOption.textContent = "Other (please specify)";
      issueTypeSelect.appendChild(otherOption);
      refreshCustomSelect(issueTypeSelect);
    });

    issueTypeSelect.addEventListener("change", () => {
      const value = issueTypeSelect.value;
      issueTypeError.textContent = "";
      if (issueTypeOtherError) {
        issueTypeOtherError.textContent = "";
      }
      if (issueTypeOtherContainer) {
        if (value === OTHER_ISSUE_VALUE) {
          issueTypeOtherContainer.classList.add("visible");
        } else {
          issueTypeOtherContainer.classList.remove("visible");
          if (issueTypeOtherInput) {
            issueTypeOtherInput.value = "";
          }
        }
      }
      if (!value) {
        return;
      }
      updateSubmitState();
    });
  }

  attachmentInput.addEventListener("change", () => {
    if (attachmentInput.files && attachmentInput.files[0]) {
      attachmentName.textContent = attachmentInput.files[0].name;
    } else {
      attachmentName.textContent = "";
    }
  });

  if (impactSelect) {
    impactSelect.addEventListener("change", updateSubmitState);
  }
  if (urgencySelect) {
    urgencySelect.addEventListener("change", updateSubmitState);
  }
  if (issueCategorySelect) {
    issueCategorySelect.addEventListener("change", updateSubmitState);
  }
  if (issueTypeSelect) {
    issueTypeSelect.addEventListener("change", updateSubmitState);
  }
  if (issueTypeOtherInput) {
    issueTypeOtherInput.addEventListener("input", updateSubmitState);
  }
  if (descriptionInput) {
    descriptionInput.addEventListener("input", updateSubmitState);
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    issueCategoryError.textContent = "";
    issueTypeError.textContent = "";
    impactError.textContent = "";
    urgencyError.textContent = "";
    descriptionError.textContent = "";
    const category = issueCategorySelect.value;
    const selectedIssueTypeValue = issueTypeSelect.value;
    let finalIssueType = selectedIssueTypeValue;
    const impact = impactSelect.value;
    const urgency = urgencySelect.value;
    const description = descriptionInput.value.trim();
    if (!category) {
      issueCategoryError.textContent = "Category is required.";
    }
    if (issueTypeOtherError) {
      issueTypeOtherError.textContent = "";
    }
    if (!selectedIssueTypeValue) {
      issueTypeError.textContent = "Issue type is required.";
    }
    if (selectedIssueTypeValue === OTHER_ISSUE_VALUE) {
      const otherValue = issueTypeOtherInput ? issueTypeOtherInput.value.trim() : "";
      if (!otherValue) {
        if (issueTypeOtherError) {
          issueTypeOtherError.textContent = "Please specify your issue.";
        } else {
          issueTypeError.textContent = "Please specify your issue.";
        }
      } else {
        finalIssueType = otherValue;
      }
    }
    if (!impact) {
      impactError.textContent = "Impact is required.";
    }
    if (!urgency) {
      urgencyError.textContent = "Urgency is required.";
    }
    if (!description) {
      descriptionError.textContent = "Detailed description is required.";
    }
    if (!category || !finalIssueType || !impact || !urgency || !description) {
      return;
    }
    if (!currentUser) {
      localStorage.removeItem("loggedInUser");
      window.location.href = "login.html";
      return;
    }
    const attachment = attachmentInput.files && attachmentInput.files[0] ? attachmentInput.files[0].name : "";
    const createdAt = new Date();
    const ticket = {
      id: getNextTicketId(),
      subject: finalIssueType,
      priority: null,
      assignedTo: null,
      archived: false,
      status: "Open",
      description,
      attachmentName: attachment,
      createdAt: createdAt.toISOString(),
      slaDeadline: null,
      slaBreached: false,
      escalated: false,
      createdBy: currentUser.email,
      createdByName: currentUser.name || "",
      createdByEmail: currentUser.email,
      department: currentUser.department || "",
      category,
      issueType: finalIssueType,
      impact,
      urgency,
      notes: []
    };
    tickets.push(ticket);
    saveTickets();
    showToast("Ticket submitted successfully");
    form.reset();
    attachmentName.textContent = "";
    updateSubmitState();
    renderDashboard();
    renderTicketsTable();
    renderAnalytics();
    navigate("tickets");
  });
}

function renderDashboard() {
  const scoped = getScopedTickets().filter(t => t.status !== "Closed");
  const department = currentUser && currentUser.department ? currentUser.department : null;
  const isItDepartment = department === "IT";
  const isOperationalView = isItDepartment;
  const total = scoped.length;
  const openCount = scoped.filter(t => t.status === "Open").length;
  const inProgressCount = scoped.filter(t => t.status === "In Progress").length;
  const resolvedCount = scoped.filter(t => t.status === "Resolved").length;
  document.getElementById("statTotal").textContent = total;
  document.getElementById("statOpen").textContent = openCount;
  document.getElementById("statInProgress").textContent = inProgressCount;
  document.getElementById("statResolved").textContent = resolvedCount;

  const analyticsSection = document.getElementById("analyticsSection");
  if (analyticsSection) {
    analyticsSection.classList.toggle("hidden", !isOperationalView);
  }

  const slaSection = document.getElementById("slaMonitorSection");
  const slaCard = document.getElementById("slaMonitorCard");
  const overdueEl = document.getElementById("slaOverdueCount");
  const nearingEl = document.getElementById("slaNearingCount");
  const criticalEl = document.getElementById("slaCriticalOpenCount");
  const statusPill = document.getElementById("slaMonitorOverallStatus");
  const messageEl = document.getElementById("slaMonitorMessage");
  if (slaSection && slaCard && overdueEl && nearingEl && criticalEl && statusPill && messageEl) {
    if (!isOperationalView) {
      slaSection.classList.add("hidden");
    } else {
      slaSection.classList.remove("hidden");
      let overdueCount = 0;
      let nearingCount = 0;
      let criticalOpenCount = 0;
      scoped.forEach(ticket => {
        if (!ticket.priority || !ticket.slaDeadline || ticket.status === "Closed") {
          return;
        }
        const breached = isSLABreached(ticket);
        if (breached) {
          overdueCount += 1;
        } else if (ticket.status !== "Resolved") {
          const info = getSlaTotalAndRemaining(ticket);
          if (info && info.totalMs > 0) {
            const remainingRatio = info.remainingMs / info.totalMs;
            if (remainingRatio < 0.25) {
              nearingCount += 1;
            }
          }
        }
        if (ticket.priority === "Critical" && ticket.status !== "Resolved") {
          criticalOpenCount += 1;
        }
      });
      overdueEl.textContent = overdueCount;
      nearingEl.textContent = nearingCount;
      criticalEl.textContent = criticalOpenCount;
      slaCard.classList.remove("sla-monitor-danger", "sla-monitor-warning", "sla-monitor-healthy");
      let pillText = "";
      let messageText = "";
      if (overdueCount > 0) {
        slaCard.classList.add("sla-monitor-danger");
        pillText = "SLA Breached";
        messageText = "Some tickets have breached their SLA. Review and act immediately.";
      } else if (nearingCount > 0) {
        slaCard.classList.add("sla-monitor-warning");
        pillText = "At Risk";
        messageText = "Some tickets are approaching their SLA deadline. Prioritize them.";
      } else {
        slaCard.classList.add("sla-monitor-healthy");
        pillText = "On Track";
        messageText = "All tickets within SLA.";
      }
      if (criticalOpenCount > 0) {
        messageText += " Critical tickets require immediate attention.";
      }
      statusPill.textContent = pillText;
      messageEl.textContent = messageText;
    }
  }

  const myAssignedSection = document.getElementById("myAssignedSection");
  const myAssignedBody = document.querySelector("#myAssignedTicketsTable tbody");
  const myAssignedEmpty = document.getElementById("myAssignedEmpty");
  const myAssignedTableWrapper = document.getElementById("myAssignedTableWrapper");
  if (myAssignedSlaIntervalId) {
    clearInterval(myAssignedSlaIntervalId);
    myAssignedSlaIntervalId = null;
  }
  if (myAssignedSection && myAssignedBody && myAssignedEmpty && myAssignedTableWrapper) {
    if (!isItDepartment || !currentUser || !currentUser.name) {
      myAssignedSection.classList.add("hidden");
      myAssignedBody.innerHTML = "";
      myAssignedTableWrapper.classList.add("hidden");
      myAssignedEmpty.classList.add("hidden");
    } else {
      myAssignedSection.classList.remove("hidden");
      myAssignedBody.innerHTML = "";
      const currentName = currentUser.name;
      const sourceTickets = Array.isArray(tickets) ? tickets : [];
      const myTickets = sourceTickets.filter(
        t => t.assignedTo === currentName && t.status !== "Closed"
      );
      if (myTickets.length === 0) {
        myAssignedTableWrapper.classList.add("hidden");
        myAssignedEmpty.classList.remove("hidden");
      } else {
        myAssignedEmpty.classList.add("hidden");
        myAssignedTableWrapper.classList.remove("hidden");
        myTickets.forEach(ticket => {
          const tr = document.createElement("tr");
          const cellId = `my-assigned-sla-${ticket.id}`;
          tr.addEventListener("click", () => openTicketDetails(ticket.id));
          tr.innerHTML = `
            <td>${ticket.id}</td>
            <td>${escapeHtml(ticket.subject)}</td>
            <td>${renderPriorityCell(ticket)}</td>
            <td>${renderStatusBadge(ticket.status)}</td>
            <td><span id="${cellId}"></span></td>
          `;
          myAssignedBody.appendChild(tr);
        });
        const updateMyAssignedSla = () => {
          myTickets.forEach(ticket => {
            const span = document.getElementById(`my-assigned-sla-${ticket.id}`);
            if (!span) {
              return;
            }
            if (!ticket.slaDeadline || !ticket.priority) {
              span.textContent = "-";
              return;
            }
            const remaining = getRemainingTime(ticket.slaDeadline);
            if (!remaining) {
              span.textContent = "SLA Breached";
            } else {
              span.textContent = formatCountdown(remaining);
            }
          });
        };
        updateMyAssignedSla();
        myAssignedSlaIntervalId = setInterval(updateMyAssignedSla, 1000);
      }
    }
  }

  const tbody = document.querySelector("#recentTicketsTable tbody");
  tbody.innerHTML = "";
  const sorted = scoped.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const recent = sorted.slice(0, 5);
  recent.forEach(ticket => {
    const tr = document.createElement("tr");
    const slaDeadlineText = ticket.slaDeadline
      ? new Date(ticket.slaDeadline).toLocaleString()
      : "-";
    const breached = isSLABreached(ticket);
    tr.addEventListener("click", () => openTicketDetails(ticket.id));
    if (isOperationalView && breached) {
      tr.classList.add("sla-row-warning");
    }
    if (isOperationalView && ticket.priority === "Critical") {
      tr.classList.add("critical-row");
    }
    if (isOperationalView && ticket.slaDeadline && ticket.priority && !breached) {
      const totalInfo = getSlaTotalAndRemaining(ticket);
      if (totalInfo && totalInfo.totalMs > 0) {
        const remainingRatio = totalInfo.remainingMs / totalInfo.totalMs;
        if (remainingRatio < 0.25) {
          tr.classList.add("sla-low-remaining");
        }
      }
    }
    tr.innerHTML = `
      <td>${ticket.id}</td>
      <td>${escapeHtml(ticket.subject)}</td>
      <td>${slaDeadlineText}</td>
      <td>${renderPriorityCell(ticket)}</td>
      <td>${renderStatusBadge(ticket.status)}</td>
      <td>${formatShortDate(ticket.createdAt)}</td>
    `;
    tbody.appendChild(tr);
  });
}

function setupTicketsTable() {
  document.getElementById("searchInput").addEventListener("input", renderTicketsTable);
  document.getElementById("statusFilter").addEventListener("change", renderTicketsTable);
  document.getElementById("priorityFilter").addEventListener("change", renderTicketsTable);
  document.getElementById("dateSort").addEventListener("change", renderTicketsTable);
  const viewAllLinks = document.querySelectorAll(".view-all-link");
  viewAllLinks.forEach(link => {
    link.addEventListener("click", () => navigate("tickets"));
  });
}

function setupArchivedTicketsTable() {
  const searchInput = document.getElementById("archivedSearchInput");
  const statusSelect = document.getElementById("archivedStatusFilter");
  const prioritySelect = document.getElementById("archivedPriorityFilter");
  const dateSortSelect = document.getElementById("archivedDateSort");
  if (searchInput) {
    searchInput.addEventListener("input", renderArchivedTickets);
  }
  if (statusSelect) {
    statusSelect.addEventListener("change", renderArchivedTickets);
  }
  if (prioritySelect) {
    prioritySelect.addEventListener("change", renderArchivedTickets);
  }
  if (dateSortSelect) {
    dateSortSelect.addEventListener("change", renderArchivedTickets);
  }
}

function renderTicketsTable() {
  const tbody = document.querySelector("#ticketsTable tbody");
  tbody.innerHTML = "";
  const search = document.getElementById("searchInput").value.trim().toLowerCase();
  const statusFilter = document.getElementById("statusFilter").value;
  const priorityFilter = document.getElementById("priorityFilter").value;
  const sortDirection = document.getElementById("dateSort").value;
  let scoped = getScopedTickets().filter(t => t.status !== "Closed");
  if (search) {
    scoped = scoped.filter(t => t.id.toLowerCase().includes(search) || t.subject.toLowerCase().includes(search));
  }
  if (statusFilter) {
    scoped = scoped.filter(t => t.status === statusFilter);
  }
  if (priorityFilter) {
    scoped = scoped.filter(t => t.priority === priorityFilter);
  }
  scoped.sort((a, b) => {
    const diff = new Date(a.createdAt) - new Date(b.createdAt);
    return sortDirection === "asc" ? diff : -diff;
  });
  scoped.forEach(ticket => {
    const tr = document.createElement("tr");
    const slaDeadlineText = ticket.slaDeadline
      ? new Date(ticket.slaDeadline).toLocaleString()
      : "-";
    const breached = isSLABreached(ticket);
    tr.addEventListener("click", () => openTicketDetails(ticket.id));
    if (breached) {
      tr.classList.add("sla-row-warning");
    }
    const creatorHtml = renderCreatorCell(ticket);
    tr.innerHTML = `
      <td>${ticket.id}</td>
      <td>${escapeHtml(ticket.subject)}</td>
      <td>${escapeHtml(ticket.department || "-")}</td>
      <td>${creatorHtml}</td>
      <td>${slaDeadlineText} ${breached ? '<span class="sla-breach">SLA Breached</span>' : ""}</td>
      <td>${renderPriorityCell(ticket)}</td>
      <td>${renderStatusBadge(ticket.status)}</td>
      <td>${formatShortDate(ticket.createdAt)}</td>
    `;
    tbody.appendChild(tr);
  });
}

function renderArchivedTickets() {
  const tbody = document.querySelector("#archivedTicketsTable tbody");
  if (!tbody) {
    return;
  }
  if (!isItDepartmentUser(currentUser)) {
    navigate("dashboard");
    return;
  }
  const searchInput = document.getElementById("archivedSearchInput");
  const statusSelect = document.getElementById("archivedStatusFilter");
  const prioritySelect = document.getElementById("archivedPriorityFilter");
  const dateSortSelect = document.getElementById("archivedDateSort");
  const search = searchInput ? searchInput.value.trim().toLowerCase() : "";
  const statusFilter = statusSelect ? statusSelect.value : "";
  const priorityFilter = prioritySelect ? prioritySelect.value : "";
  const sortDirection = dateSortSelect ? dateSortSelect.value : "desc";
  tbody.innerHTML = "";
  let scoped = getScopedTickets().filter(t => t.status === "Closed");
  if (search) {
    scoped = scoped.filter(t => {
      const id = String(t.id || "").toLowerCase();
      const subject = String(t.subject || "").toLowerCase();
      return id.includes(search) || subject.includes(search);
    });
  }
  if (statusFilter) {
    scoped = scoped.filter(t => t.status === statusFilter);
  }
  if (priorityFilter) {
    scoped = scoped.filter(t => t.priority === priorityFilter);
  }
  scoped.sort((a, b) => {
    const aDateStr = a.closedAt || a.createdAt;
    const bDateStr = b.closedAt || b.createdAt;
    const aTime = aDateStr ? new Date(aDateStr).getTime() : 0;
    const bTime = bDateStr ? new Date(bDateStr).getTime() : 0;
    return sortDirection === "asc" ? aTime - bTime : bTime - aTime;
  });
  scoped.forEach(ticket => {
    const tr = document.createElement("tr");
    const slaDeadlineText = ticket.slaDeadline
      ? new Date(ticket.slaDeadline).toLocaleString()
      : "-";
    const breached = isSLABreached(ticket);
    tr.addEventListener("click", () => openTicketDetails(ticket.id));
    if (breached) {
      tr.classList.add("sla-row-warning");
    }
    const canDelete =
      currentUser && typeof currentUser.role === "string" && currentUser.role.toLowerCase() === "admin";
    const actionsCell = canDelete
      ? `<button class="delete-ticket-btn" data-ticket-id="${ticket.id}">Delete Permanently</button>`
      : "";
    tr.innerHTML = `
      <td>${ticket.id}</td>
      <td>${escapeHtml(ticket.subject)}</td>
      <td>${escapeHtml(ticket.department || "-")}</td>
      <td>${slaDeadlineText} ${breached ? '<span class="sla-breach">SLA Breached</span>' : ""}</td>
      <td>${renderPriorityCell(ticket)}</td>
      <td>${renderStatusBadge(ticket.status)}</td>
      <td>${formatShortDate(ticket.createdAt)}</td>
      <td class="actions-col">${actionsCell}</td>
    `;
    tbody.appendChild(tr);
  });
  const canDeleteGlobally =
    currentUser && typeof currentUser.role === "string" && currentUser.role.toLowerCase() === "admin";
  if (canDeleteGlobally) {
    tbody.querySelectorAll(".delete-ticket-btn").forEach(button => {
      button.addEventListener("click", event => {
        event.stopPropagation();
        const ticketId = button.getAttribute("data-ticket-id");
        if (ticketId) {
          requestPermanentDelete(ticketId);
        }
      });
    });
  }
}

function renderPriorityBadge(priority) {
  const cls =
    priority === "High"
      ? "priority-high"
      : priority === "Medium"
      ? "priority-medium"
      : priority === "Critical"
      ? "priority-critical"
      : "priority-low";
  return `<span class="badge ${cls}">${priority}</span>`;
}

function renderPriorityCell(ticket) {
  if (!ticket.priority) {
    return '<span class="badge priority-pending">Pending Review</span>';
  }
  return renderPriorityBadge(ticket.priority);
}

function renderCreatorCell(ticket) {
  const name = ticket.createdByName;
  const email = ticket.createdByEmail || ticket.createdBy || "";
  if (!name && !email) {
    return "-";
  }
  if (!name) {
    return `<div class="creator-info"><div class="creator-email">${escapeHtml(email)}</div></div>`;
  }
  return `
    <div class="creator-info">
      <div class="creator-name">${escapeHtml(name)}</div>
      <div class="creator-email">${escapeHtml(email)}</div>
    </div>
  `;
}

function renderImpactBadge(impact) {
  if (!impact) {
    return "-";
  }
  let cls = "";
  if (impact === "Only me") {
    cls = "impact-only-me";
  } else if (impact === "My team") {
    cls = "impact-my-team";
  } else if (impact === "Whole department") {
    cls = "impact-whole-department";
  } else if (impact === "Entire company") {
    cls = "impact-entire-company";
  } else {
    return escapeHtml(impact);
  }
  return `<span class="badge ${cls}">${escapeHtml(impact)}</span>`;
}

function renderUrgencyBadge(urgency) {
  if (!urgency) {
    return "-";
  }
  let cls = "";
  if (urgency.startsWith("Low")) {
    cls = "urgency-low";
  } else if (urgency.startsWith("Medium")) {
    cls = "urgency-medium";
  } else if (urgency.startsWith("High")) {
    cls = "urgency-high";
  } else {
    return escapeHtml(urgency);
  }
  return `<span class="badge ${cls}">${escapeHtml(urgency)}</span>`;
}

function renderStatusBadge(status) {
  const displayStatus = !status || status === "Pending Review" ? "Open" : status;
  const key = displayStatus.toLowerCase().replace(/\s+/g, "-");
  return `<span class="badge status-${key}">${displayStatus}</span>`;
}

function isSLABreached(ticket) {
  if (!ticket || !ticket.priority || !ticket.slaDeadline) {
    return false;
  }
  const now = new Date();
  const breached = ticket.status !== "Resolved" && new Date(ticket.slaDeadline) < now;
  if (breached && !ticket.escalated) {
    ticket.escalated = true;
    saveTickets();
  }
  return breached;
}

function getRemainingTime(deadline) {
  if (!deadline) {
    return null;
  }
  const now = new Date();
  const diff = new Date(deadline) - now;
  if (diff <= 0) {
    return null;
  }
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diff % (1000 * 60)) / 1000);
  return { hours, minutes, seconds };
}

function getSlaTotalAndRemaining(ticket) {
  if (!ticket || !ticket.slaDeadline || !ticket.createdAt) {
    return null;
  }
  const createdTime = new Date(ticket.createdAt).getTime();
  const deadlineTime = new Date(ticket.slaDeadline).getTime();
  const nowTime = new Date().getTime();
  const totalMs = deadlineTime - createdTime;
  const remainingMs = deadlineTime - nowTime;
  if (totalMs <= 0 || remainingMs <= 0) {
    return null;
  }
  return { totalMs, remainingMs };
}

function formatCountdown(time) {
  return `${time.hours}h ${time.minutes}m ${time.seconds}s`;
}

function stopSLATimer() {
  if (slaTimerIntervalId) {
    clearInterval(slaTimerIntervalId);
    slaTimerIntervalId = null;
  }
}

function startSLATimer(ticket) {
  stopSLATimer();
  const progressContainer = document.getElementById("slaProgressContainer");
  const progressBar = document.getElementById("slaProgressBar");
  const progressText = document.getElementById("slaProgressText");
  if (
    !ticket ||
    !ticket.priority ||
    !ticket.slaDeadline ||
    ticket.status === "Resolved" ||
    ticket.status === "Closed"
  ) {
    if (progressContainer) {
      progressContainer.classList.add("hidden");
    }
    if (progressText) {
      progressText.classList.add("hidden");
    }
    return;
  }
  const timerElement = document.getElementById(`sla-timer-${ticket.id}`);
  if (!timerElement) {
    return;
  }
  if (progressContainer && progressBar && progressText) {
    progressContainer.classList.remove("hidden");
    progressText.classList.remove("hidden");
  }

  const update = () => {
    const remaining = getRemainingTime(ticket.slaDeadline);
    timerElement.classList.remove("sla-warning");
    if (!remaining) {
      timerElement.innerHTML = `<span class="sla-breach">SLA Breached</span>`;
      stopSLATimer();
      return;
    }
    if (ticket.status === "Resolved") {
      timerElement.textContent = "-";
      stopSLATimer();
      return;
    }
    timerElement.textContent = formatCountdown(remaining);
    if (remaining.hours === 0 && remaining.minutes < 30) {
      timerElement.classList.add("sla-warning");
    }

    if (progressBar && progressText) {
      const createdTime = new Date(ticket.createdAt).getTime();
      const deadlineTime = new Date(ticket.slaDeadline).getTime();
      const nowTime = new Date().getTime();
      const totalTime = deadlineTime - createdTime;
      let percentage = 0;
      if (totalTime > 0) {
        const elapsedTime = nowTime - createdTime;
        percentage = (elapsedTime / totalTime) * 100;
      }
      if (percentage < 0) {
        percentage = 0;
      }
      if (percentage > 100) {
        percentage = 100;
      }
      progressBar.style.width = `${percentage}%`;
      progressText.textContent = `${Math.floor(percentage)}% of SLA time used`;
      if (percentage < 70) {
        progressBar.style.backgroundColor = "#22c55e";
      } else if (percentage < 90) {
        progressBar.style.backgroundColor = "#f59e0b";
      } else if (percentage < 100) {
        progressBar.style.backgroundColor = "#ef4444";
      } else {
        progressBar.style.backgroundColor = "#991b1b";
      }
    }
  };

  update();
  slaTimerIntervalId = setInterval(update, 1000);
}

function openTicketDetails(id) {
  const ticket = tickets.find(t => t.id === id);
  if (!ticket) {
    return;
  }
  currentTicketId = id;
  document.getElementById("ticketDetailsTitle").textContent = ticket.subject;
  document.getElementById("detailId").textContent = ticket.id;
  document.getElementById("detailSubject").textContent = ticket.subject;
  document.getElementById("detailPriority").innerHTML = renderPriorityCell(ticket);
  const displayStatus = ticket.status || "Open";
  document.getElementById("detailStatus").innerHTML = renderStatusBadge(displayStatus);
  const escalatedEl = document.getElementById("detailEscalated");
  if (escalatedEl) {
    const department = currentUser && currentUser.department ? currentUser.department : null;
    const isItDepartment = department === "IT";
    if (isItDepartment && ticket.escalated) {
      escalatedEl.innerHTML = '<span class="badge escalated-badge">Escalated to Manager</span>';
    } else {
      escalatedEl.innerHTML = "";
    }
  }
  document.getElementById("detailCreatedAt").textContent = formatFullDate(ticket.createdAt);
  document.getElementById("detailCreatedBy").textContent = ticket.createdBy;
  document.getElementById("detailDepartment").textContent = ticket.department || "-";
  const categoryEl = document.getElementById("detailCategory");
  if (categoryEl) {
    categoryEl.textContent = CATEGORY_LABELS[ticket.category] || "-";
  }
  const impactEl = document.getElementById("detailImpact");
  if (impactEl) {
    impactEl.innerHTML = renderImpactBadge(ticket.impact);
  }
  const urgencyEl = document.getElementById("detailUrgency");
  if (urgencyEl) {
    urgencyEl.innerHTML = renderUrgencyBadge(ticket.urgency);
  }
  const assignedToEl = document.getElementById("detailAssignedTo");
  if (assignedToEl) {
    assignedToEl.innerHTML = renderAssignedTo(ticket);
  }
  const slaDeadlineEl = document.getElementById("detailSlaDeadline");
  const slaTimerContainer = document.getElementById("detailSlaTimer");
  if (slaDeadlineEl && slaTimerContainer) {
    if (ticket.slaDeadline) {
      slaDeadlineEl.textContent = new Date(ticket.slaDeadline).toLocaleString();
      slaTimerContainer.innerHTML = "";
      const span = document.createElement("span");
      span.id = `sla-timer-${ticket.id}`;
      span.className = "sla-timer";
      slaTimerContainer.appendChild(span);
      startSLATimer(ticket);
    } else {
      slaDeadlineEl.textContent = "-";
      slaTimerContainer.textContent = "-";
      stopSLATimer();
    }
  }
  document.getElementById("detailAttachment").textContent = ticket.attachmentName || "None";
  document.getElementById("detailDescription").textContent = ticket.description || "-";

  const adminControls = document.getElementById("adminControls");
  const employeeControls = document.getElementById("employeeControls");
  const adminStatusSelect = document.getElementById("adminStatusSelect");
  const adminPrioritySelect = document.getElementById("adminPrioritySelect");
  const adminAssigneeSelect = document.getElementById("adminAssigneeSelect");
  const adminNotesInput = document.getElementById("adminNotesInput");
  const employeeCommentInput = document.getElementById("employeeCommentInput");
  const chatButton = document.getElementById("ticketChatButton");
  const employeeChatButton = document.getElementById("employeeChatButton");
  const isClosed = ticket.status === "Closed";
  if (isClosed) {
    adminControls.classList.add("hidden");
    if (employeeControls) {
      employeeControls.classList.add("hidden");
    }
  } else if (isItDepartmentUser(currentUser)) {
    adminControls.classList.remove("hidden");
    employeeControls.classList.add("hidden");
    if (adminAssigneeSelect) {
      adminAssigneeSelect.innerHTML = "";
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "Select IT Staff";
      adminAssigneeSelect.appendChild(placeholder);
      const itUsers = users.filter(u => u.department === "IT");
      itUsers.forEach(u => {
        const option = document.createElement("option");
        option.value = u.name;
        const roleLabel = u.itRole || "IT Support";
        option.textContent = `${u.name} - ${roleLabel}`;
        adminAssigneeSelect.appendChild(option);
      });
    }
    adminStatusSelect.value = ticket.status || "Open";
    adminPrioritySelect.value = ticket.priority || "Low";
    if (adminAssigneeSelect) {
      adminAssigneeSelect.value = ticket.assignedTo || "";
    }
    adminNotesInput.value = "";
  } else {
    adminControls.classList.add("hidden");
    if (employeeControls) {
      employeeControls.classList.remove("hidden");
    }
  }

  const canChat = canCurrentUserChatWithTicket(ticket);
  if (chatButton) {
    chatButton.classList.toggle("hidden", !canChat);
    chatButton.onclick = null;
    if (canChat) {
      chatButton.onclick = () => openTicketChat(ticket.id);
    }
  }
  if (employeeChatButton) {
    employeeChatButton.classList.toggle("hidden", !canChat);
    employeeChatButton.onclick = null;
    if (canChat) {
      employeeChatButton.onclick = () => openTicketChat(ticket.id);
    }
  }

  renderNotesTimeline(ticket);

  const overlay = document.getElementById("ticketDetailsOverlay");
  overlay.classList.remove("hidden");
}

function closeTicketDetails() {
  const overlay = document.getElementById("ticketDetailsOverlay");
  overlay.classList.add("hidden");
  stopSLATimer();
  currentTicketId = null;
}

function renderNotesTimeline(ticket) {
  const container = document.getElementById("notesTimeline");
  container.innerHTML = "";
  if (!ticket.notes || ticket.notes.length === 0) {
    container.textContent = "No activity yet.";
    return;
  }
  const sorted = ticket.notes.slice().sort((a, b) => new Date(a.date) - new Date(b.date));
  sorted.forEach(note => {
    const item = document.createElement("div");
    item.className = "note-item";
    const meta = document.createElement("div");
    meta.className = "note-meta";
    meta.textContent = `${note.author} • ${formatFullDate(note.date)}`;
    const text = document.createElement("div");
    text.className = "note-text";
    text.textContent = note.text;
    item.appendChild(meta);
    item.appendChild(text);
    container.appendChild(item);
  });
}

function setupTicketDetailsEvents() {
  document.getElementById("closeTicketDetails").addEventListener("click", closeTicketDetails);
  document.getElementById("adminSaveButton").addEventListener("click", () => {
    if (!isItDepartmentUser(currentUser)) {
      return;
    }
    if (!currentTicketId) {
      return;
    }
    const ticket = tickets.find(t => t.id === currentTicketId);
    if (!ticket) {
      return;
    }
    const creatorEmailRaw = ticket.createdByEmail || ticket.createdBy || "";
    const adminStatusSelect = document.getElementById("adminStatusSelect");
    const adminPrioritySelect = document.getElementById("adminPrioritySelect");
    const adminAssigneeSelect = document.getElementById("adminAssigneeSelect");
    const adminNotesInput = document.getElementById("adminNotesInput");
    const newStatus = adminStatusSelect.value;
    const newPriority = adminPrioritySelect.value;
    const newAssignee = adminAssigneeSelect ? adminAssigneeSelect.value : "";
    const noteText = adminNotesInput.value.trim();

    const currentPriority = ticket.priority || "";
    const currentAssignee = ticket.assignedTo || "";
    const priorityChanged = newPriority !== currentPriority;
    const assigneeChanged = newAssignee !== currentAssignee;

    if ((priorityChanged || assigneeChanged) && (!newPriority || !newAssignee)) {
      alert("Please set both Priority and Assign To before saving.");
      return;
    }

    const applyChanges = () => {
      const previousStatus = ticket.status;
      const statusChanged = newStatus !== ticket.status;
      ticket.priority = newPriority || null;
      ticket.assignedTo = newAssignee || null;
      if ((priorityChanged || assigneeChanged) && newPriority && newAssignee) {
        ticket.status = "In Progress";
        if (SLA_RULES[newPriority]) {
          const now = new Date();
          const slaHours = SLA_RULES[newPriority].resolutionHours;
          const deadline = new Date(now.getTime() + slaHours * 60 * 60 * 1000);
          ticket.slaDeadline = deadline.toISOString();
        }
      } else {
        ticket.status = newStatus;
      }
      const nowIso = new Date().toISOString();
      if (previousStatus !== "Closed" && ticket.status === "Closed") {
        ticket.closedAt = nowIso;
      } else if (previousStatus === "Closed" && ticket.status !== "Closed") {
        ticket.closedAt = null;
      }
      if (!ticket.notes) {
        ticket.notes = [];
      }
      if (statusChanged || priorityChanged || assigneeChanged || noteText) {
        ticket.notes.push({
          author: currentUser ? currentUser.email : "system",
          text:
            noteText ||
            `Status changed to ${ticket.status}, priority ${ticket.priority ||
              "None"}, assigned to ${ticket.assignedTo || "Unassigned"}`,
          date: new Date().toISOString()
        });
      }
      if (creatorEmailRaw) {
        const creatorEmailLower = creatorEmailRaw.toLowerCase();
        const parts = [];
        if (statusChanged) {
          parts.push(`status was updated to ${ticket.status}`);
        }
        if (priorityChanged) {
          parts.push(`priority was updated to ${ticket.priority || "None"}`);
        }
        if (assigneeChanged) {
          parts.push(`assigned to ${ticket.assignedTo || "Unassigned"}`);
        }
        if (parts.length > 0) {
          const message = `Your ticket ${ticket.id} ${parts.join(", ")}.`;
          createNotification(creatorEmailLower, message);
        }
      }
      saveTickets();
      renderDashboard();
      renderTicketsTable();
      renderAnalytics();
      renderNotesTimeline(ticket);
      document.getElementById("detailPriority").innerHTML = renderPriorityCell(ticket);
      const assignedToEl = document.getElementById("detailAssignedTo");
      if (assignedToEl) {
        assignedToEl.innerHTML = renderAssignedTo(ticket);
      }
      document.getElementById("detailStatus").innerHTML = renderStatusBadge(ticket.status);
      adminNotesInput.value = "";
      showToast("Ticket updated");
      closeTicketDetails();
    };

    if (ticket.status !== "Closed" && newStatus === "Closed") {
      openConfirmModal("Are you sure you want to close this ticket?", applyChanges, () => {
        adminStatusSelect.value = ticket.status;
      });
    } else {
      applyChanges();
    }
  });

  document.getElementById("employeeAddCommentButton").addEventListener("click", () => {
    return;
  });

  const notificationBtn = document.getElementById("notificationBtn");
  const notifDropdown = document.getElementById("notifDropdown");
  if (notificationBtn && notifDropdown) {
    notificationBtn.addEventListener("click", event => {
      event.stopPropagation();
      const isOpen = notifDropdown.style.display === "block";
      notifDropdown.style.display = isOpen ? "none" : "block";
      if (!isOpen) {
        markCurrentUserNotificationsRead();
      }
    });
    document.addEventListener("click", event => {
      if (!notifDropdown.contains(event.target) && event.target !== notificationBtn) {
        notifDropdown.style.display = "none";
      }
    });
  }
}

let activeChatTicketId = null;

function renderChatMessages(ticket) {
  const container = document.getElementById("ticketChatMessages");
  if (!container) {
    return;
  }
  container.innerHTML = "";
  const conversation = Array.isArray(ticket.conversation) ? ticket.conversation : [];
  if (conversation.length === 0) {
    const empty = document.createElement("div");
    empty.className = "chat-message-row";
    empty.textContent = "Start a conversation about this ticket.";
    container.appendChild(empty);
    return;
  }
  conversation.forEach(entry => {
    const row = document.createElement("div");
    const senderEmail = entry.sender || "";
    const isCurrentUser =
      currentUser && currentUser.email && senderEmail.toLowerCase() === currentUser.email.toLowerCase();
    row.className = `chat-message-row ${isCurrentUser ? "outgoing" : "incoming"}`;
    const meta = document.createElement("div");
    meta.className = "chat-message-meta";
    const label = isCurrentUser ? "You" : senderEmail || "User";
    meta.textContent = label;
    const bubble = document.createElement("div");
    bubble.className = `chat-bubble ${isCurrentUser ? "outgoing" : "incoming"}`;
    bubble.textContent = entry.message || "";
    const timestamp = document.createElement("div");
    timestamp.className = "chat-message-timestamp";
    if (entry.timestamp) {
      const date = new Date(entry.timestamp);
      timestamp.textContent = date.toLocaleString();
    } else {
      timestamp.textContent = "";
    }
    row.appendChild(meta);
    row.appendChild(bubble);
    row.appendChild(timestamp);
    container.appendChild(row);
  });
  container.scrollTop = container.scrollHeight;
}

function openTicketChat(ticketId) {
  const popup = document.getElementById("ticketChatPopup");
  const idEl = document.getElementById("chatTicketId");
  const subjectEl = document.getElementById("chatTicketSubject");
  const input = document.getElementById("ticketChatInput");
  if (!popup || !idEl || !subjectEl) {
    return;
  }
  const ticket = tickets.find(t => t.id === ticketId);
  if (!ticket || !canCurrentUserChatWithTicket(ticket)) {
    return;
  }
  activeChatTicketId = ticketId;
  idEl.textContent = ticket.id;
  subjectEl.textContent = ticket.subject || "";
  renderChatMessages(ticket);
  popup.classList.add("open");
  if (input) {
    input.value = "";
    input.focus();
  }
}

function closeTicketChatPopup() {
  const popup = document.getElementById("ticketChatPopup");
  if (popup) {
    popup.classList.remove("open");
  }
  activeChatTicketId = null;
}

function handleChatSend() {
  if (!activeChatTicketId || !currentUser || !currentUser.email) {
    return;
  }
  const input = document.getElementById("ticketChatInput");
  if (!input) {
    return;
  }
  const text = input.value.trim();
  if (!text) {
    return;
  }
  const ticket = tickets.find(t => t.id === activeChatTicketId);
  if (!ticket || !canCurrentUserChatWithTicket(ticket)) {
    return;
  }
  if (!Array.isArray(ticket.conversation)) {
    ticket.conversation = [];
  }
  ticket.conversation.push({
    sender: currentUser.email,
    message: text,
    timestamp: new Date().toISOString()
  });
  saveTickets();
  renderChatMessages(ticket);
  input.value = "";
  input.focus();
}

function setupChatPopupEvents() {
  const popup = document.getElementById("ticketChatPopup");
  const closeBtn = document.getElementById("ticketChatClose");
  const sendBtn = document.getElementById("ticketChatSend");
  const input = document.getElementById("ticketChatInput");
  if (!popup) {
    return;
  }
  if (closeBtn) {
    closeBtn.addEventListener("click", closeTicketChatPopup);
  }
  if (sendBtn) {
    sendBtn.addEventListener("click", handleChatSend);
  }
  if (input) {
    input.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        handleChatSend();
      }
    });
  }
}

function openConfirmModal(message, onConfirm, onCancel) {
  confirmCallback = { onConfirm, onCancel };
  const overlay = document.getElementById("confirmOverlay");
  document.getElementById("confirmMessage").textContent = message;
  overlay.classList.remove("hidden");
}

function deleteTicketPermanently(ticketId) {
  if (!currentUser || typeof currentUser.role !== "string" || currentUser.role.toLowerCase() !== "admin") {
    alert("Unauthorized action.");
    return;
  }
  const index = tickets.findIndex(ticket => ticket.id === ticketId);
  if (index === -1) {
    return;
  }
  tickets.splice(index, 1);
  saveTickets();
  renderDashboard();
  renderTicketsTable();
  renderArchivedTickets();
  renderAnalytics();
  showToast("Ticket permanently deleted");
}

function requestPermanentDelete(ticketId) {
  if (!currentUser || typeof currentUser.role !== "string" || currentUser.role.toLowerCase() !== "admin") {
    return;
  }
  openConfirmModal(
    "Are you sure you want to permanently delete this ticket? This action cannot be undone.",
    () => {
      deleteTicketPermanently(ticketId);
    }
  );
}

function closeConfirmModal() {
  const overlay = document.getElementById("confirmOverlay");
  overlay.classList.add("hidden");
  confirmCallback = null;
}

function setupConfirmModalEvents() {
  document.getElementById("confirmOkButton").addEventListener("click", () => {
    if (confirmCallback && typeof confirmCallback.onConfirm === "function") {
      confirmCallback.onConfirm();
    }
    closeConfirmModal();
  });
  document.getElementById("confirmCancelButton").addEventListener("click", () => {
    if (confirmCallback && typeof confirmCallback.onCancel === "function") {
      confirmCallback.onCancel();
    }
    closeConfirmModal();
  });
}

function renderAnalytics() {
  const scoped = getScopedTickets();
  const statusCounts = {
    Open: 0,
    "In Progress": 0,
    Resolved: 0,
    Closed: 0
  };
  const priorityCounts = {
    Low: 0,
    Medium: 0,
    High: 0
  };
  scoped.forEach(t => {
    if (statusCounts[t.status] != null) {
      statusCounts[t.status] += 1;
    }
    if (priorityCounts[t.priority] != null) {
      priorityCounts[t.priority] += 1;
    }
  });

  const statusCtx = document.getElementById("statusChart").getContext("2d");
  const priorityCtx = document.getElementById("priorityChart").getContext("2d");

  if (statusChart) {
    statusChart.destroy();
  }
  if (priorityChart) {
    priorityChart.destroy();
  }

  statusChart = new Chart(statusCtx, {
    type: "pie",
    data: {
      labels: ["Open", "In Progress", "Resolved", "Closed"],
      datasets: [
        {
          data: [
            statusCounts.Open,
            statusCounts["In Progress"],
            statusCounts.Resolved,
            statusCounts.Closed
          ],
          backgroundColor: ["#dc2626", "#ea580c", "#16a34a", "#6b7280"]
        }
      ]
    },
    options: {
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            boxWidth: 14,
            font: { size: 12 }
          }
        }
      }
    }
  });

  priorityChart = new Chart(priorityCtx, {
    type: "bar",
    data: {
      labels: ["Low", "Medium", "High"],
      datasets: [
        {
          data: [
            priorityCounts.Low,
            priorityCounts.Medium,
            priorityCounts.High
          ],
          backgroundColor: ["#16a34a", "#ea580c", "#dc2626"]
        }
      ]
    },
    options: {
      plugins: {
        legend: { display: false }
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: { precision: 0 }
        }
      }
    }
  });
}

function setupResetDemo() {
  const button = document.getElementById("resetDemoButton");
  if (!button) {
    return;
  }
  button.addEventListener("click", () => {
    openConfirmModal("Reset tickets to demo data? This cannot be undone.", () => {
      tickets = createSeedTickets();
      saveTickets();
      renderDashboard();
      renderTicketsTable();
      renderAnalytics();
      showToast("Demo data reset");
    });
  });
}

function showToast(message, isError) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.remove("hidden", "error");
  if (isError) {
    el.classList.add("error");
  }
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    el.classList.add("hidden");
  }, 2500);
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, c => {
    switch (c) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return c;
    }
  });
}

function formatShortDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric"
  });
}

function formatFullDate(iso) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function init() {
  loadState();
  setupAuth();

  const hasDashboard = !!document.getElementById("dashboardSection");
  const hasLoginForm = !!document.getElementById("loginForm");
  const hasRegisterForm = !!document.getElementById("registerForm");

  const loggedInEmail =
    localStorage.getItem("loggedInUser") || (currentUser && currentUser.email) || null;

  if ((hasLoginForm || hasRegisterForm) && !hasDashboard) {
    if (loggedInEmail) {
      window.location.href = "dashboard.html";
      return;
    }
    if (hasRegisterForm) {
      const registerDepartmentSelect = document.getElementById("registerDepartment");
      if (registerDepartmentSelect) {
        enhanceSelect(registerDepartmentSelect);
      }
    }
    return;
  }

  if (!hasDashboard) {
    return;
  }

  if (!loggedInEmail) {
    window.location.href = "login.html";
    return;
  }

  if (!currentUser || currentUser.email !== loggedInEmail) {
    const allUsers = Array.isArray(users) ? users.slice() : [];
    let matched = allUsers.find(u => u.email === loggedInEmail);
    if (!matched) {
      const demoMatch = DEMO_USERS.find(u => u.email === loggedInEmail);
      if (demoMatch) {
        matched = {
          name: demoMatch.name,
          email: demoMatch.email,
          role: demoMatch.role,
          department: demoMatch.department || "",
          itRole: demoMatch.itRole || (demoMatch.department === "IT" ? "IT Support" : "")
        };
      }
    }
    if (!matched) {
      localStorage.removeItem("loggedInUser");
      currentUser = null;
      saveCurrentUser();
      window.location.href = "login.html";
      return;
    }
    currentUser = matched;
    saveCurrentUser();
  }

  setupNavigation();
  const issueCategorySelect = document.getElementById("issueCategory");
  const issueTypeSelect = document.getElementById("issueType");
  const prioritySelect = document.getElementById("ticketPriority");
  if (issueCategorySelect) {
    enhanceSelect(issueCategorySelect);
  }
  if (issueTypeSelect) {
    enhanceSelect(issueTypeSelect);
  }
  if (prioritySelect) {
    enhanceSelect(prioritySelect);
  }
  setupTicketForm();
  setupTicketsTable();
  setupArchivedTicketsTable();
  setupTicketDetailsEvents();
  setupChatPopupEvents();
  setupConfirmModalEvents();
  setupResetDemo();
  updateNavUser();
  loadNotifications();
  updateGreeting();
  renderDashboard();
  renderTicketsTable();
  renderAnalytics();
}

document.addEventListener("DOMContentLoaded", init);
