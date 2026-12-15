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

  const BRAND_ICONS = {
    steam: "images/steam-icon.webp",
    discord: "images/discord-icon.png",
    epic: "images/epicgames-icon.webp",
  };

  function accountIcon(id) {
    const src = BRAND_ICONS[id];
    if (!src) return "";
    return `<img src="${escapeAttr(src)}" alt="" width="28" height="28">`;
  }

  function gameMark(game) {
    if (game.image) {
      return `<img class="played-mark" src="${escapeAttr(game.image)}" alt="" width="48" height="48" loading="lazy" decoding="async">`;
    }
    const words = String(game.title || "").replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
    const initials = ((words[0] || "").slice(0, 1) + (words[1] || words[0] || "").slice(words[1] ? 0 : 1, words[1] ? 1 : 2)).toUpperCase();
    return `<span class="played-mark" aria-hidden="true">${escapeHtml(initials)}</span>`;
  }

  function gameItem(game) {
    return `<li class="played-game">${gameMark(game)}<span class="played-title">${escapeHtml(game.title)}</span></li>`;
  }

  function renderNowPlaying(data, game) {
    const mount = document.getElementById("now-playing");
    if (!mount || !game) return;
    mount.hidden = false;
    mount.innerHTML = `
      <div class="now-playing-copy">
        <p class="now-playing-label" id="now-playing-heading">Currently Playing</p>
        <h2 class="now-playing-title">${escapeHtml(game.title)}</h2>
        <p class="now-playing-note">${escapeHtml(data.currently_playing_note || "")}</p>
      </div>`;
  }

  function renderCollection(data) {
    const mount = document.getElementById("played-collection");
    if (!mount) return;
    const games = data.games || [];
    mount.innerHTML = (data.categories || []).map((category) => {
      const mine = games.filter((game) => game.category === category.id);
      const groups = category.groups || [];
      const body = groups.length
        ? groups.map((group) => {
            const items = mine.filter((game) => game.group === group.id).map(gameItem).join("");
            return `<section class="played-group"><h3>${escapeHtml(group.title)}</h3><ul class="played-grid">${items}</ul></section>`;
          }).join("")
        : `<ul class="played-grid">${mine.map(gameItem).join("")}</ul>`;
      return `<section class="played-category" id="played-${escapeAttr(category.id)}"><h2>${escapeHtml(category.title)}</h2>${body}</section>`;
    }).join("");
  }

  function accountCard(account) {
    const icon = accountIcon(account.id);
    if (account.href) {
      return `<article class="play-account">
        <h3>${icon}${escapeHtml(account.name)}</h3>
        <a href="${escapeAttr(account.href)}" target="_blank" rel="noopener noreferrer"><span>${escapeHtml(account.display)}</span></a>
      </article>`;
    }
    return `<article class="play-account">
      <h3>${icon}${escapeHtml(account.name)}</h3>
      <p class="account-label">${escapeHtml(account.label || "Account ID")}</p>
      <p class="account-value">${escapeHtml(account.copy || "")}</p>
      <button type="button" class="copy-id" data-copy="${escapeAttr(account.copy || "")}">Copy</button>
      <span class="copy-note" aria-live="polite"></span>
    </article>`;
  }

  function renderTogether(data) {
    const block = data.play_together;
    const mount = document.getElementById("play-together");
    if (!mount || !block) return;
    mount.hidden = false;
    const cards = (block.accounts || []).map(accountCard).join("");
    mount.innerHTML = `
      <h2 id="play-together-heading">${escapeHtml(block.title || "")}</h2>
      <p class="play-together-intro">${escapeHtml(block.intro || "")}</p>
      <div class="play-accounts">${cards}</div>`;
  }

  function copyWithSelection(value) {
    const field = document.createElement("textarea");
    field.value = value;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.left = "-999px";
    document.body.appendChild(field);
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    if (!copied) throw new Error("copy failed");
  }

  async function copyText(value) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
        return;
      }
    } catch (err) {
      // Some browsers reject the clipboard API without a direct user gesture.
    }
    copyWithSelection(value);
  }

  function bindCopy(root) {
    root.querySelectorAll(".copy-id").forEach((button) => {
      button.addEventListener("click", async () => {
        const value = button.dataset.copy || "";
        const note = button.parentElement.querySelector(".copy-note");
        try {
          await copyText(value);
          if (note) note.textContent = "Copied";
          button.classList.add("is-copied");
        } catch (err) {
          if (note) note.textContent = "Copy failed";
          button.classList.remove("is-copied");
        }
      });
    });
  }

  async function loadGames() {
    const status = document.getElementById("played-status");
    try {
      const response = await fetch("games.json", { cache: "no-cache" });
      if (!response.ok) throw new Error(String(response.status));
      const data = await response.json();
      const current = (data.games || []).find((game) => game.id === data.currently_playing_id);
      renderNowPlaying(data, current);
      renderCollection(data);
      renderTogether(data);
      bindCopy(document.getElementById("main-content"));
    } catch (err) {
      if (status) status.textContent = "Unable to load the games list. Please refresh the page.";
      console.error(err);
    }
  }

  document.addEventListener("DOMContentLoaded", loadGames);
})();
