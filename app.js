const CATALOGS = {
  seraph: {
    name: "GMShelf",
    url: "https://cdn.jsdelivr.net/gh/gmshelf/seraph@main/seraph.json",
    base: "https://cdn.jsdelivr.net/gh/gmshelf/seraph@main",
  },
  truffled: {
    name: "Truffled",
    url: "https://cdn.jsdelivr.net/gh/gmshelf/truffled@main/truffled.json",
    base: "https://cdn.jsdelivr.net/gh/gmshelf/truffled@main",
  },
  ckv: {
    name: "CKV",
    url: "https://cdn.jsdelivr.net/gh/gmshelf/ckv@main/ckv.json",
    base: "https://cdn.jsdelivr.net/gh/gmshelf/ckv@main",
  },
};

const COLORS = [
  "linear-gradient(135deg,#c4a735,#7f741d)",
  "linear-gradient(135deg,#c29a62,#9d6438)",
  "linear-gradient(135deg,#1663a1,#294f64)",
  "linear-gradient(135deg,#2d3b46,#50705c)",
  "linear-gradient(135deg,#c68f33,#9a552b)",
  "linear-gradient(135deg,#6d5b8a,#3a3550)",
  "linear-gradient(135deg,#8f3d32,#431d1b)",
  "linear-gradient(135deg,#3c6577,#1b3a45)",
];

const grid = document.querySelector("#game-grid");
const search = document.querySelector("#game-search");
const catalogSelect = document.querySelector("#catalog-select");
const dialog = document.querySelector("#player-dialog");
const frame = document.querySelector("#game-frame");
const playerTitle = document.querySelector("#player-title");
const addressName = document.querySelector("#address-name");

let games = [];
let currentView = "discover";
let gameBlobUrl = "";

