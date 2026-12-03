FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends postgresql-client ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY app.js db.js server.js ./
COPY public/ public/
USER node
ENV PORT=3000
EXPOSE 3000
CMD ["node", "server.js"]
