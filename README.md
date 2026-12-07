# playroom

A lightweight game shelf with a searchable gmshelf library, favorites, recently played games, and a direct-link player. The interface is plain HTML, CSS, and JavaScript; there is no build step.

## Run locally

Serve this folder over HTTP (the browser needs HTTP to fetch the game catalog). For example:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Game libraries

Choose **Seraph**, **Truffled**, or **CKV** from the Library menu. The catalog is loaded from gmshelf's jsDelivr feed. To add or change a library, edit the `CATALOGS` object in `app.js`.

Paste a direct HTTPS game URL into **Have a game link?** to play it without adding it to a catalog. This accepts jsDelivr-hosted HTML or SVG files, as well as `data:text/html` and `data:image/svg+xml` URLs. Embedded games run in a sandboxed iframe.