function readStorage(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeStorage(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (error) { console.error(error); }
}

function resolveUrl(path, base) {
  if (typeof path !== "string") return "";
  try {
    const url = new URL(path.replace(/^\/+/, ""), `${base}/`);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function titleFromPath(path) {
  return decodeURIComponent(path).split("/").pop().replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function normalizeGames(data, base) {
  const entries = Array.isArray(data) ? data : data?.games;
  if (!Array.isArray(entries)) return [];
  return entries.map((entry, index) => {
    if (!entry?.url) return null;
    const url = resolveUrl(entry.url, base);
    if (!url) return null;
    const name = typeof entry.name === "string" && entry.name.trim() ? entry.name.trim() : titleFromPath(entry.url);
    let image = "";
    if (typeof entry.img === "string" && !entry.img.includes("placeholder")) {
      image = resolveUrl(entry.img, base);
    }
    return { id: `${base}:${entry.url}`, name, url, image, index };
  }).filter(Boolean);
}

function getFavorites() {
  const favorites = readStorage("gmshelf-favorites");
  return Array.isArray(favorites) ? favorites : [];
}

function getRecent() {
  const recent = readStorage("gmshelf-recent");
  return Array.isArray(recent) ? recent : [];
}

function visibleGames() {
  let visible = games;
  if (currentView === "favorites") visible = getFavorites();
  if (currentView === "recent") visible = getRecent();
  const query = search.value.trim().toLowerCase();
  return visible.filter((game) => !query || game.name.toLowerCase().includes(query));
}

function render() {
  grid.replaceChildren();
  const favorites = new Set(getFavorites().map((game) => game.id));

  visibleGames().forEach((game) => {
    const card = document.createElement("article");
    card.className = "game-card";
    card.style.setProperty("--card-background", COLORS[game.index % COLORS.length]);

    const open = document.createElement("button");
    open.className = "card-open";
    open.type = "button";
    open.setAttribute("aria-label", game.name);

    const art = document.createElement("div");
    art.className = "card-art";
    const glyph = document.createElement("span");
    glyph.className = "card-glyph";
    glyph.textContent = game.name.match(/\d+/)?.[0] || game.name.charAt(0).toUpperCase();
    art.append(glyph);

    if (game.image) {
      const image = document.createElement("img");
      image.src = game.image;
      image.alt = "";
      image.loading = "lazy";
      image.addEventListener("error", () => image.remove(), { once: true });
      art.append(image);
    }
    open.append(art);
    open.addEventListener("click", () => openGame(game));

    const favorite = document.createElement("button");
    favorite.type = "button";
    favorite.className = `favorite-button${favorites.has(game.id) ? " is-favorite" : ""}`;
    favorite.setAttribute("aria-label", favorites.has(game.id) ? "Remove favorite" : "Add favorite");
    favorite.textContent = "♥";
    favorite.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleFavorite(game);
    });

    card.append(open, favorite);
    grid.append(card);
  });
  grid.setAttribute("aria-busy", "false");
}

function toggleFavorite(game) {
  const favorites = getFavorites();
  const exists = favorites.some((item) => item.id === game.id);
  writeStorage("gmshelf-favorites", exists
    ? favorites.filter((item) => item.id !== game.id)
    : [{ id: game.id, name: game.name, url: game.url, image: game.image, index: game.index }, ...favorites]);
  render();
}

function remember(game) {
  const item = { id: game.id, name: game.name, url: game.url, image: game.image, index: game.index };
  const recent = getRecent().filter((entry) => entry.id !== item.id);
  writeStorage("gmshelf-recent", [item, ...recent].slice(0, 24));
}

function baseForGame(url) {
  const slash = url.lastIndexOf("/");
  return slash >= 0 ? `${url.slice(0, slash + 1)}` : url;
}

function revokeBlob() {
  if (gameBlobUrl) URL.revokeObjectURL(gameBlobUrl);
  gameBlobUrl = "";
}

async function openGame(game) {
  remember(game);
  playerTitle.textContent = game.name;
  addressName.textContent = game.name;
  if (!dialog.open) dialog.showModal();

  try {
    if (/^https?:/i.test(game.url)) {
      const response = await fetch(game.url);
      if (!response.ok) throw new Error(`Game request failed (${response.status})`);
      const contentType = response.headers.get("content-type") || "";
      let source = await response.text();

      if (contentType.includes("text/html") || /^<!doctype|^<html/i.test(source.trim())) {
        const base = baseForGame(game.url);
        const baseTag = `<base href="${base.replace(/"/g, "&quot;")}">`;
        if (/^<!doctype/i.test(source.trim())) {
          source = source.replace(/<html[^>]*>/i, (tag) => `${tag}`);
          source = source.replace(/<head[^>]*>/i, (tag) => `${tag}${baseTag}`);
          if (!/<head[^>]*>/i.test(source)) source = `<head>${baseTag}</head>${source}`;
        } else {
          source = /<head[^>]*>/i.test(source)
            ? source.replace(/<head[^>]*>/i, (tag) => `${tag}${baseTag}`)
            : `<head>${baseTag}</head>${source}`;
        }
        revokeBlob();
        gameBlobUrl = URL.createObjectURL(new Blob([source], { type: "text/html" }));
        frame.src = gameBlobUrl;
      } else if (contentType.includes("image/svg") || /\.svg(?:$|\?)/i.test(game.url)) {
        revokeBlob();
        gameBlobUrl = URL.createObjectURL(new Blob([source], { type: "image/svg+xml" }));
        frame.src = gameBlobUrl;
      } else {
        frame.src = game.url;
      }
    } else {
      frame.src = game.url;
    }
  } catch (error) {
    console.error(error);
    frame.src = game.url;
  }
}

async function loadCatalog(key) {
  const catalog = CATALOGS[key];
  if (!catalog) return;
  grid.setAttribute("aria-busy", "true");
  try {
    const response = await fetch(catalog.url);
    if (!response.ok) throw new Error(`Catalog request failed (${response.status})`);
    const data = await response.json();
    games = normalizeGames(data, catalog.base);
    addressName.textContent = catalog.name;
    render();
  } catch (error) {
    console.error(error);
    games = [];
    grid.replaceChildren();
  }
}

document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => {
    currentView = button.dataset.view;
    document.querySelectorAll("[data-view]").forEach((item) => item.classList.toggle("is-active", item.dataset.view === currentView));
    document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("is-active", tab.dataset.view === currentView));
    render();
  });
});

search.addEventListener("input", render);
catalogSelect.addEventListener("change", () => loadCatalog(catalogSelect.value));
document.querySelector("#random-game").addEventListener("click", () => {
  const choices = visibleGames();
  if (choices.length) openGame(choices[Math.floor(Math.random() * choices.length)]);
});
document.querySelector("#refresh").addEventListener("click", () => loadCatalog(catalogSelect.value));
document.querySelector("#close-player").addEventListener("click", () => dialog.close());
document.querySelector("#reload-game").addEventListener("click", () => {
  frame.src = frame.src;
});
document.querySelector("#fullscreen-button").addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await frame.requestFullscreen();
  } catch (error) { console.error(error); }
});
dialog.addEventListener("close", () => {
  frame.src = "about:blank";
  revokeBlob();
});

loadCatalog("seraph");
