const GITHUB_OWNER = "H4K4ISHIN";
const GITHUB_REPO = "Blaze-Client";
const GITHUB_RELEASES_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;
const GITHUB_LATEST_INSTALLER = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest/download/BlazeClient-Installer.exe`;
const GITHUB_LATEST_ZIP = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest/download/BlazeClient-Update.zip`;

function formatBytes(bytes) {
  if (!bytes || Number.isNaN(bytes)) return "Unknown size";
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

function cleanDigest(digest) {
  if (!digest) return "Check GitHub Release page for SHA-256";
  return digest.replace(/^sha256:/i, "");
}

// Fallback release data (synced from H4K4ISHIN/Blaze-Client v1.2.4)
const RELEASES = {
  stable: {
    version: "1.2.4",
    releaseUrl: `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`,
    windows: {
      label: "Windows",
      subtitle: "v1.2.4 • Windows 10 / 11 (x64)",
      fileName: "BlazeClient-Installer.exe",
      meta: "71.4 MB • Windows 10/11",
      checksum: "04a8a2ce72d1e28fdf15a3129c067a1cda6f5af904025fea2b1b402cbd9f3550",
      url: GITHUB_LATEST_INSTALLER,
    },
    macos: {
      label: "macOS",
      subtitle: "v1.2.4 • Portable Archive (macOS / Manual)",
      fileName: "BlazeClient-Update.zip",
      meta: "5.8 MB • Universal Archive",
      checksum: "52bef89056f010cb32e91a7412bb49e2093bd50bae5c1f13d556f0c1867cb1c5",
      url: GITHUB_LATEST_ZIP,
    },
    linux: {
      label: "Linux",
      subtitle: "v1.2.4 • Portable Archive (Linux / Manual)",
      fileName: "BlazeClient-Update.zip",
      meta: "5.8 MB • Portable Archive",
      checksum: "52bef89056f010cb32e91a7412bb49e2093bd50bae5c1f13d556f0c1867cb1c5",
      url: GITHUB_LATEST_ZIP,
    },
  },
  beta: {
    version: "1.2.4",
    isFallbackToStable: true,
    releaseUrl: `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`,
    windows: {
      label: "Windows",
      subtitle: "v1.2.4 • Latest Stable (No Beta Published)",
      fileName: "BlazeClient-Installer.exe",
      meta: "71.4 MB • Windows 10/11",
      checksum: "04a8a2ce72d1e28fdf15a3129c067a1cda6f5af904025fea2b1b402cbd9f3550",
      url: GITHUB_LATEST_INSTALLER,
    },
    macos: {
      label: "macOS",
      subtitle: "v1.2.4 • Portable Archive (No Beta Published)",
      fileName: "BlazeClient-Update.zip",
      meta: "5.8 MB • Universal Archive",
      checksum: "52bef89056f010cb32e91a7412bb49e2093bd50bae5c1f13d556f0c1867cb1c5",
      url: GITHUB_LATEST_ZIP,
    },
    linux: {
      label: "Linux",
      subtitle: "v1.2.4 • Portable Archive (No Beta Published)",
      fileName: "BlazeClient-Update.zip",
      meta: "5.8 MB • Portable Archive",
      checksum: "52bef89056f010cb32e91a7412bb49e2093bd50bae5c1f13d556f0c1867cb1c5",
      url: GITHUB_LATEST_ZIP,
    },
  },
};

function pickAsset(assets, patterns) {
  for (const pattern of patterns) {
    const found = assets.find((a) => pattern.test(a.name));
    if (found) return found;
  }
  return assets[0] || null;
}

function mapReleaseToChannel(release, isFallbackToStable = false) {
  const version = (release.tag_name || release.name || "latest").replace(/^v/i, "");
  const assets = Array.isArray(release.assets) ? release.assets : [];

  const winAsset = pickAsset(assets, [/\.exe$/i, /\.msi$/i, /installer/i, /\.zip$/i]);
  const macAsset = pickAsset(assets, [/\.dmg$/i, /\.pkg$/i, /mac/i, /update\.zip$/i, /\.zip$/i]);
  const linuxAsset = pickAsset(assets, [/\.AppImage$/i, /\.deb$/i, /\.tar\.gz$/i, /linux/i, /update\.zip$/i, /\.zip$/i]);

  const buildEntry = (label, asset, fallbackDesc, osNote) => {
    if (!asset) {
      return {
        label,
        subtitle: `v${version} • ${osNote}`,
        fileName: "GitHub Release Page",
        meta: fallbackDesc,
        checksum: "Check GitHub Release page for SHA-256",
        url: release.html_url || `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`,
      };
    }
    return {
      label,
      subtitle: `v${version} • ${osNote}${isFallbackToStable ? " (Latest Stable)" : ""}`,
      fileName: asset.name,
      meta: `${formatBytes(asset.size)} • ${fallbackDesc}`,
      checksum: cleanDigest(asset.digest),
      url: asset.browser_download_url,
    };
  };

  return {
    version,
    isFallbackToStable,
    releaseUrl: release.html_url,
    windows: buildEntry("Windows", winAsset, "Windows 10/11", "Windows 10 / 11 (x64)"),
    macos: buildEntry("macOS", macAsset, "macOS / Archive", macAsset && /\.(dmg|pkg)$/i.test(macAsset.name) ? "macOS Universal" : "Portable Archive (macOS)"),
    linux: buildEntry("Linux", linuxAsset, "Linux / Archive", linuxAsset && /\.(AppImage|deb|tar\.gz)$/i.test(linuxAsset.name) ? "Linux (x86_64)" : "Portable Archive (Linux)"),
  };
}

async function syncGitHubReleases() {
  try {
    const res = await fetch(GITHUB_RELEASES_API, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!res.ok) return;

    const releases = await res.json();
    if (!Array.isArray(releases) || releases.length === 0) return;

    const published = releases.filter((r) => !r.draft);
    const latestStable = published.find((r) => !r.prerelease) || published[0];
    const latestBeta = published.find((r) => r.prerelease);

    if (latestStable) {
      RELEASES.stable = mapReleaseToChannel(latestStable, false);
      const v = RELEASES.stable.version;
      const badgeEl = document.getElementById("heroVersionBadge");
      const launcherLabelEl = document.getElementById("launcherVersionLabel");
      const ctaSubtitleEl = document.getElementById("ctaSubtitle");

      if (badgeEl) badgeEl.textContent = `v${v} Released • Auto-synced with GitHub Releases`;
      if (launcherLabelEl) launcherLabelEl.textContent = `Blaze Launcher v${v}`;
      if (ctaSubtitleEl) ctaSubtitleEl.textContent = `Download Blaze Client v${v} directly from GitHub.`;
    }

    if (latestBeta) {
      RELEASES.beta = mapReleaseToChannel(latestBeta, false);
    } else if (latestStable) {
      RELEASES.beta = mapReleaseToChannel(latestStable, true);
    }

    renderOSState();
    if (modal.classList.contains("open")) {
      renderModalState();
    }
  } catch {
    // Keep built-in fallback pointing to /releases/latest/download/
  }
}

function detectOS() {
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("mac")) return "macos";
  if (ua.includes("linux")) return "linux";
  return "windows";
}

