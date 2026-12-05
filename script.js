const ADMIN_EMAIL = "kt5359548@gmail.com";
const DEFAULT_INSTALLER_PATH = "./downloads/BlazeClient-Installer.exe";

const STORAGE_KEYS = {
  USERS: "blaze_users_v1",
  SESSION: "blaze_session_v1",
};

// Default installer metadata (used until admin uploads a new .exe)
let activeInstaller = {
  version: "1.2.4",
  fileName: "BlazeClient-Installer.exe",
  sizeText: "71.4 MB",
  url: DEFAULT_INSTALLER_PATH,
  isCustomBlob: false,
};

// ---------- IndexedDB for storing uploaded .exe installers locally ----------
const BlazeDB = {
  dbName: "BlazeClientDB",
  storeName: "installers",
  open() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(this.dbName, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(this.storeName);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },
  async saveInstaller(record) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, "readwrite");
      tx.objectStore(this.storeName).put(record, "latest");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },
  async getInstaller() {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, "readonly");
      const req = tx.objectStore(this.storeName).get("latest");
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  },
};

function formatBytes(bytes) {
  if (!bytes || Number.isNaN(bytes)) return "Unknown size";
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

async function loadActiveInstaller() {
  try {
    const saved = await BlazeDB.getInstaller();
    if (saved && saved.blob) {
      const blobUrl = URL.createObjectURL(saved.blob);
      activeInstaller = {
        version: saved.version,
        fileName: saved.fileName,
        sizeText: formatBytes(saved.size),
        url: blobUrl,
        isCustomBlob: true,
      };
    }
  } catch {
    // Fallback to default web installer path
  }
  renderInstallerUI();
}

// ---------- OS Selector & Direct Download ----------
function detectOS() {
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("mac")) return "macos";
  if (ua.includes("linux")) return "linux";
  return "windows";
}

let currentOS = detectOS();
const OS_LABELS = {
  windows: { label: "Windows", note: "Windows 10/11" },
  macos: { label: "macOS", note: "macOS Universal" },
  linux: { label: "Linux", note: "Linux x64" },
};

const osPills = document.querySelectorAll(".os-pill");
const primaryDownloadBtn = document.getElementById("primaryDownloadBtn");
const primaryDownloadLabel = document.getElementById("primaryDownloadLabel");
const heroMetaText = document.getElementById("heroMetaText");
const footerDownloadBtn = document.getElementById("footerDownloadBtn");

function renderInstallerUI() {
  const osInfo = OS_LABELS[currentOS];

  osPills.forEach((pill) => {
    const isActive = pill.dataset.os === currentOS;
    pill.classList.toggle("active", isActive);
    pill.setAttribute("aria-selected", String(isActive));
  });

  primaryDownloadLabel.textContent = `Download for ${osInfo.label}`;
  heroMetaText.innerHTML = `Installer: <code>${activeInstaller.fileName}</code> &bull; v${activeInstaller.version} &bull; ${activeInstaller.sizeText} &bull; ${osInfo.note}`;

  const badgeEl = document.getElementById("heroVersionBadge");
  const launcherLabelEl = document.getElementById("launcherVersionLabel");
  const adminCurrentFile = document.getElementById("adminCurrentFile");
  const adminCurrentMeta = document.getElementById("adminCurrentMeta");

  if (badgeEl) badgeEl.textContent = `v${activeInstaller.version} Official Installer • Direct Web Download`;
  if (launcherLabelEl) launcherLabelEl.textContent = `Blaze Launcher v${activeInstaller.version}`;
  if (adminCurrentFile) adminCurrentFile.textContent = activeInstaller.fileName;
  if (adminCurrentMeta) {
    adminCurrentMeta.textContent = `v${activeInstaller.version} • ${activeInstaller.sizeText} • ${
      activeInstaller.isCustomBlob ? "Uploaded by Admin" : "Default Web Installer"
    }`;
  }
}

