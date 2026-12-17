# The one Aivorah backend server (all services), for Google Cloud Run.
# System libraries and fonts are for headless Chrome, which the assignments
# service uses to convert Word uploads.
FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates fonts-liberation fonts-noto-core fonts-noto-color-emoji \
      libasound2 libatk-bridge2.0-0 libatk1.0-0 libcairo2 libcups2 libdbus-1-3 \
      libdrm2 libexpat1 libfontconfig1 libgbm1 libglib2.0-0 libgtk-3-0 libnspr4 \
      libnss3 libpango-1.0-0 libpangocairo-1.0-0 libx11-6 libx11-xcb1 libxcb1 \
      libxcomposite1 libxdamage1 libxext6 libxfixes3 libxkbcommon0 libxrandr2 \
      libxrender1 libxshmfence1 libxss1 libxtst6 \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
# Chrome is downloaded here during npm ci and looked up here at run time.
ENV PUPPETEER_CACHE_DIR=/app/.cache/puppeteer
RUN mkdir /app && chown node:node /app
WORKDIR /app
USER node

COPY --chown=node:node . .
RUN npm ci --omit=dev && npm cache clean --force

EXPOSE 8080
CMD ["node", "server.js"]
