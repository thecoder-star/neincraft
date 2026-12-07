const CATALOGS = {
  seraph: {
    name: "Seraph",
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

const CARD_BACKGROUNDS = [
  "linear-gradient(140deg, #9c8af1, #6558bc)",
  "linear-gradient(140deg, #f1a4a9, #ca718d)",
  "linear-gradient(140deg, #81c9bf, #489f9d)",
  "linear-gradient(140deg, #f0bd73, #d98b59)",
  "linear-gradient(140deg, #82b8ed, #587ad0)",
  "linear-gradient(140deg, #e6a1cc, #a874c2)",
  "linear-gradient(140deg, #b8c76f, #77a47a)",
  "linear-gradient(140deg, #efa785, #d8736d)",
  "linear-gradient(140deg, #8aabd8, #657da8)",
  "linear-gradient(140deg, #e7a666, #dc7f74)",
  "linear-gradient(140deg, #9da2eb, #7769bd)",
  "linear-gradient(140deg, #78c4d2, #5b8bc7)",
];

const GENRE_HINTS = {
  arcade: /\b(arcade|runner|run |dino|flappy|slope|crossy|doodle jump|jetpack|subway|temple run|geometry dash|bounce|fruit ninja|fancy pants|super hexagon|endless)\b/i,
  puzzle: /\b(puzzle|2048|tetris|chess|sudoku|mahjong|solitaire|minesweeper|wordle|word|merge|cookie clicker|clicker|idle|brain|match|cut the rope|bloons)\b/i,
  action: /\b(action|shooter|fight|combat|battle|doom|mario|sonic|pokemon|happy wheels|among us|minecraft|binding of isaac|fortnite|hollow knight|brawl|stickman|survival)\b/i,
};

const elements = {
  grid: document.querySelector("#game-grid"),
  loadMore: document.querySelector("#load-more"),
  total: document.querySelector("#game-total"),
  catalog: document.querySelector("#catalog-select"),
  search: document.querySelector("#game-search"),
  empty: document.querySelector("#empty-state"),
  featuredTitle: document.querySelector("#featured-title"),
  featuredDescription: document.querySelector("#featured-description"),
  featuredPlay: document.querySelector("#featured-play"),
  featuredCard: document.querySelector("#featured-card"),
  caption: document.querySelector("#library-caption"),
  breadcrumbs: document.querySelector("#breadcrumb-current"),
  dialog: document.querySelector("#player-dialog"),
  frame: document.querySelector("#game-frame"),
  playerTitle: document.querySelector("#player-title"),
  playerLoading: document.querySelector("#player-loading"),
  openGameLink: document.querySelector("#open-game-link"),
  toast: document.querySelector("#toast"),
  favoritesCount: document.querySelector("#favorites-count"),
};

let games = [];
let currentCatalog = "seraph";
let currentView = "discover";
let currentFilter = "all";
let selectedGame = null;
let toastTimer;
let loadSequence = 0;
let renderLimit = 48;

function readStorage(key) {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : [];
  } catch (error) {
    console.error(`Could not read ${key} from local storage.`, error);
    return [];
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error(`Could not save ${key} to local storage.`, error);
    showToast("Your browser couldn't save this change.");
  }
}

function getFavorites() {
  const favorites = readStorage("playroom-favorites");
  return Array.isArray(favorites) ? favorites : [];
}

function getRecent() {
  const recent = readStorage("playroom-recent");
  return Array.isArray(recent) ? recent : [];
}

function titleFromPath(path) {
  return decodeURIComponent(path)
    .split("/")
    .pop()
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function resolveCatalogPath(path, base) {
  if (typeof path !== "string" || path.trim() === "") return "";
  try {
    const url = new URL(path.replace(/^\/+/, ""), `${base}/`);
    return url.protocol === "https:" ? url.href : "";
  } catch (error) {
    console.error("Could not resolve a game asset URL.", error);
    return "";
  }
}

function normalizeGames(data, base) {
  const entries = Array.isArray(data) ? data : data?.games;
  if (!Array.isArray(entries)) {
    throw new TypeError("The selected game catalog did not contain a game list.");
  }

  return entries
    .filter((entry) => entry && typeof entry.url === "string" && entry.url.trim())
    .map((entry, index) => {
      const url = resolveCatalogPath(entry.url, base);
      if (!url) return null;
      const name = typeof entry.name === "string" && entry.name.trim()
        ? entry.name.trim()
        : titleFromPath(entry.url);
      const image = typeof entry.img === "string" && !entry.img.includes("placeholder")
        ? resolveCatalogPath(entry.img, base)
        : "";
      return {
        id: `${base}:${entry.url}`,
        name,
        url,
        image,
        category: getCategory(name),
        index,
      };
    })
    .filter(Boolean);
}

function getCategory(name) {
  for (const [category, pattern] of Object.entries(GENRE_HINTS)) {
    if (pattern.test(name)) return category;
  }
  return "casual";
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("is-visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => elements.toast.classList.remove("is-visible"), 3000);
}

function updateFavoritesCount() {
  elements.favoritesCount.textContent = String(getFavorites().length);
}

function gameById(id) {
  return games.find((game) => game.id === id);
}

function toggleFavorite(id) {
  const game = gameById(id) ?? getRecent().find((item) => item.id === id);
  if (!game) return;
  const favorites = getFavorites();
  const exists = favorites.some((item) => item.id === id);
  writeStorage("playroom-favorites", exists
    ? favorites.filter((item) => item.id !== id)
    : [{ id: game.id, name: game.name, url: game.url, image: game.image, category: game.category }, ...favorites]);
  updateFavoritesCount();
  renderGames();
}

function getVisibleGames() {
  let visible = games;
  if (currentView === "favorites") {
    visible = getFavorites().map((item) => gameById(item.id) ?? item);
  } else if (currentView === "recent") {
    visible = getRecent().map((item) => gameById(item.id) ?? item);
  }

  const search = elements.search.value.trim().toLocaleLowerCase();
  return visible.filter((game) => {
    const matchesSearch = !search || game.name.toLocaleLowerCase().includes(search);
    const matchesFilter = currentFilter === "all" || game.category === currentFilter;
    return matchesSearch && matchesFilter;
  });
}

function renderGames() {
  const visible = getVisibleGames();
  const favorites = new Set(getFavorites().map((item) => item.id));
  elements.grid.replaceChildren();
  elements.grid.setAttribute("aria-busy", "false");
  const shown = Math.min(visible.length, renderLimit);
  elements.total.textContent = visible.length > renderLimit
    ? `${shown.toLocaleString()} of ${visible.length.toLocaleString()} games`
    : visible.length ? `${visible.length.toLocaleString()} games` : "";
  elements.empty.hidden = visible.length > 0;
  elements.loadMore.hidden = visible.length <= renderLimit;

  if (!visible.length) return;

  const cards = document.createDocumentFragment();
  visible.slice(0, renderLimit).forEach((game, index) => {
    const card = document.createElement("article");
    card.className = "game-card";
    card.style.animationDelay = `${Math.min(index, 12) * 28}ms`;
    const openButton = document.createElement("button");
    openButton.className = "card-open";
    openButton.type = "button";
    openButton.setAttribute("aria-label", `Play ${game.name}`);

    const art = document.createElement("div");
    art.className = "card-art";
    art.style.setProperty("--card-background", CARD_BACKGROUNDS[(game.index ?? index) % CARD_BACKGROUNDS.length]);
    const glyph = document.createElement("span");
    glyph.className = "card-glyph";
    glyph.setAttribute("aria-hidden", "true");
    glyph.textContent = game.name.match(/\d+/)?.[0] ?? game.name.trim().charAt(0).toUpperCase();
    const shape = document.createElement("span");
    shape.className = "card-shape";
    shape.setAttribute("aria-hidden", "true");
    art.append(glyph, shape);

    if (game.image) {
      const image = document.createElement("img");
      image.src = game.image;
      image.alt = "";
      image.loading = "lazy";
      image.addEventListener("load", () => art.classList.add("has-image"), { once: true });
      image.addEventListener("error", () => {
        image.remove();
        imageLabel.remove();
      }, { once: true });
      art.append(image);
      const imageLabel = document.createElement("span");
      imageLabel.className = "card-image-label";
      imageLabel.textContent = game.name;
      art.append(imageLabel);
    }

    const favorite = document.createElement("button");
    favorite.className = `favorite-button${favorites.has(game.id) ? " is-favorite" : ""}`;
    favorite.type = "button";
    favorite.setAttribute("aria-label", favorites.has(game.id) ? `Remove ${game.name} from favorites` : `Add ${game.name} to favorites`);
    favorite.setAttribute("aria-pressed", String(favorites.has(game.id)));
    favorite.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16.8 4.7a4.2 4.2 0 0 0-5.9 0L10 5.6l-.9-.9a4.2 4.2 0 0 0-5.9 5.9l.9.9 5.9 5.6 5.9-5.6.9-.9a4.2 4.2 0 0 0 0-5.9Z"/></svg>';
    favorite.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleFavorite(game.id);
    });

    const info = document.createElement("div");
    info.className = "card-info";
    const text = document.createElement("div");
    text.className = "card-text";
    const title = document.createElement("p");
    title.className = "card-title";
    title.title = game.name;
    title.textContent = game.name;
    const category = document.createElement("p");
    category.className = "card-category";
    category.textContent = game.category;
    text.append(title, category);

    const play = document.createElement("span");
    play.className = "card-play";
    play.setAttribute("aria-hidden", "true");
    play.innerHTML = '<svg viewBox="0 0 16 16"><path d="m5 3 8 5-8 5V3Z"/></svg>';
    info.append(text, play);
    openButton.append(art, info);
    card.append(openButton, favorite);
    openButton.addEventListener("click", () => openGame(game));
    cards.append(card);
  });
  elements.grid.append(cards);
}

function updateView(view) {
  currentView = view;
  currentFilter = "all";
  renderLimit = 48;
  document.querySelectorAll(".nav-item").forEach((button) => {
    const active = button.dataset.view === view;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-current", active ? "page" : "false");
  });
  document.querySelectorAll(".filter-chip").forEach((button) => {
    const active = button.dataset.filter === "all";
    button.classList.toggle("is-selected", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const title = view === "favorites" ? "FAVORITES" : view === "recent" ? "RECENTLY PLAYED" : "DISCOVER";
  elements.breadcrumbs.textContent = title;
  elements.caption.textContent = view === "favorites"
    ? "The ones you want to keep close."
    : view === "recent" ? "Pick up right where you left off." : "A whole world, one click away.";
  renderGames();
}

async function loadCatalog(key) {
  const catalog = CATALOGS[key];
  if (!catalog) return;
  currentCatalog = key;
  const sequence = ++loadSequence;
  elements.catalog.disabled = true;
  elements.grid.setAttribute("aria-busy", "true");
  elements.grid.innerHTML = '<div class="loading-card"><span class="loading-spinner"></span><span>Finding your games…</span></div>'.repeat(4);
  elements.loadMore.hidden = true;
  elements.empty.hidden = true;
  try {
    const response = await fetch(catalog.url);
    if (!response.ok) throw new Error(`Catalog request failed (${response.status}).`);
    const data = await response.json();
    const loadedGames = normalizeGames(data, catalog.base);
    if (!loadedGames.length) throw new Error("The selected catalog is empty.");
    if (sequence !== loadSequence) return;
    games = loadedGames;
    renderLimit = 48;
    elements.featuredTitle.innerHTML = `${escapeHTML(games[0].name)}<br />is calling.`;
    elements.featuredDescription.textContent = "A little detour. A very good idea.";
    elements.featuredCard.setAttribute("aria-label", `Featured game: ${games[0].name}`);
    updateFavoritesCount();
    renderGames();
  } catch (error) {
    if (sequence !== loadSequence) return;
    console.error(`Could not load the ${catalog.name} game catalog.`, error);
    games = [];
    elements.grid.replaceChildren();
    elements.grid.setAttribute("aria-busy", "false");
    elements.total.textContent = "";
    elements.loadMore.hidden = true;
    elements.empty.hidden = false;
    showToast(`Couldn't load ${catalog.name}. Try another shelf.`);
  } finally {
    if (sequence === loadSequence) elements.catalog.disabled = false;
  }
}

function escapeHTML(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function rememberGame(game) {
  const item = { id: game.id, name: game.name, url: game.url, image: game.image ?? "", category: game.category ?? "casual" };
  const recent = getRecent().filter((entry) => entry.id !== item.id);
  writeStorage("playroom-recent", [item, ...recent].slice(0, 24));
}

function openGame(game) {
  selectedGame = game;
  rememberGame(game);
  renderGames();
  elements.playerTitle.textContent = game.name;
  elements.playerLoading.classList.remove("is-hidden");
  elements.openGameLink.href = game.url;
  elements.frame.src = game.url;
  if (!elements.dialog.open) elements.dialog.showModal();
}

function validateGameURL(value) {
  const input = value.trim();
  if (!input) return null;
  if (/^data:/i.test(input)) {
    if (!/^data:(text\/html|image\/svg\+xml|image\/svg|application\/xhtml\+xml)(?:[;,])/i.test(input)) {
      throw new TypeError("Use a data:text/html or data:image/svg+xml URL.");
    }
    return input;
  }

  let parsed;
  try {
    parsed = new URL(input);
  } catch {
    throw new TypeError("Enter a complete https:// or data: link.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new TypeError("Only web links and data: URLs can be played.");
  }
  if (parsed.protocol === "http:" && location.protocol === "https:") {
    throw new TypeError("This page uses HTTPS, so the game link must also use HTTPS.");
  }
  return parsed.href;
}

function openCustomGame(value) {
  try {
    const url = validateGameURL(value);
    if (!url) {
      showToast("Paste a jsDelivr, SVG, or data: game link first.");
      return;
    }
    const game = {
      id: `custom:${url}`,
      name: customGameName(url),
      url,
      image: "",
      category: "custom",
    };
    openGame(game);
  } catch (error) {
    showToast(error.message);
  }
}

function customGameName(url) {
  if (url.startsWith("data:")) return "Your custom game";
  try {
    const file = new URL(url).pathname.split("/").pop();
    if (/\.svg$/i.test(file)) return titleFromPath(file);
    return file && file.length < 45 ? titleFromPath(file) : "Your custom game";
  } catch {
    return "Your custom game";
  }
}

document.querySelector("#quick-load-form").addEventListener("submit", (event) => {
  event.preventDefault();
  openCustomGame(document.querySelector("#game-url").value);
});

document.querySelector("#quick-load-button").addEventListener("click", () => {
  document.querySelector("#game-url").focus();
});

document.querySelectorAll(".nav-item").forEach((button) => {
  button.addEventListener("click", () => updateView(button.dataset.view));
});

document.querySelectorAll(".filter-chip").forEach((button) => {
  button.setAttribute("aria-pressed", String(button.classList.contains("is-selected")));
  button.addEventListener("click", () => {
    renderLimit = 48;
    currentFilter = button.dataset.filter;
    document.querySelectorAll(".filter-chip").forEach((chip) => {
      const active = chip === button;
      chip.classList.toggle("is-selected", active);
      chip.setAttribute("aria-pressed", String(active));
    });
    renderGames();
  });
});

elements.catalog.addEventListener("change", () => {
  updateView("discover");
  loadCatalog(elements.catalog.value);
});

elements.search.addEventListener("input", () => {
  renderLimit = 48;
  renderGames();
});
elements.loadMore.addEventListener("click", () => {
  renderLimit += 48;
  renderGames();
});
elements.featuredPlay.addEventListener("click", () => games[0] && openGame(games[0]));
document.querySelector("#clear-filters").addEventListener("click", () => {
  elements.search.value = "";
  renderLimit = 48;
  updateView("discover");
});

document.querySelector("#close-player").addEventListener("click", () => elements.dialog.close());
elements.dialog.addEventListener("close", () => {
  elements.frame.src = "about:blank";
  selectedGame = null;
});
elements.frame.addEventListener("load", () => elements.playerLoading.classList.add("is-hidden"));
document.querySelector("#reload-game").addEventListener("click", () => {
  if (!selectedGame) return;
  elements.playerLoading.classList.remove("is-hidden");
  elements.frame.src = selectedGame.url;
});
document.querySelector("#fullscreen-button").addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await elements.frame.requestFullscreen();
    }
  } catch (error) {
    console.error("Could not change fullscreen mode.", error);
    showToast("Fullscreen isn't available for this game.");
  }
});

elements.dialog.addEventListener("click", (event) => {
  if (event.target === elements.dialog) elements.dialog.close();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !elements.dialog.open && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    elements.search.focus();
  }
});

updateFavoritesCount();
loadCatalog(currentCatalog);