function triggerDirectDownload() {
  const link = document.createElement("a");
  link.href = activeInstaller.url;
  link.download = activeInstaller.fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

osPills.forEach((pill) => {
  pill.addEventListener("click", () => {
    currentOS = pill.dataset.os;
    renderInstallerUI();
  });
});

primaryDownloadBtn.addEventListener("click", triggerDirectDownload);
footerDownloadBtn.addEventListener("click", triggerDirectDownload);

// ---------- Account System (Email + One-Time Code + Username + Admin) ----------
const accountMenuWrap = document.getElementById("accountMenuWrap");
const accountTriggerBtn = document.getElementById("accountTriggerBtn");
const accountDropdown = document.getElementById("accountDropdown");
const navTriggerTitle = document.getElementById("navTriggerTitle");
const navTriggerSub = document.getElementById("navTriggerSub");
const dropdownUsername = document.getElementById("dropdownUsername");
const dropdownEmail = document.getElementById("dropdownEmail");
const changeUsernameBtn = document.getElementById("changeUsernameBtn");
const navAdminBadge = document.getElementById("navAdminBadge");
const openAdminBtn = document.getElementById("openAdminBtn");
const signOutBtn = document.getElementById("signOutBtn");

const authModal = document.getElementById("authModal");
const authCloseBtn = document.getElementById("authCloseBtn");
const authStepEmail = document.getElementById("authStepEmail");
const authStepOtp = document.getElementById("authStepOtp");
const authStepUsername = document.getElementById("authStepUsername");

const authEmailInput = document.getElementById("authEmailInput");
const authEmailError = document.getElementById("authEmailError");
const authTargetEmail = document.getElementById("authTargetEmail");
const authDevBanner = document.getElementById("authDevBanner");
const authDevCode = document.getElementById("authDevCode");
const authOtpInput = document.getElementById("authOtpInput");
const authOtpError = document.getElementById("authOtpError");
const authRememberCheck = document.getElementById("authRememberCheck");
const authChangeEmailBtn = document.getElementById("authChangeEmailBtn");
const authResendBtn = document.getElementById("authResendBtn");
const authResendTimer = document.getElementById("authResendTimer");

const authUsernameEmail = document.getElementById("authUsernameEmail");
const authUsernameInput = document.getElementById("authUsernameInput");
const authUsernameError = document.getElementById("authUsernameError");

let pendingEmail = "";
let generatedOtp = "";
let resendInterval = null;

function getUsers() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.USERS) || "{}");
  } catch {
    return {};
  }
}

function saveUsers(users) {
  localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
}

function getSession() {
  const raw =
    localStorage.getItem(STORAGE_KEYS.SESSION) ||
    sessionStorage.getItem(STORAGE_KEYS.SESSION);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function setSession(user, remember) {
  const data = JSON.stringify(user);
  localStorage.removeItem(STORAGE_KEYS.SESSION);
  sessionStorage.removeItem(STORAGE_KEYS.SESSION);
  if (remember) {
    localStorage.setItem(STORAGE_KEYS.SESSION, data);
  } else {
    sessionStorage.setItem(STORAGE_KEYS.SESSION, data);
  }
}

function clearSession() {
  localStorage.removeItem(STORAGE_KEYS.SESSION);
  sessionStorage.removeItem(STORAGE_KEYS.SESSION);
}

function isAdminEmail(email) {
  return String(email || "").trim().toLowerCase() === ADMIN_EMAIL;
}

function renderAuthNav() {
  const session = getSession();
  accountDropdown.classList.add("hidden");
  accountTriggerBtn.setAttribute("aria-expanded", "false");

  if (!session) {
    navTriggerTitle.textContent = "Login";
    navTriggerSub.textContent = "Account & profile";
    navAdminBadge.classList.add("hidden");
    openAdminBtn.classList.add("hidden");
    return;
  }

  const displayName = session.username || session.email.split("@")[0];
  const admin = isAdminEmail(session.email);

  navTriggerTitle.textContent = displayName;
  navTriggerSub.textContent = admin ? "Administrator" : "Account & profile";
  dropdownUsername.textContent = displayName;
  dropdownEmail.textContent = session.email;

  navAdminBadge.classList.toggle("hidden", !admin);
  openAdminBtn.classList.toggle("hidden", !admin);
}

function showAuthStep(stepEl) {
  [authStepEmail, authStepOtp, authStepUsername].forEach((el) => el.classList.add("hidden"));
  stepEl.classList.remove("hidden");
}

function openAuthModal() {
  authEmailError.classList.add("hidden");
  authOtpError.classList.add("hidden");
  authUsernameError.classList.add("hidden");
  showAuthStep(authStepEmail);
  authModal.classList.add("open");
  authModal.setAttribute("aria-hidden", "false");
  setTimeout(() => authEmailInput.focus(), 50);
}

function closeAuthModal() {
  authModal.classList.remove("open");
  authModal.setAttribute("aria-hidden", "true");
  if (resendInterval) clearInterval(resendInterval);
}

function generateOneTimeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const block = () =>
    Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  return `${block()} ${block()} ${block()} ${block()}`;
}

