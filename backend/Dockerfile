FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends wget ca-certificates python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json ./
RUN npm install --no-audit --no-fund

COPY backend ./backend
COPY database ./database
COPY tsconfig.json ./

RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV BACKEND_PORT=4000
ENV SQLITE_DB_PATH=/app/data/bolobill.sqlite

EXPOSE 4000

CMD ["./node_modules/.bin/tsx", "backend/src/server.ts"]