let currentOS = detectOS();
let currentChannel = "stable";

const osPills = document.querySelectorAll(".os-pill");
const primaryDownloadBtn = document.getElementById("primaryDownloadBtn");
const primaryDownloadLabel = document.getElementById("primaryDownloadLabel");
const heroMetaText = document.getElementById("heroMetaText");
const footerDownloadBtn = document.getElementById("footerDownloadBtn");

const modal = document.getElementById("downloadModal");
const modalCloseBtn = document.getElementById("modalCloseBtn");
const modalSubtitle = document.getElementById("modalSubtitle");
const modalFileName = document.getElementById("modalFileName");
const modalFileSize = document.getElementById("modalFileSize");
const modalChecksum = document.getElementById("modalChecksum");
const modalDirectDownloadBtn = document.getElementById("modalDirectDownloadBtn");
const copyChecksumBtn = document.getElementById("copyChecksumBtn");
const channelBtns = document.querySelectorAll(".channel-btn");

function renderOSState() {
  const pkg = RELEASES.stable[currentOS];

  osPills.forEach((pill) => {
    const isActive = pill.dataset.os === currentOS;
    pill.classList.toggle("active", isActive);
    pill.setAttribute("aria-selected", String(isActive));
  });

  primaryDownloadLabel.textContent = `Download for ${pkg.label}`;
  heroMetaText.innerHTML = `Installer: <code>${pkg.fileName}</code> &bull; ${pkg.meta}`;
}

function renderModalState() {
  const pkg = RELEASES[currentChannel][currentOS];
  modalSubtitle.textContent = pkg.subtitle;
  modalFileName.textContent = pkg.fileName;
  modalFileSize.textContent = `${pkg.meta} • GitHub Release`;
  modalChecksum.textContent = pkg.checksum;
  modalDirectDownloadBtn.setAttribute("href", pkg.url);
  modalDirectDownloadBtn.setAttribute("download", pkg.fileName);

  channelBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.channel === currentChannel);
  });
}

function triggerDownload(url, fileName) {
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName || "";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function openModalAndDownload() {
  const pkg = RELEASES[currentChannel][currentOS];
  if (pkg && pkg.url) {
    triggerDownload(pkg.url, pkg.fileName);
  }
}

function closeModal() {
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
}

osPills.forEach((pill) => {
  pill.addEventListener("click", () => {
    currentOS = pill.dataset.os;
    renderOSState();
  });
});

primaryDownloadBtn.addEventListener("click", openModalAndDownload);
footerDownloadBtn.addEventListener("click", openModalAndDownload);
modalCloseBtn.addEventListener("click", closeModal);

modal.addEventListener("click", (e) => {
  if (e.target === modal) closeModal();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && modal.classList.contains("open")) {
    closeModal();
  }
});

channelBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    currentChannel = btn.dataset.channel;
    renderModalState();
  });
});

copyChecksumBtn.addEventListener("click", async () => {
  const text = modalChecksum.textContent;
  try {
    await navigator.clipboard.writeText(text);
    copyChecksumBtn.textContent = "Copied!";
    setTimeout(() => {
      copyChecksumBtn.textContent = "Copy";
    }, 1600);
  } catch {
    copyChecksumBtn.textContent = "Failed";
  }
});

// FAQ Accordion
document.querySelectorAll(".faq-question").forEach((btn) => {
  btn.addEventListener("click", () => {
    const item = btn.closest(".faq-item");
    const isOpen = item.classList.toggle("open");
    btn.setAttribute("aria-expanded", String(isOpen));
  });
});

// Mobile Drawer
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

// Launcher Preview Micro-interaction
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

// Initialize on load & sync latest release from GitHub
renderOSState();
syncGitHubReleases();