function startResendCountdown() {
  if (resendInterval) clearInterval(resendInterval);
  let seconds = 30;
  authResendBtn.disabled = true;
  authResendBtn.innerHTML = `Resend in <span id="authResendTimer">${seconds}</span>s`;

  resendInterval = setInterval(() => {
    seconds -= 1;
    const timerSpan = document.getElementById("authResendTimer");
    if (seconds <= 0) {
      clearInterval(resendInterval);
      authResendBtn.disabled = false;
      authResendBtn.textContent = "Resend code";
    } else if (timerSpan) {
      timerSpan.textContent = String(seconds);
    }
  }, 1000);
}

async function sendOtpCode(email) {
  // Try Vercel serverless endpoint first; if running locally, use local preview OTP
  try {
    const res = await fetch("/api/send-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (res.ok) {
      authDevBanner.classList.add("hidden");
      generatedOtp = "__SERVER__";
      return;
    }
  } catch {
    // Local preview fallback
  }

  generatedOtp = generateOneTimeCode();
  authDevCode.textContent = generatedOtp;
  authDevBanner.classList.remove("hidden");
}

accountTriggerBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  const session = getSession();
  if (!session) {
    openAuthModal();
    return;
  }
  const isOpen = !accountDropdown.classList.toggle("hidden");
  accountTriggerBtn.setAttribute("aria-expanded", String(isOpen));
});

document.addEventListener("click", (e) => {
  if (!accountMenuWrap.contains(e.target)) {
    accountDropdown.classList.add("hidden");
    accountTriggerBtn.setAttribute("aria-expanded", "false");
  }
});

changeUsernameBtn.addEventListener("click", () => {
  const session = getSession();
  if (!session) return;
  accountDropdown.classList.add("hidden");
  pendingEmail = session.email;
  authUsernameEmail.textContent = session.email;
  authUsernameInput.value = session.username || "";
  authUsernameError.classList.add("hidden");
  showAuthStep(authStepUsername);
  authModal.classList.add("open");
  authModal.setAttribute("aria-hidden", "false");
  setTimeout(() => authUsernameInput.focus(), 50);
});

authCloseBtn.addEventListener("click", closeAuthModal);
authModal.addEventListener("click", (e) => {
  if (e.target === authModal) closeAuthModal();
});

authStepEmail.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = authEmailInput.value.trim().toLowerCase();
  if (!email || !email.includes("@")) {
    authEmailError.textContent = "Please enter a valid email address.";
    authEmailError.classList.remove("hidden");
    return;
  }

  pendingEmail = email;
  authTargetEmail.textContent = email;
  authOtpInput.value = "";
  authOtpError.classList.add("hidden");

  await sendOtpCode(email);
  showAuthStep(authStepOtp);
  startResendCountdown();
  setTimeout(() => authOtpInput.focus(), 50);
});

authChangeEmailBtn.addEventListener("click", () => {
  if (resendInterval) clearInterval(resendInterval);
  showAuthStep(authStepEmail);
  authEmailInput.focus();
});

authResendBtn.addEventListener("click", async () => {
  await sendOtpCode(pendingEmail);
  startResendCountdown();
});

authStepOtp.addEventListener("submit", async (e) => {
  e.preventDefault();
  const entered = authOtpInput.value.replace(/\s+/g, "").toUpperCase();
  const expected = generatedOtp.replace(/\s+/g, "").toUpperCase();

  let verified = false;
  if (generatedOtp === "__SERVER__") {
    try {
      const res = await fetch("/api/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: pendingEmail, code: authOtpInput.value.trim() }),
      });
      verified = res.ok;
    } catch {
      verified = false;
    }
  } else {
    verified = entered === expected;
  }

  if (!verified) {
    authOtpError.textContent = "Invalid one-time code. Please try again.";
    authOtpError.classList.remove("hidden");
    return;
  }

  const users = getUsers();
  const existing = users[pendingEmail];

  if (existing && existing.username) {
    setSession(existing, authRememberCheck.checked);
    renderAuthNav();
    closeAuthModal();
  } else {
    authUsernameEmail.textContent = pendingEmail;
    authUsernameInput.value = isAdminEmail(pendingEmail) ? "AdminBlaze" : "";
    showAuthStep(authStepUsername);
    setTimeout(() => authUsernameInput.focus(), 50);
  }
});

authStepUsername.addEventListener("submit", (e) => {
  e.preventDefault();
  const username = authUsernameInput.value.trim();
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    authUsernameError.textContent = "Use 3–20 letters, numbers, or underscores.";
    authUsernameError.classList.remove("hidden");
    return;
  }

  const users = getUsers();
  const userRecord = {
    email: pendingEmail,
    username,
    role: isAdminEmail(pendingEmail) ? "admin" : "user",
    createdAt: new Date().toISOString(),
  };
  users[pendingEmail] = userRecord;
  saveUsers(users);
  setSession(userRecord, authRememberCheck.checked);
  renderAuthNav();
  closeAuthModal();
});

