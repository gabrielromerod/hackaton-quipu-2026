FROM node:22-bookworm-slim AS frontend
WORKDIR /build/visualization/react-viewer
COPY visualization/react-viewer/package.json visualization/react-viewer/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY visualization/react-viewer/index.html visualization/react-viewer/vite.config.js ./
COPY visualization/react-viewer/src/ ./src/
COPY visualization/quipu_renderer/web/timeline.js ../quipu_renderer/web/timeline.js
RUN npm run build

FROM caddy:2-alpine AS proxy

FROM python:3.12-slim
WORKDIR /app
COPY --from=proxy /usr/bin/caddy /usr/bin/caddy
COPY --from=frontend /build/visualization/react-viewer/dist/ /srv/quipu-ui/
COPY visualization/Caddyfile /etc/caddy/Caddyfile
COPY analysis/reconstruction/ ./analysis/reconstruction/
COPY visualization/serve_3d.py ./visualization/
COPY visualization/quipu_renderer/ ./visualization/quipu_renderer/
COPY dataset/raw/open-quipu/large/quipus.sqlite ./dataset/raw/open-quipu/large/
COPY dataset/processed/group-patterns.json dataset/processed/visual-search.json ./dataset/processed/

EXPOSE 10000
ENV QUIPU_COMPACT_MESHES=1
CMD ["sh", "-c", "python -B -u visualization/serve_3d.py --port 8766 & exec caddy run --config /etc/caddy/Caddyfile"]
