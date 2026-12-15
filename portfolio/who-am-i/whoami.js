(() => {
  "use strict";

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

  function careerYearsLabel() {
    const now = new Date();
    let years = now.getFullYear() - 2007;
    if (now.getMonth() < 3) years -= 1;
    return `${Math.max(years, 0)}+`;
  }

  function formatInline(value) {
    return escapeHtml(String(value ?? "").replaceAll("{{years}}", careerYearsLabel()))
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>");
  }

  function renderBlock(block) {
    const source = typeof block === "string" ? { type: "p", text: block } : block;
    const text = formatInline(source.text || "");
    if (!text) return "";
    if (source.type === "quote") return `<blockquote><p>${text}</p></blockquote>`;
    return `<p>${text}</p>`;
  }

  function renderChapter(chapter) {
    const blocks = chapter.blocks || chapter.paragraphs || [];
    const body = blocks.map(renderBlock).join("");
    const pending = body ? "" : " chapter-pending";
    const image = chapter.image
      ? `<figure class="chapter-art"><img src="${escapeAttr(chapter.image)}" alt="" width="429" height="429" loading="lazy" decoding="async"></figure>`
      : "";
    const title = chapter.title
      ? `<h2 class="chapter-title"><span>${escapeHtml(chapter.title)}</span></h2>`
      : "";

    return `
      <article class="chapter${pending}" id="${escapeAttr(chapter.id || "")}">
        ${image}
        <div class="chapter-copy">
          ${title}
          ${body ? `<div class="chapter-body">${body}</div>` : ""}
        </div>
      </article>`;
  }

  async function loadStory() {
    const response = await fetch("whoami.json", { cache: "no-cache" });
    if (!response.ok) throw new Error(`Failed to load whoami.json (${response.status})`);
    const data = await response.json();

    const title = document.getElementById("who-title");
    const subtitle = document.getElementById("who-subtitle");
    const intro = document.getElementById("who-intro");
    const list = document.getElementById("chapter-list");
    if (title) title.textContent = data.title || "The Journey";
    if (subtitle) subtitle.textContent = data.subtitle || "";
    if (intro) {
      intro.innerHTML = (data.intro || [])
        .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
        .join("");
    }
    if (list) {
      list.innerHTML = (data.chapters || []).map(renderChapter).join("");
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    loadStory().catch(() => {
      const list = document.getElementById("chapter-list");
      if (!list) return;
      list.textContent = "Unable to load this page. Please refresh.";
    });
  });
})();
