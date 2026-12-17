(() => {
  "use strict";

  let isHomeLoaded = false;
  let isProjectsLoaded = false;
  let projectScrollTimer = null;

  const VALID_PAGES = new Set(["home", "projects", "contact"]);

  /* -------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------- */

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeAttr(value) {
    return escapeHtml(value).replace(/`/g, "&#96;");
  }

  async function fetchJson(url) {
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) {
      throw new Error(`Failed to load ${url} (${res.status})`);
    }
    return res.json();
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = applyCareerYears(value);
  }

  function showLoadError(message) {
    const main = document.getElementById("main-content");
    if (!main) return;
    let banner = document.getElementById("load-error");
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "load-error";
      banner.className = "load-error";
      banner.setAttribute("role", "alert");
      main.prepend(banner);
    }
    banner.textContent = message;
  }

  function hideLoader() {
    const loader = document.getElementById("loading-overlay");
    if (!loader) return;
    loader.classList.add("is-hidden");
    window.setTimeout(() => {
      loader.style.display = "none";
    }, 350);
  }

  function youtubeEmbedUrl(url) {
    return String(url || "").replace("www.youtube.com", "www.youtube-nocookie.com");
  }

  function projectSlug(title) {
    return String(title || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
  }

  function careerYearsLabel() {
    const now = new Date();
    let years = now.getFullYear() - 2007;
    if (now.getMonth() < 3) years -= 1;
    return `${Math.max(years, 0)}+`;
  }

  function applyCareerYears(value) {
    return String(value ?? "").replaceAll("{{years}}", careerYearsLabel());
  }

  const MONTH_NAMES = {
    jan: "January", feb: "February", mar: "March", apr: "April",
    may: "May", jun: "June", jul: "July", aug: "August",
    sep: "September", sept: "September", oct: "October",
    nov: "November", dec: "December",
  };

  function expandMonths(text) {
    return String(text || "").replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec)\b/g, (month) => MONTH_NAMES[month.toLowerCase()]);
  }

  function splitDuration(duration) {
    const pieces = String(duration || "").split("·");
    const range = expandMonths(pieces[0].trim()).replace(/\s*[–—-]\s*/g, " to ");
    let tenure = pieces.slice(1).join(" ").trim();
    tenure = tenure
      .replace(/\bmonths\b/gi, "Months")
      .replace(/\byears\b/gi, "Years")
      .replace(/\byear\b/gi, "Year");
    if (tenure && !/experience/i.test(tenure)) tenure = `${tenure} Experience`;
    return { range, tenure };
  }

  function platformSummary(projects) {
    if (!projects.length) return "";
    if (projects.length === 1) {
      return (projects[0].platforms || []).map((platform) => platform.name).filter(Boolean).join(", ");
    }
    const order = [];
    const seen = new Set();
    const add = (name) => {
      if (!name || seen.has(name)) return;
      seen.add(name);
      order.push(name);
    };
    projects.forEach((project) => {
      (project.platforms || []).forEach((platform) => {
        const name = platform.name || "";
        if (name === "Android" || name === "iOS") add("Mobile");
        else if (name === "PC-Steam" || name === "Steam") add("PC-Steam");
        else if (name === "PC") add("PC");
        else if (name === "HTML5" || name === "Web") add("Web");
        else if (/PS|PSP|Xbox|Switch/i.test(name)) add("Console");
        else add(name);
      });
    });
    return order.join(", ");
  }

  function releasedLine(projects) {
    const released = (projects || []).filter((project) => project.released === true);
    const games = released.length === 1 ? "1 Released Game" : `${released.length} Released Games`;
    const platforms = platformSummary(released);
    return platforms ? `${games} | ${platforms}` : games;
  }

  /* -------------------------------------------------------------------------
     Navigation
     ------------------------------------------------------------------------- */

  const PAGE_TITLES = {
    home: "Prakash Angappan | Head of Engineering | Game Development",
    projects: "Projects | Prakash Angappan",
    contact: "Contact | Prakash Angappan",
  };

  let pendingProjectTitle = null;

  function focusHeading(page, pageId) {
    const heading =
      pageId === "contact"
        ? document.getElementById("contact-heading")
        : page.querySelector("h1");
    if (!heading) return;
    heading.setAttribute("tabindex", "-1");
    heading.focus({ preventScroll: true });
  }

  function scrollToProject(projectTitle) {
    if (projectScrollTimer) {
      clearInterval(projectScrollTimer);
      projectScrollTimer = null;
    }

    const slug = projectSlug(projectTitle);
    let attempts = 0;

    projectScrollTimer = setInterval(() => {
      attempts += 1;
      const target = document.getElementById(`project-${slug}`);
      if (target) {
        clearInterval(projectScrollTimer);
        projectScrollTimer = null;
        pendingProjectTitle = null;
        const panel = target.closest(".company-panel");
        if (panel) {
          openCompany(panel, true);
          if (target.classList.contains("project-solo")) {
            window.setTimeout(() => {
              target.scrollIntoView({ behavior: "smooth", block: "start" });
            }, 400);
          } else {
            selectProject(panel, slug, { force: true, scroll: true });
          }
        }
      } else if (attempts > 50) {
        clearInterval(projectScrollTimer);
        projectScrollTimer = null;
        pendingProjectTitle = null;
      }
    }, 100);
  }

  function showPage(pageId, options = {}) {
    const targetId = pageId === "contact" ? "home" : pageId;

    document.querySelectorAll(".page-section").forEach((section) => {
      section.classList.add("is-hidden");
      section.style.display = "none";
    });

    document.querySelectorAll(".nav-link[data-page]").forEach((link) => {
      const active = link.dataset.page === pageId;
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });

    const page = document.getElementById(targetId);
    if (!page) return;

    page.classList.remove("is-hidden");
    page.style.display = "block";
    document.title = PAGE_TITLES[pageId] || PAGE_TITLES.home;
    document.body.classList.remove("view-home", "view-projects", "view-contact");
    document.body.classList.add(`view-${pageId === "projects" || pageId === "contact" ? pageId : "home"}`);

    if (!options.fromHash && location.hash !== `#${pageId}`) {
      location.hash = pageId;
      return;
    }

    if (pendingProjectTitle && pageId === "projects") {
      scrollToProject(pendingProjectTitle);
    } else if (pageId === "contact") {
      window.setTimeout(() => {
        document.getElementById("contact")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    } else {
      const scrollTop = () => window.scrollTo({ top: 0, behavior: "instant" });
      scrollTop();
      window.requestAnimationFrame(scrollTop);
    }

    if (!options.skipFocus) focusHeading(page, pageId);

    if (targetId === "home" && !isHomeLoaded) loadHomeData();
    if (targetId === "projects" && !isProjectsLoaded) loadProjectsData();
  }

  function navigateToProject(projectTitle) {
    pendingProjectTitle = projectTitle;
    if (location.hash === "#projects") {
      showPage("projects", { fromHash: true });
    } else {
      location.hash = "projects";
    }
  }

  /* -------------------------------------------------------------------------
     Home
     ------------------------------------------------------------------------- */

  function renderStats(stats) {
    return (stats || [])
      .map(
        (stat) => `
      <div class="stat">
        <div class="stat-number">${escapeHtml(applyCareerYears(stat.value))}</div>
        <div class="stat-label">${escapeHtml(stat.label)}</div>
      </div>`
      )
      .join("");
  }

  function renderActions(actions) {
    if (!actions || !actions.length) return "";

    const downloadAction = actions.find((a) => a.type === "download");
    const otherActions = actions.filter((a) => a.type !== "download");
    const parts = [];

    if (downloadAction) {
      parts.push(`
        <a href="${escapeAttr(downloadAction.link)}" class="btn-action" download>
          <img src="${escapeAttr(downloadAction.icon)}" class="action-icon" alt="" loading="lazy" decoding="async" width="18" height="18">
          ${escapeHtml(downloadAction.label)}
        </a>`);
    }

    otherActions.forEach((action) => {
      const external = action.link.startsWith("http");
      const rel = external ? ' target="_blank" rel="noopener noreferrer"' : "";
      parts.push(`
        <a href="${escapeAttr(action.link)}" class="btn-action"${rel}>
          <img src="${escapeAttr(action.icon)}" class="action-icon" alt="" loading="lazy" decoding="async" width="18" height="18">
          ${escapeHtml(action.label)}
        </a>`);
    });

    return parts.join("");
  }

  function renderSkillIcon(item) {
    if (item.icon) {
      return `<img src="${escapeAttr(item.icon)}" alt="" loading="lazy" decoding="async" width="48" height="48">`;
    }
    const abbr = escapeHtml(item.abbr || item.name.slice(0, 3));
    return `<span class="skill-icon-fallback" aria-hidden="true">${abbr}</span>`;
  }

  function renderTechGrid(techStack) {
    const categoryOrder = ["programming_engines", "ai_workflows", "platforms", "tools"];
    return categoryOrder
      .map((key) => {
        const category = techStack[key];
        if (!category) return "";
        const itemsHtml = (category.items || [])
          .map(
            (item) => `
          <div class="skill-item">
            ${renderSkillIcon(item)}
            <span>${escapeHtml(item.name)}</span>
          </div>`
          )
          .join("");

        return `
          <section class="tech-card">
            <h3 class="skill-group-title">${escapeHtml(category.title)}</h3>
            <div class="skills-container">${itemsHtml}</div>
          </section>`;
      })
      .join("");
  }

  function renderDetailCard(item) {
    const badge = item.badge
      ? `<span class="team-badge-inline">${escapeHtml(item.badge)}</span>`
      : "";

    return `
      <article class="detail-card">
        <div class="project-header-row">
          <div class="header-left-group">
            <h3>${escapeHtml(item.title)}</h3>
            ${badge}
          </div>
        </div>
        <p class="project-description">${escapeHtml(item.desc)}</p>
      </article>`;
  }

  function renderDetailCards(items) {
    return (items || []).map(renderDetailCard).join("");
  }

  const LINE_ICONS = {
    user: '<circle cx="12" cy="8" r="3.2"/><path d="M5.5 19.2c.8-3.1 3.1-4.6 6.5-4.6s5.7 1.5 6.5 4.6"/>',
    users: '<circle cx="9" cy="9" r="2.3"/><circle cx="16" cy="10" r="1.9"/><path d="M4.6 18.4c.6-2.5 2.3-3.7 4.4-3.7s3.8 1.2 4.4 3.7"/><path d="M13.8 14.8c1.5-.2 2.9.5 3.6 2.5"/>',
    shield: '<path d="M12 3.6 18.8 6.2v5.1c0 4-2.7 6.9-6.8 8.6-4.1-1.7-6.8-4.6-6.8-8.6V6.2L12 3.6z"/>',
    cycle: '<path d="M19 8.2A7 7 0 0 0 7.2 6.2"/><path d="M5 15.8A7 7 0 0 0 16.8 17.8"/><path d="M19 4.8v3.6h-3.6M5 19.2v-3.6h3.6"/>',
    release: '<path d="M4.8 9.2h14.4v9.2H4.8z"/><path d="M4.8 12.6h14.4M12 9.2V5.4M9.4 7.2 12 5l2.6 2.2"/>',
    budget: '<path d="M5 7.5h14v9H5z"/><path d="M8 7.5V6.2A1.8 1.8 0 0 1 9.8 4.4h4.4A1.8 1.8 0 0 1 16 6.2v1.3M12 10.2v4.2M10.4 11.4h2.6a1.3 1.3 0 0 1 0 2.6H11"/>',
    nodes: '<circle cx="6" cy="8" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="12" cy="17" r="2"/><path d="M8 8.6h8M7.4 9.6l3.4 5.6M16.6 9.6l-3.4 5.6"/>',
    trend: '<path d="M4.5 16.5 9.2 11l3.2 3.2 6.6-7.2"/><path d="M14.2 7h4.8v4.8"/>',
    checklist: '<path d="M9 7.2h9.5M9 12h9.5M9 16.8h9.5"/><path d="m4.6 7.2 1.2 1.2 2-2.2M4.6 12l1.2 1.2 2-2.2M4.6 16.8l1.2 1.2 2-2.2"/>',
  };

  function lineIcon(name, className) {
    const paths = LINE_ICONS[name] || LINE_ICONS.user;
    return `<svg class="${className}" viewBox="0 0 24 24" width="56" height="56" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  }

  const COMPETENCY_ICONS = {
    "Team Building & Mentorship": "users",
    "LiveOps & Release Mgmt": "release",
    "Budgeting & Resources": "budget",
    "Cross Functional Leadership": "nodes",
    "Career Progression & OKRs": "trend",
    "Scope & Priority Planning": "checklist",
    "Agile / Scrum": "cycle",
    "Risk & Production Stability": "shield",
  };

  function renderBadgeGrid(items) {
    return (items || [])
      .map(
        (item) => `
      <div class="mgmt-badge">
        ${lineIcon(COMPETENCY_ICONS[item.name] || "user", "mgmt-badge-icon")}
        <span class="mgmt-text-label">${escapeHtml(item.name)}</span>
      </div>`
      )
      .join("");
  }

  function renderFeatured(projects) {
    return (projects || [])
      .map((proj) => {
        const title = escapeHtml(proj.title);
        const titleAttr = escapeAttr(proj.title);
        const meta = [proj.platform, proj.technology].filter(Boolean).join(" | ");
        const metaHtml = meta ? `<span class="featured-meta">${escapeHtml(meta)}</span>` : "";
        const label = meta ? `View ${proj.title}, ${meta}` : `View ${proj.title} details`;
        return `
        <button type="button" class="featured-project-card glass-card" data-project-title="${titleAttr}" aria-label="${escapeAttr(label)}">
          <div class="featured-banner-wrapper">
            <img src="${escapeAttr(proj.image)}" alt="${titleAttr}" loading="lazy" decoding="async" width="480" height="480">
          </div>
          <div class="featured-footer">
            <span class="featured-title">${title}</span>
            ${metaHtml}
          </div>
        </button>`;
      })
      .join("");
  }

  async function loadHomeData() {
    try {
      const [homeData, contactData] = await Promise.all([
        fetchJson("home.json"),
        fetchJson("contact.json"),
      ]);

      const heroImg = document.getElementById("hero-img");
      if (heroImg && homeData.hero?.profile_img) {
        heroImg.src = homeData.hero.profile_img;
        heroImg.decoding = "async";
      }

      setText("hero-name", homeData.hero?.name);
      setText("hero-title", homeData.hero?.title);
      setText("hero-summary", homeData.hero?.summary);

      const statsContainer = document.getElementById("hero-stats");
      if (statsContainer) statsContainer.innerHTML = renderStats(homeData.hero?.stats);

      const introEl = document.getElementById("contact-intro");
      if (introEl) {
        const intro = contactData.contact?.intro || contactData.contact?.location || "";
        introEl.textContent = intro;
      }

      const actionRow = document.getElementById("action-row");
      if (actionRow) actionRow.innerHTML = renderActions(contactData.actions);

      const techContainer = document.getElementById("tech-grid");
      if (techContainer) techContainer.innerHTML = renderTechGrid(homeData.tech_stack || {});

      const featuredContainer = document.getElementById("featured-grid");
      if (featuredContainer) {
        featuredContainer.innerHTML = renderFeatured(homeData.featured_projects);
        featuredContainer.querySelectorAll("[data-project-title]").forEach((btn) => {
          btn.addEventListener("click", () => {
            navigateToProject(btn.getAttribute("data-project-title"));
          });
        });
      }

      const competenciesGrid = document.getElementById("core-competencies-grid");
      if (competenciesGrid) {
        competenciesGrid.innerHTML = renderBadgeGrid(homeData.core_competencies);
      }

      const achievementsList = document.getElementById("key-achievements-list");
      if (achievementsList) {
        achievementsList.innerHTML = renderDetailCards(homeData.key_achievements);
      }

      isHomeLoaded = true;
    } catch (err) {
      console.error("Error loading home data:", err);
      showLoadError("Unable to load portfolio content. Please refresh the page.");
    } finally {
      hideLoader();
      if (location.hash === "#contact") {
        document.getElementById("contact")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }

  /* -------------------------------------------------------------------------
     Projects
     ------------------------------------------------------------------------- */

  function youtubeId(url) {
    const match = String(url || "").match(/\/embed\/([^?&/]+)/);
    return match ? match[1] : "";
  }

  function projectLink(proj) {
    if (proj.link && proj.link.url && proj.link.url !== "#") return proj.link;
    const id = youtubeId(proj.video);
    if (!id) return null;
    return { label: proj.link?.label || "YouTube", url: `https://www.youtube.com/watch?v=${id}` };
  }

  function isYoutubeLink(link) {
    return Boolean(link && /(?:youtube\.com|youtu\.be)/i.test(link.url || ""));
  }

  function projectLinkItems(proj) {
    const items = [];
    const primary = proj.link && proj.link.url && proj.link.url !== "#" ? proj.link : null;
    if (primary) items.push(primary);
    const id = youtubeId(proj.video);
    if (id) {
      const watch = `https://www.youtube.com/watch?v=${id}`;
      const listed = items.some((item) => item.url === watch || (isYoutubeLink(item) && String(item.url).includes(id)));
      if (!listed) items.push({ label: "YouTube", url: watch });
    }
    if (!items.length) {
      const fallback = projectLink(proj);
      if (fallback) items.push(fallback);
    }
    return items;
  }

  function linkIcon(link) {
    const url = String(link.url || "");
    const label = String(link.label || "");
    if (/steampowered\.com/i.test(url) || /^steam$/i.test(label)) return "images/storeicons/cropped/steam.png";
    if (/play\.google\.com/i.test(url) || /play\s*store/i.test(label)) return "images/storeicons/cropped/google-play.png";
    if (/apps\.apple\.com/i.test(url) || /app\s*store/i.test(label)) return "images/storeicons/cropped/apple.png";
    if (/(?:youtube\.com|youtu\.be)/i.test(url) || /youtube/i.test(label)) return "images/storeicons/cropped/youtube.png";
    if (/ixiegaming\.com/i.test(url) || /ixie/i.test(label)) return "images/storeicons/cropped/ixie.png";
    return "";
  }

  function linkButtons(proj) {
    return projectLinkItems(proj).map((link) => {
      const label = `View on ${link.label}`;
      const icon = linkIcon(link);
      if (!icon) {
        return `<a class="project-outbound" href="${escapeAttr(link.url)}" target="_blank" rel="noopener noreferrer" title="${escapeAttr(label)}" aria-label="${escapeAttr(label)}">${escapeHtml(link.label)}</a>`;
      }
      const steam = /steam\.png$/i.test(icon);
      const youtube = /youtube\.png$/i.test(icon);
      const ixie = /ixie\.png$/i.test(icon);
      const kind = steam ? " is-framed" : youtube ? " is-youtube" : ixie ? " is-ixie" : "";
      const text = steam
        ? `<span>Steam</span>`
        : `<span class="project-link-label">${escapeHtml(link.label)}</span>`;
      return `<a class="project-outbound is-store${kind}" href="${escapeAttr(link.url)}" target="_blank" rel="noopener noreferrer" title="${escapeAttr(label)}" aria-label="${escapeAttr(label)}"><img class="project-link-icon" src="${escapeAttr(icon)}" alt="" width="134" height="40">${text}</a>`;
    }).join("");
  }

  function outboundLink(proj) {
    return linkButtons(proj);
  }

  function trailerButton(proj, extraClass = "") {
    const videoId = youtubeId(proj.video);
    if (!videoId) return "";
    const poster = proj.image
      ? proj.image
      : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    const classes = extraClass ? `trailer-launch ${extraClass}` : "trailer-launch";
    return `<button type="button" class="${classes}" data-embed="${escapeAttr(youtubeEmbedUrl(proj.video))}" data-title="${escapeAttr(proj.title)} gameplay video" aria-label="Play ${escapeAttr(proj.title)} trailer">
            <img src="${escapeAttr(poster)}" alt="" loading="lazy" decoding="async" width="480" height="270">
            <span class="trailer-launch-label" aria-hidden="true"></span>
          </button>`;
  }

  function projectArt(proj) {
    if (proj.image) {
      return `<img class="project-art" src="${escapeAttr(proj.image)}" alt="" loading="lazy" decoding="async" width="240" height="135">`;
    }
    const id = youtubeId(proj.video);
    if (id) {
      return `<img class="project-art" src="https://i.ytimg.com/vi/${escapeAttr(id)}/hqdefault.jpg" alt="" loading="lazy" decoding="async" width="240" height="135">`;
    }
    const initials = escapeHtml(String(proj.title || "").slice(0, 2));
    return `<span class="project-art project-art-fallback" aria-hidden="true">${initials}</span>`;
  }

  function renderProjectChip(proj) {
    const slug = projectSlug(proj.title);
    return `
      <button type="button" class="project-chip" id="project-${slug}" data-slug="${escapeAttr(slug)}" aria-pressed="false">
        ${projectArt(proj)}
        <span class="project-chip-name">${escapeHtml(proj.title)}</span>
      </button>`;
  }

  function renderProjectDetail(proj) {
    const platforms = (proj.platforms || []).map((plat) => plat.name).filter(Boolean);
    const links = linkButtons(proj);

    return `
      <button type="button" class="project-detail-close" aria-label="Close project details"></button>
      <div class="detail-copy">
        <h3>${escapeHtml(proj.title)}</h3>
        ${platforms.length ? `<p class="detail-meta"><span>Platform</span> ${escapeHtml(platforms.join(", "))}</p>` : ""}
        ${proj.engine ? `<p class="detail-meta"><span>Technology</span> ${escapeHtml(proj.engine)}</p>` : ""}
        ${proj.desc ? `<p class="project-description">${escapeHtml(proj.desc)}</p>` : ""}
        ${links ? `<div class="project-detail-links">${links}</div>` : ""}
      </div>`;
  }

  function openCompany(panel, open) {
    if (!panel) return;
    if (open) {
      panel.parentElement?.querySelectorAll(".company-panel.is-open").forEach((other) => {
        if (other !== panel) openCompany(other, false);
      });
    }
    panel.classList.toggle("is-open", open);
    const toggle = panel.querySelector(".company-toggle");
    if (toggle) toggle.setAttribute("aria-expanded", open ? "true" : "false");
    const body = panel.querySelector(".company-body");
    if (body) body.inert = !open;
  }

  function renderResponsibility(item) {
    const parts = String(item).split(/\s+[–—-]\s+/);
    if (parts.length < 2) return `<li>${escapeHtml(item)}</li>`;
    const title = parts.shift();
    return `<li><strong>${escapeHtml(title)}:</strong> ${escapeHtml(parts.join(" "))}</li>`;
  }

  function motionReduced() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function detailDelay() {
    return motionReduced() ? 0 : 200;
  }

  function projectColumnCount(row) {
    const columns = getComputedStyle(row).gridTemplateColumns.split(" ").filter(Boolean);
    return Math.max(columns.length, 1);
  }

  function resetDetailPlacement(panel) {
    const row = panel.querySelector(".project-row");
    const wrap = panel.querySelector(".project-detail-wrap");
    row?.classList.remove("is-beside");
    panel.querySelectorAll(".project-chip").forEach((chip) => {
      chip.style.gridRow = "";
      chip.style.gridColumn = "";
      chip.style.height = "";
    });
    if (!wrap) return;
    wrap.classList.remove("is-beside", "is-beside-tall");
    wrap.style.gridRow = "";
    wrap.style.gridColumn = "";
    wrap.style.width = "";
    wrap.style.height = "";
    wrap.style.marginLeft = "";
  }

  function placeProjectDetail(panel) {
    const row = panel.querySelector(".project-row");
    const wrap = panel.querySelector(".project-detail-wrap");
    const slug = panel.dataset.active;
    if (!row || !wrap || !slug) return;
    const chips = [...row.querySelectorAll(".project-chip")];
    const index = chips.findIndex((chip) => chip.dataset.slug === slug);
    if (index < 0) return;
    const columns = projectColumnCount(row);
    const rowStart = Math.floor(index / columns) * columns;
    const rowCount = Math.min(columns, chips.length - rowStart);
    const chip = chips[index];
    const gap = parseFloat(getComputedStyle(row).getPropertyValue("--project-gap")) || 12;
    const remaining = row.clientWidth - chip.offsetWidth - gap;
    const beside = rowCount === 1 && columns > 1 && remaining >= 340;
    const chipRow = Math.floor(index / columns) + 1;

    chips.forEach((item) => {
      item.style.gridRow = "";
      item.style.gridColumn = "";
      item.style.height = "";
    });
    row.classList.toggle("is-beside", beside);
    wrap.classList.toggle("is-beside", beside);

    if (beside) {
      const stroke = 2;
      chip.style.gridRow = String(chipRow);
      chip.style.gridColumn = "1";
      wrap.style.gridRow = String(chipRow);
      wrap.style.gridColumn = "2 / -1";
      wrap.style.marginLeft = `${-(gap + stroke)}px`;
      wrap.style.width = `${remaining + gap + stroke}px`;
    } else {
      wrap.style.height = "";
      wrap.style.gridColumn = "1 / -1";
      wrap.style.marginLeft = "0px";
      wrap.style.gridRow = String(chipRow + 1);
      const rowWidth = row.clientWidth;
      if (wrap.style.width !== `${rowWidth}px`) wrap.style.width = `${rowWidth}px`;
    }

    wrap.classList.remove("is-beside-tall");
    updateProjectBridge(row, wrap, chip);
    watchProjectBridge(panel);
  }

  function watchProjectBridge(panel) {
    const wrap = panel.querySelector(".project-detail-wrap");
    if (!wrap || wrap._bridgeWatch) return;
    wrap._bridgeWatch = new ResizeObserver(() => {
      if (!panel.classList.contains("has-selection")) return;
      placeProjectDetail(panel);
    });
    wrap._bridgeWatch.observe(wrap);
  }

  function updateProjectBridge(row, wrap, chip) {
    const svg = row.querySelector(".project-bridge");
    const fill = svg?.querySelector(".project-bridge-fill");
    const line = svg?.querySelector(".project-bridge-line");
    if (!svg || !fill || !line || !chip) return;
    if (row.classList.contains("is-beside")) {
      line.setAttribute("d", "");
      fill.setAttribute("d", "");
      return;
    }

    const rowRect = row.getBoundingClientRect();
    const chipRect = chip.getBoundingClientRect();
    const wrapRect = wrap.getBoundingClientRect();
    const width = row.clientWidth;
    const stroke = 2;
    const overlap = 2;
    const s = stroke / 2;
    const kappa = 0.5522847498;
    const gap = Math.max(0, wrapRect.top - chipRect.bottom);
    const height = wrapRect.bottom - chipRect.bottom + overlap;
    const top = chipRect.bottom - rowRect.top - overlap;
    if (width <= 0 || wrapRect.height < 4 || height <= overlap) {
      line.setAttribute("d", "");
      fill.setAttribute("d", "");
      return;
    }

    svg.style.left = "0px";
    svg.style.top = `${top}px`;
    svg.style.width = `${width}px`;
    svg.style.height = `${height}px`;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

    const panelTop = overlap + gap;
    const corner = Math.min(14, Math.max(4, wrapRect.height / 2 - 2));
    const rc = Math.max(2, corner - s);
    const ck = rc * kappa;
    const T = panelTop + s;
    const B = panelTop + wrapRect.height - s;
    const left = chipRect.left - rowRect.left + s;
    const right = chipRect.right - rowRect.left - s;
    const panelL = wrapRect.left - rowRect.left + s;
    const panelR = wrapRect.right - rowRect.left - s;
    const edgeStart = chipRect.left - wrapRect.left <= 2;
    const edgeEnd = wrapRect.right - chipRect.right <= 2;
    wrap.classList.toggle("is-bridge-start", edgeStart);
    wrap.classList.toggle("is-bridge-end", edgeEnd);

    let join = Math.min(10, Math.max(6, T - 4));
    if (!edgeStart) join = Math.min(join, Math.max(6, left - panelL - rc));
    if (!edgeEnd) join = Math.min(join, Math.max(6, panelR - right - rc));
    const jk = join * kappa;
    const n = (value) => (Math.round(value * 100) / 100).toString();
    const L = (x, y) => `L ${n(x)} ${n(y)}`;
    const C = (a, b, c, d, e, f) => `C ${n(a)} ${n(b)} ${n(c)} ${n(d)} ${n(e)} ${n(f)}`;
    const commands = [`M ${n(edgeStart ? panelL : left)} 0`];

    if (!edgeStart) {
      const yArc = T - join;
      const xJoin = left - join;
      commands.push(L(left, yArc));
      commands.push(C(left, yArc + jk, xJoin + jk, T, xJoin, T));
      commands.push(L(panelL + rc, T));
      commands.push(C(panelL + rc - ck, T, panelL, T + rc - ck, panelL, T + rc));
    }

    commands.push(L(panelL, B - rc));
    commands.push(C(panelL, B - rc + ck, panelL + rc - ck, B, panelL + rc, B));
    commands.push(L(panelR - rc, B));
    commands.push(C(panelR - rc + ck, B, panelR, B - rc + ck, panelR, B - rc));

    if (edgeEnd) {
      commands.push(L(panelR, 0));
    } else {
      const yArc = T - join;
      const xJoin = right + join;
      commands.push(L(panelR, T + rc));
      commands.push(C(panelR, T + rc - ck, panelR - rc + ck, T, panelR - rc, T));
      commands.push(L(xJoin, T));
      commands.push(C(xJoin - jk, T, right, yArc + jk, right, yArc));
      commands.push(L(right, 0));
    }

    line.setAttribute("d", commands.join(" "));

    const cover = panelTop + stroke;
    const fills = [`M ${n(edgeStart ? panelL : left - s)} ${n(overlap)} H ${n(edgeEnd ? panelR : right + s)} V ${n(cover)} H ${n(edgeStart ? panelL : left - s)} Z`];
    if (!edgeStart) {
      const yArc = T - join;
      const xJoin = left - join;
      fills.push(`M ${n(left)} ${n(yArc)} ${C(left, yArc + jk, xJoin + jk, T, xJoin, T)} L ${n(xJoin)} ${n(cover)} L ${n(left)} ${n(cover)} Z`);
    }
    if (!edgeEnd) {
      const yArc = T - join;
      const xJoin = right + join;
      fills.push(`M ${n(right)} ${n(yArc)} ${C(right, yArc + jk, xJoin - jk, T, xJoin, T)} L ${n(xJoin)} ${n(cover)} L ${n(right)} ${n(cover)} Z`);
    }
    fill.setAttribute("d", fills.join(" "));
  }

  function setSelectedChip(panel, slug) {
    panel.querySelectorAll(".project-chip").forEach((chip) => {
      const selected = slug && chip.dataset.slug === slug;
      chip.classList.toggle("is-selected", selected);
      chip.setAttribute("aria-pressed", selected ? "true" : "false");
    });
  }

  function clearProjectDetail(panel) {
    panel._detailToken = (panel._detailToken || 0) + 1;
    panel.classList.remove("has-selection");
    panel.dataset.active = "";
    panel.querySelectorAll(".project-chip").forEach((chip) => {
      chip.classList.remove("is-selected");
      chip.setAttribute("aria-pressed", "false");
    });
    const wrap = panel.querySelector(".project-detail-wrap");
    if (!wrap) return;
    wrap.classList.remove("is-open", "is-leaving", "is-shown", "is-bridge-start", "is-bridge-end");
    resetDetailPlacement(panel);
  }

  function fillProjectDetail(panel, slug) {
    const proj = panel._projects?.get(slug);
    const detail = panel.querySelector(".project-detail-inner");
    if (!proj || !detail) return false;
    detail.innerHTML = renderProjectDetail(
      proj.project,
      proj.role,
      panel.dataset.showTasks !== "false",
      panel.dataset.showRole !== "false"
    );
    bindTrailers(detail);
    return true;
  }

  function revealProjectDetail(panel, slug) {
    const wrap = panel.querySelector(".project-detail-wrap");
    if (!wrap || !fillProjectDetail(panel, slug)) return;
    const token = panel._detailToken;
    panel.dataset.active = slug;
    panel.classList.add("has-selection");
    setSelectedChip(panel, slug);
    wrap.classList.add("is-shown");
    wrap.classList.remove("is-leaving");
    placeProjectDetail(panel);
    if (motionReduced()) {
      wrap.classList.add("is-open");
      return;
    }
    wrap.classList.remove("is-open");
    window.requestAnimationFrame(() => {
      if (panel._detailToken !== token || wrap.classList.contains("is-leaving")) return;
      wrap.classList.add("is-open");
    });
  }

  function selectProject(panel, slug, options = {}) {
    if (!panel) return;
    document.querySelectorAll(".company-panel.has-selection").forEach((other) => {
      if (other !== panel) clearProjectDetail(other);
    });

    const wrap = panel.querySelector(".project-detail-wrap");
    const showing = panel.dataset.active === slug
      && wrap
      && wrap.classList.contains("is-open")
      && !wrap.classList.contains("is-leaving");
    const token = (panel._detailToken || 0) + 1;
    panel._detailToken = token;

    if (showing && !options.force) {
      if (!wrap) return;
      wrap.classList.remove("is-open");
      wrap.classList.add("is-leaving");
      window.setTimeout(() => {
        if (panel._detailToken !== token) return;
        panel.classList.remove("has-selection");
        panel.dataset.active = "";
        setSelectedChip(panel, "");
        wrap.classList.remove("is-leaving", "is-shown", "is-bridge-start", "is-bridge-end");
        resetDetailPlacement(panel);
      }, detailDelay());
      return;
    }

    const open = () => {
      if (panel._detailToken !== token) return;
      revealProjectDetail(panel, slug);
      if (options.scroll && wrap) {
        window.setTimeout(() => {
          wrap.scrollIntoView({ behavior: motionReduced() ? "auto" : "smooth", block: "nearest" });
        }, detailDelay());
      }
    };

    if (wrap && panel.classList.contains("has-selection") && !motionReduced()) {
      wrap.classList.remove("is-open");
      wrap.classList.add("is-leaving");
      window.setTimeout(open, detailDelay());
      return;
    }

    open();
  }

  function renderSoloProject(proj, role, showTasks, showRole = true) {
    const slug = projectSlug(proj.title);
    const tasks = (proj.tasks || []).map((task) => `<li>${escapeHtml(task)}</li>`).join("");
    const links = projectLinkItems(proj);
    const art = projectArt(proj);
    const shot = links.length
      ? `<a class="project-solo-shot" href="${escapeAttr(links[0].url)}" target="_blank" rel="noopener noreferrer" aria-label="View ${escapeAttr(proj.title)} on ${escapeAttr(links[0].label)}">${art}</a>`
      : `<div class="project-solo-shot">${art}</div>`;
    const team = showRole && proj.team_size
      ? `<p class="detail-meta"><span>Team</span> ${escapeHtml(proj.team_size)}</p>`
      : "";
    const linkRow = links.length
      ? `<div class="project-solo-links">${linkButtons(proj)}</div>`
      : "";

    return `
      <article class="project-solo" id="project-${slug}">
        <div class="project-solo-top">
          <div class="project-solo-art">
            ${shot}
          </div>
          <div class="project-solo-copy">
            <h3>${escapeHtml(proj.title)}</h3>
            ${(proj.platforms || []).length ? `<p class="detail-meta"><span>Platform</span> ${escapeHtml((proj.platforms || []).map((plat) => plat.name).filter(Boolean).join(", "))}</p>` : ""}
            ${proj.engine ? `<p class="detail-meta"><span>Technology</span> ${escapeHtml(proj.engine)}</p>` : ""}
            ${proj.desc ? `<p class="project-description">${escapeHtml(proj.desc)}</p>` : ""}
            ${showRole && role ? `<p class="detail-meta"><span>Role</span> ${escapeHtml(role)}</p>` : ""}
            ${team}
            ${linkRow}
          </div>
        </div>
        ${showTasks && tasks ? `<div class="project-solo-contributions contribution-section"><p class="detail-label">Key contributions</p><ul class="glowing-tasks-list">${tasks}</ul></div>` : ""}
      </article>`;
  }

  function renderCompany(job, index) {
    const open = index === 0;
    const slug = projectSlug(job.company);
    const responsibilities = (job.responsibilities || []).map(renderResponsibility).join("");
    const responsibilityBlock =
      job.overview || responsibilities
        ? `<div class="company-responsibilities">
            <h3>Overall responsibilities</h3>
            ${job.overview ? `<p>${escapeHtml(job.overview)}</p>` : ""}
            ${responsibilities ? `<ul class="responsibility-list">${responsibilities}</ul>` : ""}
          </div>`
        : "";
    const companyKey = String(job.company || "").toLowerCase();
    const clipLogo = /learning yogi|aavega|dhruva|gameshastra/.test(companyKey);
    const logo = job.logo
      ? clipLogo
        ? `<span class="company-logo-slot"><span class="company-logo-clip"><img class="company-logo" src="${escapeAttr(job.logo)}" alt="" decoding="async"></span></span>`
        : `<img class="company-logo" src="${escapeAttr(job.logo)}" alt="" decoding="async">`
      : "";
    const logoClass = /ixie/.test(companyKey)
      ? " logo-wide logo-ixie"
      : /voidpeak|tentworks|learning yogi|aavega/.test(companyKey)
        ? " logo-wide"
        : /dhruva|gameshastra/.test(companyKey)
          ? " logo-mark"
          : "";
    const projects = job.projects || [];
    const solo = projects.length === 1;
    const projectBlock = solo
      ? renderSoloProject(projects[0], job.role || "", job.show_tasks !== false, job.show_role !== false)
      : `<h3 class="project-row-label">Projects</h3>
            <div class="project-row">${projects.map(renderProjectChip).join("")}
              <div class="project-detail-wrap">
                <div class="project-detail-inner"></div>
              </div>
              <svg class="project-bridge" aria-hidden="true" focusable="false">
                <path class="project-bridge-fill"></path>
                <path class="project-bridge-line"></path>
              </svg>
            </div>`;

    return `
      <section class="company-panel${logoClass}${open ? " is-open" : ""}" id="company-${slug}" data-active="">
        <h2>
        <button type="button" class="company-toggle" aria-expanded="${open ? "true" : "false"}" aria-controls="company-body-${slug}">
          <span class="company-toggle-copy">
            ${logo}
            <span class="company-copy">
              <span class="company-name">${escapeHtml(job.company)}</span>
              <span class="company-meta">${escapeHtml(job.role)} | ${escapeHtml(splitDuration(job.duration).range)}</span>
              <span class="company-release">${escapeHtml(splitDuration(job.duration).tenure)} | ${escapeHtml(releasedLine(projects))}</span>
              ${job.slice_label ? `<span class="company-kiosk">${escapeHtml(job.slice_label)}</span>` : ""}
              ${job.kiosk_label ? `<span class="company-kiosk">${escapeHtml(job.kiosk_label)}</span>` : ""}
              ${job.kiosk_note ? `<span class="company-kiosk-note">${escapeHtml(job.kiosk_note)}</span>` : ""}
            </span>
          </span>
          <span class="company-chevron" aria-hidden="true">
            <svg viewBox="0 0 32 32" focusable="false">
              <path d="M7 12.5 L16 21.5 L25 12.5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"></path>
            </svg>
          </span>
        </button>
        </h2>
        <div class="company-body" id="company-body-${slug}"${open ? "" : " inert"}>
          <div class="company-body-inner">
            ${responsibilityBlock}
            ${projectBlock}
          </div>
        </div>
      </section>`;
  }

  function bindCompany(panel, job) {
    const projects = new Map();
    (job.projects || []).forEach((proj) => {
      projects.set(projectSlug(proj.title), { project: proj, role: job.role || "" });
    });
    panel._projects = projects;
    panel.dataset.showTasks = job.show_tasks === false ? "false" : "true";
    panel.dataset.showRole = job.show_role === false ? "false" : "true";
  }

  function bindTrailers(root) {
    root.querySelectorAll(".trailer-launch").forEach((button) => {
      button.addEventListener("click", () => {
        const iframe = document.createElement("iframe");
        const embed = button.dataset.embed || "";
        const join = embed.includes("?") ? "&" : "?";
        iframe.src = embed ? `${embed}${join}autoplay=1&rel=0` : "";
        iframe.title = button.dataset.title || "Gameplay video";
        iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
        iframe.allowFullscreen = true;
        iframe.setAttribute("allowfullscreen", "");
        button.replaceWith(iframe);
      });
    });
  }

  async function loadProjectsData() {
    try {
      const data = await fetchJson("projects.json");
      const timelineContainer = document.getElementById("timeline-container");
      if (!timelineContainer) return;

      const jobs = data.work_experience || [];
      timelineContainer.innerHTML = jobs.map((job, index) => renderCompany(job, index)).join("");
      timelineContainer.querySelectorAll(".company-panel").forEach((panel, index) => {
        bindCompany(panel, jobs[index]);
      });
      bindTrailers(timelineContainer);
      if (!timelineContainer.dataset.bound) {
        timelineContainer.dataset.bound = "true";
        timelineContainer.addEventListener("click", (event) => {
          const toggle = event.target.closest(".company-toggle");
          if (toggle) {
            const panel = toggle.closest(".company-panel");
            openCompany(panel, !panel.classList.contains("is-open"));
            return;
          }
          const close = event.target.closest(".project-detail-close");
          if (close) {
            const panel = close.closest(".company-panel");
            if (panel?.dataset.active) selectProject(panel, panel.dataset.active);
            return;
          }
          const chip = event.target.closest(".project-chip");
          if (!chip) return;
          selectProject(chip.closest(".company-panel"), chip.dataset.slug);
        });
        window.addEventListener("resize", () => {
          document.querySelectorAll(".company-panel.has-selection").forEach(placeProjectDetail);
        });
        let pointerDownTarget = null;
        document.addEventListener("pointerdown", (event) => {
          pointerDownTarget = event.target;
        }, true);
        document.addEventListener("click", (event) => {
          const started = pointerDownTarget;
          pointerDownTarget = null;
          if (!started || event.button !== 0) return;
          const ended = event.target;
          document.querySelectorAll(".company-panel.has-selection").forEach((panel) => {
            const wrap = panel.querySelector(".project-detail-wrap");
            if (!wrap?.classList.contains("is-open") || wrap.classList.contains("is-leaving")) return;
            const row = panel.querySelector(".project-row");
            if ((row && row.contains(started)) || (row && row.contains(ended))) return;
            if (panel.dataset.active) selectProject(panel, panel.dataset.active);
          });
          document.querySelectorAll(".company-panel.is-open").forEach((panel) => {
            if (panel.contains(started) || panel.contains(ended)) return;
            openCompany(panel, false);
          });
        });
      }
      isProjectsLoaded = true;
    } catch (err) {
      console.error("Error loading projects:", err);
      showLoadError("Unable to load project history. Please refresh the page.");
    } finally {
      hideLoader();
    }
  }

  /* -------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------- */

  function syncFromHash(options = {}) {
    const hash = location.hash.substring(1);
    const page = VALID_PAGES.has(hash) ? hash : "home";
    if (hash && !VALID_PAGES.has(hash)) history.replaceState(null, "", "#home");
    showPage(page, { fromHash: true, ...options });
  }

  document.addEventListener("DOMContentLoaded", () => {
    window.addEventListener("hashchange", () => syncFromHash());
    if (!location.hash) history.replaceState(null, "", "#home");
    syncFromHash({ skipFocus: true });
  });

  window.showPage = showPage;
  window.navigateToProject = navigateToProject;
})();
