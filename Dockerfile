FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends postgresql-client ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --chown=node:node package*.json ./
RUN npm ci --omit=dev
COPY --chown=node:node app.js db.js server.js ./
COPY --chown=node:node public/ public/
USER node
ENV PORT=3000
EXPOSE 3000
CMD ["node", "server.js"]