signOutBtn.addEventListener("click", () => {
  clearSession();
  renderAuthNav();
});

// ---------- Admin Panel (kt5359548@gmail.com only) ----------
const adminModal = document.getElementById("adminModal");
const adminCloseBtn = document.getElementById("adminCloseBtn");
const adminUploadForm = document.getElementById("adminUploadForm");
const adminVersionInput = document.getElementById("adminVersionInput");
const adminFileInput = document.getElementById("adminFileInput");
const adminUploadStatus = document.getElementById("adminUploadStatus");
const adminUsersCount = document.getElementById("adminUsersCount");
const adminUsersList = document.getElementById("adminUsersList");

function renderAdminUsers() {
  const users = Object.values(getUsers());
  adminUsersCount.textContent = String(users.length);
  adminUsersList.innerHTML = "";

  if (users.length === 0) {
    const li = document.createElement("li");
    li.textContent = "No accounts registered yet.";
    adminUsersList.appendChild(li);
    return;
  }

  users.forEach((u) => {
    const li = document.createElement("li");
    li.innerHTML = `<strong>${u.username}</strong><span>${u.email}${u.role === "admin" ? " (Admin)" : ""}</span>`;
    adminUsersList.appendChild(li);
  });
}

openAdminBtn.addEventListener("click", () => {
  const session = getSession();
  if (!session || !isAdminEmail(session.email)) return;
  adminUploadStatus.classList.add("hidden");
  renderAdminUsers();
  renderInstallerUI();
  adminModal.classList.add("open");
  adminModal.setAttribute("aria-hidden", "false");
});

adminCloseBtn.addEventListener("click", () => {
  adminModal.classList.remove("open");
  adminModal.setAttribute("aria-hidden", "true");
});

adminModal.addEventListener("click", (e) => {
  if (e.target === adminModal) {
    adminModal.classList.remove("open");
    adminModal.setAttribute("aria-hidden", "true");
  }
});

adminUploadForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const session = getSession();
  if (!session || !isAdminEmail(session.email)) return;

  const file = adminFileInput.files && adminFileInput.files[0];
  const version = adminVersionInput.value.trim() || "1.2.5";
  if (!file) return;

  try {
    await BlazeDB.saveInstaller({
      version,
      fileName: file.name,
      size: file.size,
      blob: file,
      uploadedAt: new Date().toISOString(),
      uploadedBy: session.email,
    });

    await loadActiveInstaller();
    adminUploadStatus.textContent = `Published ${file.name} (v${version})! Clicking Download now downloads this file.`;
    adminUploadStatus.classList.remove("hidden");
    adminUploadStatus.classList.add("success");
    adminFileInput.value = "";
  } catch {
    adminUploadStatus.textContent = "Failed to save installer file.";
    adminUploadStatus.classList.remove("hidden", "success");
  }
});

// ---------- FAQ, Mobile Menu, Launcher Preview ----------
document.querySelectorAll(".faq-question").forEach((btn) => {
  btn.addEventListener("click", () => {
    const item = btn.closest(".faq-item");
    const isOpen = item.classList.toggle("open");
    btn.setAttribute("aria-expanded", String(isOpen));
  });
});

const mobileMenuBtn = document.getElementById("mobileMenuBtn");
const mobileDrawer = document.getElementById("mobileDrawer");

mobileMenuBtn.addEventListener("click", () => {
  const isOpen = mobileDrawer.classList.toggle("open");
  mobileMenuBtn.setAttribute("aria-expanded", String(isOpen));
});

document.querySelectorAll(".mobile-link").forEach((link) => {
  link.addEventListener("click", () => {
    mobileDrawer.classList.remove("open");
    mobileMenuBtn.setAttribute("aria-expanded", "false");
  });
});

const simLaunchBtn = document.getElementById("simLaunchBtn");
simLaunchBtn.addEventListener("click", () => {
  simLaunchBtn.textContent = "LAUNCHING...";
  simLaunchBtn.disabled = true;
  setTimeout(() => {
    simLaunchBtn.textContent = "RUNNING";
    setTimeout(() => {
      simLaunchBtn.textContent = "LAUNCH";
      simLaunchBtn.disabled = false;
    }, 1400);
  }, 900);
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeAuthModal();
    adminModal.classList.remove("open");
    adminModal.setAttribute("aria-hidden", "true");
  }
});

// Initialize
renderAuthNav();
loadActiveInstaller();
